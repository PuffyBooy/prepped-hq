import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins";
import { passkey } from "@better-auth/passkey";
import { eq } from "drizzle-orm";
import { anmeldungProtokollieren, sicherheitProtokollieren, sitzungErlaubt } from "@/lib/auth-hooks";
import { db } from "@/lib/db";
import { authSchema, konto } from "@/lib/db/schema";
import { passwortGeaendertMail, passwortLink, passwortVergessenMail } from "@/lib/konto-mails";
import { protokolliere } from "@/lib/protokoll";

/**
 * Anmeldung mit better-auth (docs/ARCHITEKTUR.md, „Anmeldung und Konten“): Passwort, Passkey, TOTP-2FA freiwillig.
 * Eingerichtet im Stil von Prepped (PuffyBooy/Prepped, lib/auth.ts, nur nachgeschlagen, nichts kopiert).
 *
 * - Keine Selbst-Registrierung: /sign-up/email ist abgeschaltet. Konten entstehen nur über eine Einladung
 *   (lib/konto-anlegen.ts) oder per Skript (npm run owner:erstellen).
 * - Cookies nur für team.prepped.at (kein crossSubDomainCookies), httpOnly, Präfix „hq“: nie mit Prepped verwechselbar.
 * - Gesperrte oder abgelaufene Konten bekommen keine Sitzung (databaseHooks) und verlieren sie beim nächsten Aufruf
 *   (lib/sitzung.ts prüft Status und Ablaufdatum bei jeder Anfrage).
 *
 * `auth()` verbindet erst beim ersten Aufruf, damit `next build` ohne Datenbank läuft.
 */

export const COOKIE_PRAEFIX = "hq";

/**
 * Für „Passwort zurücksetzen“ in Team & Zugänge: Der Link soll dem Menschen im HQ gezeigt werden (zum Kopieren), nicht automatisch
 * per Mail rausgehen. Wer das auslöst, trägt die Konto-Id ein (`linkAbfangen`), better-auth ruft `sendResetPassword`, und statt der
 * Mail landet der Token hier. Die Mail schickt danach nur der Klick „Per Mail senden“.
 */
const abgefangen = new Map<string, { token?: string }>();
export async function linkAbfangen(kontoId: string, email: string): Promise<string | null> {
  const eintrag: { token?: string } = {};
  abgefangen.set(kontoId, eintrag);
  try {
    await auth().api.requestPasswordReset({ body: { email, redirectTo: "/passwort-neu" } });
  } finally {
    abgefangen.delete(kontoId);
  }
  return eintrag.token ?? null;
}
export const MIN_PASSWORT_LAENGE = 12;
const MAX_PASSWORT_LAENGE = 128;
/** Anmelde-Versuche je IP in 5 Minuten (für Tests einstellbar: HQ_LOGIN_BREMSE_MAX) */
const LOGIN_BREMSE_MAX = Number(process.env.HQ_LOGIN_BREMSE_MAX) || 10;
/** 2FA-Codes je IP in 5 Minuten (für Tests einstellbar: HQ_2FA_BREMSE_MAX; die Browser-Tests melden viele Personen von einer IP an) */
const ZFA_BREMSE_MAX = Number(process.env.HQ_2FA_BREMSE_MAX) || 30;

export function basisUrl(): string {
  return (process.env.HQ_URL ?? "http://localhost:3040").replace(/\/$/, "");
}

function erstelleAuth() {
  const url = new URL(basisUrl());
  return betterAuth({
    appName: "Prepped HQ",
    baseURL: basisUrl(),
    secret: process.env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db(), { provider: "pg", schema: authSchema }),
    telemetry: { enabled: false },

    // Nur diese Wege sind offen. Alles, was Konten anlegt oder verändert, läuft über unsere Server-Actions.
    disabledPaths: ["/sign-up/email", "/update-user", "/change-email", "/delete-user", "/send-verification-email", "/verify-email"],

    emailAndPassword: {
      enabled: true,
      minPasswordLength: MIN_PASSWORT_LAENGE,
      maxPasswordLength: MAX_PASSWORT_LAENGE,
      autoSignIn: false,
      // „Passwort vergessen“: Link 30 Minuten gültig (wie im Entwurf, Login.dc.html). Ohne verbundenes Brevo geht
      // keine Mail raus (docs/MAIL.md).
      resetPasswordTokenExpiresIn: 30 * 60,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, token }) => {
        // gesperrte Konten bekommen keinen Link; die Antwort an die Person bleibt gleich (kein Verraten, wer ein Konto hat)
        const [k] = await db().select({ status: konto.status }).from(konto).where(eq(konto.id, user.id));
        if (k?.status !== "aktiv") return;
        const fang = abgefangen.get(user.id);
        if (fang) {
          fang.token = token;
          return;
        }
        await passwortVergessenMail(user.email, passwortLink(token));
      },
      onPasswordReset: async ({ user }) => {
        await protokolliere({ id: user.id, name: user.name }, "Passwort über „Passwort vergessen“ neu gesetzt", user.email, "sicherheit");
        await passwortGeaendertMail(user.email);
      },
    },

    // Kennungen von „Passwort vergessen“ nur als Hash speichern
    verification: { storeIdentifier: "hashed" },

    session: { expiresIn: 60 * 60 * 24 * 14, updateAge: 60 * 60 * 24 },

    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 300, max: LOGIN_BREMSE_MAX },
        "/request-password-reset": { window: 300, max: 5 },
        "/reset-password": { window: 300, max: 10 },
        // 2FA: Der Schutz pro Konto kommt von accountLockout unten (5 falsche Codes = 15 Minuten Pause)
        "/two-factor/*": { window: 300, max: ZFA_BREMSE_MAX },
        "/passkey/*": { window: 300, max: 30 },
      },
    },

    advanced: {
      useSecureCookies: url.protocol === "https:",
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", path: "/" },
      cookiePrefix: COOKIE_PRAEFIX,
      database: { generateId: "uuid" },
      // Der gemeinsame Eingang (Caddy) setzt diese Köpfe bei jeder Anfrage neu auf die echte IP
      ipAddress: { ipAddressHeaders: ["x-real-ip", "x-forwarded-for"] },
    },

    databaseHooks: {
      session: {
        create: {
          before: async (neu) => ((await sitzungErlaubt(neu.userId)) ? undefined : false),
          after: async (neu) => anmeldungProtokollieren(neu.userId, neu.userAgent),
        },
      },
    },

    hooks: { after: sicherheitProtokollieren },

    plugins: [
      // TOTP-2FA freiwillig. „Gerät 30 Tage vertrauen“ ist der Standard des Plugins (trustDeviceMaxAge = 30 Tage).
      twoFactor({
        issuer: "Prepped HQ",
        backupCodeOptions: { amount: 10, length: 10 },
        accountLockout: { enabled: true, maxFailedAttempts: 5, durationSeconds: 15 * 60 },
      }),
      passkey({ rpID: url.hostname, rpName: "Prepped HQ", origin: url.origin }),
      // muss das letzte Plugin sein: setzt Cookies auch aus Server-Actions
      nextCookies(),
    ],
  });
}

export type Auth = ReturnType<typeof erstelleAuth>;

const global = globalThis as unknown as { __hqAuth?: Auth };

/** Die better-auth-Instanz (wird beim ersten Aufruf gebaut und danach wiederverwendet) */
export function auth(): Auth {
  global.__hqAuth ??= erstelleAuth();
  return global.__hqAuth;
}

import { bigint, boolean, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

/**
 * Etappe 1, Teil 1: Rollen, Rechte-Matrix und die Tabellen, die better-auth braucht.
 *
 * Die Tabellen von better-auth (Konto, Sitzung, Anmeldeweg, Bestätigung, 2FA, Passkey, Bremse) heißen in der
 * Datenbank deutsch, die Eigenschaften im Code aber so, wie better-auth sie erwartet (`email`, `userId` …).
 * Die Zuordnung steht in `authSchema` (schema-auth.ts) und geht an den Drizzle-Adapter in lib/auth.ts.
 */

export const zeit = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

/** Rollen: Owner, Admin, Entwicklung, Social Media, Support, Extern, Nur lesen + eigene (docs/ARCHITEKTUR.md) */
export const rolle = pgTable("rolle", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** feste Rollen haben einen Schlüssel (owner, admin …), eigene Rollen nicht */
  schluessel: text("schluessel").unique(),
  name: text("name").notNull().unique(),
  eigen: boolean("eigen").notNull().default(false),
  /** Owner: Rechte sind gesperrt und nicht änderbar */
  gesperrt: boolean("gesperrt").notNull().default(false),
  erstelltAm: zeit("erstellt_am").notNull().defaultNow(),
});

/** Matrix Bereich × Rolle mit Stufe voll | lesen | keins */
export const rolleRecht = pgTable(
  "rolle_recht",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    rolleId: uuid("rolle_id").notNull().references(() => rolle.id, { onDelete: "cascade" }),
    bereich: text("bereich").notNull(),
    stufe: text("stufe").notNull(),
  },
  (t) => [uniqueIndex("rolle_recht_eindeutig").on(t.rolleId, t.bereich)],
);

/** Team-Mitglied, getrennt von Prepped-Konten (better-auth „user“) */
export const konto = pgTable("konto", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("mail").notNull().unique(),
  emailVerified: boolean("mail_bestaetigt").notNull().default(false),
  image: text("bild"),
  createdAt: zeit("erstellt_am").notNull().defaultNow(),
  updatedAt: zeit("geaendert_am").notNull().defaultNow(),
  twoFactorEnabled: boolean("zfa_an").notNull().default(false),
  rolleId: uuid("rolle_id").references(() => rolle.id),
  /** schränkt die Rolle für dieses Konto ein (aus der Einladung); leer = alles, was die Rolle darf */
  bereiche: jsonb("bereiche").$type<string[] | null>(),
  /** Zugriff bis (Externe): danach sperrt der Worker das Konto, der Server lässt es schon vorher nicht mehr herein */
  bis: zeit("bis"),
  farbe: text("farbe").notNull().default("#e9e9e1"),
  /** aktiv | gesperrt */
  status: text("status").notNull().default("aktiv"),
  /** vorübergehende Sperre: ab diesem Zeitpunkt gilt das Konto wieder als aktiv (leer = unbefristet gesperrt) */
  gesperrtBis: zeit("gesperrt_bis"),
  /** Mitarbeitererklärung: Fassung, der die Person zugestimmt hat (leer = noch nicht), und wann (lib/erklaerung.ts) */
  erklaerungFassung: integer("erklaerung_fassung"),
  erklaerungAm: zeit("erklaerung_am"),
  /** Der Owner hat dieser Person erlaubt, Social-Posts selbst freizugeben: Sie gehen dann ohne weiteren Schritt an Buffer oder YouTube (lib/social/zugriff.ts) */
  socialSelbstFreigeben: boolean("social_selbst_freigeben").notNull().default(false),
});

/** Angemeldete Geräte (better-auth „session“) */
export const teamSitzung = pgTable(
  "team_sitzung",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    expiresAt: zeit("laeuft_ab").notNull(),
    token: text("token").notNull().unique(),
    createdAt: zeit("erstellt_am").notNull().defaultNow(),
    updatedAt: zeit("zuletzt").notNull().defaultNow(),
    ipAddress: text("ip"),
    userAgent: text("geraet"),
    userId: uuid("konto_id").notNull().references(() => konto.id, { onDelete: "cascade" }),
  },
  (t) => [index("team_sitzung_konto_idx").on(t.userId)],
);

/** Anmeldeweg je Konto (better-auth „account“): hier nur „credential“ mit dem Passwort-Hash */
export const anmeldeweg = pgTable("anmeldeweg", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: text("konto_ref").notNull(),
  providerId: text("anbieter").notNull(),
  userId: uuid("konto_id").notNull().references(() => konto.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: zeit("access_token_bis"),
  refreshTokenExpiresAt: zeit("refresh_token_bis"),
  scope: text("scope"),
  password: text("passwort_hash"),
  createdAt: zeit("erstellt_am").notNull().defaultNow(),
  updatedAt: zeit("geaendert_am").notNull().defaultNow(),
});

/** Kurzlebige Bestätigungen, z. B. „Passwort vergessen“ (better-auth „verification“, Kennung nur als Hash) */
export const bestaetigung = pgTable("bestaetigung", {
  id: uuid("id").primaryKey().defaultRandom(),
  identifier: text("kennung").notNull(),
  value: text("wert").notNull(),
  expiresAt: zeit("laeuft_ab").notNull(),
  createdAt: zeit("erstellt_am").notNull().defaultNow(),
  updatedAt: zeit("geaendert_am").notNull().defaultNow(),
});

/** TOTP-Geheimnis und Ersatzcodes (better-auth „twoFactor“) */
export const zweiterFaktor = pgTable("zweiter_faktor", {
  id: uuid("id").primaryKey().defaultRandom(),
  secret: text("geheimnis").notNull(),
  backupCodes: text("ersatzcodes").notNull(),
  userId: uuid("konto_id").notNull().references(() => konto.id, { onDelete: "cascade" }),
  verified: boolean("bestaetigt").notNull().default(true),
  failedVerificationCount: integer("fehlversuche").notNull().default(0),
  lockedUntil: zeit("gesperrt_bis"),
});

/** Passkeys (better-auth „passkey“) */
export const passkey = pgTable("passkey", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name"),
  publicKey: text("public_key").notNull(),
  userId: uuid("konto_id").notNull().references(() => konto.id, { onDelete: "cascade" }),
  credentialID: text("credential_id").notNull(),
  counter: integer("zaehler").notNull(),
  deviceType: text("geraetetyp").notNull(),
  backedUp: boolean("gesichert").notNull(),
  transports: text("transporte"),
  createdAt: zeit("erstellt_am").defaultNow(),
  aaguid: text("aaguid"),
});

/** Bremse gegen Durchprobieren (better-auth „rateLimit“, in der Datenbank statt im Speicher) */
export const bremse = pgTable("bremse", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: text("schluessel").notNull().unique(),
  count: integer("anzahl").notNull(),
  lastRequest: bigint("letzte_anfrage", { mode: "number" }).notNull(),
});

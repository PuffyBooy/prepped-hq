import "server-only";
import { createAuthMiddleware, isAPIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { konto } from "@/lib/db/schema";
import { kontoOffen } from "@/lib/rechte-regeln";
import { protokolliere } from "@/lib/protokoll";

/**
 * Haken für better-auth (lib/auth.ts): Wer darf eine Sitzung bekommen, und was kommt ins Protokoll.
 */

/**
 * Vor jeder neuen Sitzung (Passwort und Passkey): Gesperrte oder abgelaufene Konten bekommen keine.
 * Gibt `false` zurück, dann legt better-auth die Sitzung nicht an.
 */
export async function sitzungErlaubt(kontoId: string): Promise<boolean> {
  const [k] = await db().select({ status: konto.status, bis: konto.bis, gesperrtBis: konto.gesperrtBis }).from(konto).where(eq(konto.id, kontoId));
  if (!k || !kontoOffen(k.status, k.gesperrtBis)) return false;
  if (k.bis && k.bis.getTime() < Date.now()) return false;
  return true;
}

export async function anmeldungProtokollieren(kontoId: string, geraet: string | null | undefined): Promise<void> {
  const [k] = await db().select({ name: konto.name }).from(konto).where(eq(konto.id, kontoId));
  await protokolliere({ id: kontoId, name: k?.name ?? "?" }, "angemeldet", geraet ?? "", "anmeldung");
}

/** 2FA und Passkeys: einschalten, ausschalten, anlegen, entfernen stehen im Protokoll */
export const sicherheitProtokollieren = createAuthMiddleware(async (ctx) => {
  const ich = ctx.context.session?.user as { id: string; name: string; twoFactorEnabled?: boolean } | undefined;
  if (!ich || isAPIError(ctx.context.returned)) return;
  const wer = { id: ich.id, name: ich.name };
  if (ctx.path === "/two-factor/verify-totp" && !ich.twoFactorEnabled) await protokolliere(wer, "2FA eingeschaltet", ich.name, "sicherheit");
  if (ctx.path === "/two-factor/disable") await protokolliere(wer, "2FA ausgeschaltet", ich.name, "sicherheit");
  if (ctx.path === "/two-factor/generate-backup-codes") await protokolliere(wer, "Neue Ersatzcodes für 2FA erzeugt", ich.name, "sicherheit");
  if (ctx.path === "/passkey/verify-registration") await protokolliere(wer, "Passkey angelegt", ich.name, "sicherheit");
  if (ctx.path === "/passkey/delete-passkey") await protokolliere(wer, "Passkey entfernt", ich.name, "sicherheit");
});

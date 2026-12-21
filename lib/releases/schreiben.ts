import "server-only";
import { eq } from "drizzle-orm";
import { beitreten } from "@/lib/chat/kanaele";
import { senden } from "@/lib/chat/schreiben";
import { db } from "@/lib/db";
import { releaseNotiz, socialPost } from "@/lib/db/schema";
import { protokolliere } from "@/lib/protokoll";
import { darf, KeinZugriffFehler, type Zugriff } from "@/lib/rechte";
import { releaseChatText, releaseSocialTitel } from "@/lib/releases-regeln";
import { releaseAendernEingabe, releasePostenEingabe, releaseSocialEingabe } from "@/lib/releases-schemas";
import { postAnlegen } from "@/lib/social/schreiben";
import { nummerText } from "@/lib/social-regeln";
import { Eingabefehler } from "@/lib/team/fehler";
import { releasesAbgleichen, type AbgleichErgebnis } from "./abgleich";
import { releasesKanal } from "./lesen";
import { KEIN_RELEASE, schreibenPruefen } from "./zugriff";

/**
 * Releases schreiben. Jede Funktion prüft zuerst das Recht (Server), danach die Eingabe mit zod, und schreibt ins Protokoll.
 * Nach außen geht nichts ohne Bestätigung: „In #releases posten“ verlangt `bestaetigt: true`, „Im Social posten“ legt nur einen
 * ENTWURF im Social-Planer an (der geht erst nach Freigabe durch Alex an Buffer).
 */

const lesen = <T>(schema: { safeParse: (x: unknown) => { success: true; data: T } | { success: false; error: { issues: { message: string }[] } } }, roh: unknown): T => {
  const p = schema.safeParse(roh);
  if (!p.success) throw new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");
  return p.data;
};

async function holen(id: string) {
  const [r] = await db().select().from(releaseNotiz).where(eq(releaseNotiz.id, id));
  if (!r) throw new KeinZugriffFehler(KEIN_RELEASE);
  return r;
}

const ziel = (r: { nummer: number | null; titel: string }) => (r.nummer ? `#${r.nummer} ${r.titel}` : r.titel).slice(0, 160);

/** „Jetzt bei GitHub prüfen“ */
export async function jetztPruefen(z: Zugriff): Promise<AbgleichErgebnis> {
  schreibenPruefen(z);
  const r = await releasesAbgleichen();
  if (!r.verbunden) throw new Eingabefehler("GitHub ist noch nicht verbunden. Trage GITHUB_TOKEN (nur Lesen) am Server ein.");
  if (r.fehler) throw new Eingabefehler(r.fehler);
  await protokolliere(z.akteur, "Releases bei GitHub geprüft", `${r.neu} neu`, "release");
  return r;
}

/** Changelog-Text, Bereich und Sichtbarkeit ändern */
export async function releaseAendern(z: Zugriff, roh: unknown): Promise<void> {
  schreibenPruefen(z);
  const e = lesen(releaseAendernEingabe, roh);
  const r = await holen(e.id);
  const textNeu = e.text !== r.textMd;
  await db().update(releaseNotiz).set({ textMd: e.text, bereich: e.bereich, oeffentlich: e.oeffentlich, textBearbeitet: r.textBearbeitet || textNeu, geaendertAm: new Date() }).where(eq(releaseNotiz.id, r.id));
  await protokolliere(z.akteur, textNeu ? "Changelog-Text bearbeitet" : "Release-Angaben geändert", ziel(r), "release");
}

/** „In #releases posten“: eine Chat-Nachricht mit dem Changelog-Text, nur mit Bestätigung, höchstens einmal je Änderung */
export async function inReleasesPosten(z: Zugriff, roh: unknown): Promise<{ gepostetAm: string }> {
  schreibenPruefen(z);
  const e = lesen(releasePostenEingabe, roh);
  const r = await holen(e.id);
  if (r.gepostetChatAm) throw new Eingabefehler("Das wurde schon in #releases gepostet.");
  const k = await releasesKanal();
  if (!k) throw new Eingabefehler("Den Kanal #releases gibt es nicht oder er ist archiviert.");
  if (!darf(z, "chat", "schreiben")) throw new KeinZugriffFehler("Du darfst im Chat nicht schreiben.");
  await beitreten(z, k.id);
  await senden(z, { kanalId: k.id, text: releaseChatText(r.textMd, r.nummer), anhangIds: [] });
  const jetzt = new Date();
  await db().update(releaseNotiz).set({ gepostetChatAm: jetzt, gepostetChatVon: z.konto.id, geaendertAm: jetzt }).where(eq(releaseNotiz.id, r.id));
  await protokolliere(z.akteur, "Release in #releases gepostet", ziel(r), "release");
  return { gepostetAm: jetzt.toISOString() };
}

/** „Im Social posten“: legt einen ENTWURF im Social-Planer an (nie direkt senden) und merkt sich die Verknüpfung */
export async function imSocialPosten(z: Zugriff, roh: unknown): Promise<{ postId: string; nummer: number }> {
  schreibenPruefen(z);
  const e = lesen(releaseSocialEingabe, roh);
  const r = await holen(e.id);
  if (r.socialPostId) {
    const [alt] = await db().select({ nummer: socialPost.nummer }).from(socialPost).where(eq(socialPost.id, r.socialPostId));
    if (alt) throw new Eingabefehler(`Dazu gibt es schon den Entwurf ${nummerText(alt.nummer)} im Social-Planer.`);
  }
  // Recht „Social Media“ (voll) prüft postAnlegen selbst
  const post = await postAnlegen(z, { titel: releaseSocialTitel(r.textMd), format: "post", kanaele: e.kanaele, text: r.textMd });
  await db().update(releaseNotiz).set({ socialPostId: post.id, geaendertAm: new Date() }).where(eq(releaseNotiz.id, r.id));
  await protokolliere(z.akteur, "Release als Social-Entwurf angelegt", `${ziel(r)} → ${nummerText(post.nummer)}`, "release");
  return { postId: post.id, nummer: post.nummer };
}

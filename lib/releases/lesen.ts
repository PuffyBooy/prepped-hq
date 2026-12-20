import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { istExtern } from "@/lib/chat/zugriff";
import { db } from "@/lib/db";
import { kanal, releaseNotiz, socialPost } from "@/lib/db/schema";
import { githubClient } from "@/lib/integrationen/github";
import { darf, type Zugriff } from "@/lib/rechte";
import { istRelBereich, releaseSatz } from "@/lib/releases-regeln";
import type { ReleaseDaten, ReleaseZeile } from "@/lib/releases-typen";
import { wienerTag } from "@/lib/datum";
import { standLesen } from "./abgleich";
import { lesenPruefen } from "./zugriff";

const MAX_ZEILEN = 200;

/** Der Kanal #releases (Standard-Kanal), wenn es ihn gibt und er nicht archiviert ist */
export async function releasesKanal(): Promise<{ id: string } | null> {
  const [k] = await db().select({ id: kanal.id }).from(kanal).where(and(eq(kanal.standard, "releases"), eq(kanal.archiviert, false)));
  return k ?? null;
}

/** Daten der Seite „Releases“. Recht „Releases“ (lesen), keine externen Konten. */
export async function releaseSeite(z: Zugriff, jetzt: Date = new Date()): Promise<ReleaseDaten> {
  lesenPruefen(z);
  const zeilen = await db()
    .select({ r: releaseNotiz, spNummer: socialPost.nummer })
    .from(releaseNotiz)
    .leftJoin(socialPost, eq(socialPost.id, releaseNotiz.socialPostId))
    .orderBy(desc(releaseNotiz.gemergtAm))
    .limit(MAX_ZEILEN);
  const eintraege: ReleaseZeile[] = zeilen.map(({ r, spNummer }) => ({
    id: r.id, art: r.art === "tag" ? "tag" : "pr", nummer: r.nummer, titel: r.titel, githubText: r.githubText, url: r.url, gemergtAm: r.gemergtAm.toISOString(),
    bereich: istRelBereich(r.bereich) ? r.bereich : "technik", text: r.textMd, textBearbeitet: r.textBearbeitet, oeffentlich: r.oeffentlich,
    gepostetChatAm: r.gepostetChatAm?.toISOString() ?? null,
    socialPost: r.socialPostId && spNummer !== null ? { id: r.socialPostId, nummer: spNummer } : null,
    beispiel: r.beispiel,
  }));
  const stand = await standLesen();
  const darfSchreiben = darf(z, "releases", "schreiben") && !istExtern(z);
  return {
    heute: wienerTag(jetzt),
    satz: releaseSatz(eintraege, jetzt),
    eintraege,
    githubVerbunden: githubClient().eingerichtet(),
    geprueftAm: stand.geprueftAm,
    pruefFehler: stand.fehler,
    darfSchreiben,
    darfSocial: darfSchreiben && darf(z, "social", "schreiben"),
    darfChat: darfSchreiben && darf(z, "chat", "schreiben") && (await releasesKanal()) !== null,
  };
}

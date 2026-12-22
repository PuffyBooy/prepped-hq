import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { istExtern } from "@/lib/chat/zugriff";
import { db } from "@/lib/db";
import { kanal, releaseNotiz, socialPost } from "@/lib/db/schema";
import { githubClient } from "@/lib/integrationen/github";
import { GITHUB_REPOS, githubTeamClient } from "@/lib/integrationen/github-team";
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

/** Offene, fertige PRs (keine Entwürfe) beider Repositories, älteste zuerst. Ein Fehler bei GitHub macht die Seite nicht kaputt. */
export async function wartendePrs(): Promise<{ wartend: ReleaseDaten["wartend"]; fehler: string | null }> {
  const c = githubTeamClient();
  if (!c.lesenEingerichtet()) return { wartend: [], fehler: null };
  const antworten = await Promise.allSettled(GITHUB_REPOS.map((r) => c.offenePrs(r)));
  const wartend: ReleaseDaten["wartend"] = [];
  let fehler: string | null = null;
  for (const a of antworten) {
    if (a.status === "fulfilled") {
      for (const p of a.value) {
        if (!p.entwurf) wartend.push({ repo: p.repo, nummer: p.nummer, titel: p.titel, autor: p.autor, url: p.url, seit: p.seit.toISOString() });
      }
    } else fehler = a.reason instanceof Error ? a.reason.message : "GitHub ist gerade nicht erreichbar.";
  }
  wartend.sort((x, y) => x.seit.localeCompare(y.seit));
  return { wartend, fehler };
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
  const offen = await wartendePrs();
  const darfSchreiben = darf(z, "releases", "schreiben") && !istExtern(z);
  return {
    wartend: offen.wartend,
    wartendFehler: offen.fehler,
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

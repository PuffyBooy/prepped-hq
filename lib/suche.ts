import "server-only";
import { and, asc, eq, ilike, or } from "drizzle-orm";
import { istExtern } from "@/lib/chat/zugriff";
import { db } from "@/lib/db";
import { konto, rolle, socialPost, wissenSeite } from "@/lib/db/schema";
import { darf, type Zugriff } from "@/lib/rechte";
import { nummerText } from "@/lib/social-regeln";
import { sichtbarFuer } from "@/lib/wissen/zugriff";
import { sichtbareBereiche } from "@/lib/rechte-regeln";
import { likeMuster, seitenSuchen, type InhaltsTreffer, type PersonenTreffer, type SeitenTreffer } from "@/lib/suche-regeln";

/**
 * ⌘K-Suche am Server. Rechte: Seiten nur, wenn die Person den Bereich sehen darf. Personen nur, wer „Heute“ sehen darf
 * (Externe sehen nur, was ihnen zugewiesen ist, und damit keine Liste des Teams). Gefunden werden aktive Konten;
 * gesperrte und abgelaufene nicht. Gezeigt werden Name und Rolle, keine E-Mail-Adressen.
 *
 * Hinweis: CLAUDE.md nennt für die Suche Postgres-Volltext (german). Für Namen und Seitentitel ist ein
 * Teilwort-Vergleich (ILIKE) besser („mia“ muss „Mia Berger“ finden, Wortstämme helfen bei Namen nicht).
 * Der Volltext kommt mit den Inhalten (Aufgaben, Chat, Wissen) in ihren Etappen.
 */

export type SucheErgebnis = { seiten: SeitenTreffer[]; personen: PersonenTreffer[]; inhalte: InhaltsTreffer[] };

/**
 * Inhalte für die Palette. Wissen: nur Seiten, die die Person nach der Sichtbarkeit sehen darf (dieselbe Bedingung wie die
 * Wissen-Seite; Extern nur „extern sichtbar“), gesucht in Titel und Bereich, nie im Text. Social-Posts: nur der Titel, nur mit
 * Recht „Social Media“ (lesen) und nicht für Externe (die sehen Posts nur über ihren Auftrag in Social Media).
 */
export async function inhalteSuchen(z: Zugriff, q: string): Promise<InhaltsTreffer[]> {
  if (q.length === 0) return [];
  const muster = likeMuster(q);
  const r: InhaltsTreffer[] = [];
  if (darf(z, "wissen", "lesen")) {
    const zeilen = await db()
      .select({ titel: wissenSeite.titel, pfad: wissenSeite.pfad, bereich: wissenSeite.bereich })
      .from(wissenSeite)
      .where(and(sichtbarFuer(z), or(ilike(wissenSeite.titel, muster), ilike(wissenSeite.bereich, muster))))
      .orderBy(asc(wissenSeite.titel))
      .limit(5);
    for (const s of zeilen) r.push({ art: "wissen", name: s.titel, wo: `Wissen · ${s.bereich}`, href: `/wissen?seite=${encodeURIComponent(s.pfad)}` });
  }
  if (darf(z, "social", "lesen") && !istExtern(z)) {
    const zeilen = await db()
      .select({ id: socialPost.id, nummer: socialPost.nummer, titel: socialPost.titel })
      .from(socialPost)
      .where(ilike(socialPost.titel, muster))
      .orderBy(asc(socialPost.titel))
      .limit(5);
    for (const p of zeilen) r.push({ art: "post", name: p.titel, wo: `Social-Post · ${nummerText(p.nummer)}`, href: `/social?post=${p.id}` });
  }
  return r;
}

export async function suchen(z: Zugriff, eingabe: string): Promise<SucheErgebnis> {
  const q = eingabe.trim().slice(0, 80);
  const seiten = seitenSuchen(q, sichtbareBereiche(z.lage));
  const inhalte = await inhalteSuchen(z, q);
  if (q.length === 0 || !darf(z, "heute", "lesen")) return { seiten, personen: [], inhalte };

  const muster = likeMuster(q);
  const zeilen = await db()
    .select({ id: konto.id, name: konto.name, rolle: rolle.name, bis: konto.bis })
    .from(konto)
    .leftJoin(rolle, eq(konto.rolleId, rolle.id))
    .where(and(eq(konto.status, "aktiv"), or(ilike(konto.name, muster), ilike(konto.email, muster))))
    .orderBy(asc(konto.name))
    .limit(12);
  // Konten mit abgelaufenem Zugriff (der Worker sperrt sie erst kurz danach) tauchen schon vorher nicht mehr auf
  const jetzt = Date.now();
  // Wer die Team-Seite sehen darf, kommt per Klick dorthin; alle anderen landen auf „Heute“ (nichts Fremdes öffnen)
  const ziel = darf(z, "team", "lesen") ? "/team" : "/";
  const personen: PersonenTreffer[] = zeilen
    .filter((k) => !k.bis || k.bis.getTime() >= jetzt)
    .slice(0, 6)
    .map((k) => ({ art: "person" as const, name: k.name, wo: `Person · ${k.rolle ?? "ohne Rolle"}`, href: ziel }));
  return { seiten, personen, inhalte };
}

import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { einstellung, releaseNotiz } from "@/lib/db/schema";
import { githubClient, GithubFehler } from "@/lib/integrationen/github";
import { protokolliere, SYSTEM } from "@/lib/protokoll";
import { bereichRaten, githubTextKuerzen, oeffentlichStandard, MAX_RELEASE_TEXT } from "@/lib/releases-regeln";

/**
 * GitHub → HQ: gemergte PRs und Tags von PuffyBooy/Prepped als Änderungen übernehmen (nur lesen). Läuft im Worker alle 5 Minuten
 * (ein neuer Merge steht innerhalb von 10 Minuten unter Releases) und auf Knopfdruck „Jetzt bei GitHub prüfen“.
 *
 * - Jede Änderung wird nur EINMAL übernommen (`quelle_id` ist eindeutig). Ein später geänderter Text, Bereich oder die Sichtbarkeit
 *   bleibt, wie ein Mensch es gesetzt hat. Nichts davon wird je automatisch gepostet (nur auf Knopfdruck mit Bestätigung).
 * - Ohne GITHUB_TOKEN tut der Lauf nichts. Ein Fehler wird gemerkt (für den Hinweis auf der Seite), nicht geworfen.
 */

export const STAND_SCHLUESSEL = "releases_stand";
export type ReleaseStand = { geprueftAm: string | null; fehler: string | null };

export async function standLesen(): Promise<ReleaseStand> {
  const [r] = await db().select({ w: einstellung.wertJson }).from(einstellung).where(eq(einstellung.schluessel, STAND_SCHLUESSEL));
  const w = (r?.w ?? {}) as Partial<ReleaseStand>;
  return { geprueftAm: typeof w.geprueftAm === "string" ? w.geprueftAm : null, fehler: typeof w.fehler === "string" ? w.fehler : null };
}

async function standSetzen(stand: ReleaseStand): Promise<void> {
  await db().insert(einstellung).values({ schluessel: STAND_SCHLUESSEL, wertJson: stand }).onConflictDoUpdate({ target: einstellung.schluessel, set: { wertJson: stand, geaendertAm: new Date() } });
}

export type AbgleichErgebnis = { verbunden: boolean; geprueft: number; neu: number; fehler: string | null };

export async function releasesAbgleichen(jetzt: Date = new Date()): Promise<AbgleichErgebnis> {
  const client = githubClient();
  if (!client.eingerichtet()) return { verbunden: false, geprueft: 0, neu: 0, fehler: null };
  let neu = 0;
  let geprueft = 0;
  try {
    const prs = await client.gemergtePrs();
    // Tags sind eine Zugabe: scheitern sie, bleiben die PRs erhalten
    const tags = await client.tags().catch(() => []);
    const zeilen: (typeof releaseNotiz.$inferInsert)[] = [
      ...prs.map((p) => {
        const bereich = bereichRaten(p.titel, p.labels);
        return {
          quelleId: `pr:${p.nummer}`, art: "pr", nummer: p.nummer, titel: p.titel, githubText: githubTextKuerzen(p.text), url: p.url, gemergtAm: p.gemergtAm,
          bereich, textMd: p.titel.slice(0, MAX_RELEASE_TEXT), oeffentlich: oeffentlichStandard(bereich),
        };
      }),
      ...tags.map((t) => ({
        quelleId: `tag:${t.name}`, art: "tag", nummer: null, titel: t.name, githubText: "", url: t.url, gemergtAm: t.datum,
        bereich: "technik", textMd: `Version ${t.name}`.slice(0, MAX_RELEASE_TEXT), oeffentlich: false,
      })),
    ];
    geprueft = zeilen.length;
    if (zeilen.length > 0) {
      const eingefuegt = await db().insert(releaseNotiz).values(zeilen).onConflictDoNothing({ target: releaseNotiz.quelleId }).returning({ id: releaseNotiz.id });
      neu = eingefuegt.length;
    }
    await standSetzen({ geprueftAm: jetzt.toISOString(), fehler: null });
    if (neu > 0) await protokolliere(SYSTEM, "Neue Änderungen aus GitHub übernommen", `${neu} Änderung(en)`, "release");
    return { verbunden: true, geprueft, neu, fehler: null };
  } catch (f) {
    if (!(f instanceof GithubFehler)) throw f;
    await standSetzen({ geprueftAm: jetzt.toISOString(), fehler: f.message });
    return { verbunden: true, geprueft, neu, fehler: f.message };
  }
}

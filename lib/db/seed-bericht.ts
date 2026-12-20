import { count } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { berichtFenster, berichtMarkdown, berichtTitel, type BerichtDaten } from "../bericht-regeln";
import { wienerTag } from "../datum";
import { tageDazu } from "../aufgaben-regeln";
import { wienerZeit } from "../kalender-regeln";
import { oeffentlichStandard, type RelBereich } from "../releases-regeln";
import { releaseNotiz, wochenbericht } from "./schema";

/**
 * Beispieldaten für Releases und Wochenbericht nach entwurf/BRIEF.md. Alles ERFUNDEN und als Beispiel markiert (`beispiel = true`,
 * `quelle_id` beginnt mit „beispiel:“): kein echter PR, keine echten Zahlen. Es gibt bewusst keine Änderung, die „in #releases
 * gepostet“ ist, und keinen gesendeten Bericht. Läuft nur, wenn es noch keine Änderung und keinen Bericht gibt.
 */
export async function berichtSeed(db: PostgresJsDatabase<Record<string, unknown>>, heute: string = wienerTag()): Promise<{ angelegt: number }> {
  const [r] = await db.select({ n: count() }).from(releaseNotiz);
  const [b] = await db.select({ n: count() }).from(wochenbericht);
  if ((r?.n ?? 0) > 0 || (b?.n ?? 0) > 0) return { angelegt: 0 };
  let n = 0;

  const eintraege: [string, string, RelBereich, number, string][] = [
    ["Startseite am iPad hochkant: Bild steht wieder neben dem Text", "Auf dem iPad im Hochformat sitzt das Bild auf der Startseite wieder neben dem Text.", "schueler", 1, "10:05"],
    ["Updates räumen alten Speicher-Ballast automatisch auf", "Alte Docker-Bauteile werden bei jedem Update gelöscht, der Server läuft nicht mehr voll.", "technik", 1, "09:40"],
    ["Neues Video auf der Startseite: Prepped in 28 Sekunden", "Ein kurzes Video zeigt auf der Startseite, wie Prepped funktioniert.", "schueler", 2, "16:30"],
    ["Lehrkräfte sehen den Lernstand ihrer Klasse als Summe", "Lehrkräfte sehen, wie viele Lernseiten ihre Klasse gebaut hat (nur Zahlen, keine Namen).", "lehrkraefte", 4, "11:15"],
  ];
  for (const [i, [titel, text, bereich, tage, uhr]] of eintraege.entries()) {
    await db.insert(releaseNotiz).values({
      quelleId: `beispiel:${i + 1}`, art: "pr", nummer: null, titel, githubText: "Beispieltext aus einem erfundenen Pull Request.", url: null,
      gemergtAm: wienerZeit(tageDazu(heute, -tage), uhr), bereich, textMd: text, textBearbeitet: true, oeffentlich: oeffentlichStandard(bereich), beispiel: true,
    });
    n++;
  }

  // Ein Entwurf für die letzte volle Woche (Montag bis Sonntag), nur erfundene Summen
  const montag = tageDazu(heute, -((new Date(`${heute}T12:00:00Z`).getUTCDay() + 6) % 7));
  const fenster = berichtFenster(tageDazu(montag, 0), "mo-0730");
  const daten: BerichtDaten = {
    version: 1, von: fenster.von, bis: fenster.bis,
    zahlen: { stand: new Date().toISOString(), beispiel: true, veraltet: false, neueKonten: 165, kontenGesamt: 2903, aktivWoche: 340, northStar: 120, northStarVorwoche: 105, lernseiten: 420, kiKosten: 38.2, kiJeAktiv: 0.11, fehlerrate: 0.012, offeneSchulAnfragen: 3 },
    zahlenHinweis: null,
    aufgaben: { erledigt: 9, neu: 12, offen: 23, ueberfaellig: 2, imReview: 3, erledigtListe: [{ nummer: 112, titel: "Login-Fehler am Handy beheben" }, { nummer: 117, titel: "Antwort an aws vorbereiten" }] },
    social: { veroeffentlicht: [{ titel: "Karussell „5 Lernmythen“", kanaele: ["Instagram", "LinkedIn"] }], kennzahlen: { reichweite: 12400, saves: 310, shares: 95, klicks: 220, registrierungen: 18 }, geplantNaechste7: 2, wartetAufFreigabe: 1, entwuerfe: 3 },
    postfach: { offen: 6, wartet: 2, ohneZustaendige: 1, neu: 14, erledigt: 11 },
    fristen: { ueberfaellig: 0, naechste: [{ titel: "Antwort auf Rückfragen (PRE-117)", datum: tageDazu(heute, 2), zustaendig: "Alex Hoebe" }] },
    releases: { gesamt: 2, fuerNutzer: 1, liste: [{ text: eintraege[0]?.[1] ?? "", bereich: "Schüler" }, { text: eintraege[1]?.[1] ?? "", bereich: "Technik" }] },
  };
  const titel = berichtTitel(fenster);
  await db.insert(wochenbericht).values({ kw: fenster.kw, jahr: fenster.jahr, von: fenster.von, bis: fenster.bis, titel, zahlenJson: JSON.stringify(daten), inhaltMd: berichtMarkdown(titel, daten, [], ""), beispiel: true });
  n++;
  return { angelegt: n };
}

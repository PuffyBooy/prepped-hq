import { and, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { db, schliesseDb } from "@/lib/db";
import { benachrichtigung, dsgvoFrist, kennzahlSpeicher, meldungBearbeitung, notfallEinsicht, postfachGespraech, preppedAlarm, protokoll, schuleAnfrageEntscheidung, schuleKontakt, wunsch } from "@/lib/db/schema";
import { bereicheAbgleichenAlle, preppedAbgleichenAlle } from "@/lib/installationen-abgleich";
import { mitInstallation } from "@/lib/integrationen/installationen";
import { preppedHttpSetzen, type PreppedHttp } from "@/lib/integrationen/prepped";
import { meldungenSeite } from "@/lib/meldungen/lesen";
import { entscheiden } from "@/lib/meldungen/schreiben";
import { kontoAktion } from "@/lib/nutzer/aktionen";
import { einsichtBeenden, einsichtStarten } from "@/lib/nutzer/notfall";
import { kennzahlenSchema, PFADE, PFADE_V2 } from "@/lib/prepped-vertrag";
import { roadmapSeite } from "@/lib/roadmap/lesen";
import { schulenSeite } from "@/lib/schulen/lesen";
import { anfrageUebernehmen } from "@/lib/schulen/schreiben";
import { mitSpeicher, speicherLesen, speicherSchreiben } from "@/lib/zahlen/speicher";
import { datenbankDa, datenbankZuruecksetzen, teamAnlegen, zugriffVon } from "@/test/db-hilfe";
import { KENNZAHLEN, MELDUNGEN, neuesPreppedMock, SCHLUESSEL, SCHUL_ANFRAGEN, WUENSCHE } from "@/test/prepped-mock";

/**
 * Etappe 15 mit echter Datenbank: zwei Installationen (prepped.at und Sacré Coeur) mit GLEICHEN IDs in beiden Prepped-Systemen.
 * Nichts darf sich mischen: Zwischenspeicher, Meldungen, Schul-Anfragen, Wünsche, Datenschutz-Fristen, Alarme, Notfall-Einsicht, Protokoll.
 */
const SC_SCHLUESSEL = "hq_sc_schluessel_nur_fuer_tests";
const URL_SC = "http://127.0.0.1:3010";
const SC = "sacre-coeur";

// Gleiche IDs wie bei prepped.at, aber andere Inhalte: Kollisionen müssten sofort auffallen
const SC_MELDUNGEN = { meldungen: [{ ...MELDUNGEN.meldungen[1]!, nummer: "SC-7", grund: "Spam im Ball-Kanal" }] };
const SC_ANFRAGEN = { anfragen: [{ ...SCHUL_ANFRAGEN.anfragen[0]!, schule: "Sacré Coeur Pressbaum", ort: "Pressbaum" }] };
const SC_WUENSCHE = { wuensche: [{ ...WUENSCHE.wuensche[0]!, text: "Ball-Tickets in der App.", stimmen: 7 }] };
const SC_KENNZAHLEN = { ...KENNZAHLEN, konten: { ...KENNZAHLEN.konten, gesamt: 640 } };

describe.skipIf(!datenbankDa)("Mehrere Installationen (mit Datenbank)", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;
  let alt: NodeJS.ProcessEnv;
  afterAll(schliesseDb);
  beforeEach(async () => {
    alt = { ...process.env };
    process.env.PREPPED_HQ_SCHLUESSEL = SCHLUESSEL;
    process.env.SC_HQ_SCHLUESSEL = SC_SCHLUESSEL;
    delete process.env.SC_INTERN_URL;
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
  });
  afterEach(() => { preppedHttpSetzen(); process.env = alt; });

  function zweiMocks() {
    const p = neuesPreppedMock();
    const sc = neuesPreppedMock({
      schluessel: SC_SCHLUESSEL,
      antworten: { [PFADE.kennzahlen]: SC_KENNZAHLEN, [PFADE_V2.meldungen]: SC_MELDUNGEN, [PFADE_V2.schulAnfragen]: SC_ANFRAGEN, [PFADE_V2.wuensche]: SC_WUENSCHE },
    });
    const handler: PreppedHttp = (url, init) => (url.startsWith(URL_SC) ? sc : p).handler(url, init);
    preppedHttpSetzen(handler);
    return { p, sc };
  }

  describe("Zwischenspeicher", () => {
    it("prepped bleibt unverändert, Sacré Coeur bekommt das Präfix sc:, die Stände mischen sich nie", async () => {
      const { p, sc } = zweiMocks();
      const { kennzahlenLesen } = await import("@/lib/integrationen/prepped");
      const a = await mitSpeicher("kennzahlen:30", kennzahlenSchema, () => kennzahlenLesen(30));
      const b = await mitInstallation(SC, () => mitSpeicher("kennzahlen:30", kennzahlenSchema, () => kennzahlenLesen(30)));
      expect(a).toMatchObject({ zustand: "ok", aus: "live" });
      expect(b).toMatchObject({ zustand: "ok", aus: "live" });
      expect(a.zustand === "ok" && a.daten.konten.gesamt).toBe(KENNZAHLEN.konten.gesamt);
      expect(b.zustand === "ok" && b.daten.konten.gesamt).toBe(640);
      expect((await db().select().from(kennzahlSpeicher)).map((r) => r.schluessel).sort()).toEqual(["kennzahlen:30", "sc:kennzahlen:30"]);
      // zweiter Aufruf kommt je aus dem eigenen Speicher (kein neuer Netzaufruf)
      const vorher = [p.aufrufe.length, sc.aufrufe.length];
      const a2 = await mitSpeicher("kennzahlen:30", kennzahlenSchema, () => kennzahlenLesen(30));
      const b2 = await mitInstallation(SC, () => mitSpeicher("kennzahlen:30", kennzahlenSchema, () => kennzahlenLesen(30)));
      expect([a2, b2]).toMatchObject([{ aus: "speicher" }, { aus: "speicher" }]);
      expect([p.aufrufe.length, sc.aufrufe.length]).toEqual(vorher);
      expect((await speicherLesen("kennzahlen:30", kennzahlenSchema))?.daten.konten.gesamt).toBe(KENNZAHLEN.konten.gesamt);
      expect((await mitInstallation(SC, () => speicherLesen("kennzahlen:30", kennzahlenSchema)))?.daten.konten.gesamt).toBe(640);
    });

    it("Sentry und PostHog sind keine Installation und teilen sich einen Stand", async () => {
      await speicherSchreiben("sentry", [], new Date());
      await mitInstallation(SC, () => speicherSchreiben("sentry", [], new Date()));
      await mitInstallation(SC, () => speicherSchreiben("posthog:30", {}, new Date()));
      expect((await db().select().from(kennzahlSpeicher)).map((r) => r.schluessel).sort()).toEqual(["posthog:30", "sentry"]);
    });

    it("fällt Sacré Coeur aus, zeigt es den eigenen letzten Stand und nie den von prepped.at", async () => {
      zweiMocks();
      const { kennzahlenLesen } = await import("@/lib/integrationen/prepped");
      await mitSpeicher("kennzahlen:30", kennzahlenSchema, () => kennzahlenLesen(30));
      process.env.SC_HQ_SCHLUESSEL = "falsch";
      const r = await mitInstallation(SC, () => mitSpeicher("kennzahlen:30", kennzahlenSchema, () => kennzahlenLesen(30)));
      expect(r.zustand).toBe("fehler");
    });
  });

  describe("Abgleich-Schleife im Worker", () => {
    it("holt für jede eingerichtete Installation mit ihrem eigenen Schlüssel; ohne Schlüssel läuft sie nicht", async () => {
      const { p, sc } = zweiMocks();
      const r = await preppedAbgleichenAlle();
      expect(r.aktualisiert).toBe(6);
      expect(p.aufrufe.length).toBeGreaterThan(0);
      expect(sc.aufrufe.length).toBeGreaterThan(0);
      for (const a of p.aufrufe) expect(a.kopf.authorization).toBe(`Bearer ${SCHLUESSEL}`);
      for (const a of sc.aufrufe) expect(a.kopf.authorization).toBe(`Bearer ${SC_SCHLUESSEL}`);
      expect((await db().select().from(kennzahlSpeicher)).map((x) => x.schluessel).sort()).toEqual(
        ["kennzahlen:30", "ki-kosten", "server", "sc:kennzahlen:30", "sc:ki-kosten", "sc:server"].sort(),
      );
      // Datenschutz-Fristen je Installation getrennt (gleiche Anfrage-IDs)
      const fristen = await db().select().from(dsgvoFrist);
      expect(fristen.filter((f) => f.installation === "prepped")).toHaveLength(3);
      expect(fristen.filter((f) => f.installation === SC)).toHaveLength(3);

      preppedHttpSetzen(); await datenbankZuruecksetzen(); team = await teamAnlegen();
      const { sc: sc2 } = zweiMocks();
      delete process.env.SC_HQ_SCHLUESSEL;
      await preppedAbgleichenAlle();
      expect(sc2.aufrufe).toHaveLength(0);
      expect((await db().select().from(kennzahlSpeicher)).every((x) => !x.schluessel.startsWith("sc:"))).toBe(true);
    });

    it("Meldungen, Schul-Anfragen und Wünsche mit gleichen IDs landen je in der eigenen Installation", async () => {
      zweiMocks();
      const r = await bereicheAbgleichenAlle();
      expect(r.fehler).toBe(0);
      const b = await db().select().from(meldungBearbeitung).where(eq(meldungBearbeitung.preppedMeldungRef, "m-2"));
      expect(b.map((x) => x.installation).sort()).toEqual(["prepped", SC]);
      const g = await db().select({ e: postfachGespraech.externId }).from(postfachGespraech).where(eq(postfachGespraech.quelle, "prepped_schule"));
      expect(g.map((x) => x.e).sort()).toEqual(["sa-1", "sa-2", "sc:sa-1"]);
      const w = await db().select().from(wunsch).where(eq(wunsch.externId, "w-1"));
      expect(w.map((x) => [x.installation, x.stimmen]).sort()).toEqual([["prepped", 42], [SC, 7]]);
      // zweiter Lauf: nichts doppelt
      await bereicheAbgleichenAlle();
      expect(await db().select().from(wunsch).where(eq(wunsch.externId, "w-1"))).toHaveLength(2);
      expect(await db().select().from(meldungBearbeitung).where(eq(meldungBearbeitung.preppedMeldungRef, "m-2"))).toHaveLength(2);
    });

    it("Alarme: je Installation einmal gemeldet, der Text nennt Sacré Coeur", async () => {
      zweiMocks();
      const jetzt = new Date("2026-12-20T10:00:00Z");
      await bereicheAbgleichenAlle(jetzt);
      const alarme = await db().select().from(preppedAlarm);
      // m-2 (21 Stunden alt) gibt es in beiden Installationen mit derselben ID: zwei Alarme, je einer
      expect(alarme.map((a) => a.installation).sort()).toEqual(["prepped", SC]);
      expect(alarme.map((a) => a.schluessel)).toHaveLength(2);
      const texte = (await db().select().from(benachrichtigung)).map((b) => b.text);
      expect(texte.some((t) => t.startsWith("Sacré Coeur: "))).toBe(true);
      expect(texte.some((t) => !t.startsWith("Sacré Coeur: ") && /M-1043/.test(t))).toBe(true);
      // zweiter Lauf: nichts doppelt
      const vorher = (await db().select().from(benachrichtigung)).length;
      await bereicheAbgleichenAlle(jetzt);
      expect((await db().select().from(benachrichtigung)).length).toBe(vorher);
    });
  });

  describe("Seiten und Aktionen gehen an die gewählte Installation", () => {
    it("Meldungen: SC zeigt nur die SC-Meldungen; Entscheidung geht an SC mit SC-Schlüssel und das Protokoll nennt die Installation", async () => {
      const { p, sc } = zweiMocks();
      const alex = await zugriffVon(team.alex);
      const sp = await meldungenSeite(alex, { jetzt: new Date("2026-12-20T10:00:00Z") });
      expect(sp.zeilen.map((z) => z.nummer)).toContain("M-1042");
      const ss = await mitInstallation(SC, () => meldungenSeite(alex, { jetzt: new Date("2026-12-20T10:00:00Z") }));
      expect(ss.zeilen.map((z) => z.nummer)).toEqual(["SC-7"]);

      const vorherP = p.aufrufe.length;
      await mitInstallation(SC, () => entscheiden(alex, { meldungId: "m-2", entscheidung: "freigeben", bestaetigt: true }));
      const post = sc.aufrufe.filter((a) => a.methode === "POST");
      expect(post).toHaveLength(1);
      expect(post[0]!.kopf.authorization).toBe(`Bearer ${SC_SCHLUESSEL}`);
      expect(p.aufrufe.slice(vorherP).filter((a) => a.methode === "POST")).toHaveLength(0);
      // nur die SC-Zeile ist entschieden, die von prepped.at nicht
      const zeilen = await db().select().from(meldungBearbeitung).where(eq(meldungBearbeitung.preppedMeldungRef, "m-2"));
      expect(zeilen.find((z) => z.installation === SC)?.entscheidung).toBe("freigeben");
      expect(zeilen.find((z) => z.installation === "prepped")?.entscheidung ?? null).toBeNull();
      const log = (await db().select().from(protokoll).where(eq(protokoll.art, "meldung"))).map((x) => x.ziel);
      expect(log.some((z) => z.endsWith("Installation: Sacré Coeur"))).toBe(true);
    });

    it("Konto sperren und Notfall-Einsicht: nur in der gewählten Installation, Einsicht wird dort beendet, wo sie geöffnet wurde", async () => {
      const { p, sc } = zweiMocks();
      const alex = await zugriffVon(team.alex);
      await mitInstallation(SC, () => kontoAktion(alex, { aktion: "sperren", kontoId: "k-2481", bestaetigt: true, grund: "Verdacht auf Missbrauch" }));
      expect(sc.aufrufe.filter((a) => a.methode === "POST")).toHaveLength(1);
      expect(p.aufrufe.filter((a) => a.methode === "POST")).toHaveLength(0);
      const { id } = await mitInstallation(SC, () => einsichtStarten(alex, { kontoId: "k-2481", grund: "Akute Gefährdung gemeldet", dauerMin: 30, bestaetigt: true }));
      expect((await db().select().from(notfallEinsicht).where(eq(notfallEinsicht.id, id)))[0]!.installation).toBe(SC);
      // Beenden aus der Ansicht von prepped.at heraus: geht trotzdem an SC (mit SC-Schlüssel)
      const postsVorher = sc.aufrufe.filter((a) => a.methode === "POST").length;
      await einsichtBeenden(alex, { id });
      expect(sc.aufrufe.filter((a) => a.methode === "POST").length).toBe(postsVorher + 1);
      expect(p.aufrufe.filter((a) => a.methode === "POST")).toHaveLength(0);
      const log = (await db().select().from(protokoll).where(eq(protokoll.art, "prepped"))).map((x) => x.ziel);
      expect(log.length).toBeGreaterThanOrEqual(3);
      expect(log.every((z) => z.endsWith("Installation: Sacré Coeur"))).toBe(true);
    });

    it("Schulen: Anfragen und CRM je Installation; gleiche Anfrage-ID in beiden wird getrennt übernommen", async () => {
      zweiMocks();
      const alex = await zugriffVon(team.alex);
      await bereicheAbgleichenAlle();
      const p = await anfrageUebernehmen(alex, { anfrageId: "sa-1" });
      const s = await mitInstallation(SC, () => anfrageUebernehmen(alex, { anfrageId: "sa-1" }));
      expect(p.id).not.toBe(s.id);
      const crm = await db().select().from(schuleKontakt).where(eq(schuleKontakt.schulAnfrageId, "sa-1"));
      expect(crm.map((c) => [c.installation, c.name]).sort()).toEqual([["prepped", "BORG Beispielstadt"], [SC, "Sacré Coeur Pressbaum"]]);
      expect((await db().select().from(schuleAnfrageEntscheidung).where(eq(schuleAnfrageEntscheidung.anfrageRef, "sa-1")))).toHaveLength(2);
      // das Gespräch im Postfach hängt je an der richtigen Schule
      const gespraeche = await db().select().from(postfachGespraech).where(eq(postfachGespraech.quelle, "prepped_schule"));
      const nach = new Map(gespraeche.map((g) => [g.externId, g.id]));
      expect(crm.find((c) => c.installation === "prepped")!.postfachGespraechId).toBe(nach.get("sa-1"));
      expect(crm.find((c) => c.installation === SC)!.postfachGespraechId).toBe(nach.get("sc:sa-1"));
      // Seiten zeigen nur die eigenen Schulen
      expect((await schulenSeite(alex)).schulen.map((x) => x.name)).toEqual(["BORG Beispielstadt"]);
      expect((await mitInstallation(SC, () => schulenSeite(alex))).schulen.map((x) => x.name)).toEqual(["Sacré Coeur Pressbaum"]);
      // eine Schule der anderen Installation lässt sich nicht verändern
      expect(await db().select({ n: schuleKontakt.name }).from(schuleKontakt).where(and(eq(schuleKontakt.installation, SC), eq(schuleKontakt.name, "BORG Beispielstadt")))).toHaveLength(0);
    });

    it("Roadmap: Wünsche je Installation", async () => {
      zweiMocks();
      await bereicheAbgleichenAlle();
      const alex = await zugriffVon(team.alex);
      expect((await roadmapSeite(alex)).wuensche.map((w) => w.text)).toContain("Ich möchte Lernkarten exportieren können.");
      const sc = await mitInstallation(SC, () => roadmapSeite(alex));
      expect(sc.wuensche.map((w) => w.text)).toEqual(["Ball-Tickets in der App."]);
    });
  });
});

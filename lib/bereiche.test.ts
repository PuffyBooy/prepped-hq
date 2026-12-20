import { and, eq, like } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { anlegen as aufgabeAnlegen, statusSetzen as aufgabeStatus } from "@/lib/aufgaben/schreiben";
import { wienerTag } from "@/lib/datum";
import { db, schliesseDb } from "@/lib/db";
import { benachrichtigung, frist, kennzahlSpeicher, meldungBearbeitung, postfachGespraech, protokoll, schuleAnfrageEntscheidung, schuleKontakt, wunsch } from "@/lib/db/schema";
import { bereicheSeed } from "@/lib/db/seed-bereiche";
import { fristenErinnern } from "@/lib/fristen/erinnern";
import { meineFristenHeute } from "@/lib/fristen/heute";
import { preppedAktionV2, preppedHttpSetzen } from "@/lib/integrationen/prepped";
import { meldungenAbgleichen } from "@/lib/meldungen/abgleich";
import { meldungenSeite } from "@/lib/meldungen/lesen";
import { entscheiden, inhaltAnsehen, naechsteUebernehmen, notfallMelden, uebernehmen, zustaendigSetzen } from "@/lib/meldungen/schreiben";
import { bereicheAbgleichen } from "@/lib/bereiche-abgleich";
import { PFADE_V2, UMFRAGE_REGELN } from "@/lib/prepped-vertrag";
import { roadmapSeite } from "@/lib/roadmap/lesen";
import { wuenscheAbgleichen } from "@/lib/roadmap/abgleich";
import { aufgabeAusWunsch, themaAnlegen, themaAufgabeVerknuepfen, wunschBenachrichtigen, wunschErfassen, wunschStatusSetzen, wunschZuThema } from "@/lib/roadmap/schreiben";
import { schulAnfragenAbgleichen } from "@/lib/schulen/abgleich";
import { schulenSeite, schuleDetail } from "@/lib/schulen/lesen";
import {
  ablehnenRueckgaengig, anfrageAblehnen, anfrageUebernehmen, anfrageZuweisen, schrittErledigen, schrittSetzen, schuleAnlegen, statusSetzen, zugangVerlaengern,
} from "@/lib/schulen/schreiben";
import { umfragenSeite } from "@/lib/umfragen/lesen";
import { umfrageAnlegen, umfrageStatusSetzen, zuWunschMachen } from "@/lib/umfragen/schreiben";
import { datenbankDa, datenbankZuruecksetzen, kontoAnlegen, teamAnlegen, zugriffVon } from "@/test/db-hilfe";
import { neuesPreppedMock, SCHLUESSEL } from "@/test/prepped-mock";
import { tageDazu } from "@/lib/aufgaben-regeln";

/**
 * Etappe 8 mit echter Datenbank und nachgebautem Prepped: Rechte je Rolle, Meldungen (Frist, Entscheidung, beide Protokolle), Schulen
 * (Anfrage → Schule → Postfach, Erinnerung, Zugang verlängern), Roadmap & Wünsche, Umfragen (Zielgruppe ab 14 unmöglich zu umgehen).
 * Alle Daten erfunden (entwurf/BRIEF.md). Gegen ein echtes Prepped ist hier nichts getestet.
 */
describe.skipIf(!datenbankDa)("Etappe 8: Meldungen, Schulen, Roadmap & Wünsche, Umfragen (mit Datenbank)", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>> & { ada: string };
  let alt: NodeJS.ProcessEnv;
  afterAll(schliesseDb);
  beforeEach(async () => {
    alt = { ...process.env };
    process.env.PREPPED_HQ_SCHLUESSEL = SCHLUESSEL;
    await datenbankZuruecksetzen();
    const t = await teamAnlegen();
    team = { ...t, ada: await kontoAnlegen("Ada Admin", "ada@prepped.at", "admin") };
  });
  afterEach(() => { preppedHttpSetzen(); process.env = alt; });

  const mock = (opt: Parameters<typeof neuesPreppedMock>[0] = {}) => { const m = neuesPreppedMock(opt); preppedHttpSetzen(m.handler); return m; };
  const eintraege = async (art: string) => (await db().select().from(protokoll).where(eq(protokoll.art, art))).map((p) => `${p.werName} | ${p.was} | ${p.ziel}`);
  const JETZT = new Date("2026-12-20T10:00:00Z");

  describe("Rechte je Rolle (am Server, nicht nur im Menü)", () => {
    it("Social Media (Mia) und Extern (Sarah): kein Zugriff auf Meldungen, Schulen, Umfragen; kein Aufruf geht an Prepped", async () => {
      const m = mock();
      for (const wer of [team.mia, team.sarah]) {
        const z = await zugriffVon(wer);
        await expect(meldungenSeite(z)).rejects.toThrow(/keine Berechtigung/);
        await expect(schulenSeite(z)).rejects.toThrow(/keine Berechtigung/);
        await expect(umfragenSeite(z)).rejects.toThrow(/keine Berechtigung/);
        await expect(uebernehmen(z, { meldungId: "m-1" })).rejects.toThrow(/keine Berechtigung/);
        await expect(entscheiden(z, { meldungId: "m-1", entscheidung: "freigeben", bestaetigt: true })).rejects.toThrow(/keine Berechtigung/);
        await expect(inhaltAnsehen(z, { meldungId: "m-1", grund: "Meldung prüfen bitte" })).rejects.toThrow(/keine Berechtigung/);
        await expect(zugangVerlaengern(z, { preppedSchuleId: "ps-1", bestaetigt: true })).rejects.toThrow(/keine Berechtigung/);
        await expect(umfrageAnlegen(z, {})).rejects.toThrow();
      }
      expect(m.aufrufe).toHaveLength(0);
    });

    it("Mia darf die Roadmap lesen, aber nichts ändern; Sarah gar nichts", async () => {
      mock();
      const mia = await zugriffVon(team.mia);
      expect((await roadmapSeite(mia)).darfSchreiben).toBe(false);
      await expect(wunschErfassen(mia, { text: "Ein neuer Wunsch hier" })).rejects.toThrow(/keine Berechtigung/);
      await expect(roadmapSeite(await zugriffVon(team.sarah))).rejects.toThrow(/keine Berechtigung/);
    });

    it("Entwicklung (Jonas): keine Meldungen, keine Schulen; Umfragen nur lesen (ohne Freitext), Roadmap voll", async () => {
      const m = mock();
      const jonas = await zugriffVon(team.jonas);
      await expect(meldungenSeite(jonas)).rejects.toThrow(/keine Berechtigung/);
      await expect(schulenSeite(jonas)).rejects.toThrow(/keine Berechtigung/);
      const u = await umfragenSeite(jonas);
      expect(u.darfSchreiben).toBe(false);
      expect(u.freitextSichtbar).toBe(false);
      expect(JSON.stringify(u)).not.toMatch(/Mehr Beispiele|Lernkarten-Funktion/);
      await expect(umfrageStatusSetzen(jonas, { umfrageId: "u-1", status: "pausiert" })).rejects.toThrow(/keine Berechtigung/);
      expect((await roadmapSeite(jonas)).darfSchreiben).toBe(true);
      expect(m.aufrufe.every((a) => a.pfad === PFADE_V2.umfragen)).toBe(true);
    });

    it("Support (Lena): Meldungen voll, Schulen nur lesen, Umfragen keine, Roadmap lesen", async () => {
      mock();
      const lena = await zugriffVon(team.lena);
      expect((await meldungenSeite(lena)).darfSchreiben).toBe(true);
      const s = await schulenSeite(lena);
      expect(s.darfSchreiben).toBe(false);
      await expect(schuleAnlegen(lena, { name: "Neue Schule" })).rejects.toThrow(/keine Berechtigung/);
      await expect(anfrageUebernehmen(lena, { anfrageId: "sa-1" })).rejects.toThrow(/keine Berechtigung/);
      await expect(zugangVerlaengern(lena, { preppedSchuleId: "ps-1", bestaetigt: true })).rejects.toThrow(/keine Berechtigung/);
      await expect(umfragenSeite(lena)).rejects.toThrow(/keine Berechtigung/);
      expect((await roadmapSeite(lena)).darfSchreiben).toBe(false);
    });

    it("Owner (Alex) und Admin (Ada) dürfen alles", async () => {
      mock();
      for (const wer of [team.alex, team.ada]) {
        const z = await zugriffVon(wer);
        expect((await meldungenSeite(z)).darfSchreiben).toBe(true);
        expect((await schulenSeite(z)).darfSchreiben).toBe(true);
        expect((await umfragenSeite(z)).freitextSichtbar).toBe(true);
        expect((await roadmapSeite(z)).darfSchreiben).toBe(true);
      }
    });

    it("die Wünsche-Seite enthält nie eine Konto-Zeile: nur Text, Rolle, Stimmen", async () => {
      mock();
      await wuenscheAbgleichen();
      const r = await roadmapSeite(await zugriffVon(team.mia));
      expect(r.wuensche.length).toBeGreaterThan(0);
      expect(Object.keys(r.wuensche[0]!).sort()).not.toContain("kontoId");
      expect(JSON.stringify(r)).not.toMatch(/k-\d|@/);
    });
  });

  describe("Ohne Verbindung zu Prepped", () => {
    it("ruhiger Hinweis, keine erfundenen Zahlen, keine Aktion", async () => {
      delete process.env.PREPPED_HQ_SCHLUESSEL;
      const m = mock();
      const alex = await zugriffVon(team.alex);
      const s = await meldungenSeite(alex);
      expect(s.quelle.zustand).toBe("nicht_verbunden");
      expect(s.zeilen).toHaveLength(0);
      expect((await schulenSeite(alex)).anfragen).toHaveLength(0);
      expect((await umfragenSeite(alex)).umfragen).toHaveLength(0);
      await expect(entscheiden(alex, { meldungId: "m-1", entscheidung: "freigeben", bestaetigt: true })).rejects.toThrow(/nicht verbunden/);
      await expect(umfrageAnlegen(alex, umfrageForm())).rejects.toThrow(/nicht verbunden/);
      await expect(zugangVerlaengern(alex, { preppedSchuleId: "ps-1", bestaetigt: true })).rejects.toThrow(/nicht verbunden/);
      expect(m.aufrufe).toHaveLength(0);
      expect(await bereicheAbgleichen()).toMatchObject({ meldungen: 0, alarme: 0, schulAnfragenNeu: 0, wuenscheNeu: 0 });
    });

    it("Beispieldaten aus dem Seed sind als solche gekennzeichnet und nicht änderbar", async () => {
      delete process.env.PREPPED_HQ_SCHLUESSEL;
      mock();
      await bereicheSeed(db() as never, JETZT);
      const alex = await zugriffVon(team.alex);
      const s = await meldungenSeite(alex);
      expect(s.quelle).toMatchObject({ zustand: "ok", beispiel: true });
      expect(s.zeilen.length).toBeGreaterThan(0);
      await expect(uebernehmen(alex, { meldungId: s.zeilen[0]!.id })).rejects.toThrow(/nicht verbunden/);
      expect((await schulenSeite(alex)).anfragenQuelle).toMatchObject({ beispiel: true });
      expect((await roadmapSeite(alex)).hatBeispiele).toBe(true);
    });
  });

  describe("Meldungen", () => {
    it("zeigt Art, Grund, Rolle, Schule, Frist, nie einen Inhalt; gesperrte zuerst", async () => {
      mock();
      const s = await meldungenSeite(await zugriffVon(team.lena), { jetzt: JETZT });
      expect(s.zeilen.map((m) => m.nummer)).toEqual(["M-1042", "M-1043", "M-1040"]);
      expect(s.zeilen[0]).toMatchObject({ vorpruefungGesperrt: true, fristStufe: "ok", seit: "5 Std" });
      expect(s.zeilen[1]).toMatchObject({ fristStufe: "bald" });
      expect(s.zeilen[2]).toMatchObject({ fristStufe: "erledigt" });
      expect(s.satz).toMatch(/2 offene Meldungen/);
      expect(JSON.stringify(s)).not.toMatch(/"(inhalt|text|kommentar|bild)":/i);
    });

    it("Übernehmen: eine Person; zweite wird abgewiesen; „Nächste Meldung übernehmen“ nimmt die dringendste freie", async () => {
      mock();
      const alex = await zugriffVon(team.alex);
      const lena = await zugriffVon(team.lena);
      await meldungenSeite(alex);
      await uebernehmen(alex, { meldungId: "m-2" });
      await expect(uebernehmen(lena, { meldungId: "m-2" })).rejects.toThrow(/Alex Hoebe hat diese Meldung schon übernommen/);
      const n = await naechsteUebernehmen(lena);
      expect(n?.nummer).toBe("M-1042");
      expect(await naechsteUebernehmen(lena)).toBeNull();
      expect(await eintraege("meldung")).toEqual(expect.arrayContaining(["Alex Hoebe | Meldung übernommen | M-1043", "Lena Kraus | Meldung übernommen | M-1042"]));
      await expect(zustaendigSetzen(alex, { meldungId: "m-1", zustId: team.mia })).rejects.toThrow(/darf Meldungen nicht bearbeiten/);
    });

    it("Entscheidung geht an Prepped (mit Akteur, Rolle, Grund, Antwort) und steht im HQ-Protokoll", async () => {
      const m = mock();
      const lena = await zugriffVon(team.lena);
      await meldungenSeite(lena);
      const r = await entscheiden(lena, { meldungId: "m-2", entscheidung: "ausblenden", grund: "Beleidigung gegen Mitschülerin", antwort: "Danke für deine Meldung.", bestaetigt: true }, JETZT);
      expect(r.hinweis).toMatch(/M-1043: Ausgeblendet/);
      const aufruf = m.aufrufe.find((a) => a.pfad === PFADE_V2.aktion("meldung-entscheiden"))!;
      expect(aufruf.body).toEqual({ meldungId: "m-2", entscheidung: "ausblenden", grund: "Beleidigung gegen Mitschülerin", antwort: "Danke für deine Meldung." });
      expect(aufruf.kopf["x-hq-akteur"]).toBe(team.lena);
      expect(decodeURIComponent(aufruf.kopf["x-hq-rolle"]!)).toBe("Support");
      expect(aufruf.kopf["x-hq-anfrage"]).toMatch(/^[0-9a-f-]{36}$/);
      const [b] = await db().select().from(meldungBearbeitung).where(eq(meldungBearbeitung.preppedMeldungRef, "m-2"));
      expect(b).toMatchObject({ entscheidung: "ausblenden", grund: "Beleidigung gegen Mitschülerin", entschiedenVon: team.lena });
      expect(await eintraege("meldung")).toContain("Lena Kraus | Meldung entschieden: Ausgeblendet | M-1043 (kommentar): Beleidigung gegen Mitschülerin");
    });

    it("ohne Grund keine Entscheidung (außer Freigeben); ohne Bestätigung nichts; Prepped wird dann gar nicht gefragt", async () => {
      const m = mock();
      const alex = await zugriffVon(team.alex);
      await expect(entscheiden(alex, { meldungId: "m-2", entscheidung: "loeschen", bestaetigt: true })).rejects.toThrow(/Grund/);
      await expect(entscheiden(alex, { meldungId: "m-2", entscheidung: "loeschen", grund: "kurz", bestaetigt: true })).rejects.toThrow(/Grund/);
      await expect(entscheiden(alex, { meldungId: "m-2", entscheidung: "freigeben" })).rejects.toThrow(/bestätige/);
      expect(m.aufrufe.filter((a) => a.methode === "POST")).toHaveLength(0);
      await entscheiden(alex, { meldungId: "m-2", entscheidung: "freigeben", bestaetigt: true });
      expect(m.aufrufe.filter((a) => a.methode === "POST")).toHaveLength(1);
    });

    it("eine schon entschiedene Meldung lässt sich nicht noch einmal entscheiden", async () => {
      mock();
      const alex = await zugriffVon(team.alex);
      await expect(entscheiden(alex, { meldungId: "m-3", entscheidung: "freigeben", bestaetigt: true })).rejects.toThrow(/schon entschieden/);
    });

    it("lehnt Prepped ab, bleibt die Meldung offen und das Protokoll hält den Fehlschlag fest", async () => {
      mock({ aktionFehler: "meldung-entscheiden" });
      const alex = await zugriffVon(team.alex);
      await expect(entscheiden(alex, { meldungId: "m-2", entscheidung: "verwarnen", grund: "Wiederholte Beleidigung", bestaetigt: true })).rejects.toThrow(/Prepped hat die Entscheidung nicht ausgeführt/);
      const [b] = await db().select().from(meldungBearbeitung).where(eq(meldungBearbeitung.preppedMeldungRef, "m-2"));
      expect(b?.entscheidung ?? null).toBeNull();
      expect(await eintraege("meldung")).toContain("Alex Hoebe | Entscheidung „Konto verwarnt“ fehlgeschlagen | M-1043 (kommentar)");
    });

    it("„Inhalt ansehen“ holt keinen Inhalt, nur den Verweis in den Prepped-Admin, mit Grund im Protokoll", async () => {
      const m = mock();
      const alex = await zugriffVon(team.alex);
      await meldungenSeite(alex);
      const vorher = m.aufrufe.length;
      await expect(inhaltAnsehen(alex, { meldungId: "m-1", grund: "zu kurz" })).rejects.toThrow(/Grund/);
      const r = await inhaltAnsehen(alex, { meldungId: "m-1", grund: "Upload von der Vorprüfung gesperrt, prüfen" });
      expect(r.adminPfad).toBe("/admin/meldungen/m-1");
      expect(m.aufrufe.length).toBe(vorher);
      expect((await eintraege("meldung")).join("\n")).toMatch(/Inhalt einer Meldung zur Ansicht freigegeben.*M-1042: Upload von der Vorprüfung gesperrt, prüfen/);
    });

    it("Notfall: benachrichtigt die Owner, leitet nichts weiter", async () => {
      mock();
      const lena = await zugriffVon(team.lena);
      await meldungenSeite(lena);
      expect((await notfallMelden(lena, { meldungId: "m-1" })).empfaenger).toBe(1);
      const n = await db().select().from(benachrichtigung).where(eq(benachrichtigung.kontoId, team.alex));
      expect(n.some((x) => x.text.includes("Notfall in Meldung M-1042"))).toBe(true);
      expect(await db().select().from(benachrichtigung).where(eq(benachrichtigung.kontoId, team.lena))).toHaveLength(0);
    });

    it("24-Stunden-Alarm: je Meldung genau einmal, nur an Personen mit Recht „Meldungen“ voll; Entschiedene lösen keinen aus", async () => {
      mock();
      const r1 = await meldungenAbgleichen(JETZT);
      expect(r1).toEqual({ meldungen: 3, alarme: 1 });
      const alarme = await db().select().from(benachrichtigung).where(eq(benachrichtigung.art, "alarm"));
      expect(alarme.map((a) => a.kontoId).sort()).toEqual([team.alex, team.ada, team.lena].sort());
      expect(alarme[0]!.text).toMatch(/Meldung M-1043: Die 24-Stunden-Frist läuft in weniger als 4 Stunden ab/);
      expect(alarme.every((a) => a.link === "/meldungen")).toBe(true);
      expect((await meldungenAbgleichen(JETZT)).alarme).toBe(0);
      // 5 Stunden später: M-1043 ist überfällig (zweiter Alarm), M-1042 ist „bald“ (erster Alarm), M-1040 bleibt still
      const r2 = await meldungenAbgleichen(new Date(JETZT.getTime() + 5 * 3_600_000));
      expect(r2.alarme).toBe(1);
      expect((await meldungenAbgleichen(new Date(JETZT.getTime() + 5 * 3_600_000))).alarme).toBe(0);
    });

    it("schon im HQ entschiedene Meldungen lösen keinen Alarm mehr aus", async () => {
      mock();
      const alex = await zugriffVon(team.alex);
      await entscheiden(alex, { meldungId: "m-2", entscheidung: "freigeben", bestaetigt: true }, JETZT);
      // Prepped führt sie in diesem Mock noch als offen, das HQ weiß es besser
      expect((await meldungenAbgleichen(JETZT)).alarme).toBe(0);
    });
  });

  describe("Schulen", () => {
    it("Anfrage aus Prepped → Schule im CRM (Angefragt, Schritt „Erstkontakt beantworten“ bis übermorgen) → Anfrage verschwindet aus der Liste", async () => {
      mock();
      const alex = await zugriffVon(team.alex);
      const vorher = await schulenSeite(alex, JETZT);
      expect(vorher.anfragen.map((a) => a.id)).toEqual(["sa-1", "sa-2"]);
      expect(vorher.anfragenQuelle.zustand).toBe("ok");
      const { id } = await anfrageUebernehmen(alex, { anfrageId: "sa-1" });
      const [s] = await db().select().from(schuleKontakt).where(eq(schuleKontakt.id, id));
      const heute = wienerTag();
      expect(s).toMatchObject({ name: "BORG Beispielstadt", status: "angefragt", naechsterSchritt: "Erstkontakt beantworten", faellig: tageDazu(heute, 2), zustId: team.alex, schulAnfrageId: "sa-1", schulform: "BORG", bundesland: "Steiermark" });
      const [f] = await db().select().from(frist).where(eq(frist.id, s!.fristId!));
      expect(f).toMatchObject({ datum: tageDazu(heute, 2), zustId: team.alex, erledigt: false });
      expect(f!.erinnernTage).toEqual([1, 0]);
      const nachher = await schulenSeite(alex, JETZT);
      expect(nachher.anfragen.map((a) => a.id)).toEqual(["sa-2"]);
      expect(nachher.schulen.map((x) => x.name)).toEqual(["BORG Beispielstadt"]);
      await expect(anfrageUebernehmen(alex, { anfrageId: "sa-1" })).rejects.toThrow(/schon übernommen/);
      expect(await eintraege("schule")).toContain("Alex Hoebe | Schule aus Prepped-Anfrage angelegt | BORG Beispielstadt");
    });

    it("Anfrage ablehnen braucht einen Grund, lässt sich zurücknehmen und verändert Prepped nicht", async () => {
      const m = mock();
      const alex = await zugriffVon(team.alex);
      await expect(anfrageAblehnen(alex, { anfrageId: "sa-2", grund: "nein" })).rejects.toThrow(/Grund/);
      await anfrageAblehnen(alex, { anfrageId: "sa-2", grund: "Keine österreichische Schule" });
      let s = await schulenSeite(alex, JETZT);
      expect(s.anfragen.map((a) => a.id)).toEqual(["sa-1"]);
      expect(s.abgelehnt).toEqual([{ anfrageId: "sa-2", schule: "HAK Probehausen", grund: "Keine österreichische Schule" }]);
      await ablehnenRueckgaengig(alex, { anfrageId: "sa-2" });
      s = await schulenSeite(alex, JETZT);
      expect(s.anfragen).toHaveLength(2);
      expect(m.aufrufe.every((a) => a.methode === "GET")).toBe(true);
    });

    it("Zuweisen: nur Personen mit Recht „Schulen“", async () => {
      mock();
      const alex = await zugriffVon(team.alex);
      await expect(anfrageZuweisen(alex, { anfrageId: "sa-1", zustId: team.mia })).rejects.toThrow(/keinen Zugang zu Schulen/);
      await anfrageZuweisen(alex, { anfrageId: "sa-1", zustId: team.ada });
      expect((await schulenSeite(alex, JETZT)).anfragen.find((a) => a.id === "sa-1")?.zustName).toBe("Ada Admin");
      const { id } = await anfrageUebernehmen(alex, { anfrageId: "sa-1" });
      const [s] = await db().select().from(schuleKontakt).where(eq(schuleKontakt.id, id));
      expect(s?.zustId).toBe(team.ada);
    });

    it("neue Schulanfrage erscheint zusätzlich im Postfach (Quelle Prepped, Schulzugang) und löst eine Benachrichtigung aus – einmal", async () => {
      mock();
      const r1 = await schulAnfragenAbgleichen(JETZT);
      expect(r1).toEqual({ anfragen: 2, neu: 2 });
      const g = await db().select().from(postfachGespraech).where(eq(postfachGespraech.quelle, "prepped_schule"));
      expect(g).toHaveLength(2);
      const sa1 = g.find((x) => x.externId === "sa-1")!;
      expect(sa1).toMatchObject({ kategorie: "schulzugang", vonName: "Frau Muster", vonAdresse: "muster@borg-beispiel.example", betreff: "Schulanfrage: BORG Beispielstadt" });
      const n = await db().select().from(benachrichtigung).where(eq(benachrichtigung.art, "schule"));
      expect(n.map((x) => x.kontoId).sort()).toEqual([team.alex, team.alex, team.ada, team.ada].sort());
      expect((await schulAnfragenAbgleichen(JETZT)).neu).toBe(0);
      expect(await db().select().from(postfachGespraech).where(eq(postfachGespraech.quelle, "prepped_schule"))).toHaveLength(2);
      // Die Schule im CRM verweist auf das Gespräch („Mail im Postfach öffnen“)
      const alex = await zugriffVon(team.alex);
      const { id } = await anfrageUebernehmen(alex, { anfrageId: "sa-1" });
      const [s] = await db().select().from(schuleKontakt).where(eq(schuleKontakt.id, id));
      expect(s?.postfachGespraechId).toBe(sa1.id);
    });

    it("nächster Schritt: Erinnerung am Vortag über den vorhandenen Fristen-Worker, sichtbar auf Heute, Link auf die Schule", async () => {
      mock();
      const alex = await zugriffVon(team.alex);
      const heute = wienerTag();
      const { id } = await schuleAnlegen(alex, { name: "Beispiel-HAK", ort: "Linz", schulform: "HAK" });
      await schrittSetzen(alex, { schuleId: id, schritt: "Angebot schicken", faellig: tageDazu(heute, 1), zustId: team.alex });
      const [s] = await db().select().from(schuleKontakt).where(eq(schuleKontakt.id, id));
      expect(s).toMatchObject({ naechsterSchritt: "Angebot schicken", faellig: tageDazu(heute, 1) });
      const morgens = new Date(`${heute}T09:00:00Z`);
      const heuteKarte = await meineFristenHeute(alex, morgens);
      expect(heuteKarte.fristen.map((f) => f.titel)).toContain("Schule Beispiel-HAK: Angebot schicken");
      expect(await fristenErinnern(morgens)).toBeGreaterThanOrEqual(1);
      const n = (await db().select().from(benachrichtigung).where(and(eq(benachrichtigung.kontoId, team.alex), eq(benachrichtigung.art, "frist")))).find((x) => x.text.includes("Angebot schicken"));
      expect(n?.link).toBe(`/schulen?schule=${id}`);
      expect(await fristenErinnern(morgens)).toBe(0);
      // erledigt: keine Frist mehr offen
      await schrittErledigen(alex, { schuleId: id });
      const [f] = await db().select().from(frist).where(eq(frist.id, s!.fristId!));
      expect(f?.erledigt).toBe(true);
    });

    it("Status ändern steht im Verlauf und im Protokoll; Detail zeigt den Verlauf", async () => {
      mock();
      const alex = await zugriffVon(team.alex);
      const { id } = await schuleAnlegen(alex, { name: "Test-BORG" });
      await statusSetzen(alex, { schuleId: id, status: "testphase" });
      const d = await schuleDetail(alex, id);
      expect(d?.verlauf.map((v) => v.text)).toEqual(expect.arrayContaining(["Status: Angefragt → Testphase"]));
      expect(await eintraege("schule")).toContain("Alex Hoebe | Schul-Status geändert (Angefragt → Testphase) | Test-BORG");
    });

    it("Zugang verlängern: +6 Monate über die Aktion (Datum vom HQ berechnet), Protokoll; Maximum 31.8.2028 wird nicht überschritten", async () => {
      const m = mock();
      const alex = await zugriffVon(team.alex);
      const r = await zugangVerlaengern(alex, { preppedSchuleId: "ps-1", bestaetigt: true }, JETZT);
      expect(r.hinweis).toMatch(/Muster-Gymnasium.*29\.02\.2028/);
      const a = m.aufrufe.find((x) => x.pfad === PFADE_V2.aktion("schul-zugang-verlaengern"))!;
      expect(a.body).toEqual({ schuleId: "ps-1", lizenzBis: "2028-02-29" });
      expect(await eintraege("schule")).toContain("Alex Hoebe | Schul-Zugang verlängert | Muster-Gymnasium: bis 29.02.2028");
      await expect(zugangVerlaengern(alex, { preppedSchuleId: "ps-2", bestaetigt: true }, JETZT)).rejects.toThrow(/länger geht es nicht/);
      await expect(zugangVerlaengern(alex, { preppedSchuleId: "ps-1" }, JETZT)).rejects.toThrow(/bestätige/);
      expect(m.aufrufe.filter((x) => x.pfad === PFADE_V2.aktion("schul-zugang-verlaengern"))).toHaveLength(1);
    });

    it("Schul-Zugänge zeigen nur Summen", async () => {
      mock();
      const s = await schulenSeite(await zugriffVon(team.lena), JETZT);
      expect(Object.keys(s.zugaenge[0]!).sort()).toEqual(["crmSchuleId", "form", "id", "klassen", "lizenzBis", "name", "nutzerAktiv", "nutzerGesamt", "verlaengern", "zugangscode"]);
    });
  });

  describe("Roadmap & Wünsche", () => {
    it("Wünsche aus Prepped kommen anonym; Stimmen werden aktualisiert, Status/Thema bleiben; Beispiel-Wünsche verschwinden", async () => {
      await db().insert(wunsch).values({ text: "Beispiel", externId: "beispiel-w-1", quelle: "feedback" });
      mock();
      expect(await wuenscheAbgleichen()).toEqual({ neu: 2, aktualisiert: 0 });
      expect(await db().select().from(wunsch).where(like(wunsch.externId, "beispiel-%"))).toHaveLength(0);
      const alex = await zugriffVon(team.alex);
      const [w1] = await db().select().from(wunsch).where(eq(wunsch.externId, "w-1"));
      await wunschStatusSetzen(alex, { wunschId: w1!.id, status: "geplant" });
      mock({ antworten: { [PFADE_V2.wuensche]: { wuensche: [{ id: "w-1", text: "Ich möchte Lernkarten exportieren können.", rolle: "schueler", stimmen: 50, zeit: "2026-12-01T10:00:00Z" }] } } });
      expect(await wuenscheAbgleichen()).toEqual({ neu: 0, aktualisiert: 1 });
      const [nach] = await db().select().from(wunsch).where(eq(wunsch.externId, "w-1"));
      expect(nach).toMatchObject({ stimmen: 50, status: "geplant", quelle: "feedback", rolle: "schueler" });
    });

    it("ablehnen braucht eine Begründung; live setzt den Zeitpunkt; die Änderungen stehen im Protokoll", async () => {
      mock();
      const alex = await zugriffVon(team.alex);
      const { id } = await wunschErfassen(alex, { text: "Mehr Übungen zu Mathematik" });
      await expect(wunschStatusSetzen(alex, { wunschId: id, status: "abgelehnt" })).rejects.toThrow(/begründe/);
      await wunschStatusSetzen(alex, { wunschId: id, status: "abgelehnt", begruendung: "Passt nicht zum Produkt (Beispiel)" });
      await expect(wunschStatusSetzen(alex, { wunschId: id, status: "live" })).rejects.toThrow(/abgelehnter Wunsch/);
      await wunschStatusSetzen(alex, { wunschId: id, status: "neu" });
      await wunschStatusSetzen(alex, { wunschId: id, status: "live" }, JETZT);
      const [w] = await db().select().from(wunsch).where(eq(wunsch.id, id));
      expect(w).toMatchObject({ status: "live", begruendung: null });
      expect(w?.liveAm?.toISOString()).toBe(JETZT.toISOString());
      const log = (await eintraege("roadmap")).join("\n");
      expect(log).toMatch(/Wunsch: Neu → Abgelehnt \| Mehr Übungen zu Mathematik: Passt nicht zum Produkt/);
      expect(log).toMatch(/Wunsch: Neu → Live/);
    });

    it("„live“ → Benachrichtigung in Prepped (nur bei Wünschen aus Prepped, einmal), ohne Namen im Protokoll", async () => {
      const m = mock();
      await wuenscheAbgleichen();
      const alex = await zugriffVon(team.alex);
      const [w1] = await db().select().from(wunsch).where(eq(wunsch.externId, "w-1"));
      await expect(wunschBenachrichtigen(alex, { wunschId: w1!.id })).rejects.toThrow(/live sind/);
      await wunschStatusSetzen(alex, { wunschId: w1!.id, status: "live" });
      const r = await wunschBenachrichtigen(alex, { wunschId: w1!.id }, JETZT);
      expect(r.hinweis).toBe("42 Konten bekommen den Hinweis in Prepped.");
      const a = m.aufrufe.find((x) => x.pfad === PFADE_V2.aktion("wunsch-live"))!;
      expect(a.body).toEqual({ wunschId: "w-1", text: "Dein Wunsch ist live: Ich möchte Lernkarten exportieren können." });
      await expect(wunschBenachrichtigen(alex, { wunschId: w1!.id })).rejects.toThrow(/schon benachrichtigt/);
      // eigene Wünsche haben keine Prepped-ID: nichts zu benachrichtigen
      const { id } = await wunschErfassen(alex, { text: "Eigener Wunsch ohne Prepped" });
      await wunschStatusSetzen(alex, { wunschId: id, status: "live" });
      await expect(wunschBenachrichtigen(alex, { wunschId: id })).rejects.toThrow(/aus Prepped/);
      expect((await eintraege("roadmap")).join("\n")).toMatch(/Nutzer:innen über Wunsch benachrichtigt \| Ich möchte Lernkarten exportieren können\. \(42 Konten\)/);
    });

    it("Prepped lehnt die Benachrichtigung ab: der Wunsch gilt nicht als gemeldet", async () => {
      mock({ aktionFehler: "wunsch-live" });
      await wuenscheAbgleichen();
      const alex = await zugriffVon(team.alex);
      const [w1] = await db().select().from(wunsch).where(eq(wunsch.externId, "w-1"));
      await wunschStatusSetzen(alex, { wunschId: w1!.id, status: "live" });
      await expect(wunschBenachrichtigen(alex, { wunschId: w1!.id })).rejects.toThrow(/nicht verschickt/);
      const [nach] = await db().select().from(wunsch).where(eq(wunsch.id, w1!.id));
      expect(nach?.liveGemeldetAm).toBeNull();
    });

    it("Thema mit Fortschritt aus verknüpften Aufgaben; Wunsch zu Thema und Aufgabe aus Wunsch", async () => {
      mock();
      const alex = await zugriffVon(team.alex);
      const { id: thema } = await themaAnlegen(alex, { titel: "Lernkarten", zeitraum: "2027-Q1", zustId: team.jonas });
      const a1 = await aufgabeAnlegen(alex, { titel: "Karten-Datenmodell" });
      const a2 = await aufgabeAnlegen(alex, { titel: "Karten-Export" });
      await themaAufgabeVerknuepfen(alex, { themaId: thema, nummer: `PRE-${a1.nummer}` });
      await themaAufgabeVerknuepfen(alex, { themaId: thema, nummer: a2.nummer });
      await expect(themaAufgabeVerknuepfen(alex, { themaId: thema, nummer: 99999 })).rejects.toThrow(/gibt es nicht/);
      let r = await roadmapSeite(alex);
      expect(r.themen[0]!.fortschritt).toEqual({ prozent: 0, erledigt: 0, gesamt: 2 });
      await aufgabeStatus(alex, a1.id, "erledigt");
      r = await roadmapSeite(alex);
      expect(r.themen[0]!.fortschritt).toEqual({ prozent: 50, erledigt: 1, gesamt: 2 });
      // Mia sieht den Fortschritt, aber nicht die Aufgaben-Titel? (Mia hat Recht „Aufgaben“ voll, darf sie also sehen)
      expect((await roadmapSeite(await zugriffVon(team.mia))).themen[0]!.fortschritt?.prozent).toBe(50);
      const { id: w } = await wunschErfassen(alex, { text: "Lernkarten bitte", quelle: "schule" });
      await wunschZuThema(alex, { wunschId: w, themaId: thema });
      const n = await aufgabeAusWunsch(alex, { wunschId: w });
      await expect(aufgabeAusWunsch(alex, { wunschId: w })).rejects.toThrow(/schon eine Aufgabe/);
      r = await roadmapSeite(alex);
      const wz = r.wuensche.find((x) => x.id === w)!;
      expect(wz).toMatchObject({ themaTitel: "Lernkarten", aufgabeNummer: n.nummer, status: "geplant", quelle: "schule" });
    });

    it("„Zuletzt live“ zeigt die letzten 5", async () => {
      mock();
      const alex = await zugriffVon(team.alex);
      for (let i = 0; i < 7; i++) { const { id } = await wunschErfassen(alex, { text: `Wunsch Nummer ${i}` }); await wunschStatusSetzen(alex, { wunschId: id, status: "live" }, new Date(JETZT.getTime() + i * 60_000)); }
      const r = await roadmapSeite(alex);
      expect(r.zuletztLive.map((w) => w.text)).toEqual(["Wunsch Nummer 6", "Wunsch Nummer 5", "Wunsch Nummer 4", "Wunsch Nummer 3", "Wunsch Nummer 2"]);
    });
  });

  describe("Umfragen", () => {
    it("ruft Prepped mit den festen Regeln auf: ab 14, nur mit Zustimmung, anonym, 12 Monate, 14 Tage Sperre", async () => {
      const m = mock();
      const alex = await zugriffVon(team.alex);
      const r = await umfrageAnlegen(alex, umfrageForm());
      expect(r.hinweis).toBe("Die Umfrage läuft.");
      const a = m.aufrufe.find((x) => x.pfad === PFADE_V2.aktion("umfrage-anlegen"))!;
      expect(a.body).toMatchObject({ ...UMFRAGE_REGELN, zielgruppe: "schueler_ab14", anteilMax: 0.1, laufzeitTage: 14, status: "aktiv", name: "Wie gefällt dir der Tutor?" });
      expect(await eintraege("umfrage")).toContain("Alex Hoebe | Umfrage gestartet | Wie gefällt dir der Tutor? (schueler_ab14, ab 14, 2 Fragen)");
    });

    it("eine Zielgruppe unter 14 gibt es nicht: weder „unter14“ noch „alle“ gehen durch, Prepped wird nicht einmal gefragt", async () => {
      const m = mock();
      const alex = await zugriffVon(team.alex);
      for (const z of ["unter14", "u14", "alle", "schueler", "kinder", "ab12"]) await expect(umfrageAnlegen(alex, umfrageForm({ zielgruppe: z }))).rejects.toThrow();
      expect(m.aufrufe.filter((x) => x.methode === "POST")).toHaveLength(0);
    });

    it("Regeln aus dem Browser zählen nicht: ein untergeschobenes Mindestalter 13 oder „ohne Zustimmung“ ändert nichts", async () => {
      const m = mock();
      const alex = await zugriffVon(team.alex);
      await umfrageAnlegen(alex, { ...umfrageForm(), mindestAlter: 13, nurMitZustimmung: false, anonym: false, aufbewahrungMonate: 60, proPersonSperreTage: 0 });
      const a = m.aufrufe.find((x) => x.pfad === PFADE_V2.aktion("umfrage-anlegen"))!;
      expect(a.body).toMatchObject(UMFRAGE_REGELN);
    });

    it("der Client sendet eine Umfrage, die den Vertrag verletzt, nie raus (zweite Sperre)", async () => {
      const m = mock();
      const gut = { name: "Test", fragen: [{ typ: "skala", text: "Wie gefällt es dir?" }], ausloeser: "nach_7_tagen", zielgruppe: "schueler_ab14", anteilMax: 0.1, laufzeitTage: 14, status: "aktiv", ...UMFRAGE_REGELN };
      for (const schlecht of [{ ...gut, mindestAlter: 13 }, { ...gut, zielgruppe: "alle" }, { ...gut, nurMitZustimmung: false }, { ...gut, fragen: [gut.fragen[0], gut.fragen[0], gut.fragen[0], gut.fragen[0]] }]) {
        const r = await preppedAktionV2("umfrage-anlegen", schlecht, { id: team.alex });
        expect(r.zustand).toBe("fehler");
      }
      expect(m.aufrufe).toHaveLength(0);
      expect((await preppedAktionV2("umfrage-anlegen", gut, { id: team.alex })).zustand).toBe("ok");
      expect(m.aufrufe).toHaveLength(1);
    });

    it("höchstens 3 Fragen, Bestätigung nötig, Prepped-Fehler bleiben ein Fehler", async () => {
      const m = mock();
      const alex = await zugriffVon(team.alex);
      const f = { typ: "skala", text: "Noch eine Frage?" };
      await expect(umfrageAnlegen(alex, umfrageForm({ fragen: [f, f, f, f] }))).rejects.toThrow(/Höchstens 3/);
      await expect(umfrageAnlegen(alex, umfrageForm({ bestaetigt: false }))).rejects.toThrow(/bestätige/);
      expect(m.aufrufe.filter((x) => x.methode === "POST")).toHaveLength(0);
      mock({ aktionFehler: "umfrage-anlegen" });
      await expect(umfrageAnlegen(alex, umfrageForm())).rejects.toThrow(/Prepped hat die Umfrage nicht angelegt/);
    });

    it("Freitext sieht nur, wer „Umfragen“ voll hat; die Antworten sind anonym (keine Zuordnung)", async () => {
      mock();
      const alex = await umfragenSeite(await zugriffVon(team.alex), { jetzt: JETZT });
      const frei = alex.umfragen[0]!.fragen.find((f) => f.ergebnis.typ === "freitext")!.ergebnis;
      expect(frei.typ === "freitext" && frei.antworten).toEqual(["Mehr Beispiele bitte.", "Eine Lernkarten-Funktion."]);
      expect(alex.umfragen[0]!.ruecklauf).toBe(0.3);
      expect(alex.satz).toBe("1 Umfrage läuft, bisher 120 anonyme Antworten.");
      const jonas = await umfragenSeite(await zugriffVon(team.jonas), { jetzt: JETZT });
      const f2 = jonas.umfragen[0]!.fragen.find((f) => f.ergebnis.typ === "freitext")!.ergebnis;
      expect(f2.typ === "freitext" && f2.antworten).toEqual([]);
    });

    it("Pausieren/Beenden geht über Prepped; Beendetes bleibt beendet; „Zu Wunsch machen“ legt einen anonymen Wunsch an", async () => {
      const m = mock();
      const alex = await zugriffVon(team.alex);
      await umfragenSeite(alex);
      expect((await umfrageStatusSetzen(alex, { umfrageId: "u-1", status: "pausiert" })).hinweis).toBe("„Wie gefällt dir der Tutor?“: Pausiert.");
      expect(m.aufrufe.find((x) => x.pfad === PFADE_V2.aktion("umfrage-status"))!.body).toEqual({ umfrageId: "u-1", status: "pausiert" });
      const { id } = await zuWunschMachen(alex, { umfrageId: "u-1", text: "Eine Lernkarten-Funktion." });
      const [w] = await db().select().from(wunsch).where(eq(wunsch.id, id));
      expect(w).toMatchObject({ quelle: "umfrage", rolle: "unbekannt", externId: null, erfasstVon: team.alex });
      await expect(zuWunschMachen(await zugriffVon(team.jonas), { umfrageId: "u-1", text: "Ein Wunsch von Jonas" })).rejects.toThrow(/keine Berechtigung/);
    });
  });

  it("Seed: Beispiele sind nur mit „beispiel“ markiert, wiederholbar und vermischen sich nicht mit echten Daten", async () => {
    await bereicheSeed(db() as never, JETZT);
    const zwei = await bereicheSeed(db() as never, JETZT);
    expect(zwei.angelegt).toBe(0);
    const speicher = await db().select().from(kennzahlSpeicher).where(like(kennzahlSpeicher.schluessel, "%"));
    expect(speicher.filter((s) => ["meldungen", "schul-anfragen", "schul-zugaenge", "umfragen"].includes(s.schluessel)).every((s) => s.beispiel)).toBe(true);
    // Verbindung kommt: die echten Daten ersetzen die Beispiele
    mock();
    const alex = await zugriffVon(team.alex);
    const s = await meldungenSeite(alex);
    expect(s.quelle).toMatchObject({ zustand: "ok", beispiel: false });
    expect(s.zeilen.map((m) => m.nummer)).toContain("M-1043");
    expect(s.zeilen.map((m) => m.id).join()).not.toMatch(/beispiel/);
    await wuenscheAbgleichen();
    expect(await db().select().from(wunsch).where(like(wunsch.externId, "beispiel-%"))).toHaveLength(0);
    expect(await db().select().from(schuleAnfrageEntscheidung)).toHaveLength(0);
  });
});

function umfrageForm(abweichung: Record<string, unknown> = {}) {
  return {
    name: "Wie gefällt dir der Tutor?",
    fragen: [{ typ: "skala", text: "Wie hilfreich war der Tutor?" }, { typ: "freitext", text: "Was fehlt dir?" }],
    ausloeser: "nach_tutor_chat", zielgruppe: "schueler_ab14", anteilProzent: 10, laufzeitTage: 14, status: "aktiv", bestaetigt: true,
    ...abweichung,
  };
}

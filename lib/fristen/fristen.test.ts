import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db, schliesseDb } from "@/lib/db";
import { benachrichtigung, foerderung, frist, fristErinnerung, protokoll, rolleRecht } from "@/lib/db/schema";
import { fristenErinnern } from "@/lib/fristen/erinnern";
import { meineFristenHeute } from "@/lib/fristen/heute";
import { datenLesen } from "@/lib/fristen/lesen";
import {
  antragAendern, antragAnlegen, antragLoeschen, antragStatusSetzen, fristAendern, fristAnlegen, fristLoeschen, ideeVerwerfen,
} from "@/lib/fristen/schreiben";
import { tageDazu } from "@/lib/aufgaben-regeln";
import { wienerTag } from "@/lib/datum";
import { datenbankDa, datenbankZuruecksetzen, kontoAnlegen, rolleId, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

// Mittags in Wien (Winterzeit): Der Worker-Job darf ab 7:00 senden
const mittag = (tag: string) => new Date(`${tag}T11:00:00Z`);

describe.skipIf(!datenbankDa)("Förderungen & Fristen (mit Datenbank)", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;
  afterAll(schliesseDb);
  beforeEach(async () => {
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
  });

  async function anzahlBenachrichtigungen(kontoId: string) {
    return (await db().select().from(benachrichtigung).where(eq(benachrichtigung.kontoId, kontoId))).filter((b) => b.art === "frist").length;
  }

  describe("Rechte je Rolle", () => {
    it("Owner und Admin lesen und schreiben, alle anderen Rollen haben keinen Zugriff", async () => {
      const admin = await zugriffVon(await kontoAnlegen("Ada Admin", "ada@prepped.at", "admin"));
      expect((await datenLesen(admin)).darfSchreiben).toBe(true);
      await expect(antragAnlegen(admin, { programm: "Von Admin" })).resolves.toBeDefined();
      for (const wer of [team.mia, team.jonas, team.lena, team.sarah]) {
        const z = await zugriffVon(wer);
        await expect(datenLesen(z)).rejects.toThrow(/keine Berechtigung/);
        await expect(antragAnlegen(z, { programm: "Unerlaubt" })).rejects.toThrow(/keine Berechtigung/);
        await expect(fristAnlegen(z, { titel: "Unerlaubt", datum: "2026-12-20" })).rejects.toThrow(/keine Berechtigung/);
      }
      const lesen = await zugriffVon(await kontoAnlegen("Nora Lesen", "nora@prepped.at", "lesen"));
      await expect(datenLesen(lesen)).rejects.toThrow(/keine Berechtigung/);
    });

    it("Mit Recht „lesen“ sieht man alles, ändert aber nichts", async () => {
      const alex = await zugriffVon(team.alex);
      const { id } = await antragAnlegen(alex, { programm: "Sichtbar", fristDatum: "2026-12-30" });
      await db().update(rolleRecht).set({ stufe: "lesen" }).where(eq(rolleRecht.rolleId, await rolleId("support")));
      const lena = await zugriffVon(team.lena);
      expect((await datenLesen(lena)).antraege.map((a) => a.programm)).toEqual(["Sichtbar"]);
      expect((await datenLesen(lena)).darfSchreiben).toBe(false);
      await expect(antragStatusSetzen(lena, id, "in_arbeit")).rejects.toThrow(/keine Berechtigung/);
      await expect(antragAendern(lena, id, { betrag: "x" })).rejects.toThrow(/keine Berechtigung/);
      await expect(antragLoeschen(lena, id)).rejects.toThrow(/keine Berechtigung/);
    });

    it("Extern (mit Recht „voll“) sieht nur Zugewiesenes und ändert nichts", async () => {
      await db().update(rolleRecht).set({ stufe: "voll" }).where(eq(rolleRecht.rolleId, await rolleId("extern")));
      const alex = await zugriffVon(team.alex);
      await antragAnlegen(alex, { programm: "Für Alex", zustaendigId: team.alex });
      const meiner = await antragAnlegen(alex, { programm: "Für Sarah", zustaendigId: team.sarah, fristDatum: "2026-12-30" });
      await fristAnlegen(alex, { titel: "Frist von Alex", datum: "2026-12-30", zustId: team.alex });
      const sarah = await zugriffVon(team.sarah);
      const d = await datenLesen(sarah);
      expect(d.antraege.map((a) => a.programm)).toEqual(["Für Sarah"]);
      expect(d.fristen.map((f) => f.antragName)).toEqual(["Für Sarah"]);
      expect([d.darfSchreiben, d.personen]).toEqual([false, []]);
      await expect(antragStatusSetzen(sarah, meiner.id, "in_arbeit")).rejects.toThrow();
      await expect(antragAendern(sarah, meiner.id, { notizen: "x" })).rejects.toThrow();
      await expect(antragLoeschen(sarah, meiner.id)).rejects.toThrow();
      await expect(fristAnlegen(sarah, { titel: "Eigene", datum: "2026-12-30" })).rejects.toThrow();
    });

    it("Verantwortlich kann nur sein, wer den Bereich sehen darf", async () => {
      const alex = await zugriffVon(team.alex);
      await expect(antragAnlegen(alex, { programm: "An Mia", zustaendigId: team.mia })).rejects.toThrow(/keinen Zugang zu Förderungen/);
      await expect(fristAnlegen(alex, { titel: "An Jonas", datum: "2026-12-30", zustId: team.jonas })).rejects.toThrow(/keinen Zugang zu Förderungen/);
      await db().update(rolleRecht).set({ stufe: "lesen" }).where(eq(rolleRecht.rolleId, await rolleId("social")));
      await expect(antragAnlegen(alex, { programm: "An Mia", zustaendigId: team.mia })).resolves.toBeDefined();
    });
  });

  describe("Anträge und Status", () => {
    it("legt eine Idee mit Frist an, nimmt sie in Arbeit und hält die Übergänge ein; alles steht im Protokoll", async () => {
      const alex = await zugriffVon(team.alex);
      const { id } = await antragAnlegen(alex, { programm: "Programm A (Beispiel)", fristDatum: "2026-12-30", fristTitel: "Einreichung", zustaendigId: team.alex });
      const [a] = await db().select().from(foerderung).where(eq(foerderung.id, id));
      expect(a).toMatchObject({ status: "idee", zustaendigId: team.alex });
      const [f] = await db().select().from(frist).where(eq(frist.id, a!.fristId!));
      expect(f).toMatchObject({ datum: "2026-12-30", art: "antrag", zustId: team.alex, erinnernTage: [7, 1], erledigt: false });

      await expect(antragStatusSetzen(alex, id, "eingereicht")).rejects.toThrow(/nicht direkt/);
      await expect(antragStatusSetzen(alex, id, "in_arbeit")).resolves.toEqual({ von: "idee" });
      await antragStatusSetzen(alex, id, "eingereicht");
      await antragStatusSetzen(alex, id, "zusage");
      const was = (await db().select().from(protokoll).where(eq(protokoll.art, "foerderung"))).map((p) => `${p.was}|${p.ziel}`);
      expect(was).toContain("Idee angelegt|Programm A (Beispiel)");
      expect(was).toContain("Antrag-Status geändert|Programm A (Beispiel): Eingereicht → Zusage");
    });

    it("Verantwortlich ändern zieht die Frist des Antrags mit; die Frist lässt sich ändern und entfernen", async () => {
      const alex = await zugriffVon(team.alex);
      const ada = await kontoAnlegen("Ada Admin", "ada@prepped.at", "admin");
      const { id } = await antragAnlegen(alex, { programm: "B", fristDatum: "2026-12-30", zustaendigId: team.alex });
      await antragAendern(alex, id, { zustaendigId: ada, fristDatum: "2027-01-05" });
      let [a] = await db().select().from(foerderung).where(eq(foerderung.id, id));
      let [f] = await db().select().from(frist).where(eq(frist.id, a!.fristId!));
      expect([a!.zustaendigId, f!.zustId, f!.datum]).toEqual([ada, ada, "2027-01-05"]);
      await antragAendern(alex, id, { fristDatum: null });
      [a] = await db().select().from(foerderung).where(eq(foerderung.id, id));
      expect(a!.fristId).toBeNull();
      expect(await db().select().from(frist)).toHaveLength(0);
      // ohne Frist neu setzen legt eine neue an
      await antragAendern(alex, id, { fristDatum: "2027-02-01", fristTitel: "Nächster Call" });
      [a] = await db().select().from(foerderung).where(eq(foerderung.id, id));
      [f] = await db().select().from(frist).where(eq(frist.id, a!.fristId!));
      expect([f!.titel, f!.datum, f!.zustId]).toEqual(["Nächster Call", "2027-02-01", ada]);
    });

    it("Unterlagen und Notizen werden gespeichert; Verwerfen gilt nur für Ideen, Löschen räumt die Frist mit auf", async () => {
      const alex = await zugriffVon(team.alex);
      const idee = await antragAnlegen(alex, { programm: "Idee X" });
      const lauf = await antragAnlegen(alex, { programm: "Antrag Y", status: "in_arbeit", fristDatum: "2026-12-30" });
      await antragAendern(alex, lauf.id, { unterlagen: [{ t: "Businessplan", ok: true }, { t: "Finanzplan", ok: false }], notizen: "Hinweis" });
      const [y] = await db().select().from(foerderung).where(eq(foerderung.id, lauf.id));
      expect(y).toMatchObject({ notizen: "Hinweis", unterlagenJson: [{ t: "Businessplan", ok: true }, { t: "Finanzplan", ok: false }] });
      await expect(ideeVerwerfen(alex, lauf.id)).rejects.toThrow(/Nur eine Idee/);
      await ideeVerwerfen(alex, idee.id);
      await antragLoeschen(alex, lauf.id);
      expect(await db().select().from(foerderung)).toHaveLength(0);
      expect(await db().select().from(frist)).toHaveLength(0);
      const was = (await db().select().from(protokoll).where(eq(protokoll.art, "foerderung"))).map((p) => p.was);
      expect(was).toEqual(expect.arrayContaining(["Idee verworfen", "Antrag gelöscht"]));
    });

    it("Fristen: anlegen, ändern, erledigen, löschen (mit Protokoll)", async () => {
      const alex = await zugriffVon(team.alex);
      const { id } = await fristAnlegen(alex, { titel: "Abgabe", datum: "2026-12-30", zustId: team.alex });
      await fristAendern(alex, id, { datum: "2027-01-02", erledigt: true });
      const [f] = await db().select().from(frist).where(eq(frist.id, id));
      expect(f).toMatchObject({ datum: "2027-01-02", erledigt: true, art: "termin" });
      await fristLoeschen(alex, id);
      expect(await db().select().from(frist)).toHaveLength(0);
      const was = (await db().select().from(protokoll).where(eq(protokoll.art, "foerderung"))).map((p) => p.was);
      expect(was).toEqual(expect.arrayContaining(["Frist angelegt", "Frist bearbeitet", "Frist gelöscht"]));
    });
  });

  describe("Erinnerungen (Worker-Job)", () => {
    it("erinnert 7 und 1 Tag vorher je genau einmal und nur die zuständige Person", async () => {
      const alex = await zugriffVon(team.alex);
      await fristAnlegen(alex, { titel: "Antwort an Förderstelle (Beispiel)", datum: "2026-12-23", zustId: team.alex });
      await fristAnlegen(alex, { titel: "Ohne Verantwortliche", datum: "2026-12-23" });

      expect(await fristenErinnern(mittag("2026-12-15"))).toBe(0); // 8 Tage vorher: noch nichts
      expect(await fristenErinnern(mittag("2026-12-16"))).toBe(1); // 7 Tage vorher
      expect(await fristenErinnern(mittag("2026-12-16"))).toBe(0); // zweiter Lauf am selben Tag: keine Doppelung
      expect(await fristenErinnern(mittag("2026-12-19"))).toBe(0);
      expect(await fristenErinnern(mittag("2026-12-22"))).toBe(1); // 1 Tag vorher
      expect(await fristenErinnern(mittag("2026-12-22"))).toBe(0);
      expect(await fristenErinnern(mittag("2026-12-23"))).toBe(0); // am Tag selbst nichts Neues
      expect(await anzahlBenachrichtigungen(team.alex)).toBe(2);
      const texte = (await db().select().from(benachrichtigung).where(eq(benachrichtigung.kontoId, team.alex))).map((b) => b.text).sort();
      expect(texte[0]).toContain("Frist in 7 Tagen");
      expect(texte[1]).toContain("Frist morgen");
      expect(await db().select().from(fristErinnerung)).toHaveLength(2);
    });

    it("zwei Läufe gleichzeitig verschicken nur eine Meldung", async () => {
      const alex = await zugriffVon(team.alex);
      await fristAnlegen(alex, { titel: "Parallel", datum: "2026-12-23", zustId: team.alex });
      const [a, b] = await Promise.all([fristenErinnern(mittag("2026-12-16")), fristenErinnern(mittag("2026-12-16"))]);
      expect(a + b).toBe(1);
      expect(await anzahlBenachrichtigungen(team.alex)).toBe(1);
    });

    it("eine kurzfristig eingetragene Frist bekommt nur eine Erinnerung, nicht zwei auf einmal", async () => {
      const alex = await zugriffVon(team.alex);
      await fristAnlegen(alex, { titel: "Kurzfristig", datum: "2026-12-17", zustId: team.alex });
      expect(await fristenErinnern(mittag("2026-12-16"))).toBe(1);
      expect(await fristenErinnern(mittag("2026-12-17"))).toBe(0);
      expect(await anzahlBenachrichtigungen(team.alex)).toBe(1);
    });

    it("nicht in der Nacht, nicht für erledigte Fristen, neu nach einer Terminverschiebung", async () => {
      const alex = await zugriffVon(team.alex);
      const { id } = await fristAnlegen(alex, { titel: "Verschoben", datum: "2026-12-23", zustId: team.alex });
      expect(await fristenErinnern(new Date("2026-12-16T02:00:00Z"))).toBe(0); // 3:00 Wiener Zeit
      expect(await fristenErinnern(mittag("2026-12-16"))).toBe(1);
      await fristAendern(alex, id, { datum: "2026-12-30" });
      expect(await fristenErinnern(mittag("2026-12-23"))).toBe(1); // 7 Tage vor dem neuen Datum
      await fristAendern(alex, id, { erledigt: true });
      expect(await fristenErinnern(mittag("2026-12-29"))).toBe(0);
    });

    it("wer den Bereich nicht öffnen darf, bekommt die Erinnerung ohne Link", async () => {
      const alex = await zugriffVon(team.alex);
      const { id } = await fristAnlegen(alex, { titel: "An Alex", datum: "2026-12-23", zustId: team.alex });
      await db().update(frist).set({ zustId: team.sarah }).where(eq(frist.id, id)); // Sarah ist extern ohne Bereichsrecht, aber aktiv
      expect(await fristenErinnern(mittag("2026-12-16"))).toBe(1);
      const sarahBen = (await db().select().from(benachrichtigung).where(eq(benachrichtigung.kontoId, team.sarah)))[0];
      expect(sarahBen?.link).toBeNull(); // ohne Recht kein Link auf eine Seite, die sie nicht öffnen darf
    });

    it("der Link zeigt auf den Antrag", async () => {
      const alex = await zugriffVon(team.alex);
      const { id } = await antragAnlegen(alex, { programm: "Mit Link", fristDatum: "2026-12-23", zustaendigId: team.alex });
      await fristenErinnern(mittag("2026-12-16"));
      const b = (await db().select().from(benachrichtigung).where(eq(benachrichtigung.kontoId, team.alex)))[0];
      expect(b?.link).toBe(`/foerderungen?antrag=${id}`);
      expect(b?.text).toContain("Mit Link");
    });
  });

  describe("Heute: Karte „Fristen“", () => {
    it("zeigt nur meine offenen Fristen der nächsten 7 Tage und überfällige, überfällige zuerst", async () => {
      const alex = await zugriffVon(team.alex);
      const heute = wienerTag();
      await fristAnlegen(alex, { titel: "Überfällig", datum: tageDazu(heute, -2), zustId: team.alex });
      await fristAnlegen(alex, { titel: "In 7 Tagen", datum: tageDazu(heute, 7), zustId: team.alex });
      await fristAnlegen(alex, { titel: "In 8 Tagen", datum: tageDazu(heute, 8), zustId: team.alex });
      await fristAnlegen(alex, { titel: "Erledigt", datum: tageDazu(heute, 1), zustId: team.alex }).then((r) => fristAendern(alex, r.id, { erledigt: true }));
      await antragAnlegen(alex, { programm: "Antrag Z", fristDatum: tageDazu(heute, 3), fristTitel: "Rückfragen", zustaendigId: team.alex });
      const ada = await kontoAnlegen("Ada Admin", "ada@prepped.at", "admin");
      await fristAnlegen(alex, { titel: "Von Ada", datum: tageDazu(heute, 1), zustId: ada });
      const d = await meineFristenHeute(alex);
      expect(d.fristen.map((f) => f.titel)).toEqual(["Überfällig", "Rückfragen", "In 7 Tagen"]);
      expect(d).toMatchObject({ gesamt: 3, ueberfaellig: 1, darfSeite: true });
      expect(d.fristen[1]?.antragName).toBe("Antrag Z");
      // Ada sieht nur ihre eigene
      expect((await meineFristenHeute(await zugriffVon(ada))).fristen.map((f) => f.titel)).toEqual(["Von Ada"]);
      // Mia hat keine Frist und kein Recht auf die Seite
      expect(await meineFristenHeute(await zugriffVon(team.mia))).toEqual({ fristen: [], gesamt: 0, ueberfaellig: 0, darfSeite: false });
    });
  });

  describe("Fristen-Leiste (90 Tage)", () => {
    it("zeigt offene Fristen bis heute + 90 Tage und überfällige, aber keine erledigten oder späteren", async () => {
      const alex = await zugriffVon(team.alex);
      const heute = wienerTag();
      await fristAnlegen(alex, { titel: "Bald", datum: tageDazu(heute, 5) });
      await fristAnlegen(alex, { titel: "Grenze", datum: tageDazu(heute, 90) });
      await fristAnlegen(alex, { titel: "Zu spät", datum: tageDazu(heute, 91) });
      await fristAnlegen(alex, { titel: "Überfällig", datum: tageDazu(heute, -1) });
      const e = await fristAnlegen(alex, { titel: "Erledigt", datum: tageDazu(heute, 2) });
      await fristAendern(alex, e.id, { erledigt: true });
      expect((await datenLesen(alex)).fristen.map((f) => f.titel)).toEqual(["Überfällig", "Bald", "Grenze"]);
    });
  });
});

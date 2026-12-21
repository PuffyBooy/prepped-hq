import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db, schliesseDb } from "@/lib/db";
import { benachrichtigung, frist, protokoll, rolleRecht, termin, terminErinnerung } from "@/lib/db/schema";
import { terminEingabe, type TerminEingabe } from "@/lib/kalender-schemas";
import { wienerZeit } from "@/lib/kalender-regeln";
import { termineErinnern } from "@/lib/kalender/erinnern";
import { datenLesen, satzFuer, termineHeute } from "@/lib/kalender/lesen";
import { aufgabeAusNotiz, notizSpeichern, terminAendern, terminAnlegen, terminLoeschen } from "@/lib/kalender/schreiben";
import { anlegen as aufgabeAnlegen } from "@/lib/aufgaben/schreiben";
import { kalenderSeed } from "@/lib/db/seed-kalender";
import { datenbankDa, datenbankZuruecksetzen, kontoAnlegen, rolleId, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

// Mittwoch, 16.12.2026, 12:00 Wiener Zeit
const JETZT = new Date("2026-12-16T11:00:00Z");
const VON = "2026-12-14";
const BIS = "2026-12-20";

const eingabe = (e: Partial<TerminEingabe> = {}): TerminEingabe => terminEingabe.parse({ titel: "Team-Call", datum: "2026-12-16", start: "18:00", ende: "19:00", ebene: "team", ...e });

describe.skipIf(!datenbankDa)("Kalender (mit Datenbank)", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;
  afterAll(schliesseDb);
  beforeEach(async () => {
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
  });

  const titel = async (kontoId: string, von = VON, bis = BIS) => (await datenLesen(await zugriffVon(kontoId), von, bis, JETZT)).eintraege.map((e) => e.titel);

  describe("Rechte je Rolle", () => {
    it("Owner, Admin, Entwicklung, Social Media und Support dürfen lesen und anlegen, Externe sehen den Kalender nicht", async () => {
      const admin = await kontoAnlegen("Ada Admin", "ada@prepped.at", "admin");
      for (const wer of [team.alex, admin, team.jonas, team.mia, team.lena]) {
        const z = await zugriffVon(wer);
        expect((await datenLesen(z, VON, BIS, JETZT)).darfSchreiben).toBe(true);
        await expect(terminAnlegen(z, eingabe({ titel: `Von ${z.konto.name}` }))).resolves.toBeDefined();
      }
      const sarah = await zugriffVon(team.sarah);
      await expect(datenLesen(sarah, VON, BIS, JETZT)).rejects.toThrow(/keine Berechtigung/);
      await expect(terminAnlegen(sarah, eingabe())).rejects.toThrow(/keine Berechtigung/);
    });

    it("„Nur lesen“ sieht Termine, ändert aber nichts", async () => {
      const id = (await terminAnlegen(await zugriffVon(team.alex), eingabe({ titel: "Sichtbar" }))).id;
      const nora = await zugriffVon(await kontoAnlegen("Nora Lesen", "nora@prepped.at", "lesen"));
      const d = await datenLesen(nora, VON, BIS, JETZT);
      expect(d.eintraege.map((e) => e.titel)).toEqual(["Sichtbar"]);
      expect(d.darfSchreiben).toBe(false);
      expect(d.eintraege[0]?.darfAendern).toBe(false);
      await expect(terminAnlegen(nora, eingabe())).rejects.toThrow(/keine Berechtigung/);
      await expect(terminAendern(nora, id, eingabe())).rejects.toThrow(/keine Berechtigung/);
      await expect(terminLoeschen(nora, id)).rejects.toThrow(/keine Berechtigung/);
      await expect(notizSpeichern(nora, id, "x")).rejects.toThrow(/keine Berechtigung/);
    });

    it("Extern (mit Recht „voll“) sieht nur Termine, zu denen sie eingeladen ist, und ändert nichts", async () => {
      await db().update(rolleRecht).set({ stufe: "voll" }).where(eq(rolleRecht.rolleId, await rolleId("extern")));
      const alex = await zugriffVon(team.alex);
      await terminAnlegen(alex, eingabe({ titel: "Nur Team" }));
      const mit = await terminAnlegen(alex, eingabe({ titel: "Mit Sarah", teilnehmer: [team.sarah] }));
      const sarah = await zugriffVon(team.sarah);
      const d = await datenLesen(sarah, VON, BIS, JETZT);
      expect(d.eintraege.map((e) => e.titel)).toEqual(["Mit Sarah"]);
      expect([d.darfSchreiben, d.personen, d.schulePersonen]).toEqual([false, [], []]);
      await expect(terminAnlegen(sarah, eingabe())).rejects.toThrow();
      await expect(terminAendern(sarah, mit.id, eingabe())).rejects.toThrow();
      await expect(terminLoeschen(sarah, mit.id)).rejects.toThrow();
    });

    it("Wer einen Termin nicht sehen darf, bekommt dieselbe Antwort wie bei einem Termin, den es nicht gibt", async () => {
      const privat = await terminAnlegen(await zugriffVon(team.mia), eingabe({ titel: "Privat", ebene: "meine" }));
      const alex = await zugriffVon(team.alex);
      await expect(terminLoeschen(alex, privat.id)).rejects.toThrow(/gibt es nicht/);
      await expect(notizSpeichern(alex, privat.id, "x")).rejects.toThrow(/gibt es nicht/);
      await expect(aufgabeAusNotiz(alex, privat.id, "Aufgabe")).rejects.toThrow(/gibt es nicht/);
    });
  });

  describe("Ebenen und Sichtbarkeit", () => {
    it("„Meine“ sehen nur Ersteller:in und Eingeladene, auch der Owner sieht fremde nicht", async () => {
      const mia = await zugriffVon(team.mia);
      const id = (await terminAnlegen(mia, eingabe({ titel: "Mias Fokus", ebene: "meine" }))).id;
      await terminAnlegen(mia, eingabe({ titel: "Mit Jonas", ebene: "meine", teilnehmer: [team.jonas] }));
      expect(await titel(team.mia)).toEqual(["Mias Fokus", "Mit Jonas"]);
      expect(await titel(team.jonas)).toEqual(["Mit Jonas"]);
      expect(await titel(team.alex)).toEqual([]);
      const jonas = await zugriffVon(team.jonas);
      await expect(terminAendern(jonas, id, eingabe())).rejects.toThrow(/gibt es nicht/);
    });

    it("Team-Termine sehen alle mit Recht, jede:r mit Recht „voll“ darf sie ändern", async () => {
      const id = (await terminAnlegen(await zugriffVon(team.mia), eingabe({ titel: "Team-Call" }))).id;
      const lena = await zugriffVon(team.lena);
      expect((await datenLesen(lena, VON, BIS, JETZT)).eintraege[0]?.darfAendern).toBe(true);
      await terminAendern(lena, id, eingabe({ titel: "Team-Call (verschoben)", start: "19:00", ende: "20:00" }));
      expect(await titel(team.mia)).toEqual(["Team-Call (verschoben)"]);
    });

    it("private Google-Termine anderer erscheinen nur als „Beschäftigt“ ohne Notiz und Teilnehmer", async () => {
      await db().insert(termin).values({
        quelle: "google", titel: "Elternabend (privat)", ebene: "google", start: wienerZeit("2026-12-15", "19:00"), ende: wienerZeit("2026-12-15", "20:00"),
        notiz: "Klassenzimmer 3b", erstellerId: team.alex, googleId: "g1",
      });
      const fremd = (await datenLesen(await zugriffVon(team.mia), VON, BIS, JETZT)).eintraege[0];
      expect(fremd).toMatchObject({ titel: "Beschäftigt", notiz: "", teilnehmer: [], beschaeftigt: true, darfAendern: false, ebene: "google", erstellerName: null });
      expect(JSON.stringify(fremd)).not.toContain("Elternabend");
      expect(JSON.stringify(fremd)).not.toContain("Klassenzimmer");
      const eigen = (await datenLesen(await zugriffVon(team.alex), VON, BIS, JETZT)).eintraege[0];
      expect(eigen).toMatchObject({ titel: "Elternabend (privat)", notiz: "Klassenzimmer 3b", beschaeftigt: false, darfAendern: false });
      // Google-Termine sind nur in Google änderbar
      const alex = await zugriffVon(team.alex);
      const id = (await db().select({ id: termin.id }).from(termin))[0]?.id ?? "";
      await expect(terminAendern(alex, id, eingabe())).rejects.toThrow(/nur dort änderbar/);
      await expect(terminLoeschen(alex, id)).rejects.toThrow(/nur dort änderbar/);
      await expect(notizSpeichern(alex, id, "x")).rejects.toThrow(/nur dort änderbar/);
      // Mias Termin-Id gibt sie gar nicht preis: Mia kann den Google-Termin von Alex nicht öffnen
      await expect(notizSpeichern(await zugriffVon(team.mia), id, "x")).rejects.toThrow(/gibt es nicht/);
    });

    it("Deadlines kommen aus Aufgaben-Fristen und Fristen, nur sichtbare und offene", async () => {
      const alex = await zugriffVon(team.alex);
      const a = await aufgabeAnlegen(alex, { titel: "Datenschutz-Text Bezahlen", frist: "2026-12-17", zustaendigId: team.alex });
      await aufgabeAnlegen(alex, { titel: "Ohne Frist" });
      await aufgabeAnlegen(alex, { titel: "Außerhalb", frist: "2027-03-01" });
      await db().insert(frist).values([
        { titel: "Antwort aws", datum: "2026-12-18", zustId: team.alex },
        { titel: "Schon erledigt", datum: "2026-12-18", zustId: team.alex, erledigt: true },
        { titel: "Frist von Jonas", datum: "2026-12-19", zustId: team.jonas },
      ]);
      const d = (await datenLesen(alex, VON, BIS, JETZT)).eintraege;
      expect(d.map((e) => [e.ebene, e.titel, e.tagVon])).toEqual([
        ["deadline", `PRE-${a.nummer} Datenschutz-Text Bezahlen`, "2026-12-17"],
        ["deadline", "Frist: Antwort aws", "2026-12-18"],
        ["deadline", "Frist: Frist von Jonas", "2026-12-19"],
      ]);
      expect(d[0]?.link).toMatch(/^\/aufgaben\?aufgabe=/);
      // Jonas hat kein Recht auf Förderungen: er sieht nur seine eigene Frist, aber alle sichtbaren Aufgaben
      const jonas = (await datenLesen(await zugriffVon(team.jonas), VON, BIS, JETZT)).eintraege;
      expect(jonas.map((e) => e.titel)).toEqual([`PRE-${a.nummer} Datenschutz-Text Bezahlen`, "Frist: Frist von Jonas"]);
      expect(jonas[1]?.link).toBeNull();
    });

    it("Ebenen ohne Daten sind einfach leer (keine Releases, ohne Social-Posts auch keine Posts)", async () => {
      const d = await datenLesen(await zugriffVon(team.alex), VON, BIS, JETZT);
      expect(d.eintraege).toEqual([]);
      expect(d.google).toMatchObject({ verbunden: false, mail: null });
    });
  });

  describe("Termine anlegen, ändern, löschen", () => {
    it("legt den Termin mit Teilnehmern, Ebene, Wiederholung, Erinnerung und Notiz an und protokolliert es", async () => {
      const alex = await zugriffVon(team.alex);
      const { id } = await terminAnlegen(alex, eingabe({ titel: "Weekly", wiederholung: "woche", erinnerungMin: 10, teilnehmer: [team.mia, team.jonas], notiz: "Agenda", ebene: "marketing" }));
      const [e] = (await datenLesen(alex, VON, BIS, JETZT)).eintraege;
      expect(e).toMatchObject({ id, titel: "Weekly", ebene: "marketing", wiederholung: "woche", erinnerungMin: 10, notiz: "Agenda", startUhr: "18:00", endeUhr: "19:00", tagVon: "2026-12-16", erstellerName: "Alex Hoebe" });
      expect(e?.teilnehmer.map((p) => p.name).sort()).toEqual(["Jonas Leitner", "Mia Berger"]);
      const p = await db().select().from(protokoll).where(eq(protokoll.art, "kalender"));
      expect(p.map((x) => x.was)).toEqual(["Termin angelegt"]);
      expect(p[0]?.werName).toBe("Alex Hoebe");
      // die Eingeladenen bekommen eine Benachrichtigung, Alex selbst nicht
      const b = await db().select().from(benachrichtigung).where(eq(benachrichtigung.art, "termin"));
      expect(b.map((x) => x.kontoId).sort()).toEqual([team.mia, team.jonas].sort());
    });

    it("wöchentliche Termine erscheinen in jeder folgenden Woche, aber nicht davor", async () => {
      const alex = await zugriffVon(team.alex);
      await terminAnlegen(alex, eingabe({ titel: "Weekly", wiederholung: "woche" }));
      expect(await titel(team.alex, "2026-12-21", "2026-12-27")).toEqual(["Weekly"]);
      expect(await titel(team.alex, "2027-01-04", "2027-01-10")).toEqual(["Weekly"]);
      expect(await titel(team.alex, "2026-12-07", "2026-12-13")).toEqual([]);
      const [spaeter] = (await datenLesen(alex, "2027-01-04", "2027-01-10", JETZT)).eintraege;
      // Bearbeiten bezieht sich auf die ganze Serie: der erste Tag bleibt der erste
      expect([spaeter?.tagVon, spaeter?.serieTagVon]).toEqual(["2027-01-06", "2026-12-16"]);
    });

    it("ganztägige Termine über mehrere Tage (Urlaub) stehen an jedem Tag", async () => {
      const lena = await zugriffVon(team.lena);
      await terminAnlegen(lena, eingabe({ titel: "Lena: Urlaub", ganztag: true, datum: "2026-12-23", bisDatum: "2027-01-06", start: null, ende: null, ebene: "abwesenheit" }));
      const mitte = (await datenLesen(lena, "2026-12-31", "2026-12-31", JETZT)).eintraege[0];
      expect(mitte).toMatchObject({ titel: "Lena: Urlaub", ganztag: true, tagVon: "2026-12-23", tagBis: "2027-01-06" });
      expect(await titel(team.lena, "2027-01-07", "2027-01-07")).toEqual([]);
      expect(await titel(team.lena, "2026-12-22", "2026-12-22")).toEqual([]);
    });

    it("ändert Titel, Zeit und Teilnehmer, protokolliert und meldet nur neu Eingeladene", async () => {
      const alex = await zugriffVon(team.alex);
      const { id } = await terminAnlegen(alex, eingabe({ teilnehmer: [team.mia] }));
      await terminAendern(alex, id, eingabe({ titel: "Neu", start: "20:00", ende: "21:00", teilnehmer: [team.mia, team.jonas] }));
      const [e] = (await datenLesen(alex, VON, BIS, JETZT)).eintraege;
      expect([e?.titel, e?.startUhr, e?.teilnehmer.length]).toEqual(["Neu", "20:00", 2]);
      expect((await db().select().from(benachrichtigung).where(eq(benachrichtigung.kontoId, team.mia))).filter((b) => b.art === "termin")).toHaveLength(1);
      expect((await db().select().from(benachrichtigung).where(eq(benachrichtigung.kontoId, team.jonas))).filter((b) => b.art === "termin")).toHaveLength(1);
      expect((await db().select().from(protokoll).where(eq(protokoll.was, "Termin geändert")))).toHaveLength(1);
    });

    it("löscht den Termin samt Eingeladenen und protokolliert; war er in Google, wird er dort beim nächsten Abgleich gelöscht", async () => {
      const alex = await zugriffVon(team.alex);
      const { id } = await terminAnlegen(alex, eingabe());
      await db().update(termin).set({ googleId: "g-abc" }).where(eq(termin.id, id));
      await terminLoeschen(alex, id);
      expect(await titel(team.alex)).toEqual([]);
      expect(await db().select().from(termin)).toHaveLength(0);
      const { googleLoeschung } = await import("@/lib/db/schema");
      expect((await db().select().from(googleLoeschung)).map((l) => l.googleId)).toEqual(["g-abc"]);
      expect((await db().select().from(protokoll).where(eq(protokoll.was, "Termin gelöscht")))).toHaveLength(1);
      await expect(terminLoeschen(alex, id)).rejects.toThrow(/gibt es nicht/);
    });

    it("Teilnehmer ohne Zugang zum Kalender werden abgelehnt", async () => {
      const alex = await zugriffVon(team.alex);
      await expect(terminAnlegen(alex, eingabe({ teilnehmer: [team.sarah] }))).rejects.toThrow(/Zugang zum Kalender/);
    });
  });

  describe("Schulzeit", () => {
    it("markiert Termine mit Alex während der Schulzeit, andere nicht", async () => {
      const mia = await zugriffVon(team.mia);
      await terminAnlegen(mia, eingabe({ titel: "Nachmittags mit Alex", start: "15:00", ende: "16:00", teilnehmer: [team.alex] }));
      await terminAnlegen(mia, eingabe({ titel: "Nachmittags ohne Alex", start: "15:00", ende: "16:00", teilnehmer: [team.jonas] }));
      await terminAnlegen(mia, eingabe({ titel: "Abends mit Alex", start: "17:00", ende: "18:00", teilnehmer: [team.alex] }));
      await terminAnlegen(mia, eingabe({ titel: "Samstag mit Alex", datum: "2026-12-19", start: "11:00", ende: "12:00", teilnehmer: [team.alex] }));
      const d = await datenLesen(mia, VON, BIS, JETZT);
      expect(Object.fromEntries(d.eintraege.map((e) => [e.titel, e.schule]))).toEqual({
        "Nachmittags mit Alex": true, "Nachmittags ohne Alex": false, "Abends mit Alex": false, "Samstag mit Alex": false,
      });
      expect(d.schulePersonen.map((p) => p.name)).toEqual(["Alex Hoebe"]);
    });
  });

  describe("Meeting-Notizen und Aufgabe aus Notiz", () => {
    it("speichert die Notiz am Termin", async () => {
      const mia = await zugriffVon(team.mia);
      const { id } = await terminAnlegen(mia, eingabe());
      await notizSpeichern(mia, id, "- Flyer drucken\n- Newsletter prüfen");
      expect((await datenLesen(mia, VON, BIS, JETZT)).eintraege[0]?.notiz).toBe("- Flyer drucken\n- Newsletter prüfen");
    });

    it("macht aus einer Zeile eine Aufgabe (ohne Aufzählungszeichen) mit Verweis auf den Termin", async () => {
      const mia = await zugriffVon(team.mia);
      const { id } = await terminAnlegen(mia, eingabe({ titel: "Marketing-Runde" }));
      const a = await aufgabeAusNotiz(mia, id, "- Flyer an 12 Schulen schicken");
      expect(a.nummer).toBeGreaterThanOrEqual(100);
      const { aufgabe } = await import("@/lib/db/schema");
      const [zeile] = await db().select().from(aufgabe).where(eq(aufgabe.id, a.id));
      expect(zeile).toMatchObject({ titel: "Flyer an 12 Schulen schicken", status: "eingang", zustaendigId: team.mia });
      expect(zeile?.beschreibung).toContain("Marketing-Runde");
      await expect(aufgabeAusNotiz(mia, id, "   -  ")).rejects.toThrow(/Zeile/);
    });

    it("braucht das Recht „Aufgaben“ (voll)", async () => {
      const alex = await zugriffVon(team.alex);
      const { id } = await terminAnlegen(alex, eingabe({ titel: "Mit Nora", teilnehmer: [] }));
      const nora = await zugriffVon(await kontoAnlegen("Nora Lesen", "nora@prepped.at", "lesen"));
      await expect(aufgabeAusNotiz(nora, id, "Etwas tun")).rejects.toThrow(/keine Berechtigung/);
    });
  });

  describe("Beispieldaten (Seed)", () => {
    it("legt erfundene Termine relativ zu heute an, nur einmal, und die Rechte gelten auch für sie", async () => {
      expect(await kalenderSeed(db() as never, "2026-12-16")).toEqual({ angelegt: 10 });
      expect(await kalenderSeed(db() as never, "2026-12-16")).toEqual({ angelegt: 0 });
      const alex = await titel(team.alex, "2026-12-14", "2026-12-20");
      expect(alex).toEqual(expect.arrayContaining(["Weekly Team-Call", "Sprint-Planung Prepped HQ", "Fokus: Datenschutz-Text Bezahlen", "Story „Matura-Countdown“", "Reel „Vergessenskurve“"]));
      // „Meine“ von Alex sieht Mia nicht; Sarah (Extern, Standard „keins“) sieht den Kalender gar nicht
      expect(await titel(team.mia, "2026-12-14", "2026-12-20")).not.toContain("Fokus: Datenschutz-Text Bezahlen");
      expect(await titel(team.lena, "2026-12-31", "2026-12-31")).toContain("Lena Kraus: Urlaub");
    });
  });

  describe("Heute", () => {
    it("zeigt die heutigen Termine, Google-Termine anderer als „Beschäftigt“, keine Fristen", async () => {
      const mia = await zugriffVon(team.mia);
      await terminAnlegen(mia, eingabe({ titel: "Story „Matura-Countdown“", ebene: "social", start: "18:00", ende: "18:30" }));
      await terminAnlegen(mia, eingabe({ titel: "Morgen", datum: "2026-12-17" }));
      await terminAnlegen(mia, eingabe({ titel: "Nur Mia", ebene: "meine", start: "13:00", ende: "14:00" }));
      await db().insert(termin).values({ quelle: "google", titel: "Zahnarzt", ebene: "google", start: wienerZeit("2026-12-16", "08:00"), ende: wienerZeit("2026-12-16", "09:00"), erstellerId: team.mia, googleId: "g2" });
      await db().insert(frist).values({ titel: "Frist heute", datum: "2026-12-16", zustId: team.alex });
      const alex = await termineHeute(await zugriffVon(team.alex), JETZT);
      expect(alex.termine.map((t) => [t.titel, t.zeit, t.vorbei])).toEqual([["Beschäftigt", "08:00–09:00", true], ["Story „Matura-Countdown“", "18:00–18:30", false]]);
      expect(alex.darfSchreiben).toBe(true);
      const miaHeute = await termineHeute(mia, JETZT);
      expect(miaHeute.termine.map((t) => t.titel)).toEqual(["Zahnarzt", "Nur Mia", "Story „Matura-Countdown“"]);
      const sarah = await termineHeute(await zugriffVon(team.sarah), JETZT);
      expect(sarah).toEqual({ termine: [], darfSeite: false, darfSchreiben: false });
    });

    it("der Satz unter der Überschrift nennt Termine von heute und die nächste Frist", async () => {
      const alex = await zugriffVon(team.alex);
      await terminAnlegen(alex, eingabe({ titel: "Story", start: "18:00", ende: "18:30" }));
      await db().insert(frist).values({ titel: "Antwort aws", datum: "2026-12-18", zustId: team.alex });
      expect(await satzFuer(alex, JETZT)).toBe("Heute noch: 18:00 Story. Nächste Frist: Antwort aws, Fr 18.12.");
      expect(await satzFuer(await zugriffVon(team.jonas), JETZT)).toBe("Heute noch: 18:00 Story.");
    });
  });

  describe("Erinnerung", () => {
    it("erinnert Ersteller:in und Eingeladene einmal, rechtzeitig vor dem Beginn", async () => {
      const alex = await zugriffVon(team.alex);
      await terminAnlegen(alex, eingabe({ titel: "Call", start: "18:00", ende: "19:00", erinnerungMin: 60, teilnehmer: [team.mia] }));
      expect(await termineErinnern(new Date("2026-12-16T15:30:00Z"))).toBe(0); // 16:30 Wiener Zeit: noch zu früh
      expect(await termineErinnern(new Date("2026-12-16T16:05:00Z"))).toBe(2); // 17:05: Alex und Mia
      expect(await termineErinnern(new Date("2026-12-16T16:20:00Z"))).toBe(0); // schon erinnert
      expect(await db().select().from(terminErinnerung)).toHaveLength(1);
      const b = (await db().select().from(benachrichtigung)).filter((x) => x.text.startsWith("Um ") && x.art === "termin");
      expect(b.map((x) => x.kontoId).sort()).toEqual([team.alex, team.mia].sort());
      expect(b[0]?.text).toBe("Um 18:00 Uhr: Call");
    });

    it("erinnert bei wöchentlichen Terminen für jedes Vorkommen neu und nicht ohne Erinnerung", async () => {
      const alex = await zugriffVon(team.alex);
      await terminAnlegen(alex, eingabe({ titel: "Weekly", wiederholung: "woche", erinnerungMin: 10 }));
      await terminAnlegen(alex, eingabe({ titel: "Ohne", erinnerungMin: 0 }));
      expect(await termineErinnern(new Date("2026-12-16T16:55:00Z"))).toBe(1);
      expect(await termineErinnern(new Date("2026-12-23T16:55:00Z"))).toBe(1);
      expect(await termineErinnern(new Date("2026-12-23T16:56:00Z"))).toBe(0);
    });
  });
});

describe("Eingabe-Prüfung (zod)", () => {
  it("lehnt falsche Eingaben mit deutschem Text ab", () => {
    const fehler = (e: object) => { const p = terminEingabe.safeParse({ titel: "T", datum: "2026-12-16", start: "18:00", ende: "19:00", ebene: "team", ...e }); return p.success ? null : p.error.issues[0]?.message; };
    expect(fehler({ titel: "  " })).toBe("Der Termin braucht einen Titel.");
    expect(fehler({ datum: "16.12.2026" })).toBe("Bitte ein Datum angeben.");
    expect(fehler({ datum: "2026-02-31" })).toBe("Dieses Datum gibt es nicht.");
    expect(fehler({ ende: "17:00" })).toBe("Das Ende muss nach dem Start liegen.");
    expect(fehler({ start: null })).toBe("Bitte eine Startzeit angeben.");
    expect(fehler({ start: "25:00" })).toBe("Bitte eine Uhrzeit angeben (z. B. 18:00).");
    expect(fehler({ ebene: "google" })).toBeTruthy();
    expect(fehler({ wiederholung: "taeglich" })).toBeTruthy();
    expect(fehler({ erinnerungMin: 5 })).toBe("Diese Erinnerung gibt es nicht.");
    expect(fehler({ teilnehmer: ["kein-uuid"] })).toBe("Das ist keine gültige Angabe.");
    expect(fehler({ notiz: "x".repeat(5001) })).toBe("Höchstens 5000 Zeichen.");
    expect(fehler({ ganztag: true, start: null, ende: null, bisDatum: "2026-12-15" })).toBe("Das Ende liegt vor dem Anfang.");
  });

  it("erlaubt Ganztägiges ohne Uhrzeit und Termine über Mitternacht", () => {
    expect(terminEingabe.safeParse({ titel: "T", datum: "2026-12-16", ganztag: true, ebene: "abwesenheit" }).success).toBe(true);
    expect(terminEingabe.safeParse({ titel: "T", datum: "2026-12-16", bisDatum: "2026-12-17", start: "22:00", ende: "02:00", ebene: "team" }).success).toBe(true);
  });
});

import { and, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { db, schliesseDb } from "@/lib/db";
import { aufgabe, benachrichtigung, dsgvoFrist, einstellung, kennzahlSpeicher, notfallEinsicht, preppedAlarm, protokoll, rolleRecht, zahlenGrenze } from "@/lib/db/schema";
import { heuteKennzahlen } from "@/lib/heute-kennzahlen";
import { kennzahlenLesen, preppedHttpSetzen } from "@/lib/integrationen/prepped";
import { sentryHttpSetzen } from "@/lib/integrationen/sentry";
import { kontoAktion } from "@/lib/nutzer/aktionen";
import { datenschutzSeite, kontenSeite, kontoPanel } from "@/lib/nutzer/lesen";
import { einsichtBeenden, einsichtStarten } from "@/lib/nutzer/notfall";
import { preppedAbgleichen } from "@/lib/prepped-abgleich";
import { kennzahlenSchema } from "@/lib/prepped-vertrag";
import { entwurfSpeichern } from "@/lib/serverstatus/entwurf";
import { hqStatus, serverDaten, updateStatusParsen } from "@/lib/serverstatus/lesen";
import { zahlenDaten } from "@/lib/zahlen/lesen";
import { aufgabeAusSentry, budgetSetzen, tageslimitSetzen } from "@/lib/zahlen/schreiben";
import { mitSpeicher, speicherSchreiben } from "@/lib/zahlen/speicher";
import { datenbankDa, datenbankZuruecksetzen, kontoAnlegen, rolleId, teamAnlegen, zugriffVon } from "@/test/db-hilfe";
import { KENNZAHLEN, KI_KOSTEN, neuesPreppedMock, SCHLUESSEL } from "@/test/prepped-mock";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Etappe 6 mit echter Datenbank und nachgebautem Prepped: Rechte je Rolle (Social Media sieht keine einzige Konto-Zeile), Aktionen mit
 * Protokoll, Notfall-Einsicht, Zwischenspeicher, Alarme, Datenschutz-Fristen. Alle Personen sind erfunden (entwurf/BRIEF.md).
 */
describe.skipIf(!datenbankDa)("Anbindung an Prepped (mit Datenbank)", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;
  let alt: NodeJS.ProcessEnv;
  afterAll(schliesseDb);
  beforeEach(async () => {
    alt = { ...process.env };
    process.env.PREPPED_HQ_SCHLUESSEL = SCHLUESSEL;
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
  });
  afterEach(() => { preppedHttpSetzen(); sentryHttpSetzen(); process.env = alt; });

  const mock = (opt: Parameters<typeof neuesPreppedMock>[0] = {}) => { const m = neuesPreppedMock(opt); preppedHttpSetzen(m.handler); return m; };
  const protokollZeilen = async () => (await db().select().from(protokoll).where(eq(protokoll.art, "prepped"))).map((p) => `${p.werName} | ${p.was} | ${p.ziel}`);

  describe("Rechte je Rolle: Prepped-Nutzer", () => {
    it("Social Media (Mia) bekommt in keiner Funktion eine Konto-Zeile, und es geht nicht einmal ein Aufruf an Prepped raus", async () => {
      const m = mock();
      const mia = await zugriffVon(team.mia);
      await expect(kontenSeite(mia, {})).rejects.toThrow(/keine Berechtigung/);
      await expect(kontoPanel(mia, "k-2481")).rejects.toThrow(/keine Berechtigung/);
      await expect(datenschutzSeite(mia)).rejects.toThrow(/keine Berechtigung/);
      await expect(kontoAktion(mia, { aktion: "passwort-link", kontoId: "k-2481", bestaetigt: true })).rejects.toThrow(/keine Berechtigung/);
      await expect(einsichtStarten(mia, { kontoId: "k-2481", grund: "Verdacht auf Missbrauch", bestaetigt: true })).rejects.toThrow();
      expect(m.aufrufe).toHaveLength(0);
    });

    it("Extern (Sarah) und „Nur lesen“ haben ebenfalls keinen Zugriff", async () => {
      const m = mock();
      for (const z of [await zugriffVon(team.sarah), await zugriffVon(await kontoAnlegen("Nora Lesen", "nora@prepped.at", "lesen"))]) {
        await expect(kontenSeite(z, {})).rejects.toThrow(/keine Berechtigung/);
      }
      expect(m.aufrufe).toHaveLength(0);
    });

    it("Entwicklung (Jonas) darf lesen, aber nichts ändern; Support (Lena) und Owner (Alex) lesen die Liste", async () => {
      mock();
      const jonas = await zugriffVon(team.jonas);
      const s = await kontenSeite(jonas, {});
      expect(s.darfSchreiben).toBe(false);
      expect(s.antwort.zustand).toBe("ok");
      await expect(kontoAktion(jonas, { aktion: "passwort-link", kontoId: "k-2481", bestaetigt: true })).rejects.toThrow(/keine Berechtigung/);
      for (const wer of [team.lena, team.alex]) {
        const r = await kontenSeite(await zugriffVon(wer), { suche: "fuchs" });
        expect(r.antwort.zustand === "ok" && r.antwort.daten.konten.length).toBe(2);
      }
    });

    it("ohne Schlüssel: „nicht verbunden“, keine erfundenen Konten", async () => {
      delete process.env.PREPPED_HQ_SCHLUESSEL;
      const m = mock();
      const r = await kontenSeite(await zugriffVon(team.lena), {});
      expect(r.antwort.zustand).toBe("nicht_verbunden");
      expect(m.aufrufe).toHaveLength(0);
    });

    it("Konto-Panel: unter 14 ohne Nutzung, Panel zeigt nie Inhalte, nur Support-Aktionen je Rolle", async () => {
      mock({ u14MitNutzung: true });
      const lena = await kontoPanel(await zugriffVon(team.lena), "k-77");
      expect(lena.antwort.zustand === "ok" && lena.antwort.daten.nutzung).toBeNull();
      expect(lena.aktionen).toEqual(["passwort-link"]);
      expect(lena.einsichten).toEqual([]);
      const alex = await kontoPanel(await zugriffVon(team.alex), "k-2481");
      expect(alex.aktionen).toEqual(["passwort-link", "sperren", "entsperren", "tutor-limit"]);
      expect(JSON.stringify(alex)).not.toMatch(/tutorChat|lernseite[n]?":\[/);
    });
  });

  describe("Aktionen auf Konten", () => {
    const pw = { aktion: "passwort-link", kontoId: "k-2481", bestaetigt: true } as const;

    it("Support schickt den Passwort-Link: Aufruf mit Akteur, Eintrag im Protokoll mit der Nummer", async () => {
      const m = mock();
      const r = await kontoAktion(await zugriffVon(team.lena), pw);
      expect(r.hinweis).toContain("Passwort-Link");
      const a = m.aufrufe.at(-1)!;
      expect(a.pfad).toBe("/api/intern/hq/aktionen/passwort-link");
      expect(a.kopf["x-hq-akteur"]).toBe(team.lena);
      expect(await protokollZeilen()).toEqual(["Lena Kraus | Passwort-Link schicken | Konto #2481"]);
    });

    it("ohne Bestätigung passiert nichts", async () => {
      const m = mock();
      await expect(kontoAktion(await zugriffVon(team.lena), { ...pw, bestaetigt: false })).rejects.toThrow(/bestätige/);
      await expect(kontoAktion(await zugriffVon(team.lena), { aktion: pw.aktion, kontoId: pw.kontoId })).rejects.toThrow(/bestätige/);
      expect(m.aufrufe.filter((a) => a.methode === "POST")).toHaveLength(0);
    });

    it("Support darf nicht sperren, entsperren oder das Tutor-Limit ändern; Admin ebenso nicht (nur Owner)", async () => {
      const m = mock();
      const admin = await zugriffVon(await kontoAnlegen("Ada Admin", "ada@prepped.at", "admin"));
      for (const z of [await zugriffVon(team.lena), admin]) {
        await expect(kontoAktion(z, { aktion: "sperren", kontoId: "k-2481", bestaetigt: true, grund: "Verdacht auf Missbrauch" })).rejects.toThrow(/nur der Owner/);
        await expect(kontoAktion(z, { aktion: "tutor-limit", kontoId: "k-2481", bestaetigt: true, tutorLimitTag: 5 })).rejects.toThrow(/nur der Owner/);
      }
      expect(m.aufrufe.filter((a) => a.methode === "POST")).toHaveLength(0);
    });

    it("Owner sperrt mit Pflicht-Grund, setzt das Tutor-Limit; schon gesperrte Konten lassen sich nicht nochmal sperren", async () => {
      const m = mock();
      const alex = await zugriffVon(team.alex);
      await expect(kontoAktion(alex, { aktion: "sperren", kontoId: "k-2481", bestaetigt: true })).rejects.toThrow(/Grund/);
      await expect(kontoAktion(alex, { aktion: "sperren", kontoId: "k-2481", bestaetigt: true, grund: "kurz" })).rejects.toThrow(/Grund/);
      await kontoAktion(alex, { aktion: "sperren", kontoId: "k-2481", bestaetigt: true, grund: "Verdacht auf Missbrauch" });
      await kontoAktion(alex, { aktion: "tutor-limit", kontoId: "k-2481", bestaetigt: true, tutorLimitTag: 10 });
      expect(m.aufrufe.filter((a) => a.methode === "POST").map((a) => a.body)).toEqual([
        { kontoId: "k-2481", grund: "Verdacht auf Missbrauch" },
        { kontoId: "k-2481", tutorLimitTag: 10 },
      ]);
      expect(await protokollZeilen()).toEqual(["Alex Hoebe | Konto sperren | Konto #2481: Verdacht auf Missbrauch", "Alex Hoebe | Tutor-Limit ändern | Konto #2481: 10 pro Tag"]);
      await expect(kontoAktion(alex, { aktion: "entsperren", kontoId: "k-2481", bestaetigt: true, grund: "Alles geklärt, entsperren" })).rejects.toThrow(/nicht gesperrt/);
    });

    it("lehnt Prepped die Aktion ab, steht „fehlgeschlagen“ im Protokoll und die Person bekommt den Grund", async () => {
      mock({ aktionFehler: "passwort-link" });
      await expect(kontoAktion(await zugriffVon(team.lena), pw)).rejects.toThrow(/Aktion abgelehnt/);
      expect(await protokollZeilen()).toEqual(["Lena Kraus | Passwort-Link schicken fehlgeschlagen | Konto #2481"]);
    });

    it("ist Prepped nicht verbunden, wird nichts ausgeführt", async () => {
      delete process.env.PREPPED_HQ_SCHLUESSEL;
      const m = mock();
      await expect(kontoAktion(await zugriffVon(team.lena), pw)).rejects.toThrow(/nicht verbunden/);
      expect(m.aufrufe).toHaveLength(0);
    });
  });

  describe("Notfall-Einsicht", () => {
    const eingabe = { kontoId: "k-2481", grund: "Meldung über Gefährdung, Verdacht auf Grooming", bestaetigt: true };

    it("nur der Owner: Admin, Support, Entwicklung und Social Media werden abgewiesen, ohne dass Prepped etwas hört", async () => {
      const m = mock();
      const admin = await zugriffVon(await kontoAnlegen("Ada Admin", "ada@prepped.at", "admin"));
      for (const z of [admin, await zugriffVon(team.lena), await zugriffVon(team.jonas), await zugriffVon(team.mia)]) {
        await expect(einsichtStarten(z, eingabe)).rejects.toThrow();
      }
      expect(m.aufrufe).toHaveLength(0);
      expect(await db().select().from(notfallEinsicht)).toHaveLength(0);
    });

    it("braucht einen Grund (mindestens 10 Zeichen), eine Bestätigung und eine Dauer von höchstens 120 Minuten", async () => {
      mock();
      const alex = await zugriffVon(team.alex);
      await expect(einsichtStarten(alex, { ...eingabe, grund: "" })).rejects.toThrow(/Grund/);
      await expect(einsichtStarten(alex, { ...eingabe, grund: "zu kurz" })).rejects.toThrow(/Grund/);
      await expect(einsichtStarten(alex, { ...eingabe, bestaetigt: false })).rejects.toThrow(/bestätige/);
      await expect(einsichtStarten(alex, { ...eingabe, dauerMin: 121 })).rejects.toThrow(/Höchstens 120/);
      expect(await db().select().from(notfallEinsicht)).toHaveLength(0);
    });

    it("öffnet befristet (Standard 30 Minuten), ruft Prepped mit Grund und Akteur auf, schreibt ins HQ-Protokoll, und eine zweite Einsicht für dasselbe Konto wird abgelehnt", async () => {
      const m = mock();
      const alex = await zugriffVon(team.alex);
      const jetzt = new Date();
      await einsichtStarten(alex, eingabe, jetzt);
      const [e] = await db().select().from(notfallEinsicht);
      expect(e).toMatchObject({ kontoNummer: "#2481", vonName: "Alex Hoebe", adminPfad: "/admin/einsicht/e-1", beendetAm: null });
      expect(e!.bis.getTime() - jetzt.getTime()).toBe(30 * 60_000);
      const a = m.aufrufe.at(-1)!;
      expect(a.body).toEqual({ kontoId: "k-2481", grund: eingabe.grund, dauerMin: 30 });
      expect(a.kopf["x-hq-akteur"]).toBe(team.alex);
      expect((await protokollZeilen())[0]).toMatch(/^Alex Hoebe \| Notfall-Einsicht geöffnet \| Konto #2481, bis \d\d:\d\d: Meldung über Gefährdung/);
      await expect(einsichtStarten(alex, eingabe, jetzt)).rejects.toThrow(/läuft schon/);

      const panel = await kontoPanel(alex, "k-2481", jetzt);
      expect(panel.aktiveEinsicht).toMatchObject({ aktiv: true, adminPfad: "/admin/einsicht/e-1" });
      // Jonas und Lena sehen die Einsichten gar nicht erst (nur Owner)
      expect((await kontoPanel(await zugriffVon(team.lena), "k-2481", jetzt)).einsichten).toEqual([]);
    });

    it("endet von selbst: nach Ablauf ist sie nicht mehr aktiv, auch ohne „beenden“", async () => {
      mock();
      const alex = await zugriffVon(team.alex);
      const jetzt = new Date();
      await einsichtStarten(alex, { ...eingabe, dauerMin: 15 }, jetzt);
      expect((await kontoPanel(alex, "k-2481", new Date(jetzt.getTime() + 14 * 60_000))).aktiveEinsicht).not.toBeNull();
      const spaeter = await kontoPanel(alex, "k-2481", new Date(jetzt.getTime() + 15 * 60_000 + 1));
      expect(spaeter.aktiveEinsicht).toBeNull();
      expect(spaeter.einsichten[0]!.aktiv).toBe(false);
      // danach darf eine neue Einsicht geöffnet werden
      await expect(einsichtStarten(alex, eingabe, new Date(jetzt.getTime() + 16 * 60_000))).resolves.toBeDefined();
    });

    it("Prepped meldet eine längere Dauer: das HQ begrenzt trotzdem auf die gewählte", async () => {
      mock({ antworten: { "/api/intern/hq/aktionen/notfall-einsicht-start": () => Response.json({ stand: "2026-12-20T10:00:00Z", daten: { ok: true, einsichtId: "e-9", bis: "2099-01-01T00:00:00Z" } }) } });
      const jetzt = new Date();
      await einsichtStarten(await zugriffVon(team.alex), { ...eingabe, dauerMin: 20 }, jetzt);
      const [e] = await db().select().from(notfallEinsicht);
      expect(e!.bis.getTime() - jetzt.getTime()).toBe(20 * 60_000);
    });

    it("„Einsicht jetzt beenden“ meldet es an Prepped und schreibt ins Protokoll; scheitert Prepped, bleibt sie sichtbar aktiv", async () => {
      const m = mock();
      const alex = await zugriffVon(team.alex);
      await einsichtStarten(alex, eingabe);
      const [e] = await db().select().from(notfallEinsicht);
      await expect(einsichtBeenden(await zugriffVon(team.lena), { id: e!.id })).rejects.toThrow();
      mock({ aktionFehler: "notfall-einsicht-ende" });
      await expect(einsichtBeenden(alex, { id: e!.id })).rejects.toThrow(/endet spätestens/);
      expect((await db().select().from(notfallEinsicht))[0]!.beendetAm).toBeNull();
      const m2 = mock();
      await einsichtBeenden(alex, { id: e!.id });
      expect((await db().select().from(notfallEinsicht))[0]!.beendetAm).not.toBeNull();
      expect(m2.aufrufe.at(-1)!.pfad).toBe("/api/intern/hq/aktionen/notfall-einsicht-ende");
      const zeilen = await protokollZeilen();
      expect(zeilen.some((z) => z.includes("Notfall-Einsicht beendet"))).toBe(true);
      expect(zeilen.some((z) => z.includes("konnte nicht beendet werden"))).toBe(true);
      void m;
    });

    it("öffnet Prepped die Einsicht nicht, bleibt im HQ nichts offen, aber der Versuch steht im Protokoll", async () => {
      mock({ aktionFehler: "notfall-einsicht-start" });
      await expect(einsichtStarten(await zugriffVon(team.alex), eingabe)).rejects.toThrow(/nicht geöffnet/);
      expect(await db().select().from(notfallEinsicht)).toHaveLength(0);
      expect((await protokollZeilen())[0]).toContain("Notfall-Einsicht nicht geöffnet");
    });
  });

  describe("Zwischenspeicher", () => {
    const holen = (tage: 30 = 30) => kennzahlenLesen(tage);

    it("frisch aus dem Speicher ohne Aufruf; „Aktualisieren“ ruft neu; Fehler zeigt den letzten Stand als veraltet", async () => {
      const m = mock();
      const erste = await mitSpeicher("kennzahlen:30", kennzahlenSchema, () => holen());
      expect(erste).toMatchObject({ zustand: "ok", aus: "live", beispiel: false });
      const zweite = await mitSpeicher("kennzahlen:30", kennzahlenSchema, () => holen());
      expect(zweite).toMatchObject({ zustand: "ok", aus: "speicher" });
      expect(m.aufrufe).toHaveLength(1);
      await mitSpeicher("kennzahlen:30", kennzahlenSchema, () => holen(), { erzwingen: true });
      expect(m.aufrufe).toHaveLength(2);
      preppedHttpSetzen(async () => { throw new Error("aus"); });
      const alt = await mitSpeicher("kennzahlen:30", kennzahlenSchema, () => holen(), { erzwingen: true });
      expect(alt).toMatchObject({ zustand: "veraltet", stand: "2026-12-20T10:00:00.000Z" });
      expect(alt.zustand === "veraltet" && alt.daten.konten.gesamt).toBe(KENNZAHLEN.konten.gesamt);
    });

    it("ohne Speicher und mit Fehler: Fehlerzustand; ohne Schlüssel: nicht verbunden (auch wenn echte Zahlen gespeichert waren)", async () => {
      preppedHttpSetzen(async () => { throw new Error("aus"); });
      expect((await mitSpeicher("kennzahlen:30", kennzahlenSchema, () => holen())).zustand).toBe("fehler");
      await speicherSchreiben("kennzahlen:30", KENNZAHLEN, "2026-12-20T10:00:00Z");
      delete process.env.PREPPED_HQ_SCHLUESSEL;
      expect((await mitSpeicher("kennzahlen:30", kennzahlenSchema, () => holen(), { erzwingen: true })).zustand).toBe("nicht_verbunden");
    });

    it("Beispieldaten aus dem Seed bleiben ohne Schlüssel sichtbar, klar als Beispiel markiert, und weichen echten Zahlen sofort", async () => {
      await speicherSchreiben("kennzahlen:30", KENNZAHLEN, "2026-12-20T10:00:00Z", true);
      delete process.env.PREPPED_HQ_SCHLUESSEL;
      expect(await mitSpeicher("kennzahlen:30", kennzahlenSchema, () => holen())).toMatchObject({ zustand: "ok", beispiel: true });
      process.env.PREPPED_HQ_SCHLUESSEL = SCHLUESSEL;
      mock();
      expect(await mitSpeicher("kennzahlen:30", kennzahlenSchema, () => holen())).toMatchObject({ zustand: "ok", beispiel: false, aus: "live" });
      expect((await db().select().from(kennzahlSpeicher))[0]!.beispiel).toBe(false);
    });

    it("ein kaputter Speicher-Eintrag (altes Format) wird ignoriert statt angezeigt", async () => {
      await speicherSchreiben("kennzahlen:30", { alt: true }, "2026-12-20T10:00:00Z");
      const m = mock();
      expect(await mitSpeicher("kennzahlen:30", kennzahlenSchema, () => holen())).toMatchObject({ zustand: "ok", aus: "live" });
      expect(m.aufrufe).toHaveLength(1);
    });
  });

  describe("Zahlen: Rechte, Grenzen, Aufgabe aus Sentry", () => {
    it("Social Media darf Zahlen lesen (nur Summen), aber keine Grenzen ändern; Extern gar nichts", async () => {
      mock();
      const mia = await zugriffVon(team.mia);
      const d = await zahlenDaten(mia, 30);
      expect(d.darfSchreiben).toBe(false);
      expect(d.kennzahlen.zustand).toBe("ok");
      await expect(budgetSetzen(mia, { wochenbudget: 100, warnschwelle: 80 })).rejects.toThrow(/keine Berechtigung/);
      await expect(zahlenDaten(await zugriffVon(team.sarah), 30)).rejects.toThrow(/keine Berechtigung/);
    });

    it("Owner setzt Wochenbudget, Warnschwelle und Tageslimit; Eingaben werden geprüft; alles steht im Protokoll", async () => {
      mock();
      const alex = await zugriffVon(team.alex);
      await expect(budgetSetzen(alex, { wochenbudget: 0, warnschwelle: 80 })).rejects.toThrow(/größer als 0/);
      await expect(budgetSetzen(alex, { wochenbudget: 50, warnschwelle: 5 })).rejects.toThrow(/Warnschwelle/);
      await budgetSetzen(alex, { wochenbudget: 50, warnschwelle: 70 });
      await tageslimitSetzen(alex, "erklaerung", 5);
      expect((await zahlenDaten(alex, 30)).grenzen).toEqual({ wochenbudget: 50, warnschwelle: 70, tageslimits: { erklaerung: 5 } });
      await tageslimitSetzen(alex, "erklaerung", null);
      expect((await zahlenDaten(alex, 30)).grenzen.tageslimits).toEqual({});
      expect((await protokollZeilen()).map((z) => z.split(" | ")[1])).toEqual(["KI-Wochenbudget geändert", "KI-Tageslimit geändert", "KI-Tageslimit entfernt"]);
    });

    it("„Aufgabe anlegen“ aus Sentry: Owner ja (PRE-Nummer, Link in der Beschreibung), Extern nein", async () => {
      const p = { titel: "TypeError: x is undefined", ort: "app/api/x", anzahl: 412, link: "https://sentry.io/issues/1/" };
      const r = await aufgabeAusSentry(await zugriffVon(team.alex), p);
      expect(r.nummer).toBeGreaterThanOrEqual(100);
      const [a] = await db().select().from(aufgabe).where(eq(aufgabe.id, r.id));
      expect(a).toMatchObject({ titel: "Sentry: TypeError: x is undefined", prio: "hoch" });
      expect(a!.beschreibung).toContain("https://sentry.io/issues/1/");
      await expect(aufgabeAusSentry(await zugriffVon(team.sarah), p)).rejects.toThrow(/keine Berechtigung/);
    });
  });

  describe("Heute und Server & Status", () => {
    it("Heute: Extern ohne Recht „Zahlen“ bekommt keine Leiste; Jonas sieht ohne Schlüssel „nicht verbunden“ (keine Zahlen)", async () => {
      delete process.env.PREPPED_HQ_SCHLUESSEL;
      expect(await heuteKennzahlen(await zugriffVon(team.sarah), 7)).toBeNull();
      const j = await heuteKennzahlen(await zugriffVon(team.jonas), 7);
      expect(j?.kennzahlen.zustand).toBe("nicht_verbunden");
      expect(j?.ki.zustand).toBe("nicht_verbunden");
      expect(j?.sentry.zustand).toBe("nicht_verbunden");
    });

    it("Heute mit Verbindung: echte Summen aus Prepped, Zeitraum wird weitergegeben", async () => {
      const m = mock();
      const h = await heuteKennzahlen(await zugriffVon(team.jonas), 90);
      expect(h?.kennzahlen.zustand === "ok" && h.kennzahlen.daten.konten.gesamt).toBe(2900);
      expect(m.aufrufe.find((a) => a.pfad.endsWith("/kennzahlen"))!.query.tage).toBe("90");
    });

    it("Server & Status: nur Owner, Admin und Entwicklung; Support, Social und Extern nicht", async () => {
      mock();
      await expect(serverDaten(await zugriffVon(team.jonas))).resolves.toMatchObject({ darfSchreiben: true });
      await expect(serverDaten(await zugriffVon(team.alex))).resolves.toMatchObject({ darfSchreiben: true });
      for (const w of [team.lena, team.mia, team.sarah]) await expect(serverDaten(await zugriffVon(w))).rejects.toThrow(/keine Berechtigung/);
    });

    it("Server: HQ-Quellen aus backups/.update-status und den Sicherungsdateien (nichts erfunden); fehlt der Ordner, steht dort „keine Angabe“", async () => {
      const ordner = mkdtempSync(join(tmpdir(), "hq-backups-"));
      writeFileSync(join(ordner, ".update-status"), "ZEIT=2026-12-20T03:35:00+01:00\nOK=1\nCOMMIT=a1b2c3d\nDAUER=94\nTEXT=Update eingespielt\n");
      writeFileSync(join(ordner, "db_2026-12-20.dump.enc"), Buffer.alloc(2 * 1024 * 1024));
      const s = await hqStatus(new Date(), { HQ_BACKUPS: ordner } as unknown as NodeJS.ProcessEnv);
      expect(s.datenbank.ok).toBe(true);
      expect(s.update).toEqual({ zeit: "2026-12-20T02:35:00.000Z", ok: true, commit: "a1b2c3d", dauerSek: 94, text: "Update eingespielt" });
      expect(s.backup).toMatchObject({ groesseMb: 2, anzahl: 1 });
      const leer = await hqStatus(new Date(), { HQ_BACKUPS: join(ordner, "gibt-es-nicht") } as unknown as NodeJS.ProcessEnv);
      expect(leer.update).toBeNull();
      expect(leer.backup).toBeNull();
    });

    it("updateStatusParsen: gescheiterte Updates und leere Dateien", () => {
      expect(updateStatusParsen("ZEIT=2026-12-20T03:35:00+01:00\nOK=0\nCOMMIT=abc\nDAUER=5\nTEXT=Abgebrochen in Zeile 40")).toMatchObject({ ok: false, text: "Abgebrochen in Zeile 40" });
      expect(updateStatusParsen("")).toBeNull();
    });

    it("Störungsbanner: nur Entwurf, nur mit Recht „Server“ voll (Support nie, Entwicklung nur bei „voll“), Eingaben geprüft, im Protokoll", async () => {
      await expect(entwurfSpeichern(await zugriffVon(team.lena), { art: "wartung", ziel: "app", text: "Wartung heute Nacht" })).rejects.toThrow(/keine Berechtigung/);
      await db().update(rolleRecht).set({ stufe: "lesen" }).where(and(eq(rolleRecht.rolleId, await rolleId("entwicklung")), eq(rolleRecht.bereich, "server")));
      await expect(entwurfSpeichern(await zugriffVon(team.jonas), { art: "wartung", ziel: "app", text: "Wartung heute Nacht" })).rejects.toThrow(/keine Berechtigung/);
      const alex = await zugriffVon(team.alex);
      await expect(entwurfSpeichern(alex, { art: "wartung", ziel: "app", text: "ab" })).rejects.toThrow(/Satz/);
      await expect(entwurfSpeichern(alex, { art: "bunt", ziel: "app", text: "Wartung heute Nacht" })).rejects.toThrow();
      await entwurfSpeichern(alex, { art: "wartung", ziel: "beides", text: "Wartung heute Nacht von 2 bis 3 Uhr" });
      expect((await serverDaten(alex)).entwurf).toMatchObject({ art: "wartung", ziel: "beides" });
      expect((await db().select().from(einstellung).where(eq(einstellung.schluessel, "stoerung_entwurf")))).toHaveLength(1);
    });
  });

  describe("Datenschutz-Anfragen und Abgleich (Worker)", () => {
    const jetzt = new Date("2026-12-20T10:00:00Z");

    it("30 Tage ab Eingang, sortiert nach Frist, überfällige zuerst, Erledigte am Ende; Frist bleibt stabil", async () => {
      mock();
      const s = await datenschutzSeite(await zugriffVon(team.lena), jetzt);
      expect(s.zeilen.map((z) => [z.id, z.fristAm, z.stufe])).toEqual([["ds-2", "2026-12-10", "ueberfaellig"], ["ds-1", "2026-12-31", "ok"], ["ds-3", "2026-12-01", "erledigt"]]);
      expect(s.zeilen[0]!.tage).toBe(-10);
      await datenschutzSeite(await zugriffVon(team.lena), jetzt);
      expect(await db().select().from(dsgvoFrist)).toHaveLength(3);
      const [d3] = await db().select().from(dsgvoFrist).where(eq(dsgvoFrist.anfrageRef, "ds-3"));
      expect(d3!.erledigtAm).not.toBeNull();
    });

    it("Der Abgleich holt Zahlen, meldet Überschreitung genau einmal an Owner und Admin (nicht an Support), und ein zweiter Lauf meldet nichts doppelt", async () => {
      const admin = await kontoAnlegen("Ada Admin", "ada@prepped.at", "admin");
      mock({ antworten: { "/api/intern/hq/ki-kosten": { ...KI_KOSTEN, woche: { summe: 61, vorwoche: 29 }, heute: { erklaerung: 6, uebung: 0.5 } } } });
      await db().insert(zahlenGrenze).values([{ schluessel: "ki_tageslimit:erklaerung", wert: 5 }]);
      const r1 = await preppedAbgleichen(jetzt);
      expect(r1.aktualisiert).toBe(3);
      const texte = async (id: string) => (await db().select().from(benachrichtigung).where(and(eq(benachrichtigung.kontoId, id), eq(benachrichtigung.art, "alarm")))).map((b) => b.text).filter((t) => !t.startsWith("Datenschutz"));
      const alex = await texte(team.alex);
      expect(alex).toHaveLength(2);
      expect(alex.some((t) => t.startsWith("KI-Wochenbudget überschritten"))).toBe(true);
      expect(alex.some((t) => t.startsWith("Tageslimit erreicht"))).toBe(true);
      expect(await texte(admin)).toHaveLength(2);
      expect(await texte(team.lena)).toEqual([]);
      expect(await texte(team.mia)).toEqual([]);
      expect(r1.alarme).toBeGreaterThanOrEqual(2);
      const r2 = await preppedAbgleichen(jetzt);
      expect(r2.alarme).toBe(0);
      expect(await texte(team.alex)).toHaveLength(2);
      // am nächsten Tag darf wieder gemeldet werden (anderer Zeitraum)
      await preppedAbgleichen(new Date("2026-12-21T10:00:00Z"));
      expect(await texte(team.alex)).toHaveLength(4);
      expect((await db().select().from(preppedAlarm)).length).toBeGreaterThanOrEqual(4);
    });

    it("Unter der Schwelle gibt es keinen Alarm; ohne Schlüssel tut der Job nichts", async () => {
      mock();
      const r = await preppedAbgleichen(jetzt);
      // 38,20 von 60 € = 64 %: im Rahmen. Datenschutz: ds-2 ist überfällig, ds-1 noch nicht in den letzten 7 Tagen → ein Alarm
      expect((await db().select().from(benachrichtigung).where(eq(benachrichtigung.art, "alarm"))).map((b) => b.text).filter((t) => t.startsWith("KI"))).toEqual([]);
      expect(r.alarme).toBeGreaterThanOrEqual(1);
      delete process.env.PREPPED_HQ_SCHLUESSEL;
      expect(await preppedAbgleichen(jetzt)).toEqual({ aktualisiert: 0, alarme: 0 });
    });

    it("Datenschutz-Frist: Erinnerung 7 Tage vorher und bei Überfälligkeit, nur an Rollen mit „Nutzer“ voll, je Anfrage einmal", async () => {
      mock();
      await preppedAbgleichen(jetzt);
      const lena = (await db().select().from(benachrichtigung).where(and(eq(benachrichtigung.kontoId, team.lena), eq(benachrichtigung.art, "alarm")))).map((b) => b.text);
      expect(lena).toHaveLength(1);
      expect(lena[0]).toContain("überfällig");
      await preppedAbgleichen(new Date("2026-12-26T10:00:00Z")); // ds-1 läuft in 5 Tagen ab
      const lena2 = (await db().select().from(benachrichtigung).where(and(eq(benachrichtigung.kontoId, team.lena), eq(benachrichtigung.art, "alarm")))).map((b) => b.text);
      expect(lena2.filter((t) => t.includes("läuft in 5 Tagen ab"))).toHaveLength(1);
      expect((await db().select().from(benachrichtigung).where(and(eq(benachrichtigung.kontoId, team.jonas), eq(benachrichtigung.art, "alarm"))))).toHaveLength(0);
    });
  });
});

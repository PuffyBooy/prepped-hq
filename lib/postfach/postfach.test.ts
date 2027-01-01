import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { db, schliesseDb } from "@/lib/db";
import { aufgabe, postfachAdresse, postfachEinrichtung, postfachGespraech, postfachNachricht, postfachZugriff, protokoll, zugang } from "@/lib/db/schema";
import { postfachSeed } from "@/lib/db/seed-postfach";
import { brevoHttpSetzen } from "@/lib/integrationen/brevo";
import { stalwartHttpSetzen, type EmpfangeneMail } from "@/lib/integrationen/stalwart";
import { adresseAnlegen, eigeneSignaturAendern, einrichtungErneut, meineSignaturen, einrichtungPruefen, geraeteHilfe, passwortMitLinkSetzen, signaturHolen, signaturNeu, zugriffSetzen } from "@/lib/postfach/adressen";
import { altesLoeschen, alleAbholen, mailAufnehmen, preppedAufnehmen } from "@/lib/postfach/eingang";
import { datenLesen, gespraechDetail, gespraecheLesen } from "@/lib/postfach/lesen";
import { alsAufgabe, antworten, eskalieren, gespraechAendern, notizSchreiben, sammelAendern } from "@/lib/postfach/schreiben";
import { neuerStalwartMock } from "@/test/stalwart-mock";
import { datenbankDa, datenbankZuruecksetzen, kontoAnlegen, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

const mail = (o: Partial<EmpfangeneMail> & { messageId: string }): EmpfangeneMail => ({
  jmapId: `j-${o.messageId}`, inReplyTo: [], references: [], betreff: "Frage", vonName: "Martina K.", vonAdresse: "martina.k@example.at", an: "support@prepped.at",
  zeit: new Date(), text: "Hallo, ich habe eine Frage. Meine Mail ist martina.k@example.at.", html: null, ...o,
});

describe.skipIf(!datenbankDa)("Postfach (mit Datenbank, gegen nachgebautes Stalwart und Brevo)", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;
  let mock: ReturnType<typeof neuerStalwartMock>;
  let mailDatei: string;
  const alt = { ...process.env };
  afterAll(schliesseDb);
  beforeEach(async () => {
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
    mock = neuerStalwartMock();
    stalwartHttpSetzen(mock.handler);
    mailDatei = join(mkdtempSync(join(tmpdir(), "hq-mail-")), "mails.jsonl");
    Object.assign(process.env, { STALWART_URL: "http://127.0.0.1:8080", STALWART_ADMIN_TOKEN: "API_x", HQ_MAIL_TESTDATEI: mailDatei, HQ_URL: "https://team.test", HQ_VERSCHLUESSELUNG_SCHLUESSEL: "" });
    delete process.env.BREVO_API_KEY;
    delete process.env.BREVO_SMTP_USER;
    delete process.env.BREVO_SMTP_PASSWORT;
    await postfachSeed(db() as never);
  });
  afterEach(() => { stalwartHttpSetzen(); brevoHttpSetzen(); process.env = { ...alt }; });

  const adresseId = async (a: string) => (await db().select().from(postfachAdresse).where(eq(postfachAdresse.adresse, a)))[0]!.id;
  const gespraechVon = async (betreff: string) => (await db().select().from(postfachGespraech).where(eq(postfachGespraech.betreff, betreff)))[0]!;
  const gesendeteMails = () => { try { return readFileSync(mailDatei, "utf8").trim().split("\n").filter(Boolean).map((z) => JSON.parse(z) as { an: string; betreff: string; text: string }); } catch { return []; } };

  describe("Rechte je Rolle und Sichtbarkeit je Adresse", () => {
    it("Lena (Support) sieht support@ und Prepped, aber weder schulen@ noch alex@; Mia sieht schulen@", async () => {
      const lena = (await gespraecheLesen(await zugriffVon(team.lena))).map((g) => g.betreff);
      expect(lena).toContain("Welche Daten speichert ihr über meine Tochter?");
      expect(lena).toContain("PDF-Upload bricht ab");
      expect(lena).not.toContain("Schulzugang für drei 7. Klassen");
      expect(lena).not.toContain("Anfrage: KI-Lernhilfen an Schulen");
      const mia = (await gespraecheLesen(await zugriffVon(team.mia))).map((g) => g.betreff);
      expect(mia).toContain("Schulzugang für drei 7. Klassen");
      expect(mia).not.toContain("Welche Daten speichert ihr über meine Tochter?");
    });
    it("alex@ sieht nur Alex: auch ein Admin mit Zugriffs-Eintrag nicht", async () => {
      const alex = (await gespraecheLesen(await zugriffVon(team.alex))).map((g) => g.betreff);
      expect(alex).toContain("Anfrage: KI-Lernhilfen an Schulen");
      const admin = await kontoAnlegen("Ada Admin", "ada@prepped.at", "admin");
      await db().insert(postfachZugriff).values({ adresseId: await adresseId("alex@prepped.at"), kontoId: admin });
      const sicht = (await gespraecheLesen(await zugriffVon(admin))).map((g) => g.betreff);
      expect(sicht).not.toContain("Anfrage: KI-Lernhilfen an Schulen");
      await expect(zugriffSetzen(await zugriffVon(team.alex), await adresseId("alex@prepped.at"), [admin])).rejects.toThrow(/nur für Alex/);
    });
    it("ein fremdes Gespräch ist weder lesbar noch änderbar noch beantwortbar (wie „gibt es nicht“)", async () => {
      const lena = await zugriffVon(team.lena);
      const fremd = await gespraechVon("Anfrage: KI-Lernhilfen an Schulen");
      await expect(gespraechDetail(lena, fremd.id)).rejects.toThrow(/gibt es nicht/);
      await expect(gespraechAendern(lena, fremd.id, { status: "erledigt" })).rejects.toThrow(/gibt es nicht/);
      await expect(notizSchreiben(lena, fremd.id, "x")).rejects.toThrow(/gibt es nicht/);
      await expect(antworten(lena, fremd.id, "x")).rejects.toThrow(/gibt es nicht/);
      expect(await sammelAendern(lena, [], { status: "erledigt" })).toEqual({ geaendert: 0 });
      await expect(sammelAendern(lena, [fremd.id], { status: "erledigt" })).rejects.toThrow(/gibt es nicht/);
    });
    it("Entwicklung und Social Media dürfen nur lesen, Extern gar nichts, Nur-lesen liest", async () => {
      const g = await gespraechVon("PDF-Upload bricht ab");
      for (const wer of [team.jonas, team.mia]) {
        const z = await zugriffVon(wer);
        expect((await datenLesen(z)).darfSchreiben).toBe(false);
        await expect(gespraechAendern(z, g.id, { status: "erledigt" })).rejects.toThrow(/keine Berechtigung/);
        await expect(notizSchreiben(z, g.id, "x")).rejects.toThrow(/keine Berechtigung/);
      }
      await expect(datenLesen(await zugriffVon(team.sarah))).rejects.toThrow(/keine Berechtigung/);
      const lesen = await zugriffVon(await kontoAnlegen("Nora Nur", "nora@prepped.at", "lesen"));
      expect((await datenLesen(lesen)).darfSchreiben).toBe(false);
      await expect(antworten(lesen, g.id, "x")).rejects.toThrow(/keine Berechtigung/);
    });
    it("Adressen verwalten dürfen nur Owner und Admin: Lena (Support, voll) nicht", async () => {
      const lena = await zugriffVon(team.lena);
      expect((await datenLesen(lena)).adressen).toEqual([]);
      expect((await datenLesen(lena)).darfVerwalten).toBe(false);
      await expect(adresseAnlegen(lena, { lokal: "neu", art: "team", personIds: [team.lena] })).rejects.toThrow(/nur Owner und Admin/);
      await expect(zugriffSetzen(lena, await adresseId("support@prepped.at"), [])).rejects.toThrow(/nur Owner und Admin/);
      const alex = await datenLesen(await zugriffVon(team.alex));
      expect(alex.adressen.map((a) => a.adresse)).toContain("alex@prepped.at");
    });
  });

  describe("Listen kürzen Adressen", () => {
    it("zeigt Absender als m•••@example.at und kürzt auch Adressen im Text der Vorschau", async () => {
      const z = await zugriffVon(team.lena);
      const g = (await gespraecheLesen(z)).find((x) => x.betreff.startsWith("Welche Daten"))!;
      expect(g.vonKurz).toBe("m•••@example.at");
      expect(JSON.stringify(g)).not.toContain("martina.k@example.at");
      await db().insert(postfachNachricht).values({ gespraechId: g.id, richtung: "ein", von: "x@example.at", text: "Antworten Sie an hans.meier@example.at bitte.", zeit: new Date(Date.now() + 1000) });
      const nach = (await gespraecheLesen(z)).find((x) => x.id === g.id)!;
      expect(nach.vorschau).toContain("h•••@example.at");
      expect(nach.vorschau).not.toContain("hans.meier");
      const detail = await gespraechDetail(z, g.id);
      expect(detail.antwortAn).toBe("m•••@example.at");
      expect(JSON.stringify(detail)).not.toContain("martina.k@example.at");
    });
  });

  describe("Eingang: Mails Gesprächen zuordnen", () => {
    it("neue Mail = neues Gespräch; Antwort mit In-Reply-To landet im selben Gespräch und öffnet es wieder", async () => {
      const sup = await adresseId("support@prepped.at");
      const a = await mailAufnehmen(sup, mail({ messageId: "m1@example.at", betreff: "Hilfe bei Klassen" }));
      expect(a).toMatchObject({ neu: true });
      await gespraechAendern(await zugriffVon(team.alex), a!.gespraechId, { status: "erledigt" });
      const b = await mailAufnehmen(sup, mail({ messageId: "m2@example.at", betreff: "Re: Hilfe bei Klassen", inReplyTo: ["m1@example.at"], references: ["m1@example.at"] }));
      expect(b).toEqual({ gespraechId: a!.gespraechId, neu: false });
      const [g] = await db().select().from(postfachGespraech).where(eq(postfachGespraech.id, a!.gespraechId));
      expect(g!.status).toBe("offen");
      expect(g!.erledigtAm).toBeNull();
      expect(await db().select().from(postfachNachricht).where(eq(postfachNachricht.gespraechId, a!.gespraechId))).toHaveLength(2);
    });
    it("gleicher Betreff ohne Bezug = anderes Gespräch; dieselbe Message-ID zweimal = nur einmal", async () => {
      const sup = await adresseId("support@prepped.at");
      const a = await mailAufnehmen(sup, mail({ messageId: "x1@example.at", betreff: "Frage" }));
      const b = await mailAufnehmen(sup, mail({ messageId: "x2@example.at", betreff: "Frage" }));
      expect(b!.gespraechId).not.toBe(a!.gespraechId);
      expect(await mailAufnehmen(sup, mail({ messageId: "x1@example.at", betreff: "Frage" }))).toBeNull();
    });
    it("Antwort auf eine vom HQ gesendete Mail kommt ins selbe Gespräch (Message-ID der Antwort)", async () => {
      await db().update(postfachAdresse).set({ stalwartId: "acc1" }).where(eq(postfachAdresse.adresse, "support@prepped.at"));
      const lena = await zugriffVon(team.lena);
      const g = await gespraechVon("Passwort vergessen, Reset-Mail kommt nicht");
      await antworten(lena, g.id, "Schau bitte im Spam-Ordner nach.");
      const gesendet = (await db().select().from(postfachNachricht).where(eq(postfachNachricht.richtung, "aus")))[0]!;
      const r = await mailAufnehmen(await adresseId("support@prepped.at"), mail({ messageId: "danke@example.at", inReplyTo: [gesendet.messageId!], vonAdresse: "lea.s@example.at", betreff: "Re: Passwort" }));
      expect(r).toEqual({ gespraechId: g.id, neu: false });
      expect((await gespraechVon("Passwort vergessen, Reset-Mail kommt nicht")).status).toBe("offen");
    });
    it("meldet der zuständigen Person die neue Antwort", async () => {
      const g = await gespraechVon("Passwort vergessen, Reset-Mail kommt nicht");
      await mailAufnehmen(await adresseId("support@prepped.at"), mail({ messageId: "n1@example.at", inReplyTo: ["seed-2@example.at"] }));
      const { benachrichtigung } = await import("@/lib/db/schema");
      const eintraege = await db().select().from(benachrichtigung).where(eq(benachrichtigung.kontoId, team.lena));
      expect(eintraege.some((e) => e.art === "postfach" && e.link === `/postfach?gespraech=${g.id}`)).toBe(true);
    });
    it("der Worker holt Mails aller Adressen mit Postfach und merkt sich den Stand; ohne Stalwart passiert nichts", async () => {
      await db().update(postfachAdresse).set({ stalwartId: "acc1" }).where(eq(postfachAdresse.adresse, "support@prepped.at"));
      stalwartHttpSetzen(neuerStalwartMock({ konten: ["acc1"], eingang: [{ id: "e1", messageId: ["<w1@example.at>"], subject: "Aus Stalwart", from: [{ name: "Eva", email: "eva@example.at" }], to: [{ email: "support@prepped.at" }], receivedAt: "2026-12-19T10:00:00Z", textBody: [{ partId: "1" }], bodyValues: { "1": { value: "Hallo vom Server" } } }] }).handler);
      expect(await alleAbholen()).toEqual({ adressen: 1, neu: 1, fehler: 0, gruende: [] });
      expect((await gespraechVon("Aus Stalwart")).vonAdresse).toBe("eva@example.at");
      const [a] = await db().select().from(postfachAdresse).where(eq(postfachAdresse.adresse, "support@prepped.at"));
      expect(a!.jmapStand).toBe("s2");
      expect(a!.zuletztAbgeholtAm).not.toBeNull();
      // zweiter Lauf: dieselbe Mail wird nicht doppelt aufgenommen
      expect((await alleAbholen()).neu).toBe(0);
      delete process.env.STALWART_ADMIN_TOKEN;
      expect(await alleAbholen()).toEqual({ adressen: 0, neu: 0, fehler: 0, gruende: [] });
    });
    it("darf der Admin-Schlüssel ein Postfach nicht lesen, steht der Fehler an der Adresse und die anderen laufen weiter", async () => {
      await db().update(postfachAdresse).set({ stalwartId: "acc-fremd" }).where(eq(postfachAdresse.adresse, "support@prepped.at"));
      await db().update(postfachAdresse).set({ stalwartId: "acc2" }).where(eq(postfachAdresse.adresse, "mia@prepped.at"));
      stalwartHttpSetzen(neuerStalwartMock({ konten: ["acc2"] }).handler);
      const r = await alleAbholen();
      expect(r.fehler).toBe(1);
      expect(r.gruende[0]).toMatch(/^support@prepped\.at: .*nicht lesen/);
      const [a] = await db().select().from(postfachAdresse).where(eq(postfachAdresse.adresse, "support@prepped.at"));
      expect(a!.fehler).toMatch(/nicht lesen/);
    });
    it("Quelle Prepped: anonym, doppelt-sicher, ohne Namen und Adresse", async () => {
      const e = { quelle: "prepped_feedback" as const, externId: "fb-1", text: "Super App!", zeit: new Date(), kontoRef: "ref-9" };
      expect(await preppedAufnehmen([e])).toBe(1);
      expect(await preppedAufnehmen([e])).toBe(0);
      const g = await gespraechVon("Feedback aus Prepped");
      expect(g).toMatchObject({ adresseId: null, vonAdresse: "", kategorie: "feedback", preppedKontoRef: "ref-9" });
    });
    it("löscht erledigte Gespräche nach 24 Monaten, aber nichts anderes", async () => {
      const lang = await gespraechVon("Wie lege ich eine Klasse an?");
      const frisch = await gespraechVon("Passwort vergessen, Reset-Mail kommt nicht");
      const offen = await gespraechVon("PDF-Upload bricht ab");
      await db().update(postfachGespraech).set({ status: "erledigt", erledigtAm: new Date("2024-10-01T00:00:00Z") }).where(eq(postfachGespraech.id, lang.id));
      await db().update(postfachGespraech).set({ status: "erledigt", erledigtAm: new Date("2026-11-01T00:00:00Z") }).where(eq(postfachGespraech.id, frisch.id));
      expect(await altesLoeschen(new Date("2026-12-20T12:00:00Z"))).toBe(1);
      const rest = (await db().select({ id: postfachGespraech.id }).from(postfachGespraech)).map((x) => x.id);
      expect(rest).toContain(frisch.id);
      expect(rest).toContain(offen.id);
      expect(rest).not.toContain(lang.id);
    });
  });

  describe("Bearbeiten, Antworten, Aufgabe, Eskalieren", () => {
    it("ändert Status, Priorität, Kategorie und Zuständige und meldet die Zuweisung", async () => {
      const alex = await zugriffVon(team.alex);
      const g = await gespraechVon("Schulzugang für drei 7. Klassen");
      await gespraechAendern(alex, g.id, { zustId: team.mia, prio: "niedrig", kategorie: "rechnung", status: "wartet" });
      expect(await gespraechVon("Schulzugang für drei 7. Klassen")).toMatchObject({ zustId: team.mia, prio: "niedrig", kategorie: "rechnung", status: "wartet" });
      const { benachrichtigung } = await import("@/lib/db/schema");
      expect((await db().select().from(benachrichtigung).where(eq(benachrichtigung.kontoId, team.mia))).some((b) => b.art === "postfach")).toBe(true);
    });
    it("lehnt Zuständige ohne Zugriff auf die Adresse ab (Lena auf alex@, Sarah ohne Postfach-Recht)", async () => {
      const alex = await zugriffVon(team.alex);
      const g = await gespraechVon("Anfrage: KI-Lernhilfen an Schulen");
      await expect(gespraechAendern(alex, g.id, { zustId: team.lena })).rejects.toThrow(/keinen Zugriff auf die Adresse/);
      await expect(gespraechAendern(alex, g.id, { zustId: team.sarah })).rejects.toThrow(/keinen Zugang zum Postfach/);
    });
    it("Mehrfachauswahl: zuweisen und als erledigt", async () => {
      const lena = await zugriffVon(team.lena);
      const ids = (await gespraecheLesen(lena)).filter((g) => g.adresse === "support@prepped.at").map((g) => g.id);
      await sammelAendern(lena, ids, { zustId: team.lena });
      await sammelAendern(lena, ids, { status: "erledigt" });
      const nach = (await gespraecheLesen(lena)).filter((g) => ids.includes(g.id));
      expect(nach.every((g) => g.status === "erledigt" && g.zustId === team.lena)).toBe(true);
    });
    it("Antwort geht über Stalwart mit Absender, Re:-Betreff, Bezug und Signatur; Status „Wartet“; Protokoll ohne Inhalt", async () => {
      await db().update(postfachAdresse).set({ stalwartId: "acc1" }).where(eq(postfachAdresse.adresse, "support@prepped.at"));
      const lena = await zugriffVon(team.lena);
      const g = await gespraechVon("Passwort vergessen, Reset-Mail kommt nicht");
      await antworten(lena, g.id, "Bitte schau im Spam-Ordner nach.");
      const mail = mock.gesendet[0]!;
      expect(mail).toMatchObject({ subject: "Re: Passwort vergessen, Reset-Mail kommt nicht", from: [{ email: "support@prepped.at" }], to: [{ email: "lea.s@example.at" }], inReplyTo: ["<seed-2@example.at>"] });
      const text = (mail.bodyValues as Record<string, { value: string }>).t!.value;
      expect(text).toContain("Bitte schau im Spam-Ordner nach.");
      expect(text).toContain("support@prepped.at");
      expect((mail.bodyValues as Record<string, { value: string }>).h!.value).toContain("symbol-klein.png");
      expect((await gespraechVon("Passwort vergessen, Reset-Mail kommt nicht")).status).toBe("wartet");
      const p = (await db().select().from(protokoll)).find((x) => x.was.startsWith("Antwort aus dem Postfach"))!;
      expect(p.was).toBe("Antwort aus dem Postfach support@prepped.at gesendet");
      expect(JSON.stringify(p)).not.toContain("Spam-Ordner");
      expect(JSON.stringify(p)).not.toContain("lea.s@example.at");
    });
    it("klappt der Versand nicht, wird nichts gespeichert und der Status bleibt", async () => {
      await db().update(postfachAdresse).set({ stalwartId: "acc1" }).where(eq(postfachAdresse.adresse, "support@prepped.at"));
      stalwartHttpSetzen(neuerStalwartMock({ ablehnen: 503 }).handler);
      const g = await gespraechVon("Passwort vergessen, Reset-Mail kommt nicht");
      await expect(antworten(await zugriffVon(team.lena), g.id, "Hallo")).rejects.toThrow(/nicht gesendet/);
      expect(await db().select().from(postfachNachricht).where(eq(postfachNachricht.richtung, "aus"))).toHaveLength(0);
      expect((await gespraechVon("Passwort vergessen, Reset-Mail kommt nicht")).status).toBe("offen");
    });
    it("ohne Stalwart, bei Weiterleitungs-Adressen, bei Prepped-Gesprächen und mit leerem Text wird nicht gesendet", async () => {
      const lena = await zugriffVon(team.lena);
      const g = await gespraechVon("Passwort vergessen, Reset-Mail kommt nicht");
      await expect(antworten(lena, g.id, "  ")).rejects.toThrow(/nicht leer/);
      await expect(antworten(lena, g.id, "Hallo")).rejects.toThrow(/kein eigenes Postfach/); // Seed-Adresse hat noch keine Stalwart-Id
      await db().update(postfachAdresse).set({ stalwartId: "acc1" }).where(eq(postfachAdresse.adresse, "support@prepped.at"));
      delete process.env.STALWART_URL;
      await expect(antworten(lena, g.id, "Hallo")).rejects.toThrow(/noch nicht verbunden/);
      const prepped = await gespraechVon("PDF-Upload bricht ab");
      await expect(antworten(lena, prepped.id, "Hallo")).rejects.toThrow(/aus Prepped/);
      expect(mock.gesendet).toHaveLength(0);
    });
    it("interne Notizen gehen nie nach außen", async () => {
      const lena = await zugriffVon(team.lena);
      const g = await gespraechVon("Passwort vergessen, Reset-Mail kommt nicht");
      await notizSchreiben(lena, g.id, "Log geprüft: zugestellt.");
      const d = await gespraechDetail(lena, g.id);
      expect(d.nachrichten.at(-1)).toMatchObject({ richtung: "intern", text: "Log geprüft: zugestellt." });
      expect(mock.gesendet).toHaveLength(0);
      expect(gesendeteMails()).toHaveLength(0);
    });
    it("„→ Bug“ legt über die Aufgaben-Logik eine Aufgabe an (mit Link, ohne Personendaten) und verknüpft sie", async () => {
      const alex = await zugriffVon(team.alex);
      const g = await gespraechVon("PDF-Upload bricht ab");
      const r = await alsAufgabe(alex, g.id, "bug", "Upload bricht bei großen PDFs ab", team.jonas);
      const [a] = await db().select().from(aufgabe).where(eq(aufgabe.id, r.aufgabeId));
      expect(a).toMatchObject({ titel: "Bug: Upload bricht bei großen PDFs ab", zustaendigId: team.jonas, quelle: "postfach", quelleId: g.id, prio: "hoch" });
      expect(a!.beschreibung).toBe(`Aus dem Postfach: /postfach?gespraech=${g.id}`);
      expect((await gespraechVon("PDF-Upload bricht ab")).verknuepftJson).toEqual([{ art: "bug", id: r.aufgabeId, nummer: r.nummer }]);
      expect((await gespraechDetail(alex, g.id)).verknuepft).toHaveLength(1);
    });
    it("„→ Aufgabe“ braucht das Recht für Aufgaben und eine Person, die Aufgaben sehen darf", async () => {
      const g = await gespraechVon("Wie lege ich eine Klasse an?");
      await expect(alsAufgabe(await zugriffVon(team.alex), g.id, "aufgabe", "   ", null)).rejects.toThrow(/Titel/);
      await expect(alsAufgabe(await zugriffVon(team.alex), g.id, "idee", "Klassenfunktion", team.sarah)).rejects.toThrow(/keinen Zugang zu den Aufgaben/);
      // Lena darf Aufgaben anlegen (Support: voll), sieht dieses Gespräch aber nicht
      await expect(alsAufgabe(await zugriffVon(team.lena), g.id, "aufgabe", "Titel", null)).rejects.toThrow(/gibt es nicht/);
      // Mia (Social, nur Postfach lesen): nicht
      await expect(alsAufgabe(await zugriffVon(team.mia), g.id, "aufgabe", "Titel", null)).rejects.toThrow(/keine Berechtigung/);
    });
    it("Eskalieren: zuständig Alex, Priorität Hoch, Notiz, Meldung; ohne Alex-Zugriff verständlicher Fehler", async () => {
      const lena = await zugriffVon(team.lena);
      const g = await gespraechVon("Passwort vergessen, Reset-Mail kommt nicht");
      await eskalieren(lena, g.id); // support@ steht auch für Alex im Zugriff
      expect(await gespraechVon("Passwort vergessen, Reset-Mail kommt nicht")).toMatchObject({ zustId: team.alex, prio: "hoch" });
      const d = await gespraechDetail(lena, g.id);
      expect(d.nachrichten.at(-1)!.text).toContain("An Alex eskaliert");
      await db().delete(postfachZugriff).where(eq(postfachZugriff.kontoId, team.alex));
      const andere = await gespraechVon("Wie lege ich eine Klasse an?");
      await db().insert(postfachZugriff).values({ adresseId: andere.adresseId!, kontoId: team.lena });
      await expect(eskalieren(lena, andere.id)).rejects.toThrow(/keinen Zugriff auf die Adresse/);
    });
  });

  describe("Neue Adresse (Assistent)", () => {
    const brevoMock = () => {
      const angelegt: string[] = [];
      process.env.BREVO_API_KEY = "brevo-key";
      brevoHttpSetzen(async (_u, init) => {
        if (init?.method === "GET") return Response.json({ senders: [] });
        angelegt.push((JSON.parse(String(init?.body)) as { email: string }).email);
        return Response.json({ id: 42 }, { status: 201 });
      });
      return angelegt;
    };

    it("legt Postfach, Brevo-Absender, Signatur, Zugriff, Team-Eintrag, Einrichtungs-Link und Protokoll an", async () => {
      const brevo = brevoMock();
      const alex = await zugriffVon(team.alex);
      const r = await adresseAnlegen(alex, { lokal: "Marketing", art: "persoenlich", personIds: [team.mia], signatur: { name: "Mia Berger", rolle: "Social Media", telefon: "" } });
      expect(r.adresse).toBe("marketing@prepped.at");
      expect(brevo).toEqual(["marketing@prepped.at"]);
      const [a] = await db().select().from(postfachAdresse).where(eq(postfachAdresse.id, r.id));
      expect(a).toMatchObject({ art: "persoenlich", status: "einladung", stalwartId: "acc1", brevoAbsender: "42" });
      expect(mock.konten[0]!.name).toBe("marketing");
      expect((await signaturHolen(alex, r.id, "gross")).html).toContain("Mia Berger");
      expect((await db().select().from(postfachZugriff).where(eq(postfachZugriff.adresseId, r.id))).map((z) => z.kontoId)).toEqual([team.mia]);
      expect((await db().select().from(zugang)).find((z) => z.dienst === "Mail marketing@prepped.at")).toMatchObject({ kontoId: team.mia });
      expect((await db().select().from(protokoll)).some((p) => p.art === "postfach" && p.was.startsWith("Adresse marketing@prepped.at angelegt"))).toBe(true);
      // Einrichtungs-Mail: Link da, kein Passwort; das HQ kennt kein Mail-Passwort
      expect(r.hinweise).toEqual([expect.stringContaining("Einrichtungs-Mail konnte nicht verschickt")]);
      expect(r.einrichtungsLink).toMatch(/^https:\/\/team\.test\/mail-einrichten\/[\w-]{40,}$/);
      expect(gesendeteMails()[0]).toMatchObject({ an: "mia@prepped.at", betreff: "Dein Postfach marketing@prepped.at" });
      expect(gesendeteMails()[0]!.text).toContain("/mail-einrichten/");
      expect(JSON.stringify(mock.konten[0]!.credentials)).toBe("{}");
    });
    it("Team-Postfach: H1/H2, mehrere Personen, die erste bekommt die Einrichtung; Brevo nicht verbunden gibt nur einen Hinweis", async () => {
      const r = await adresseAnlegen(await zugriffVon(team.alex), { lokal: "hilfe", art: "team", personIds: [team.lena, team.mia] });
      expect(r.hinweise.some((h) => h.includes("Brevo ist nicht verbunden"))).toBe(true);
      expect((await signaturHolen(await zugriffVon(team.alex), r.id, "kompakt")).code).toBe("H2");
      expect(gesendeteMails()[0]!.an).toBe("lena@prepped.at");
      expect((await db().select().from(postfachZugriff).where(eq(postfachZugriff.adresseId, r.id)))).toHaveLength(2);
    });
    it("Alias: Adresse am Ziel-Postfach, keine Signatur, kein Brevo", async () => {
      await db().update(postfachAdresse).set({ stalwartId: "acc9" }).where(eq(postfachAdresse.adresse, "alex@prepped.at"));
      mock.konten.push({ id: "acc9", name: "alex", aliases: {}, credentials: {} });
      const r = await adresseAnlegen(await zugriffVon(team.alex), { lokal: "kontakt", art: "alias", personIds: [], ziel: "alex" });
      expect(mock.konten[0]!.aliases).toEqual({ "0": { name: "kontakt", domainId: "d1", enable: true } });
      await expect(signaturHolen(await zugriffVon(team.alex), r.id, "gross")).rejects.toThrow(/gibt es nicht/);
      await expect(adresseAnlegen(await zugriffVon(team.alex), { lokal: "x1", art: "alias", personIds: [], ziel: "gibtesnicht" })).rejects.toThrow(/bestehende Adresse/);
    });
    it("lehnt doppelte, reservierte und falsche Eingaben ab und legt dann NICHTS an", async () => {
      const alex = await zugriffVon(team.alex);
      await expect(adresseAnlegen(alex, { lokal: "support", art: "team", personIds: [team.lena] })).rejects.toThrow(/gibt es schon/);
      await expect(adresseAnlegen(alex, { lokal: "postmaster", art: "team", personIds: [team.lena] })).rejects.toThrow(/reserviert/);
      await expect(adresseAnlegen(alex, { lokal: "x", art: "persoenlich", personIds: [team.lena, team.mia] })).rejects.toThrow(/genau einer Person/);
      await expect(adresseAnlegen(alex, { lokal: "y", art: "team", personIds: [] })).rejects.toThrow(/mindestens eine Person/);
      await expect(adresseAnlegen(alex, { lokal: "z", art: "persoenlich", personIds: [team.sarah] })).rejects.toThrow(/Zugang zum Postfach/);
      expect(mock.konten).toHaveLength(0);
    });
    it("schlägt Stalwart fehl, wird nichts im HQ angelegt; ohne Stalwart-Einrichtung ein klarer Hinweis", async () => {
      const alex = await zugriffVon(team.alex);
      stalwartHttpSetzen(neuerStalwartMock({ ablehnen: 500 }).handler);
      await expect(adresseAnlegen(alex, { lokal: "neu1", art: "team", personIds: [team.lena] })).rejects.toThrow(/Es wurde nichts angelegt/);
      expect((await db().select().from(postfachAdresse).where(eq(postfachAdresse.adresse, "neu1@prepped.at")))).toHaveLength(0);
      delete process.env.STALWART_URL;
      await expect(adresseAnlegen(alex, { lokal: "neu2", art: "team", personIds: [team.lena] })).rejects.toThrow(/STALWART_URL fehlt/);
    });
    it("Meine Signatur: Person ändert nur die eigene persönliche Signatur", async () => {
      brevoMock();
      const alex = await zugriffVon(team.alex);
      const r = await adresseAnlegen(alex, { lokal: "design", art: "persoenlich", personIds: [team.mia], signatur: { name: "Mia Berger", rolle: "", telefon: "" } });
      const mia = await zugriffVon(team.mia);
      expect((await meineSignaturen(mia)).map((s) => s.adresse)).toContain("design@prepped.at");
      await eigeneSignaturAendern(mia, r.id, { name: "Mia Berger", rolle: "Head of Design", telefon: "+43 660 1234567" });
      const html = (await signaturHolen(mia, r.id, "gross")).html;
      expect(html).toContain("Head of Design");
      expect(html).toContain("tel:+436601234567");
      // fremde Signatur: kein Zugriff
      const lena = await zugriffVon(team.lena);
      await expect(eigeneSignaturAendern(lena, r.id, { name: "X", rolle: "", telefon: "" })).rejects.toThrow(/gehört dir nicht/);
    });
    it("alex@ kann nur für den Owner angelegt werden", async () => {
      await db().delete(postfachAdresse).where(eq(postfachAdresse.adresse, "alex@prepped.at"));
      const admin = await zugriffVon(await kontoAnlegen("Ada Admin", "ada@prepped.at", "admin"));
      await expect(adresseAnlegen(admin, { lokal: "alex", art: "persoenlich", personIds: [team.mia] })).rejects.toThrow(/nur für Alex/);
      await expect(adresseAnlegen(admin, { lokal: "alex", art: "persoenlich", personIds: [team.alex] })).resolves.toBeDefined();
    });
    it("Signatur neu erzeugen, Zugriff ändern, Einrichtung erneut senden stehen im Protokoll", async () => {
      const alex = await zugriffVon(team.alex);
      const id = await adresseId("support@prepped.at");
      await signaturNeu(alex, id, { name: "Prepped Support", rolle: "Hilfe für Schüler:innen", telefon: "" });
      expect((await signaturHolen(alex, id, "gross")).html).toContain("Prepped Support");
      await zugriffSetzen(alex, id, [team.lena]);
      expect((await db().select().from(postfachZugriff).where(eq(postfachZugriff.adresseId, id))).map((z) => z.kontoId)).toEqual([team.lena]);
      const e = await einrichtungErneut(alex, id);
      expect(e.einrichtungsLink).toContain("/mail-einrichten/");
      const was = (await db().select().from(protokoll)).filter((p) => p.art === "postfach").map((p) => p.was);
      expect(was.some((w) => w.startsWith("Signatur A1") || w.startsWith("Signatur H1"))).toBe(true);
      expect(was.some((w) => w.startsWith("Zugriff geändert"))).toBe(true);
      expect(was.some((w) => w.startsWith("Einrichtungs-Mail erneut"))).toBe(true);
    });
    it("Profil und Signatur holen darf, wer Zugriff hat (oder Owner/Admin), nie für alex@ ein Admin", async () => {
      const mia = await zugriffVon(team.mia);
      const schulen = await adresseId("schulen@prepped.at");
      expect((await geraeteHilfe(mia, schulen)).profil).toContain("schulen@prepped.at");
      await expect(geraeteHilfe(await zugriffVon(team.lena), schulen)).rejects.toThrow(/keinen Zugriff/);
      const admin = await zugriffVon(await kontoAnlegen("Ada Admin", "ada@prepped.at", "admin"));
      expect((await geraeteHilfe(admin, schulen)).dateiname).toBe("prepped-mail-schulen.mobileconfig");
      await expect(geraeteHilfe(admin, await adresseId("alex@prepped.at"))).rejects.toThrow(/keinen Zugriff/);
      expect((await geraeteHilfe(await zugriffVon(team.alex), await adresseId("alex@prepped.at"))).profil).not.toMatch(/secret/i);
    });
  });

  describe("Einrichtungs-Link: die Person setzt ihr Passwort selbst", () => {
    async function neuerLink() {
      const r = await adresseAnlegen(await zugriffVon(team.alex), { lokal: "lena2", art: "persoenlich", personIds: [team.lena] });
      return { id: r.id, token: r.einrichtungsLink!.split("/").pop()! };
    }
    it("setzt das Passwort in Stalwart, aber nirgends im HQ; der Link gilt nur einmal; danach „aktiv“", async () => {
      const { id, token } = await neuerLink();
      expect(await einrichtungPruefen(token)).toEqual({ adresse: "lena2@prepped.at" });
      await passwortMitLinkSetzen(token, "mein-neues-passwort-42");
      expect(mock.konten[0]!.credentials).toEqual({ "0": { "@type": "Password", secret: "mein-neues-passwort-42" } });
      expect((await db().select().from(postfachAdresse).where(eq(postfachAdresse.id, id)))[0]!.status).toBe("aktiv");
      // nirgends in der HQ-Datenbank
      const alles = JSON.stringify([await db().select().from(postfachAdresse), await db().select().from(postfachEinrichtung), await db().select().from(protokoll), await db().select().from(zugang)]);
      expect(alles).not.toContain("mein-neues-passwort-42");
      expect(alles).not.toContain(token);
      expect(await einrichtungPruefen(token)).toBeNull();
      await expect(passwortMitLinkSetzen(token, "noch-ein-passwort-123")).rejects.toThrow(/abgelaufen oder wurde schon benutzt/);
    });
    it("lehnt zu kurze Passwörter, falsche und abgelaufene Links ab; Stalwart-Fehler verbrauchen den Link nicht", async () => {
      const { token } = await neuerLink();
      await expect(passwortMitLinkSetzen(token, "kurz")).rejects.toThrow(/mindestens 12/);
      await expect(passwortMitLinkSetzen("falsch-falsch-falsch-falsch-falsch", "ein-langes-passwort-1")).rejects.toThrow(/abgelaufen/);
      await expect(passwortMitLinkSetzen(token, "ein-langes-passwort-1", new Date(Date.now() + 8 * 86_400_000))).rejects.toThrow(/abgelaufen/);
      stalwartHttpSetzen(neuerStalwartMock({ ablehnen: 500 }).handler);
      await expect(passwortMitLinkSetzen(token, "ein-langes-passwort-1")).rejects.toThrow(/nicht gesetzt werden/);
      stalwartHttpSetzen(mock.handler);
      await expect(passwortMitLinkSetzen(token, "ein-langes-passwort-1")).resolves.toEqual({ adresse: "lena2@prepped.at" });
    });
  });
});

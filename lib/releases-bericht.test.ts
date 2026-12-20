import { and, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { berichtFenster, letzterTermin } from "@/lib/bericht-regeln";
import { berichtDatenSammeln } from "@/lib/bericht/daten";
import { wochenberichtErzeugen } from "@/lib/bericht/erzeugen";
import { berichtSeite } from "@/lib/bericht/lesen";
import {
  abschnittUmschalten, alsGeprueft, einstellungenSpeichern, entwurfJetzt, inGeneralPosten, kommentarSpeichern, perMail, zahlenNeuHolen,
} from "@/lib/bericht/schreiben";
import { berichtMailSetzen, type MailWeg } from "@/lib/bericht/versand";
import { wienerTag } from "@/lib/datum";
import { db, schliesseDb } from "@/lib/db";
import { aufgabe, benachrichtigung, frist, kanal, nachricht, postfachGespraech, protokoll, releaseNotiz, socialKanalPost, socialPost, wochenbericht } from "@/lib/db/schema";
import { githubClientSetzen, type GithubClient, type GithubPr, type GithubTag } from "@/lib/integrationen/github";
import { wienerZeit } from "@/lib/kalender-regeln";
import { KeinZugriffFehler } from "@/lib/rechte";
import { releasesAbgleichen } from "@/lib/releases/abgleich";
import { releaseSeite } from "@/lib/releases/lesen";
import { imSocialPosten, inReleasesPosten, jetztPruefen, releaseAendern } from "@/lib/releases/schreiben";
import { berichtSeed } from "@/lib/db/seed-bericht";
import { speicherSchreiben } from "@/lib/zahlen/speicher";
import { Eingabefehler } from "@/lib/team/fehler";
import { datenbankDa, datenbankZuruecksetzen, kontoAnlegen, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

/**
 * Etappe 10 mit echter Datenbank und nachgebautem GitHub und Mailweg: Releases (Abgleich nur lesend und einmalig, Rechte je Rolle,
 * Posten nur mit Bestätigung, Social nur als Entwurf) und Wochenbericht (Entwurf zur Zeit, nur Summen, keine Namen, Senden nur Owner
 * mit Bestätigung). Alle Daten erfunden (entwurf/BRIEF.md). Gegen ein echtes GitHub oder einen echten Mailserver ist nichts getestet.
 */

class GithubMock implements GithubClient {
  verbunden = true;
  prs: GithubPr[] = [];
  tagListe: GithubTag[] = [];
  fehler: Error | null = null;
  aufrufe = 0;
  eingerichtet() { return this.verbunden; }
  async gemergtePrs() { this.aufrufe++; if (this.fehler) throw this.fehler; return this.prs; }
  async tags() { return this.tagListe; }
}

class MailMock implements MailWeg {
  ok = true;
  gesendet: { an: string; betreff: string; text: string }[] = [];
  verbunden() { return this.ok; }
  async senden(an: string, betreff: string, text: string) { this.gesendet.push({ an, betreff, text }); return { gesendet: true as const }; }
}

const pr = (nummer: number, titel: string, tage = 1, extra: Partial<GithubPr> = {}): GithubPr => ({
  nummer, titel, text: "Interner Text.\n\nhttps://claude.ai/code/session_x", url: `https://github.com/PuffyBooy/Prepped/pull/${nummer}`, gemergtAm: new Date(Date.now() - tage * 86_400_000), labels: [], ...extra,
});

describe.skipIf(!datenbankDa)("Etappe 10: Releases und Wochenbericht (mit Datenbank)", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;
  let github: GithubMock;
  let mail: MailMock;
  afterAll(schliesseDb);
  beforeEach(async () => {
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
    github = new GithubMock();
    mail = new MailMock();
    githubClientSetzen(github);
    berichtMailSetzen(mail);
  });
  afterEach(() => { githubClientSetzen(); berichtMailSetzen(); });

  const alex = () => zugriffVon(team.alex);
  const mia = () => zugriffVon(team.mia);
  const jonas = () => zugriffVon(team.jonas);
  const lena = () => zugriffVon(team.lena);
  const sarah = () => zugriffVon(team.sarah);
  const eintraege = async (art: string) => (await db().select().from(protokoll).where(eq(protokoll.art, art))).map((p) => `${p.werName} | ${p.was} | ${p.ziel}`);
  const chatTexte = async (standard: string) => {
    const [k] = await db().select({ id: kanal.id }).from(kanal).where(eq(kanal.standard, standard));
    return (await db().select({ text: nachricht.text }).from(nachricht).where(eq(nachricht.kanalId, k?.id ?? ""))).map((n) => n.text);
  };
  const ersteRelease = async () => { const [r] = await db().select().from(releaseNotiz); if (!r) throw new Error("keine Änderung"); return r; };

  describe("GitHub-Abgleich", () => {
    it("übernimmt gemergte PRs einmalig, ohne etwas zu posten, und rät Bereich und Sichtbarkeit", async () => {
      github.prs = [pr(174, "Startseite am iPad hochkant: Bild steht wieder neben dem Text"), pr(175, "Updates räumen alten Speicher-Ballast automatisch auf", 2)];
      github.tagListe = [{ name: "v1.4.0", url: "https://github.com/PuffyBooy/Prepped/releases/tag/v1.4.0", datum: new Date() }];
      const r1 = await releasesAbgleichen();
      expect(r1).toMatchObject({ verbunden: true, neu: 3, fehler: null });
      const r2 = await releasesAbgleichen();
      expect(r2.neu).toBe(0);
      const alle = await db().select().from(releaseNotiz);
      expect(alle).toHaveLength(3);
      const a = alle.find((x) => x.nummer === 174)!;
      expect(a).toMatchObject({ bereich: "schueler", oeffentlich: true, gepostetChatAm: null, socialPostId: null, textMd: a.titel });
      expect(a.githubText).not.toMatch(/claude\.ai/);
      expect(alle.find((x) => x.nummer === 175)).toMatchObject({ bereich: "technik", oeffentlich: false });
      expect(alle.find((x) => x.quelleId === "tag:v1.4.0")).toMatchObject({ art: "tag", oeffentlich: false });
      // nichts ist gepostet worden
      expect(await chatTexte("releases")).toEqual([]);
      expect(await db().select().from(socialPost)).toHaveLength(0);
    });

    it("lässt einen bearbeiteten Text, Bereich und die Sichtbarkeit unberührt", async () => {
      github.prs = [pr(174, "Original-Titel")];
      await releasesAbgleichen();
      const r = await ersteRelease();
      await releaseAendern(await alex(), { id: r.id, text: "Mein besserer Text", bereich: "technik", oeffentlich: false });
      github.prs = [pr(174, "Original-Titel (geändert)")];
      await releasesAbgleichen();
      expect(await ersteRelease()).toMatchObject({ textMd: "Mein besserer Text", bereich: "technik", oeffentlich: false, textBearbeitet: true });
    });

    it("tut ohne Zugang nichts und fragt GitHub nicht", async () => {
      github.verbunden = false;
      github.prs = [pr(1, "x")];
      expect(await releasesAbgleichen()).toEqual({ verbunden: false, geprueft: 0, neu: 0, fehler: null });
      expect(github.aufrufe).toBe(0);
      expect(await db().select().from(releaseNotiz)).toHaveLength(0);
      await expect(jetztPruefen(await alex())).rejects.toThrow(/noch nicht verbunden/);
      const seite = await releaseSeite(await alex());
      expect(seite.githubVerbunden).toBe(false);
    });

    it("merkt sich einen Fehler von GitHub für den Hinweis und wirft nicht", async () => {
      const { GithubFehler } = await import("@/lib/integrationen/github");
      github.fehler = new GithubFehler("GitHub hat den Zugang abgelehnt (GITHUB_TOKEN prüfen).");
      const r = await releasesAbgleichen();
      expect(r.fehler).toMatch(/abgelehnt/);
      const seite = await releaseSeite(await alex());
      expect(seite.pruefFehler).toMatch(/abgelehnt/);
      expect(seite.geprueftAm).not.toBeNull();
      await expect(jetztPruefen(await alex())).rejects.toThrow(/abgelehnt/);
    });

    it("„Jetzt prüfen“ übernimmt neue Änderungen und steht im Protokoll", async () => {
      github.prs = [pr(180, "Neues Video")];
      const r = await jetztPruefen(await jonas());
      expect(r.neu).toBe(1);
      expect((await eintraege("release")).join("\n")).toMatch(/Jonas Leitner \| Releases bei GitHub geprüft/);
    });
  });

  describe("Rechte bei Releases", () => {
    beforeEach(async () => { github.prs = [pr(174, "Startseite am iPad")]; await releasesAbgleichen(); });

    it("Lesen: Alex, Jonas, Mia und Lena ja, Sarah (Extern) nein", async () => {
      for (const z of [await alex(), await jonas(), await mia(), await lena()]) expect((await releaseSeite(z)).eintraege).toHaveLength(1);
      await expect(releaseSeite(await sarah())).rejects.toBeInstanceOf(KeinZugriffFehler);
    });

    it("Ändern: Alex und Jonas ja, Mia und Lena (nur lesen) und Sarah nein", async () => {
      const id = (await ersteRelease()).id;
      const eingabe = { id, text: "Neuer Text", bereich: "schueler", oeffentlich: true };
      await releaseAendern(await jonas(), eingabe);
      for (const z of [await mia(), await lena(), await sarah()]) await expect(releaseAendern(z, eingabe)).rejects.toBeInstanceOf(KeinZugriffFehler);
      await expect(jetztPruefen(await mia())).rejects.toBeInstanceOf(KeinZugriffFehler);
      const seite = await releaseSeite(await mia());
      expect(seite).toMatchObject({ darfSchreiben: false, darfSocial: false, darfChat: false });
      expect(await releaseSeite(await jonas())).toMatchObject({ darfSchreiben: true, darfSocial: false, darfChat: true });
      expect(await releaseSeite(await alex())).toMatchObject({ darfSchreiben: true, darfSocial: true, darfChat: true });
    });

    it("prüft die Eingabe: leerer Text, unbekannter Bereich, zu lang, fremde ID", async () => {
      const id = (await ersteRelease()).id;
      const a = await alex();
      await expect(releaseAendern(a, { id, text: "  ", bereich: "schueler", oeffentlich: true })).rejects.toBeInstanceOf(Eingabefehler);
      await expect(releaseAendern(a, { id, text: "x", bereich: "marketing", oeffentlich: true })).rejects.toBeInstanceOf(Eingabefehler);
      await expect(releaseAendern(a, { id, text: "x".repeat(1501), bereich: "schueler", oeffentlich: true })).rejects.toBeInstanceOf(Eingabefehler);
      await expect(releaseAendern(a, { id: "00000000-0000-4000-8000-000000000000", text: "x", bereich: "schueler", oeffentlich: true })).rejects.toBeInstanceOf(KeinZugriffFehler);
    });

    it("protokolliert Änderungen am Text", async () => {
      await releaseAendern(await alex(), { id: (await ersteRelease()).id, text: "Neuer Text", bereich: "schueler", oeffentlich: true });
      expect((await eintraege("release")).join("\n")).toMatch(/Alex Hoebe \| Changelog-Text bearbeitet \| #174/);
    });
  });

  describe("In #releases posten", () => {
    beforeEach(async () => { github.prs = [pr(174, "Startseite am iPad")]; await releasesAbgleichen(); });

    it("geht nur mit Bestätigung", async () => {
      const id = (await ersteRelease()).id;
      for (const roh of [{ id }, { id, bestaetigt: false }, { id, bestaetigt: "ja" }]) await expect(inReleasesPosten(await alex(), roh)).rejects.toBeInstanceOf(Eingabefehler);
      expect(await chatTexte("releases")).toEqual([]);
      expect((await ersteRelease()).gepostetChatAm).toBeNull();
    });

    it("postet den Changelog-Text, merkt es sich und postet nicht doppelt", async () => {
      const r = await ersteRelease();
      await releaseAendern(await alex(), { id: r.id, text: "Das Bild sitzt am iPad wieder neben dem Text.", bereich: "schueler", oeffentlich: true });
      await inReleasesPosten(await jonas(), { id: r.id, bestaetigt: true });
      expect(await chatTexte("releases")).toEqual(["Neu bei Prepped: Das Bild sitzt am iPad wieder neben dem Text. (#174)"]);
      const danach = await ersteRelease();
      expect(danach.gepostetChatAm).not.toBeNull();
      expect(danach.gepostetChatVon).toBe(team.jonas);
      await expect(inReleasesPosten(await alex(), { id: r.id, bestaetigt: true })).rejects.toThrow(/schon in #releases gepostet/);
      expect(await chatTexte("releases")).toHaveLength(1);
      expect((await eintraege("release")).join("\n")).toMatch(/Jonas Leitner \| Release in #releases gepostet/);
    });

    it("Mia, Lena und Sarah dürfen nicht posten", async () => {
      const id = (await ersteRelease()).id;
      for (const z of [await mia(), await lena(), await sarah()]) await expect(inReleasesPosten(z, { id, bestaetigt: true })).rejects.toBeInstanceOf(KeinZugriffFehler);
      expect(await chatTexte("releases")).toEqual([]);
    });

    it("sagt ruhig, wenn #releases archiviert ist", async () => {
      await db().update(kanal).set({ archiviert: true }).where(eq(kanal.standard, "releases"));
      await expect(inReleasesPosten(await alex(), { id: (await ersteRelease()).id, bestaetigt: true })).rejects.toThrow(/#releases gibt es nicht/);
      expect((await releaseSeite(await alex())).darfChat).toBe(false);
    });
  });

  describe("Im Social posten", () => {
    beforeEach(async () => { github.prs = [pr(174, "Startseite am iPad")]; await releasesAbgleichen(); });

    it("legt nur einen ENTWURF an, ohne Buffer, und verknüpft ihn", async () => {
      const r = await ersteRelease();
      const erg = await imSocialPosten(await alex(), { id: r.id, kanaele: ["instagram", "linkedin"] });
      const [p] = await db().select().from(socialPost).where(eq(socialPost.id, erg.postId));
      expect(p).toMatchObject({ status: "entwurf", format: "post", text: r.textMd, freigabeVon: null, freigabePruefsumme: null });
      expect(p?.titel).toMatch(/^Neu bei Prepped: /);
      const ks = await db().select().from(socialKanalPost).where(eq(socialKanalPost.postId, erg.postId));
      expect(ks.map((k) => k.kanal).sort()).toEqual(["instagram", "linkedin"]);
      expect(ks.every((k) => k.bufferId === null && k.status === "offen")).toBe(true);
      expect((await ersteRelease()).socialPostId).toBe(erg.postId);
      const seite = await releaseSeite(await alex());
      expect(seite.eintraege[0]?.socialPost?.nummer).toBe(erg.nummer);
      await expect(imSocialPosten(await alex(), { id: r.id, kanaele: ["instagram"] })).rejects.toThrow(/schon den Entwurf/);
      expect((await eintraege("release")).join("\n")).toMatch(/Release als Social-Entwurf angelegt/);
    });

    it("verlangt mindestens einen Kanal und beide Rechte (Releases und Social Media)", async () => {
      const id = (await ersteRelease()).id;
      await expect(imSocialPosten(await alex(), { id, kanaele: [] })).rejects.toBeInstanceOf(Eingabefehler);
      await expect(imSocialPosten(await alex(), { id, kanaele: ["facebook"] })).rejects.toBeInstanceOf(Eingabefehler);
      // Jonas darf Releases ändern, aber Social nur lesen; Mia darf Social, aber Releases nur lesen
      await expect(imSocialPosten(await jonas(), { id, kanaele: ["instagram"] })).rejects.toBeInstanceOf(KeinZugriffFehler);
      await expect(imSocialPosten(await mia(), { id, kanaele: ["instagram"] })).rejects.toBeInstanceOf(KeinZugriffFehler);
      await expect(imSocialPosten(await sarah(), { id, kanaele: ["instagram"] })).rejects.toBeInstanceOf(KeinZugriffFehler);
      expect(await db().select().from(socialPost)).toHaveLength(0);
    });
  });

  describe("Wochenbericht: Entwurf", () => {
    // Montag, 21.12.2026, 7:31 Wiener Zeit
    const montag = wienerZeit("2026-12-21", "07:31");

    it("legt Montag 7:30 genau einen Entwurf an und benachrichtigt Alex", async () => {
      const r = await wochenberichtErzeugen(montag);
      expect(r.erzeugt).toBe(true);
      const [b] = await db().select().from(wochenbericht);
      expect(b).toMatchObject({ kw: 51, jahr: 2026, von: "2026-12-14", bis: "2026-12-20", status: "entwurf", mailAm: null, chatAm: null });
      expect(b?.inhaltMd).toContain("# Wochenbericht KW 51");
      const n = await db().select().from(benachrichtigung).where(eq(benachrichtigung.kontoId, team.alex));
      expect(n.some((x) => x.text.includes("KW 51") && x.link === `/bericht?id=${b?.id}`)).toBe(true);
      expect(await db().select().from(benachrichtigung).where(eq(benachrichtigung.kontoId, team.mia))).toHaveLength(0);
      expect((await eintraege("bericht")).join("\n")).toMatch(/System \| Wochenbericht als Entwurf erstellt \| KW 51/);
      // zweiter Lauf: kein zweiter Bericht
      expect((await wochenberichtErzeugen(wienerZeit("2026-12-21", "07:41"))).erzeugt).toBe(false);
      expect(await db().select().from(wochenbericht)).toHaveLength(1);
      // nichts ist nach außen gegangen
      expect(mail.gesendet).toEqual([]);
      expect(await chatTexte("general")).toEqual([]);
    });

    it("vor 7:30 gilt noch der Termin der Vorwoche, danach beginnt die neue Woche", async () => {
      await wochenberichtErzeugen(wienerZeit("2026-12-21", "07:29"));
      expect((await db().select().from(wochenbericht))[0]).toMatchObject({ kw: 50 });
      await wochenberichtErzeugen(montag);
      expect((await db().select().from(wochenbericht)).map((b) => b.kw).sort()).toEqual([50, 51]);
    });

    it("folgt der Einstellung (Freitag 16:00 deckt Montag bis Freitag ab)", async () => {
      await einstellungenSpeichern(await alex(), { versand: "fr-1600", empfaengerIds: [], abschnitte: ["zahlen", "aufgaben"] });
      await wochenberichtErzeugen(wienerZeit("2026-12-18", "16:05"));
      const [b] = await db().select().from(wochenbericht);
      expect(b).toMatchObject({ kw: 51, von: "2026-12-14", bis: "2026-12-18" });
      expect(JSON.parse(b?.ausgeblendetJson ?? "[]")).toEqual(["social", "postfach", "fristen", "releases"]);
      expect(b?.inhaltMd).not.toContain("## Social Media");
    });

    it("zeigt ohne Prepped-Verbindung einen ruhigen Hinweis statt eines Fehlers", async () => {
      await wochenberichtErzeugen(montag);
      const seite = await berichtSeite(await alex());
      expect(seite.aktuell?.daten.zahlen).toBeNull();
      expect(seite.aktuell?.markdown).toContain("Prepped ist nicht verbunden");
    });

    it("„Entwurf jetzt erstellen“ legt ihn an oder öffnet den vorhandenen", async () => {
      const jetzt = montag;
      const a = await entwurfJetzt(await alex(), jetzt);
      expect(a.neu).toBe(true);
      const b = await entwurfJetzt(await alex(), jetzt);
      expect(b).toEqual({ id: a.id, neu: false });
      await expect(entwurfJetzt(await lena(), jetzt)).rejects.toBeInstanceOf(KeinZugriffFehler);
      await expect(entwurfJetzt(await sarah(), jetzt)).rejects.toBeInstanceOf(KeinZugriffFehler);
    });
  });

  describe("Wochenbericht: nur Summen, keine Namen von Schüler:innen", () => {
    const fenster = { von: "2026-12-14", bis: "2026-12-20" };
    const mitten = wienerZeit("2026-12-16", "12:00");
    const danach = wienerZeit("2026-12-21", "07:31");

    it("sammelt die richtigen Zahlen aus HQ-Daten", async () => {
      const t = (x: Date) => x;
      await db().insert(aufgabe).values([
        { titel: "Login am Handy beheben", status: "erledigt", erledigtAm: t(mitten), erstelltAm: t(mitten) },
        { titel: "Alte Aufgabe", status: "erledigt", erledigtAm: new Date("2026-11-01T10:00:00Z"), erstelltAm: new Date("2026-11-01T10:00:00Z") },
        { titel: "Offen und überfällig", status: "eingang", frist: "2026-12-10" },
        { titel: "Im Review", status: "review" },
      ]);
      await db().insert(frist).values([{ titel: "Antwort auf Rückfragen", datum: "2026-12-23", art: "termin" }, { titel: "Längst vorbei", datum: "2026-12-01", art: "termin" }, { titel: "Erledigt", datum: "2026-12-22", art: "termin", erledigt: true }]);
      await db().insert(postfachGespraech).values([
        { betreff: "Frage zur Rechnung", status: "offen", erstelltAm: mitten }, { betreff: "Wartet", status: "wartet", zustId: team.lena, erstelltAm: mitten }, { betreff: "Erledigt", status: "erledigt", erledigtAm: mitten, erstelltAm: mitten, zustId: team.lena },
      ]);
      await db().insert(releaseNotiz).values({ quelleId: "pr:1", titel: "T", textMd: "Neues Video", gemergtAm: mitten, bereich: "schueler", oeffentlich: true });
      const [p] = await db().insert(socialPost).values({ titel: "Karussell „5 Lernmythen“", status: "veroeffentlicht", geplantFuer: mitten }).returning({ id: socialPost.id });
      await db().insert(socialKanalPost).values({ postId: p!.id, kanal: "instagram", status: "veroeffentlicht", kennzahlenJson: JSON.stringify({ reichweite: 1000, saves: 20, shares: 5, klicks: 10, registrierungen: 2 }) });
      await db().insert(socialPost).values([{ titel: "Wartet", status: "zur_freigabe" }, { titel: "Entwurf", status: "entwurf" }]);

      const d = await berichtDatenSammeln(fenster, danach);
      expect(d.aufgaben).toMatchObject({ erledigt: 1, offen: 2, ueberfaellig: 1, imReview: 1, erledigtListe: [{ titel: "Login am Handy beheben" }] });
      expect(d.postfach).toEqual({ offen: 1, wartet: 1, ohneZustaendige: 1, neu: 3, erledigt: 1 });
      expect(d.fristen.ueberfaellig).toBe(1);
      expect(d.fristen.naechste).toEqual([{ titel: "Antwort auf Rückfragen", datum: "2026-12-23", zustaendig: null }]);
      expect(d.social.veroeffentlicht).toEqual([{ titel: "Karussell „5 Lernmythen“", kanaele: ["Instagram"] }]);
      expect(d.social).toMatchObject({ kennzahlen: { reichweite: 1000, registrierungen: 2 }, wartetAufFreigabe: 1, entwuerfe: 1 });
      expect(d.releases).toMatchObject({ gesamt: 1, fuerNutzer: 1, liste: [{ text: "Neues Video", bereich: "Schüler" }] });
    });

    it("enthält nichts aus Postfach-Mails und nichts aus Aufgaben, die aus dem Postfach stammen", async () => {
      const NAME = "Erika Musterschülerin";
      await db().insert(postfachGespraech).values({ betreff: `Frage von ${NAME}`, vonName: NAME, vonAdresse: "erika.musterschuelerin@schule.example", status: "offen", preppedKontoRef: "konto-123", quelle: "prepped_feedback" });
      await db().insert(aufgabe).values([
        { titel: `Antwort an ${NAME}`, status: "erledigt", erledigtAm: mitten, quelle: "postfach" },
        { titel: `Meldung von ${NAME} prüfen`, status: "erledigt", erledigtAm: mitten, quelle: "meldung" },
      ]);
      const d = await berichtDatenSammeln(fenster, danach);
      expect(d.aufgaben.erledigt).toBe(2);
      expect(d.aufgaben.erledigtListe).toEqual([]);
      const alles = JSON.stringify(d);
      for (const verboten of [NAME, "Musterschülerin", "erika", "konto-123", "schule.example", "Frage von"]) expect(alles).not.toContain(verboten);
      // auch der fertige Bericht (Markdown, Mail, Chat) bleibt frei davon
      await wochenberichtErzeugen(danach);
      const [b] = await db().select().from(wochenbericht);
      expect(`${b?.zahlenJson}${b?.inhaltMd}`).not.toContain("Muster");
    });

    it("nimmt Zahlen aus Prepped aus dem Zwischenspeicher und zeigt Beispieldaten als solche", async () => {
      const kennzahlen = {
        zeitraumTage: 7, konten: { gesamt: 2903, neu: 165, verlauf: [] }, aktiv: { dau: 300, wau: 340, mau: 900, verlauf: [] },
        northStar: { wert: 120, vorwoche: 100, verlauf: [] }, retentionW4: 0.46, lernseiten: { summe: 420, verlauf: [] }, uebungen: { summe: 5000 }, uploadZuUebung: 0.7,
        kiKosten: { summe: 38.2, jeAktiv: 0.11 }, fehlerrate: 0.012, offeneSchulAnfragen: 3,
      };
      await speicherSchreiben("kennzahlen:7", kennzahlen, "2026-12-21T06:00:00Z", true);
      const bsp = await berichtDatenSammeln(fenster, danach);
      expect(bsp.zahlen).toMatchObject({ neueKonten: 165, aktivWoche: 340, kiKosten: 38.2, beispiel: true });
      await speicherSchreiben("kennzahlen:7", kennzahlen, new Date(), false);
      const echt = await berichtDatenSammeln(fenster, new Date());
      expect(echt.zahlen).toMatchObject({ neueKonten: 165, beispiel: false, veraltet: false });
    });
  });

  describe("Wochenbericht: Rechte, Prüfen und Senden", () => {
    let id: string;
    beforeEach(async () => { id = (await entwurfJetzt(await alex(), wienerZeit("2026-12-21", "07:31"))).id; });

    it("Lesen: Alex, Jonas, Mia und Lena ja, Sarah nein; Ändern nur mit Recht „voll“; Senden nur Alex", async () => {
      for (const z of [await alex(), await jonas(), await mia(), await lena()]) expect((await berichtSeite(z)).aktuell?.id).toBe(id);
      await expect(berichtSeite(await sarah())).rejects.toBeInstanceOf(KeinZugriffFehler);
      expect(await berichtSeite(await alex())).toMatchObject({ darfSchreiben: true, darfSenden: true });
      const admin = await zugriffVon(await kontoAnlegen("Admin Beispiel", "admin@prepped.at", "admin"));
      expect(await berichtSeite(admin)).toMatchObject({ darfSchreiben: true, darfSenden: false });
      expect(await berichtSeite(await lena())).toMatchObject({ darfSchreiben: false, darfSenden: false, einstellungen: null, personen: [] });
      // Kommentar ändern: Alex und Admin ja, Lena, Mia, Jonas (nur lesen) und Sarah nein
      await kommentarSpeichern(admin, { id, kommentar: "Danke an alle." });
      for (const z of [await lena(), await mia(), await jonas(), await sarah()]) await expect(kommentarSpeichern(z, { id, kommentar: "x" })).rejects.toBeInstanceOf(KeinZugriffFehler);
      // Mail und #general: nur Alex, auch Admin mit „voll“ nicht
      for (const z of [admin, await lena(), await mia(), await jonas(), await sarah()]) {
        await expect(perMail(z, { id, bestaetigt: true })).rejects.toBeInstanceOf(KeinZugriffFehler);
        await expect(inGeneralPosten(z, { id, bestaetigt: true })).rejects.toBeInstanceOf(KeinZugriffFehler);
        await expect(alsGeprueft(z, { id })).rejects.toBeInstanceOf(KeinZugriffFehler);
      }
      expect(mail.gesendet).toEqual([]);
      expect(await chatTexte("general")).toEqual([]);
    });

    it("Einstellungen darf nicht ändern, wer nur lesen darf", async () => {
      for (const z of [await lena(), await mia(), await jonas(), await sarah()]) await expect(einstellungenSpeichern(z, { versand: "mo-0730", empfaengerIds: [], abschnitte: [] })).rejects.toBeInstanceOf(KeinZugriffFehler);
    });

    it("Kommentar und Abschnitte rendern den Text neu und nehmen „geprüft“ zurück", async () => {
      const a = await alex();
      await alsGeprueft(a, { id });
      expect((await berichtSeite(a)).aktuell?.status).toBe("geprueft");
      await kommentarSpeichern(a, { id, kommentar: "Starke Woche." });
      let [b] = await db().select().from(wochenbericht);
      expect(b).toMatchObject({ status: "entwurf", geprueftAm: null, kommentar: "Starke Woche." });
      expect(b?.inhaltMd).toContain("Starke Woche.");
      await alsGeprueft(a, { id });
      await abschnittUmschalten(a, { id, abschnitt: "social", sichtbar: false });
      [b] = await db().select().from(wochenbericht);
      expect(b).toMatchObject({ status: "entwurf", ausgeblendetJson: JSON.stringify(["social"]) });
      expect(b?.inhaltMd).not.toContain("## Social Media");
      await abschnittUmschalten(a, { id, abschnitt: "social", sichtbar: true });
      expect((await db().select().from(wochenbericht))[0]?.inhaltMd).toContain("## Social Media");
      await expect(kommentarSpeichern(a, { id, kommentar: "x".repeat(2001) })).rejects.toBeInstanceOf(Eingabefehler);
      await expect(abschnittUmschalten(a, { id, abschnitt: "geheim", sichtbar: false })).rejects.toBeInstanceOf(Eingabefehler);
    });

    it("Mail: nur mit Bestätigung, nur wenn verbunden, eine Mail je Person, danach gesendet und gesperrt", async () => {
      const a = await alex();
      for (const roh of [{ id }, { id, bestaetigt: false }]) await expect(perMail(a, roh)).rejects.toBeInstanceOf(Eingabefehler);
      mail.ok = false;
      await expect(perMail(a, { id, bestaetigt: true })).rejects.toThrow(/Mail ist noch nicht verbunden/);
      expect((await berichtSeite(a)).mailVerbunden).toBe(false);
      expect(mail.gesendet).toEqual([]);
      expect((await db().select().from(wochenbericht))[0]?.status).toBe("entwurf");

      mail.ok = true;
      await einstellungenSpeichern(a, { versand: "mo-0730", empfaengerIds: [team.mia, team.jonas, team.sarah], abschnitte: ["zahlen", "aufgaben", "social", "postfach", "fristen", "releases"] });
      const erg = await perMail(a, { id, bestaetigt: true });
      expect(erg).toEqual({ gesendet: 2, fehler: 0 });
      // Sarah (Extern) bekommt nie einen Bericht, auch wenn ihre ID gewählt wurde
      expect(mail.gesendet.map((m) => m.an).sort()).toEqual(["jonas@prepped.at", "mia@prepped.at"]);
      expect(mail.gesendet.every((m) => m.betreff.startsWith("Wochenbericht KW 51") && m.text.includes("Automatisch erstellt von Prepped HQ"))).toBe(true);
      expect(mail.gesendet.every((m) => !m.text.includes("@"))).toBe(true);
      const [b] = await db().select().from(wochenbericht);
      expect(b).toMatchObject({ status: "gesendet", mailAnzahl: 2, gesendetVon: team.alex });
      expect((await eintraege("bericht")).join("\n")).toMatch(/Alex Hoebe \| Wochenbericht per Mail an das Team gesendet \| KW 51.*2 Empfänger/);
      await expect(perMail(a, { id, bestaetigt: true })).rejects.toThrow(/schon per Mail/);
      expect(mail.gesendet).toHaveLength(2);
      // gesendet bleibt gesendet
      await expect(kommentarSpeichern(a, { id, kommentar: "nachträglich" })).rejects.toThrow(/nicht mehr ändern/);
      await expect(zahlenNeuHolen(a, { id })).rejects.toThrow(/nicht mehr ändern/);
      await expect(abschnittUmschalten(a, { id, abschnitt: "social", sichtbar: false })).rejects.toThrow(/nicht mehr ändern/);
    });

    it("Mail ohne gewählte Empfänger:innen geht nicht", async () => {
      const a = await alex();
      await einstellungenSpeichern(a, { versand: "mo-0730", empfaengerIds: [], abschnitte: ["zahlen"] });
      await expect(perMail(a, { id, bestaetigt: true })).rejects.toThrow(/keine Empfängerin/);
      expect(mail.gesendet).toEqual([]);
    });

    it("#general: nur mit Bestätigung, postet die Kurzfassung mit Link, einmal", async () => {
      const a = await alex();
      await expect(inGeneralPosten(a, { id })).rejects.toBeInstanceOf(Eingabefehler);
      expect(await chatTexte("general")).toEqual([]);
      await kommentarSpeichern(a, { id, kommentar: "Danke, Team." });
      await inGeneralPosten(a, { id, bestaetigt: true });
      const texte = await chatTexte("general");
      expect(texte).toHaveLength(1);
      expect(texte[0]).toContain("Wochenbericht KW 51");
      expect(texte[0]).toContain("Danke, Team.");
      expect(texte[0]).toContain(`/bericht?id=${id}`);
      expect(texte[0]).not.toContain("## ");
      expect((await db().select().from(wochenbericht))[0]).toMatchObject({ status: "gesendet" });
      await expect(inGeneralPosten(a, { id, bestaetigt: true })).rejects.toThrow(/schon in #general gepostet/);
      expect(await chatTexte("general")).toHaveLength(1);
      expect((await eintraege("bericht")).join("\n")).toMatch(/Alex Hoebe \| Wochenbericht in #general gepostet/);
    });

    it("„Zahlen neu holen“ aktualisiert die Zahlen und behält Kommentar und Auswahl", async () => {
      const a = await alex();
      await kommentarSpeichern(a, { id, kommentar: "Bleibt." });
      await abschnittUmschalten(a, { id, abschnitt: "fristen", sichtbar: false });
      await db().insert(frist).values({ titel: "Neue Frist", datum: wienerTag(new Date(Date.now() + 86_400_000)), art: "termin" });
      await zahlenNeuHolen(a, { id }, new Date());
      const d = (await berichtSeite(a)).aktuell!;
      expect(d.kommentar).toBe("Bleibt.");
      expect(d.ausgeblendet).toEqual(["fristen"]);
      expect(d.daten.fristen.naechste.map((f) => f.titel)).toContain("Neue Frist");
    });

    it("lehnt einen unbekannten Bericht ab", async () => {
      await expect(kommentarSpeichern(await alex(), { id: "00000000-0000-4000-8000-000000000000", kommentar: "x" })).rejects.toBeInstanceOf(KeinZugriffFehler);
      await expect(perMail(await alex(), { id: "kaputt", bestaetigt: true })).rejects.toBeInstanceOf(Eingabefehler);
    });
  });

  it("die Beispieldaten sind als Beispiel markiert, lesbar und nie gepostet oder gesendet", async () => {
    expect((await berichtSeed(db() as never)).angelegt).toBeGreaterThan(0);
    expect((await berichtSeed(db() as never)).angelegt).toBe(0);
    const r = await releaseSeite(await alex());
    expect(r.eintraege.length).toBeGreaterThan(0);
    expect(r.eintraege.every((e) => e.beispiel && e.gepostetChatAm === null && e.socialPost === null)).toBe(true);
    const b = await berichtSeite(await alex());
    expect(b.aktuell).toMatchObject({ beispiel: true, status: "entwurf", mailAm: null, chatAm: null });
    expect(b.aktuell?.markdown).toContain("Beispieldaten");
  });

  it("der Zeitplan trifft Montag 7:30 in Sommer- und Winterzeit", () => {
    expect(letzterTermin(wienerZeit("2027-06-14", "07:30"), "2027-06-14", "mo-0730").zeit.toISOString()).toBe("2027-06-14T05:30:00.000Z");
    expect(letzterTermin(wienerZeit("2026-12-21", "07:30"), "2026-12-21", "mo-0730").zeit.toISOString()).toBe("2026-12-21T06:30:00.000Z");
    expect(berichtFenster("2027-06-14", "mo-0730")).toMatchObject({ von: "2027-06-07", bis: "2027-06-13", kw: 23 });
  });

  it("eine Änderung aus einem Merge steht nach einem Lauf unter Releases (Worker-Takt 5 Minuten)", async () => {
    github.prs = [pr(190, "Neues Lernraum-Design")];
    await releasesAbgleichen();
    github.prs = [pr(191, "Noch ein Merge", 0), pr(190, "Neues Lernraum-Design")];
    const r = await releasesAbgleichen();
    expect(r.neu).toBe(1);
    expect((await releaseSeite(await alex())).eintraege.map((e) => e.nummer)).toEqual([191, 190]);
    expect(await db().select().from(releaseNotiz).where(and(eq(releaseNotiz.nummer, 191)))).toHaveLength(1);
  });
});

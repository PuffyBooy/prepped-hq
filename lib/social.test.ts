import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { and, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { db, schliesseDb } from "@/lib/db";
import { benachrichtigung, markeDatei, protokoll, rolleRecht, socialDatei, socialKanalPost, socialKommentar, socialPost, wissenSeite, wissenVersion } from "@/lib/db/schema";
import { medienSpeichern } from "@/lib/dateien-speicher";
import { bufferClientSetzen, type BufferClient, type BufferPostZahlen, type BufferStatus, type FreigegebenerPost } from "@/lib/integrationen/buffer";
import { datenLesen as kalenderLesen } from "@/lib/kalender/lesen";
import { dateiFreigeben, dateiHochladen as markeHochladen, dateiLoeschen as markeLoeschen, hashtagsSetzen, vorlageAnlegen } from "@/lib/marke/schreiben";
import { markeDateiLesen, markeSeite } from "@/lib/marke/lesen";
import { socialAbgleichen } from "@/lib/social/abgleich";
import { socialZahlenAbgleichen } from "@/lib/social/zahlen";
import { freigegebenerPost } from "@/lib/social/freigabe";
import { postDetail, socialDateiLesen, socialSeite } from "@/lib/social/lesen";
import {
  aenderungAnfordern, anBufferUebergeben, dateiAusVideodatenbank, dateiHochladen, dateiLoeschen, freigeben, grafikAuftrag, ideeAnlegen, ideeInEntwurf, ideeStimme, kennzahlenEintragen, kommentieren,
  planungZurueckziehen, postAendern, postAnlegen, postLoeschen, zurFreigabe,
} from "@/lib/social/schreiben";
import { versionLesen, wissenSeiteLesen } from "@/lib/wissen/lesen";
import { favoritUmschalten, kommentieren as wissenKommentieren, seiteAnlegen, seiteLoeschen, seiteSpeichern, sichtbarkeitSetzen, versionWiederherstellen } from "@/lib/wissen/schreiben";
import { datenbankDa, datenbankZuruecksetzen, kontoAnlegen, rolleId, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

/**
 * Etappe 9 mit echter Datenbank und nachgebautem Buffer: Rechte je Rolle (Mia, Alex, Sarah, Jonas, Lena), Freigabe-Pflicht (kein Post zu
 * Buffer ohne Freigabe von Alex, auch nicht nach einer Änderung), Sarah lädt hoch und kommentiert, gibt aber nichts frei, Marken-Ordner
 * mit Freigabe, Wissen mit Sichtbarkeit und Zurücksetzen. Alle Daten erfunden (entwurf/BRIEF.md). Gegen ein echtes Buffer ist nichts getestet.
 */

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const MP4 = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]);
const TEXTDATEI = new TextEncoder().encode("<script>alert(1)</script>");
const datei = (name: string, bytes = PNG) => ({ name, groesse: bytes.length, bytes });

class BufferMock implements BufferClient {
  geplant: FreigegebenerPost[] = [];
  zurueck: string[] = [];
  statusAntwort: Record<string, BufferStatus> = {};
  verbunden = true;
  eingerichtet() { return this.verbunden; }
  async kanaele() { return []; }
  async planen(p: FreigegebenerPost) { this.geplant.push(p); return { bufferId: `buf-${this.geplant.length}` }; }
  async zurueckziehen(id: string) { this.zurueck.push(id); }
  async status(id: string): Promise<BufferStatus> { return this.statusAntwort[id] ?? { status: "geplant" }; }
  gesendet: BufferPostZahlen[] = [];
  async gesendetePosts(): Promise<BufferPostZahlen[]> { return this.gesendet; }
}

// Samstag, 19.12.2026 12:00 Wiener Zeit liegt in der Zukunft gegenüber „jetzt“ der Tests (echte Uhr); darum Termine weit voraus
const zukunft = (tage: number) => new Date(Date.now() + tage * 86_400_000).toISOString().slice(0, 10);

describe.skipIf(!datenbankDa)("Etappe 9: Social, Marken-Ordner, Wissen (mit Datenbank)", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;
  let buffer: BufferMock;
  let ordner: string;
  let alt: NodeJS.ProcessEnv;
  afterAll(schliesseDb);
  beforeEach(async () => {
    alt = { ...process.env };
    ordner = mkdtempSync(join(tmpdir(), "hq-dateien-"));
    process.env.HQ_DATEIEN = ordner;
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
    buffer = new BufferMock();
    bufferClientSetzen(buffer);
  });
  afterEach(() => { bufferClientSetzen(); process.env = alt; rmSync(ordner, { recursive: true, force: true }); });

  const alex = () => zugriffVon(team.alex);
  const mia = () => zugriffVon(team.mia);
  const sarah = () => zugriffVon(team.sarah);
  const eintraege = async (art: string) => (await db().select().from(protokoll).where(eq(protokoll.art, art))).map((p) => `${p.werName} | ${p.was} | ${p.ziel}`);
  const postMit = async (extra: Record<string, unknown> = {}) => (await postAnlegen(await mia(), { titel: "Reel „Vergessenskurve“", format: "reel", datum: zukunft(5), uhr: "18:00", kanaele: ["instagram", "tiktok"], text: "Nach 24 Stunden ist mehr als die Hälfte wieder weg.", hashtags: "lernen matura", ...extra })).id;
  const status = async (id: string) => (await db().select({ s: socialPost.status }).from(socialPost).where(eq(socialPost.id, id)))[0]?.s;

  describe("Rechte je Rolle (am Server)", () => {
    it("Lesende Rollen (Jonas, Lena) sehen Social, ändern aber nichts; Sarah legt nichts an und sieht ohne Auftrag nichts", async () => {
      const id = await postMit();
      for (const wer of [team.jonas, team.lena]) {
        const z = await zugriffVon(wer);
        expect((await socialSeite(z)).posts).toHaveLength(1);
        await expect(postAnlegen(z, { titel: "Neu" })).rejects.toThrow(/keine Berechtigung/);
        await expect(zurFreigabe(z, { id })).rejects.toThrow(/keine Berechtigung/);
        await expect(freigeben(z, { id })).rejects.toThrow(/Freigeben darf nur Alex/);
        await expect(ideeAnlegen(z, { titel: "Idee von mir" })).rejects.toThrow(/keine Berechtigung/);
      }
      const s = await sarah();
      expect((await socialSeite(s)).posts).toEqual([]);
      await expect(postAnlegen(s, { titel: "Neu" })).rejects.toThrow(/Teammitglieder/);
      await expect(postDetail(s, id)).rejects.toThrow(/keinen Zugriff/);
      await expect(postAendern(s, { id, titel: "Gekapert" })).rejects.toThrow(/Teammitglieder/);
      await expect(kommentieren(s, { id, text: "Hallo" })).rejects.toThrow(/keinen Zugriff/);
      await expect(dateiHochladen(s, id, datei("x.png"))).rejects.toThrow(/keinen Zugriff/);
    });

    it("Mia hat „voll“, aber Freigeben darf nur Alex (Owner), auch wenn sie es direkt aufruft", async () => {
      const id = await postMit();
      await zurFreigabe(await mia(), { id });
      await expect(freigeben(await mia(), { id })).rejects.toThrow(/nur Alex/);
      await expect(aenderungAnfordern(await mia(), { id, text: "Bitte kürzen, danke" })).rejects.toThrow(/nur Alex/);
      expect(await status(id)).toBe("zur_freigabe");
      expect(buffer.geplant).toEqual([]);
    });

    it("„Ansehen als“ gilt nur für den Owner und ändert nur die Anzeige", async () => {
      const id = await postMit();
      await grafikAuftrag(await alex(), { id, kontoId: team.sarah });
      const asSarah = await socialSeite(await alex(), { als: "extern" });
      expect(asSarah).toMatchObject({ sicht: "extern", darfFreigeben: false, darfSchreiben: false, ideen: [] });
      expect(asSarah.posts).toHaveLength(1);
      const miaSicht = await socialSeite(await mia(), { als: "extern" });
      expect(miaSicht.sicht).toBe("social");
      expect(miaSicht.darfFreigeben).toBe(false);
    });
  });

  describe("Freigabe-Pflicht: kein Post geht ohne Freigabe zu Buffer", () => {
    it("Ein Entwurf geht nie an Buffer, auch nicht mit direktem Aufruf", async () => {
      const id = await postMit();
      await expect(freigegebenerPost(id, "instagram")).rejects.toThrow(/nicht freigegeben/);
      const r = await anBufferUebergeben(await alex(), { id });
      expect(r.uebergeben).toBe(false);
      expect(buffer.geplant).toEqual([]);
      expect(await status(id)).toBe("entwurf");
    });

    it("„Zur Freigabe“ allein reicht nicht; erst Alex' Freigabe übergibt, genau einmal je Kanal, mit festem Zeitpunkt", async () => {
      const id = await postMit();
      await zurFreigabe(await mia(), { id });
      expect(buffer.geplant).toEqual([]);
      await expect(freigegebenerPost(id, "instagram")).rejects.toThrow(/nicht freigegeben/);
      expect((await db().select().from(benachrichtigung).where(eq(benachrichtigung.kontoId, team.alex))).map((b) => b.text)).toEqual([expect.stringContaining("zur Freigabe")]);

      const r = await freigeben(await alex(), { id });
      expect(r).toEqual({ uebergeben: true, hinweis: null });
      expect(buffer.geplant.map((p) => p.kanal).sort()).toEqual(["instagram", "tiktok"]);
      expect(buffer.geplant[0]).toMatchObject({ postId: id, titel: "Reel „Vergessenskurve“", hashtags: "#lernen #matura" });
      expect(buffer.geplant[0]?.geplantFuer.getTime()).toBeGreaterThan(Date.now());
      expect(await status(id)).toBe("geplant");
      expect((await db().select().from(socialKanalPost).where(eq(socialKanalPost.postId, id))).map((k) => k.status)).toEqual(["geplant", "geplant"]);
      // Ein zweiter Aufruf plant nichts doppelt
      await anBufferUebergeben(await alex(), { id });
      expect(buffer.geplant).toHaveLength(2);
      expect(await eintraege("social")).toEqual(expect.arrayContaining([
        "Mia Berger | Social-Post angelegt | SM-200 Reel „Vergessenskurve“", "Mia Berger | Social-Post zur Freigabe geschickt | SM-200 Reel „Vergessenskurve“",
        "Alex Hoebe | Social-Post freigegeben | SM-200 Reel „Vergessenskurve“", "Alex Hoebe | Social-Post an Buffer übergeben | SM-200 Reel „Vergessenskurve“",
      ]));
    });

    it("Bilder und Videos gehen mit kurzlebigen Links an Buffer, in Reihenfolge; nach der Freigabe sind Dateien gesperrt", async () => {
      process.env.BETTER_AUTH_SECRET = "test-geheimnis";
      process.env.HQ_URL = "https://team.example.test";
      const id = await postMit({ kanaele: ["instagram"] });
      const eins = await dateiHochladen(await mia(), id, datei("eins.png"));
      await dateiHochladen(await mia(), id, datei("zwei.png"));
      await zurFreigabe(await mia(), { id });
      await freigeben(await alex(), { id });
      const p = buffer.geplant[0];
      expect(p?.medien.map((m) => m.name)).toEqual(["eins.png", "zwei.png"]);
      expect(p?.medien[0]).toMatchObject({ art: "foto", mime: "image/png" });
      expect(p?.medien[0]?.url).toMatch(/^https:\/\/team\.example\.test\/api\/social-medien\//);
      await expect(dateiHochladen(await mia(), id, datei("drei.png"))).rejects.toThrow(/Freigabe zurück/);
      await expect(dateiLoeschen(await mia(), { id: eins.id })).rejects.toThrow(/Freigabe zurück/);
    });

    it("Ein Video aus der Videodatenbank lässt sich an einen Entwurf hängen (Kopie), nicht an einen freigegebenen Post", async () => {
      const id = await postMit({ kanaele: ["instagram"] });
      const [v] = await db().insert(markeDatei).values({ motiv: "Schlaf-Video", name: "schlaf.mp4", art: "video", mime: "video/mp4", groesse: MP4.length, pfad: (await medienSpeichern("marke", { groesse: MP4.length, bytes: MP4 })).pfad }).returning({ id: markeDatei.id });
      const d = await dateiAusVideodatenbank(await mia(), id, v!.id);
      expect(d.name).toBe("schlaf.mp4");
      const dateien = await db().select().from(socialDatei).where(eq(socialDatei.postId, id));
      expect(dateien).toHaveLength(1);
      expect(dateien[0]?.pfad).not.toBe((await db().select().from(markeDatei))[0]?.pfad);
      await expect(dateiAusVideodatenbank(await mia(), id, "00000000-0000-4000-8000-000000000000")).rejects.toThrow(/gibt es nicht/);
      await zurFreigabe(await mia(), { id });
      await freigeben(await alex(), { id });
      await expect(dateiAusVideodatenbank(await mia(), id, v!.id)).rejects.toThrow(/Freigabe zurück/);
    });

    it("Ohne Buffer-Zugang bleibt der Post „Freigegeben“ (ruhiger Hinweis), nichts geht raus", async () => {
      buffer.verbunden = false;
      const id = await postMit();
      await zurFreigabe(await mia(), { id });
      const r = await freigeben(await alex(), { id });
      expect(r.uebergeben).toBe(false);
      expect(r.hinweis).toMatch(/Buffer ist noch nicht verbunden/);
      expect(await status(id)).toBe("freigegeben");
      expect(buffer.geplant).toEqual([]);
    });

    it("Jede Änderung nach der Freigabe hebt sie auf (zurück in Entwurf, neue Freigabe nötig)", async () => {
      buffer.verbunden = false;
      const id = await postMit();
      await zurFreigabe(await mia(), { id });
      await freigeben(await alex(), { id });
      expect(await status(id)).toBe("freigegeben");
      const r = await postAendern(await mia(), { id, text: "Ganz anderer Text, der nie freigegeben wurde." });
      expect(r.zurueckAnEntwurf).toBe(true);
      expect(await status(id)).toBe("entwurf");
      buffer.verbunden = true;
      await expect(freigegebenerPost(id, "instagram")).rejects.toThrow(/nicht freigegeben/);
      expect((await anBufferUebergeben(await mia(), { id })).uebergeben).toBe(false);
      expect(buffer.geplant).toEqual([]);
    });

    it("Auch ein an der Anwendung vorbei geänderter Text (Fingerabdruck) kommt nicht durch", async () => {
      buffer.verbunden = false;
      const id = await postMit();
      await zurFreigabe(await mia(), { id });
      await freigeben(await alex(), { id });
      await db().update(socialPost).set({ text: "Heimlich geändert" }).where(eq(socialPost.id, id));
      await expect(freigegebenerPost(id, "instagram")).rejects.toThrow(/nach der Freigabe geändert/);
      buffer.verbunden = true;
      const r = await anBufferUebergeben(await alex(), { id });
      expect(r.uebergeben).toBe(false);
      expect(buffer.geplant).toEqual([]);
    });

    it("Ein Post in der Vergangenheit geht nicht raus, und ohne Kanal, Zeit oder Text lässt er sich gar nicht zur Freigabe schicken", async () => {
      await expect(zurFreigabe(await mia(), { id: await postMit({ kanaele: [] }) })).rejects.toThrow(/Kanal/);
      await expect(zurFreigabe(await mia(), { id: await postMit({ datum: null }) })).rejects.toThrow(/Datum/);
      await expect(zurFreigabe(await mia(), { id: await postMit({ text: "" }) })).rejects.toThrow(/Text/);
      await expect(zurFreigabe(await mia(), { id: await postMit({ datum: "2020-01-01" }) })).rejects.toThrow(/Vergangenheit/);
      expect(buffer.geplant).toEqual([]);
    });

    it("Änderung anfordern: nur Alex, mit Text, zurück an Entwurf, Mia bekommt eine Benachrichtigung", async () => {
      const id = await postMit();
      await zurFreigabe(await mia(), { id });
      await expect(aenderungAnfordern(await alex(), { id, text: "kurz" })).rejects.toThrow(/mindestens 5/);
      await aenderungAnfordern(await alex(), { id, text: "Bitte Hook im ersten Satz." });
      expect(await status(id)).toBe("entwurf");
      const s = await socialSeite(await mia());
      expect(s.posts[0]?.aenderungText).toBe("Bitte Hook im ersten Satz.");
      expect((await db().select().from(benachrichtigung).where(eq(benachrichtigung.kontoId, team.mia))).map((b) => b.text).join()).toMatch(/wünscht eine Änderung/);
      expect((await db().select().from(socialKommentar).where(eq(socialKommentar.postId, id))).map((k) => k.text)).toContain("Änderung gewünscht: Bitte Hook im ersten Satz.");
      await expect(aenderungAnfordern(await alex(), { id, text: "Nochmal bitte" })).rejects.toThrow(/auf Freigabe wartet/);
    });

    it("Planung zurückziehen löscht in Buffer, hebt die Freigabe auf und lässt den Post wieder bearbeiten; scheitert Buffer, bleibt alles", async () => {
      const id = await postMit();
      await zurFreigabe(await mia(), { id });
      await freigeben(await alex(), { id });
      await expect(postAendern(await mia(), { id, text: "Neu" })).rejects.toThrow(/Planung zuerst zurück/);
      await expect(postLoeschen(await mia(), { id })).rejects.toThrow(/Planung zurück/);
      buffer.verbunden = false;
      await expect(planungZurueckziehen(await mia(), { id })).rejects.toThrow(/nicht verbunden/);
      expect(await status(id)).toBe("geplant");
      buffer.verbunden = true;
      await planungZurueckziehen(await mia(), { id });
      expect(buffer.zurueck.sort()).toEqual(["buf-1", "buf-2"]);
      expect(await status(id)).toBe("entwurf");
      expect((await db().select().from(socialKanalPost).where(eq(socialKanalPost.postId, id))).map((k) => k.bufferId)).toEqual([null, null]);
      await postAendern(await mia(), { id, text: "Neu und besser" });
    });

    it("Der Abgleich liest nur den Status aus Buffer (veröffentlicht, Summen), er sendet nichts", async () => {
      const id = await postMit();
      await zurFreigabe(await mia(), { id });
      await freigeben(await alex(), { id });
      buffer.statusAntwort = { "buf-1": { status: "veroeffentlicht", kennzahlen: { reichweite: 1200, saves: 30 } }, "buf-2": { status: "veroeffentlicht", kennzahlen: { reichweite: 800 } } };
      const n = buffer.geplant.length;
      expect(await socialAbgleichen()).toEqual({ geprueft: 2, veroeffentlicht: 2, fehler: 0 });
      expect(buffer.geplant).toHaveLength(n);
      expect(await status(id)).toBe("veroeffentlicht");
      const z = (await socialSeite(await mia())).posts[0];
      expect(z?.kennzahlen).toMatchObject({ reichweite: 2000, saves: 30 });
      await kennzahlenEintragen(await mia(), { id, kanal: "instagram", reichweite: 1200, saves: 30, shares: 5, klicks: 40, registrierungen: 3 });
      expect((await socialSeite(await mia())).posts[0]?.kennzahlen).toMatchObject({ klicks: 40, registrierungen: 3, reichweite: 2000 });
      await expect(kennzahlenEintragen(await mia(), { id, kanal: "instagram", reichweite: -1, saves: 0, shares: 0, klicks: 0, registrierungen: 0 })).rejects.toThrow(/negativ/);
    });
  });

  describe("Zahlen aus Buffer", () => {
    it("Fehlt der Buffer-Zugang, steht der Grund auf der Social-Seite statt stiller Leere; danach ist er wieder weg", async () => {
      buffer.verbunden = false;
      await socialZahlenAbgleichen();
      expect((await socialSeite(await alex())).bufferZahlen?.fehler).toMatch(/BUFFER_TOKEN/);
      expect((await socialSeite(await sarah())).bufferZahlen).toBeNull();
      buffer.verbunden = true;
      await socialZahlenAbgleichen();
      expect((await socialSeite(await alex())).bufferZahlen).toMatchObject({ fehler: null });
    });
    it("Aufrufe und Likes aller veröffentlichten Posts landen auf der Seite, auch direkt in Buffer geplante; Sarah sieht sie nicht", async () => {
      expect(await socialZahlenAbgleichen()).toEqual({ posts: 0, fehler: null });
      const jetzt = new Date();
      buffer.gesendet = [
        { bufferId: "direkt-1", kanal: "tiktok", text: "Lerntyp Video", gesendetAm: new Date(jetzt.getTime() - 86_400_000), zahlen: { aufrufe: 242, likes: 3, kommentare: 0, reichweite: 0, shares: 0, saves: 0 }, zahlenStand: jetzt },
        { bufferId: "direkt-2", kanal: "linkedin", text: "Neu heute", gesendetAm: jetzt, zahlen: null, zahlenStand: null },
      ];
      expect(await socialZahlenAbgleichen()).toEqual({ posts: 2, fehler: null });
      // zweiter Lauf ohne neue Zahlen überschreibt gespeicherte Zahlen nicht mit „nichts“
      buffer.gesendet = [{ ...buffer.gesendet[0]!, zahlen: null }];
      await socialZahlenAbgleichen();
      const seite = await socialSeite(await mia());
      expect(seite.bufferPosts.map((b) => [b.bufferId, b.zahlen?.aufrufe ?? null, b.hqNummer])).toEqual([["direkt-2", null, null], ["direkt-1", 242, null]]);
      expect(seite.zahlenStand).not.toBeNull();
      expect((await socialSeite(await sarah())).bufferPosts).toEqual([]);
    });
  });

  describe("Grafik-Auftrag an Sarah (extern)", () => {
    it("Sarah sieht nur ihren Post, lädt eine Grafik hoch und kommentiert, gibt aber nichts frei und ändert nichts", async () => {
      const id = await postMit();
      const anderer = await postMit({ titel: "Anderer Post" });
      await expect(grafikAuftrag(await mia(), { id, kontoId: team.jonas })).rejects.toThrow(/kein externes Konto/);
      await grafikAuftrag(await mia(), { id, kontoId: team.sarah });
      expect((await db().select().from(benachrichtigung).where(eq(benachrichtigung.kontoId, team.sarah))).map((b) => b.text).join()).toMatch(/bittet dich um eine Grafik/);

      const s = await sarah();
      const seite = await socialSeite(s);
      expect(seite.posts.map((p) => p.id)).toEqual([id]);
      expect(seite).toMatchObject({ sicht: "extern", ideen: [], personen: [], darfSchreiben: false, darfFreigeben: false });
      expect(seite.posts[0]?.kennzahlen).toBeNull();

      const neu = await dateiHochladen(s, id, datei("cover-v2.png"));
      await kommentieren(s, { id, text: "Cover v2: größere Schrift, Limette nur als Akzent." });
      const d = await postDetail(s, id);
      expect(d.dateien).toEqual([expect.objectContaining({ name: "cover-v2.png", von: "Sarah Wimmer", bild: true })]);
      expect(d.kommentare.map((k) => k.text)).toEqual(expect.arrayContaining(["Cover v2: größere Schrift, Limette nur als Akzent."]));
      expect((await socialDateiLesen(s, neu.id)).name).toBe("cover-v2.png");
      expect(await status(id)).toBe("entwurf");

      // Nichts darüber hinaus
      await expect(freigeben(s, { id })).rejects.toThrow(/nur Alex/);
      await expect(zurFreigabe(s, { id })).rejects.toThrow(/Teammitglieder/);
      await expect(aenderungAnfordern(s, { id, text: "Ich will das anders" })).rejects.toThrow(/nur Alex/);
      await expect(anBufferUebergeben(s, { id })).rejects.toThrow();
      await expect(planungZurueckziehen(s, { id })).rejects.toThrow(/Teammitglieder/);
      await expect(grafikAuftrag(s, { id, kontoId: team.sarah })).rejects.toThrow(/Teammitglieder/);
      await expect(postLoeschen(s, { id })).rejects.toThrow(/Teammitglieder/);
      // Fremde Posts und Dateien: nicht sichtbar, nicht ladbar
      await expect(dateiHochladen(s, anderer, datei("x.png"))).rejects.toThrow(/keinen Zugriff/);
      await expect(kommentieren(s, { id: anderer, text: "Hi" })).rejects.toThrow(/keinen Zugriff/);
      const fremd = await dateiHochladen(await mia(), anderer, datei("intern.png"));
      await expect(socialDateiLesen(s, fremd.id)).rejects.toThrow(/keinen Zugriff/);
      expect(buffer.geplant).toEqual([]);
    });

    it("Hochgeladen werden nur Bilder und Videos (am Inhalt erkannt), nicht Skripte mit Bildnamen", async () => {
      const id = await postMit();
      await grafikAuftrag(await mia(), { id, kontoId: team.sarah });
      await expect(dateiHochladen(await sarah(), id, datei("bild.png", TEXTDATEI))).rejects.toThrow(/nur Bilder/);
      await expect(dateiHochladen(await sarah(), id, datei("leer.png", new Uint8Array()))).rejects.toThrow(/leer/);
      await dateiHochladen(await sarah(), id, datei("clip.mp4", MP4));
      expect(await db().select().from(socialDatei).where(eq(socialDatei.postId, id))).toHaveLength(1);
    });

    it("Läuft Sarahs Zugang ab, ist alles zu", async () => {
      const id = await postMit();
      await grafikAuftrag(await mia(), { id, kontoId: team.sarah });
      const abgelaufen = await kontoAnlegen("Alt Extern", "alt@example.at", "extern", { bis: new Date("2020-01-01T00:00:00Z") });
      await expect(zugriffVon(abgelaufen)).rejects.toThrow();
      await expect(grafikAuftrag(await mia(), { id, kontoId: abgelaufen })).rejects.toThrow(/kein externes Konto/);
    });
  });

  describe("Ideen, Kalender, Posts löschen", () => {
    it("Ideen: eine Stimme je Person, sortiert nach Stimmen, „In Entwurf umwandeln“ legt einen Entwurf an", async () => {
      const a = (await ideeAnlegen(await mia(), { titel: "Matura-Countdown als wöchentliche Serie" })).id;
      const b = (await ideeAnlegen(await alex(), { titel: "Gründer-Alltag: Schule bis 17 Uhr, danach Startup" })).id;
      expect(await ideeStimme(await mia(), { id: b })).toEqual({ gestimmt: true });
      expect((await socialSeite(await alex())).ideen.map((i) => [i.titel.split(/[ -]/)[0], i.stimmen])).toEqual([["Gründer", 2], ["Matura", 1]]);
      expect(await ideeStimme(await mia(), { id: b })).toEqual({ gestimmt: false });
      expect((await socialSeite(await alex())).ideen.find((i) => i.id === b)?.stimmen).toBe(1);
      const { postId } = await ideeInEntwurf(await mia(), { id: a });
      expect(await status(postId)).toBe("entwurf");
      expect((await socialSeite(await mia())).ideen.map((i) => i.id)).toEqual([b]);
      await expect(ideeInEntwurf(await mia(), { id: a })).rejects.toThrow(/nicht mehr/);
    });

    it("Kalender: die Ebene Social-Posts zeigt geplante Posts (nur Wer Social sehen darf)", async () => {
      const tag = zukunft(5);
      const id = await postMit({ datum: tag });
      const eintrag = async (wer: string) => (await kalenderLesen(await zugriffVon(wer), tag, tag)).eintraege.filter((e) => e.ebene === "social");
      const e = await eintrag(team.alex);
      expect(e).toHaveLength(1);
      expect(e[0]).toMatchObject({ quelle: "social", titel: "SM-200 Reel „Vergessenskurve“ (Instagram, TikTok) · Entwurf", startUhr: "18:00", link: `/social?post=${id}` });
      expect(await eintrag(team.jonas)).toHaveLength(1);
      expect((await kalenderLesen(await zugriffVon(team.alex), zukunft(20), zukunft(21))).eintraege.filter((x) => x.ebene === "social")).toEqual([]);
    });

    it("Post löschen ist protokolliert und räumt Grafiken weg", async () => {
      const id = await postMit();
      await dateiHochladen(await mia(), id, datei("a.png"));
      await postLoeschen(await mia(), { id });
      expect(await db().select().from(socialPost)).toEqual([]);
      expect(await db().select().from(socialDatei)).toEqual([]);
      expect(await eintraege("social")).toContain("Mia Berger | Social-Post gelöscht | SM-200 Reel „Vergessenskurve“");
    });
  });

  describe("Marken-Ordner", () => {
    it("Sarah lädt hoch, die Datei wartet; nur Alex gibt frei; „nur intern“ und fremde Wartende sieht Sarah nicht", async () => {
      const s = await sarah();
      const hoch = (z: Awaited<ReturnType<typeof sarah>>, motiv: string, lizenz = "eigen", bytes = PNG) => markeHochladen(z, { motiv, art: "foto", kanal: "instagram", lizenz }, datei("foto.png", bytes));
      const meine = await hoch(s, "Hintergrund Matura-Countdown");
      const miasWartend = await hoch(await mia(), "Screenshot Lernseite Biologie");
      const intern = await hoch(await mia(), "Team im Büro", "nur_intern");
      await dateiFreigeben(await alex(), { id: intern.id });
      const frei = await hoch(await mia(), "Schreibtisch-Szene");
      await dateiFreigeben(await alex(), { id: frei.id });

      expect((await markeSeite(s)).dateien.map((d) => d.motiv).sort()).toEqual(["Hintergrund Matura-Countdown", "Schreibtisch-Szene"]);
      await expect(markeDateiLesen(s, intern.id)).rejects.toThrow(/keinen Zugriff/);
      await expect(markeDateiLesen(s, miasWartend.id)).rejects.toThrow(/keinen Zugriff/);
      expect((await markeDateiLesen(s, meine.id)).name).toBe("foto.png");
      expect((await markeSeite(await mia())).dateien).toHaveLength(4);
      expect((await markeSeite(await alex())).satz).toMatch(/2 Dateien warten auf Freigabe/);

      await expect(dateiFreigeben(s, { id: meine.id })).rejects.toThrow(/nur Alex/);
      await expect(dateiFreigeben(await mia(), { id: meine.id })).rejects.toThrow(/nur Alex/);
      await expect(markeLoeschen(s, { id: meine.id })).rejects.toThrow(/Teammitglieder/);
      await dateiFreigeben(await alex(), { id: meine.id });
      expect((await db().select().from(markeDatei).where(eq(markeDatei.id, meine.id)))[0]).toMatchObject({ freigabe: "freigegeben" });
      await markeLoeschen(await mia(), { id: miasWartend.id });
      expect(await eintraege("marke")).toEqual(expect.arrayContaining([
        "Sarah Wimmer | Marken-Datei hochgeladen (wartet auf Freigabe) | Hintergrund Matura-Countdown", "Alex Hoebe | Marken-Datei freigegeben | Hintergrund Matura-Countdown",
        "Mia Berger | Marken-Datei gelöscht | Screenshot Lernseite Biologie",
      ]));
    });

    it("Foto oder Video muss zum Inhalt passen; Vorlagen-Links nur https, Vorlagen und Hashtags nur Team", async () => {
      await expect(markeHochladen(await mia(), { motiv: "Ein Video", art: "video", kanal: "tiktok", lizenz: "eigen" }, datei("v.mp4", PNG))).rejects.toThrow(/kein Video/);
      await expect(markeHochladen(await mia(), { motiv: "Ein Foto", art: "foto", kanal: "tiktok", lizenz: "eigen" }, datei("f.png", MP4))).rejects.toThrow(/kein Foto/);
      await markeHochladen(await mia(), { motiv: "B-Roll Handy", art: "video", kanal: "tiktok", lizenz: "eigen" }, datei("v.mp4", MP4));
      await expect(vorlageAnlegen(await mia(), { name: "Böse", link: "javascript:alert(1)" })).rejects.toThrow(/https/);
      await expect(vorlageAnlegen(await sarah(), { name: "Story", link: "https://canva.com/x" })).rejects.toThrow(/Teammitglieder/);
      await vorlageAnlegen(await mia(), { name: "Story-Vorlage", format: "1080 × 1920 px", link: "https://www.canva.com/design/story", postFormat: "story" });
      expect((await markeSeite(await mia())).vorlagen).toHaveLength(1);
      expect((await markeSeite(await sarah())).vorlagen).toEqual([]);
      expect((await hashtagsSetzen(await mia(), { hashtags: "prepped, #lernen matura2027" })).hashtags).toBe("#prepped #lernen #matura2027");
      await expect(hashtagsSetzen(await sarah(), { hashtags: "#x" })).rejects.toThrow(/Teammitglieder/);
      await expect(markeSeite(await zugriffVon(await kontoAnlegen("Keine Rolle", "x@example.at", "lesen")).then((z) => ({ ...z, lage: { ...z.lage, rechte: {} } })))).rejects.toThrow(/keine Berechtigung/);
    });
  });

  describe("Wissen", () => {
    const extern = async (stufe: "lesen" | "keins") => { await db().update(rolleRecht).set({ stufe }).where(and(eq(rolleRecht.rolleId, await rolleId("extern")), eq(rolleRecht.bereich, "wissen"))); };

    it("Eine Seite lässt sich auf eine alte Fassung zurücksetzen (neue Fassung mit altem Inhalt, Verlauf bleibt, Protokoll)", async () => {
      const m = await mia();
      const { id } = await seiteAnlegen(m, { titel: "Konzept: Zusammen lernen", bereich: "produkt", vorlage: "konzept" });
      await seiteSpeichern(m, { id, inhalt: "## Idee\nErste Fassung." });
      await seiteSpeichern(m, { id, inhalt: "## Idee\nZweite Fassung, ganz anders." });
      expect(await seiteSpeichern(m, { id, inhalt: "## Idee\nZweite Fassung, ganz anders." })).toEqual({ neueFassung: null });
      let d = (await wissenSeiteLesen(m, { seite: id })).aktiv;
      expect(d?.versionen.map((v) => v.nr)).toEqual([3, 2, 1]);
      expect((await versionLesen(m, id, 2)).inhaltMd).toBe("## Idee\nErste Fassung.");

      const j = await zugriffVon(team.jonas);
      await versionWiederherstellen(j, { id, nr: 2 });
      d = (await wissenSeiteLesen(m, { seite: id })).aktiv;
      expect(d?.inhaltMd).toBe("## Idee\nErste Fassung.");
      expect(d?.versionen.map((v) => [v.nr, v.hinweis])).toEqual([[4, "Zurückgesetzt auf Fassung 2"], [3, ""], [2, ""], [1, "Aus Vorlage „Konzept“"]]);
      expect(d?.bloecke[0]).toMatchObject({ art: "h2" });
      expect(await eintraege("wissen")).toEqual(expect.arrayContaining(["Jonas Leitner | Wissen-Seite auf Fassung 2 zurückgesetzt | Konzept: Zusammen lernen"]));
      await expect(versionWiederherstellen(m, { id, nr: 99 })).rejects.toThrow(/gibt es nicht/);
      // Nicht verlorene Zwischenstände: Fassung 3 ist weiter lesbar
      expect((await versionLesen(m, id, 3)).inhaltMd).toContain("ganz anders");
    });

    it("Sichtbarkeit: „Nur Owner & Admin“ sehen Mia, Jonas und Sarah nicht, auch nicht per Adresse, Suche oder Verknüpfung", async () => {
      const a = await alex();
      const { id: geheim } = await seiteAnlegen(a, { titel: "Förderungen", bereich: "firma" });
      await seiteSpeichern(a, { id: geheim, inhalt: "| Programm | Frist |\n| aws Preseed | 18.12. |" });
      await sichtbarkeitSetzen(a, { id: geheim, sicht: "owner_admin" });
      const { id: offen } = await seiteAnlegen(await mia(), { titel: "Strategie 2027", bereich: "firma" });
      await seiteSpeichern(await mia(), { id: offen, inhalt: "Siehe [[Förderungen]] und [[Gibt es nicht]]." });

      const m = await mia();
      const liste = await wissenSeiteLesen(m, { seite: geheim });
      expect(liste.seiten.map((s) => s.titel)).toEqual(["Strategie 2027"]);
      expect(liste.aktiv).toBeNull();
      expect((await wissenSeiteLesen(m, { suche: "aws" })).treffer).toEqual([]);
      expect((await wissenSeiteLesen(m, { seite: offen })).aktiv?.aufloesung).toEqual({});
      expect((await wissenSeiteLesen(a, { seite: offen })).aktiv?.aufloesung["förderungen"]).toMatchObject({ id: geheim });
      expect((await wissenSeiteLesen(a, { seite: geheim })).aktiv?.rueckverweise.map((r) => r.titel)).toEqual(["Strategie 2027"]);
      await expect(seiteSpeichern(m, { id: geheim, inhalt: "x" })).rejects.toThrow(/gibt es nicht/);
      await expect(favoritUmschalten(m, { id: geheim })).rejects.toThrow(/gibt es nicht/);
      await expect(sichtbarkeitSetzen(m, { id: offen, sicht: "owner_admin" })).rejects.toThrow(/nur Owner und Admin/);
      await expect(seiteLoeschen(m, { id: offen })).rejects.toThrow(/nur Owner und Admin/);
      expect(await eintraege("wissen")).toContain("Alex Hoebe | Wissen-Sichtbarkeit geändert | Förderungen: Alle im Team → Nur Owner & Admin");
    });

    it("Seiten „Nur Owner & Admin“ ändert ein Admin, aber kein Teammitglied mit Wissen-Recht", async () => {
      const a = await alex();
      const { id } = await seiteAnlegen(a, { titel: "Entscheidungen", bereich: "firma" });
      const admin = await zugriffVon(await kontoAnlegen("Ada Admin", "ada@prepped.at", "admin"));
      await sichtbarkeitSetzen(a, { id, sicht: "owner_admin" });
      await seiteSpeichern(admin, { id, inhalt: "Vom Admin" });
      expect((await wissenSeiteLesen(admin, { seite: id })).aktiv).toMatchObject({ inhaltMd: "Vom Admin", darfBearbeiten: true, darfSichtbarkeit: true });
      await sichtbarkeitSetzen(a, { id, sicht: "alle" });
      const lena = await zugriffVon(team.lena);
      expect((await wissenSeiteLesen(lena, { seite: id })).aktiv?.darfBearbeiten).toBe(true);
      await sichtbarkeitSetzen(admin, { id, sicht: "owner_admin" });
      expect((await wissenSeiteLesen(await zugriffVon(team.jonas), { seite: id })).aktiv).toBeNull();
    });

    it("Sarah (Extern) hat Wissen standardmäßig gar nicht; mit Recht „lesen“ sieht sie nur „Extern sichtbar“ und kann nichts ändern", async () => {
      const a = await alex();
      const { id: intern } = await seiteAnlegen(a, { titel: "Interne Seite", bereich: "team" });
      const { id: ext } = await seiteAnlegen(a, { titel: "Hashtag-Regeln", bereich: "marketing" });
      await sichtbarkeitSetzen(a, { id: ext, sicht: "extern" });
      await expect(wissenSeiteLesen(await sarah(), {})).rejects.toThrow(/keine Berechtigung/);
      await extern("lesen");
      const s = await sarah();
      const d = await wissenSeiteLesen(s, {});
      expect(d.seiten.map((x) => x.titel)).toEqual(["Hashtag-Regeln"]);
      expect(d.darfSchreiben).toBe(false);
      expect((await wissenSeiteLesen(s, { seite: intern })).aktiv).toBeNull();
      await expect(seiteSpeichern(s, { id: ext, inhalt: "x" })).rejects.toThrow(/keine Berechtigung/);
      await extern("keins");
    });

    it("Kommentare, Favoriten, Suche (Volltext) und Löschen nur durch Owner und Admin", async () => {
      const m = await mia();
      const { id } = await seiteAnlegen(m, { titel: "Betrieb & Server", bereich: "technik" });
      await seiteSpeichern(m, { id, inhalt: "Eigener Server mit Docker und Caddy. Auto-Update alle zwei Minuten." });
      await wissenKommentieren(await zugriffVon(team.jonas), { id, text: "Backups fehlen hier noch." });
      expect((await favoritUmschalten(m, { id })).favorit).toBe(true);
      const d = await wissenSeiteLesen(m, { seite: "betrieb-server" });
      expect(d.aktiv?.kommentare.map((k) => [k.autor, k.text])).toEqual([["Jonas Leitner", "Backups fehlen hier noch."]]);
      expect(d.seiten[0]?.favorit).toBe(true);
      expect((await wissenSeiteLesen(await zugriffVon(team.jonas), {})).seiten[0]?.favorit).toBe(false);
      expect((await wissenSeiteLesen(m, { suche: "Kubernetes" })).treffer.map((t) => t.titel)).toEqual([]);
      expect((await wissenSeiteLesen(m, { suche: "Server" })).treffer.map((t) => t.titel)).toEqual(["Betrieb & Server"]);
      expect((await wissenSeiteLesen(m, { suche: "Auto-Update" })).treffer.map((t) => t.titel)).toEqual(["Betrieb & Server"]);
      await expect(wissenKommentieren(await sarah(), { id, text: "Hi" })).rejects.toThrow();
      await seiteLoeschen(await alex(), { id });
      expect(await db().select().from(wissenSeite)).toEqual([]);
      expect(await db().select().from(wissenVersion)).toEqual([]);
      expect(await eintraege("wissen")).toContain("Alex Hoebe | Wissen-Seite gelöscht | Betrieb & Server");
    });
  });
});

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { db, schliesseDb } from "@/lib/db";
import { benachrichtigung, konto, protokoll, socialKanalPost, socialKommentar, socialPost, youtubeVerbindung } from "@/lib/db/schema";
import { bufferClientSetzen, type BufferClient, type BufferStatus, type FreigegebenerPost } from "@/lib/integrationen/buffer";
import { youtubeHttpSetzen } from "@/lib/integrationen/youtube";
import { socialAbgleichen } from "@/lib/social/abgleich";
import { youtubeAnzeige, youtubeTrennen, youtubeVerbinden } from "@/lib/social/ausgang";
import { socialSeite } from "@/lib/social/lesen";
import { socialZahlenAbgleichen } from "@/lib/social/zahlen";
import { anBufferUebergeben, dateiHochladen, freigeben, planungZurueckziehen, postAnlegen, zurFreigabe } from "@/lib/social/schreiben";
import { nurOwnerFreigabePruefen } from "@/lib/social/zugriff";
import { socialSelbstFreigebenSetzen } from "@/lib/team/personen";
import { datenbankDa, datenbankZuruecksetzen, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

/**
 * Freigabe pro Person und YouTube direkt, mit echter Datenbank, nachgebautem Buffer und nachgebautem Google. Alle Daten erfunden.
 * Gegen echtes YouTube ist nichts getestet.
 */

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const MP4 = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]);
const zukunft = (tage: number) => new Date(Date.now() + tage * 86_400_000).toISOString().slice(0, 10);
const json = (daten: unknown, status = 200, kopf: Record<string, string> = {}) => new Response(JSON.stringify(daten), { status, headers: { "content-type": "application/json", ...kopf } });

class BufferMock implements BufferClient {
  geplant: FreigegebenerPost[] = [];
  eingerichtet() { return true; }
  async kanaele() { return []; }
  async planen(p: FreigegebenerPost) { this.geplant.push(p); return { bufferId: `buf-${this.geplant.length}` }; }
  async zurueckziehen() {}
  async status(): Promise<BufferStatus> { return { status: "geplant" }; }
  async gesendetePosts() { return []; }
}

describe.skipIf(!datenbankDa)("Social: Selbst-Freigabe und YouTube direkt (mit Datenbank)", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;
  let buffer: BufferMock;
  let ordner: string;
  let alt: NodeJS.ProcessEnv;
  let google: { url: string; methode: string; body?: string }[];
  let videoStatus: unknown;
  let thumbnailAntwort: Response;
  afterAll(schliesseDb);
  beforeEach(async () => {
    alt = { ...process.env };
    ordner = mkdtempSync(join(tmpdir(), "hq-dateien-"));
    Object.assign(process.env, { HQ_DATEIEN: ordner, GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "geheim", HQ_VERSCHLUESSELUNG_SCHLUESSEL: Buffer.alloc(32, 5).toString("base64"), BETTER_AUTH_SECRET: "test-geheimnis", HQ_URL: "https://team.prepped.at" });
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
    buffer = new BufferMock();
    bufferClientSetzen(buffer);
    google = [];
    thumbnailAntwort = json({});
    videoStatus = { items: [{ status: { uploadStatus: "uploaded", privacyStatus: "private" } }] };
    youtubeHttpSetzen(async (url, init) => {
      const methode = init?.method ?? "GET";
      google.push({ url, methode, body: typeof init?.body === "string" ? init.body : undefined });
      if (url.includes("oauth2.googleapis.com/token")) return json({ access_token: "zugriff", refresh_token: "refresh", expires_in: 3600 });
      if (url.includes("thumbnails/set")) return thumbnailAntwort;
      if (url.includes("/youtube/v3/channels")) return json({ items: [{ id: "UCprepped", snippet: { title: "Prepped" } }] });
      if (url.includes("uploadType=resumable")) return new Response(null, { status: 200, headers: { location: "https://upload.example/v" } });
      if (url === "https://upload.example/v") return json({ id: "vid42" });
      if (url.includes("/youtube/v3/videos") && methode === "DELETE") return new Response(null, { status: 204 });
      if (url.includes("/youtube/v3/videos")) return json(videoStatus);
      return json({}, 404);
    });
  });
  afterEach(() => { bufferClientSetzen(); youtubeHttpSetzen(); process.env = alt; rmSync(ordner, { recursive: true, force: true }); });

  const alex = () => zugriffVon(team.alex);
  const mia = () => zugriffVon(team.mia);
  const status = async (id: string) => (await db().select({ s: socialPost.status }).from(socialPost).where(eq(socialPost.id, id)))[0]?.s;
  const post = async (kanaele: string[], format = "short") => (await postAnlegen(await mia(), { titel: "Reel „Vergessenskurve“", format, datum: zukunft(5), uhr: "18:00", kanaele, text: "Nach 24 Stunden ist mehr als die Hälfte weg.", hashtags: "lernen" })).id;
  const kanalZeile = async (id: string, kanal: string) => (await db().select().from(socialKanalPost).where(eq(socialKanalPost.postId, id))).find((k) => k.kanal === kanal);

  describe("Selbst-Freigabe pro Person", () => {
    it("ohne Erlaubnis wartet der Post auf Alex und geht nirgends hin", async () => {
      const id = await post(["instagram"]);
      expect(await zurFreigabe(await mia(), { id })).toBeNull();
      expect(await status(id)).toBe("zur_freigabe");
      expect(buffer.geplant).toHaveLength(0);
      await expect(freigeben(await mia(), { id })).rejects.toThrow(/Owner/);
    });

    it("nur Alex erlaubt es; Mia selbst, Jonas und Externe können es nicht setzen oder bekommen", async () => {
      await expect(socialSelbstFreigebenSetzen(await mia(), { kontoId: team.mia, an: true })).rejects.toThrow();
      await expect(socialSelbstFreigebenSetzen(await zugriffVon(team.jonas), { kontoId: team.mia, an: true })).rejects.toThrow();
      await expect(socialSelbstFreigebenSetzen(await alex(), { kontoId: team.sarah, an: true })).rejects.toThrow(/Externe/);
      await expect(socialSelbstFreigebenSetzen(await alex(), { kontoId: team.alex, an: true })).rejects.toThrow();
      expect((await db().select({ f: konto.socialSelbstFreigeben }).from(konto).where(eq(konto.id, team.mia)))[0]?.f).toBe(false);
    });

    it("mit Erlaubnis geht „Zur Freigabe“ gleich bis zur Übergabe; Alex bekommt eine Meldung, alles steht im Protokoll", async () => {
      await socialSelbstFreigebenSetzen(await alex(), { kontoId: team.mia, an: true });
      const id = await post(["instagram", "tiktok"]);
      const r = await zurFreigabe(await mia(), { id });
      expect(r).toEqual({ uebergeben: true, hinweis: null });
      expect(await status(id)).toBe("geplant");
      expect(buffer.geplant.map((p) => p.kanal).sort()).toEqual(["instagram", "tiktok"]);
      const meldungen = await db().select().from(benachrichtigung).where(eq(benachrichtigung.kontoId, team.alex));
      expect(meldungen.some((m) => /selbst freigegeben/.test(m.text))).toBe(true);
      const eintraege = (await db().select().from(protokoll)).map((p) => `${p.werName} | ${p.was}`);
      expect(eintraege).toContain("Alex Hoebe | Social: darf selbst freigeben und posten");
      expect(eintraege).toContain("Mia Berger | Social-Post freigegeben");
    });

    it("die Seite zeigt Mia den Freigabe-Knopf nur mit Erlaubnis; Entzug wirkt sofort", async () => {
      expect((await socialSeite(await mia())).darfFreigeben).toBe(false);
      await socialSelbstFreigebenSetzen(await alex(), { kontoId: team.mia, an: true });
      expect((await socialSeite(await mia())).darfFreigeben).toBe(true);
      await socialSelbstFreigebenSetzen(await alex(), { kontoId: team.mia, an: false });
      expect((await socialSeite(await mia())).darfFreigeben).toBe(false);
      const id = await post(["instagram"]);
      expect(await zurFreigabe(await mia(), { id })).toBeNull();
    });

    it("die KI darf nie selbst freigeben: „nur Status“ lässt den Post auf „Zur Freigabe“ stehen, auch bei Erlaubnis", async () => {
      await socialSelbstFreigebenSetzen(await alex(), { kontoId: team.mia, an: true });
      const id = await post(["instagram"]);
      expect(await zurFreigabe(await mia(), { id }, { nurStatus: true })).toBeNull();
      expect(await status(id)).toBe("zur_freigabe");
      expect(buffer.geplant).toHaveLength(0);
    });

    it("Selbst-Freigabe gilt nur für eigene Posts; fremde Posts gibt Alex frei", async () => {
      await socialSelbstFreigebenSetzen(await alex(), { kontoId: team.mia, an: true });
      const fremd = (await postAnlegen(await alex(), { titel: "Von Alex", format: "post", datum: zukunft(5), uhr: "18:00", kanaele: ["linkedin"], text: "Text" })).id;
      await zurFreigabe(await alex(), { id: fremd });
      await expect(freigeben(await mia(), { id: fremd })).rejects.toThrow(/nur eigene Posts/);
      expect(await status(fremd)).toBe("zur_freigabe");
    });

    it("zwei Übergaben gleichzeitig laden nichts doppelt hoch", async () => {
      const id = await post(["instagram"]);
      await zurFreigabe(await mia(), { id });
      await freigeben(await alex(), { id });
      await db().update(socialKanalPost).set({ bufferId: null, status: "offen" }).where(eq(socialKanalPost.postId, id));
      await db().update(socialPost).set({ status: "freigegeben" }).where(eq(socialPost.id, id));
      buffer.geplant = [];
      await Promise.all([anBufferUebergeben(await alex(), { id }), anBufferUebergeben(await alex(), { id })]);
      expect(buffer.geplant).toHaveLength(1);
    });

    it("Mia darf auch mit Erlaubnis nicht Dateien im Marken-Ordner freigeben (das bleibt beim Owner)", async () => {
      await socialSelbstFreigebenSetzen(await alex(), { kontoId: team.mia, an: true });
      const z = await mia();
      expect(() => nurOwnerFreigabePruefen(z)).toThrow(/Owner/);
    });
  });

  describe("YouTube direkt", () => {
    const verbinden = async () => youtubeVerbinden((await alex()).akteur, "code");
    const mitVideo = async (extra: string[] = []) => {
      const id = await post(["youtube", ...extra]);
      await dateiHochladen(await mia(), id, { name: "kurve.mp4", groesse: MP4.length, bytes: MP4 });
      return id;
    };

    it("ohne Verbindung geht YouTube wie bisher über Buffer", async () => {
      const id = await mitVideo();
      await zurFreigabe(await mia(), { id });
      await freigeben(await alex(), { id });
      expect(buffer.geplant.map((p) => p.kanal)).toEqual(["youtube"]);
      expect((await kanalZeile(id, "youtube"))?.bufferId).toBe("buf-1");
    });

    it("verbinden speichert den Zugang verschlüsselt, zeigt den Kanalnamen und steht im Protokoll", async () => {
      await verbinden();
      expect(await youtubeAnzeige()).toMatchObject({ eingerichtet: true, verbunden: true, kanalName: "Prepped", fehler: null });
      const roh = (await db().select({ t: youtubeVerbindung.tokenEnc }).from(youtubeVerbindung))[0]?.t ?? "";
      expect(roh).not.toContain("refresh");
      expect((await db().select().from(protokoll)).some((p) => p.was === "YouTube verbunden")).toBe(true);
      expect(await youtubeTrennen((await alex()).akteur)).toBe(true);
      expect((await youtubeAnzeige()).verbunden).toBe(false);
    });

    it("freigegeben geht das Video direkt an YouTube (privat mit Termin), nicht an Buffer; Instagram im selben Post geht weiter an Buffer", async () => {
      await verbinden();
      const id = await mitVideo(["instagram"]);
      await zurFreigabe(await mia(), { id });
      await freigeben(await alex(), { id });
      const yt = await kanalZeile(id, "youtube");
      expect(yt).toMatchObject({ bufferId: "yt:vid42", status: "geplant" });
      expect(buffer.geplant.map((p) => p.kanal)).toEqual(["instagram"]);
      const start = google.find((g) => g.url.includes("uploadType=resumable"));
      const meta = JSON.parse(start?.body ?? "{}") as { snippet: { title: string }; status: { privacyStatus: string; publishAt: string } };
      expect(meta.status.privacyStatus).toBe("private");
      expect(new Date(meta.status.publishAt).getTime()).toBeGreaterThan(Date.now());
      expect(await status(id)).toBe("geplant");
    });

    it("ohne Freigabe geht nichts an YouTube", async () => {
      await verbinden();
      const id = await mitVideo();
      await expect(anBufferUebergeben(await alex(), { id })).resolves.toMatchObject({ uebergeben: false });
      expect(google.some((g) => g.url.includes("uploadType"))).toBe(false);
    });

    const langvideo = async (mitBild: boolean) => {
      const id = await post(["youtube"], "langvideo");
      await dateiHochladen(await mia(), id, { name: "lang.mp4", groesse: MP4.length, bytes: MP4 });
      if (mitBild) await dateiHochladen(await mia(), id, { name: "vorschau.png", groesse: PNG.length, bytes: PNG });
      await zurFreigabe(await mia(), { id });
      return id;
    };

    it("Langvideo: Video plus Vorschaubild gehen zu YouTube, ohne #Shorts", async () => {
      await verbinden();
      const id = await langvideo(true);
      const r = await freigeben(await alex(), { id });
      expect(r.uebergeben).toBe(true);
      const meta = JSON.parse(google.find((g) => g.url.includes("uploadType=resumable"))?.body ?? "{}") as { snippet: { description: string } };
      expect(meta.snippet.description).not.toMatch(/#shorts/i);
      expect(google.some((g) => g.url.includes("thumbnails/set") && g.url.includes("videoId=vid42"))).toBe(true);
    });

    it("Langvideo: klappt das Vorschaubild nicht, bleibt das Video geplant und die Person bekommt einen Hinweis", async () => {
      await verbinden();
      thumbnailAntwort = json({}, 403);
      const id = await langvideo(true);
      const r = await freigeben(await alex(), { id });
      expect(r.uebergeben).toBe(true);
      expect((await kanalZeile(id, "youtube"))?.bufferId).toBe("yt:vid42");
      expect((await db().select().from(socialKommentar).where(eq(socialKommentar.postId, id))).some((k) => /Vorschaubild fehlt/.test(k.text))).toBe(true);
    });

    it("Short mit Bild wird abgelehnt, Langvideo mit zwei Bildern auch", async () => {
      await verbinden();
      const kurz = await post(["youtube"]);
      await dateiHochladen(await mia(), kurz, { name: "v.mp4", groesse: MP4.length, bytes: MP4 });
      await dateiHochladen(await mia(), kurz, { name: "b.png", groesse: PNG.length, bytes: PNG });
      await zurFreigabe(await mia(), { id: kurz });
      expect((await freigeben(await alex(), { id: kurz })).hinweis).toMatch(/Langvideo/);
      const lang = await post(["youtube"], "langvideo");
      await dateiHochladen(await mia(), lang, { name: "v.mp4", groesse: MP4.length, bytes: MP4 });
      for (const n of ["a.png", "b.png"]) await dateiHochladen(await mia(), lang, { name: n, groesse: PNG.length, bytes: PNG });
      await zurFreigabe(await mia(), { id: lang });
      expect((await freigeben(await alex(), { id: lang })).hinweis).toMatch(/höchstens ein Bild/);
      expect(google.some((g) => g.url.includes("uploadType"))).toBe(false);
    });

    it("ein Langvideo auf Instagram oder ein zu langer YouTube-Titel kommt gar nicht erst zur Freigabe", async () => {
      const a = await post(["youtube", "instagram"], "langvideo");
      await expect(zurFreigabe(await mia(), { id: a })).rejects.toThrow(/Langvideo geht nur auf YouTube/);
      const b = (await postAnlegen(await mia(), { titel: "x".repeat(120), format: "langvideo", datum: zukunft(5), uhr: "18:00", kanaele: ["youtube"], text: "Text" })).id;
      await expect(zurFreigabe(await mia(), { id: b })).rejects.toThrow(/Titel ist für YouTube zu lang/);
    });

    it("ohne Video (oder mit Bild) meldet der Kanal den Fehler klar, der Post bleibt freigegeben", async () => {
      await verbinden();
      const id = await post(["youtube"]);
      await zurFreigabe(await mia(), { id });
      const r = await freigeben(await alex(), { id });
      expect(r.uebergeben).toBe(false);
      expect(r.hinweis).toMatch(/genau ein Video/);
      expect(await status(id)).toBe("freigegeben");
      expect((await kanalZeile(id, "youtube"))?.status).toBe("fehler");
    });

    it("solange YouTube-Videos geplant sind, lässt sich der Zugang nicht trennen", async () => {
      await verbinden();
      const id = await mitVideo();
      await zurFreigabe(await mia(), { id });
      await freigeben(await alex(), { id });
      await expect(youtubeTrennen((await alex()).akteur)).rejects.toThrow(/noch YouTube-Videos geplant/);
      await planungZurueckziehen(await alex(), { id });
      expect(await youtubeTrennen((await alex()).akteur)).toBe(true);
    });

    it("Zurückziehen löscht das Video bei YouTube, der Abgleich meldet es als veröffentlicht, sobald es öffentlich ist", async () => {
      await verbinden();
      const id = await mitVideo();
      await zurFreigabe(await mia(), { id });
      await freigeben(await alex(), { id });
      videoStatus = { items: [{ status: { uploadStatus: "processed", privacyStatus: "public" }, statistics: { viewCount: "7" } }] };
      const erg = await socialAbgleichen();
      expect(erg.veroeffentlicht).toBe(1);
      expect(await status(id)).toBe("veroeffentlicht");

      const id2 = await mitVideo();
      await zurFreigabe(await mia(), { id: id2 });
      await freigeben(await alex(), { id: id2 });
      await planungZurueckziehen(await alex(), { id: id2 });
      expect(google.some((g) => g.methode === "DELETE" && g.url.includes("id=vid42"))).toBe(true);
      expect(await status(id2)).toBe("entwurf");
      expect((await kanalZeile(id2, "youtube"))?.bufferId).toBeNull();
    });
  });
  describe("Zahlen von YouTube", () => {
    const vor = (tage: number) => new Date(Date.now() - tage * 86_400_000).toISOString();
    const verbunden = async () => { await youtubeVerbinden((await alex()).akteur, "code"); };
    const mitVideos = () => {
      const grund = youtubeHttpSetzenAlt;
      youtubeHttpSetzen(async (url, init) => {
        if (url.includes("/youtube/v3/channels") && url.includes("contentDetails")) return json({ items: [{ contentDetails: { relatedPlaylists: { uploads: "UUprepped" } } }] });
        if (url.includes("/youtube/v3/playlistItems")) return json({ items: [
          { contentDetails: { videoId: "vid42", videoPublishedAt: vor(2) } },
          { contentDetails: { videoId: "fremd", videoPublishedAt: vor(5) } },
          { contentDetails: { videoId: "geplant", videoPublishedAt: vor(1) } },
          { contentDetails: { videoId: "uralt", videoPublishedAt: vor(200) } },
        ] });
        if (url.includes("/youtube/v3/videos") && url.includes("statistics")) {
          expect(url).not.toContain("uralt");
          return json({ items: [
            { id: "vid42", snippet: { title: "Vergessenskurve", publishedAt: vor(2) }, status: { privacyStatus: "public" }, statistics: { viewCount: "1234", likeCount: "56", commentCount: "7" } },
            { id: "fremd", snippet: { title: "Direkt hochgeladen", publishedAt: vor(5) }, status: { privacyStatus: "public" }, statistics: { viewCount: "10" } },
            { id: "geplant", snippet: { title: "Noch privat", publishedAt: vor(1) }, status: { privacyStatus: "private" }, statistics: { viewCount: "0" } },
          ] });
        }
        return grund(url, init);
      });
    };
    let youtubeHttpSetzenAlt: (url: string, init?: RequestInit) => Promise<Response>;
    beforeEach(() => { youtubeHttpSetzenAlt = async (url) => (url.includes("oauth2.googleapis.com/token") ? json({ access_token: "zugriff", refresh_token: "refresh", expires_in: 3600 }) : url.includes("/youtube/v3/channels") ? json({ items: [{ id: "UCprepped", snippet: { title: "Prepped" } }] }) : json({}, 404)); });

    it("ohne verbundenen Kanal passiert nichts", async () => {
      expect(await socialZahlenAbgleichen()).toEqual({ posts: 0, fehler: null });
    });

    it("öffentliche Videos kommen mit Aufrufen und Likes in die Zahlen, auch fremde; private nicht; ein HQ-Post wird zugeordnet; Sarah sieht nichts", async () => {
      await verbunden();
      mitVideos();
      const id = await post(["youtube"], "short");
      await db().update(socialKanalPost).set({ bufferId: "yt:vid42", status: "geplant" }).where(eq(socialKanalPost.postId, id));
      expect(await socialZahlenAbgleichen()).toEqual({ posts: 2, fehler: null });
      const seite = await socialSeite(await mia());
      const yt = seite.bufferPosts.filter((b) => b.kanal === "youtube");
      expect(yt.map((b) => [b.bufferId, b.zahlen?.aufrufe, b.zahlen?.likes, b.zahlen?.kommentare]).sort()).toEqual([["yt:fremd", 10, 0, 0], ["yt:vid42", 1234, 56, 7]]);
      expect(yt.find((b) => b.bufferId === "yt:vid42")?.hqPostId).toBe(id);
      expect(yt.find((b) => b.bufferId === "yt:fremd")?.hqPostId).toBeNull();
      expect((await socialSeite(await zugriffVon(team.sarah))).bufferPosts).toEqual([]);
    });

    it("ein Fehler bei Google lässt die gespeicherten Zahlen stehen und wird gemeldet", async () => {
      await verbunden();
      mitVideos();
      await socialZahlenAbgleichen();
      youtubeHttpSetzen(async (url) => (url.includes("oauth2.googleapis.com/token") ? json({ access_token: "z", expires_in: 3600 }) : json({ error: { message: "kaputt" } }, 500)));
      const r = await socialZahlenAbgleichen();
      expect(r.posts).toBe(0);
      expect(r.fehler).toBeTruthy();
      expect((await socialSeite(await mia())).bufferPosts.filter((b) => b.kanal === "youtube")).toHaveLength(2);
    });
  });
});

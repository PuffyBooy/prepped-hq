import { afterEach, describe, expect, it } from "vitest";
import type { FreigegebenerPost } from "@/lib/integrationen/buffer";
import { youtubeVorschaubild, youtubeAutorisierungsUrl, youtubeCodeTauschen, youtubeEingerichtet, youtubeHochladen, youtubeHttpSetzen, youtubeKanal, youtubeMetadaten, youtubeStatus, youtubeTokenErneuern, YoutubeFehler } from "./youtube";

/** YouTube direkt: Anfragen an Google sind nachgebaut (nie echtes YouTube). Reine Teile ohne Datenbank. */

const ENV = { GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "geheim", HQ_URL: "https://team.prepped.at", HQ_VERSCHLUESSELUNG_SCHLUESSEL: Buffer.alloc(32, 3).toString("base64") } as unknown as NodeJS.ProcessEnv;
const post = (extra: Partial<FreigegebenerPost> = {}) => ({ titel: "Vergessenskurve", text: "Nach 24 Stunden ist mehr als die Hälfte weg.", hashtags: "#lernen #matura", geplantFuer: new Date("2027-01-05T17:00:00.000Z"), ...extra }) as FreigegebenerPost;
const json = (daten: unknown, status = 200, kopf: Record<string, string> = {}) => new Response(JSON.stringify(daten), { status, headers: { "content-type": "application/json", ...kopf } });

afterEach(() => youtubeHttpSetzen());

describe("YouTube: Metadaten", () => {
  it("lädt privat hoch und setzt den Termin, YouTube schaltet zum Termin öffentlich", () => {
    const m = youtubeMetadaten(post());
    expect(m.status).toEqual({ privacyStatus: "private", publishAt: "2027-01-05T17:00:00.000Z", selfDeclaredMadeForKids: false });
    expect(m.snippet.title).toBe("Vergessenskurve");
    expect(m.snippet.description).toContain("#lernen #matura");
    expect(m.snippet.description.endsWith("#Shorts")).toBe(true);
  });
  it("ein Langvideo bekommt kein #Shorts", () => {
    const m = youtubeMetadaten({ ...post(), format: "langvideo" });
    expect(m.snippet.description).not.toMatch(/#shorts/i);
    expect(m.snippet.description).toContain("#lernen #matura");
    expect(m.status.publishAt).toBe("2027-01-05T17:00:00.000Z");
  });
  it("kürzt den Titel auf 100 Zeichen, entfernt spitze Klammern und doppelt #Shorts nicht", () => {
    const m = youtubeMetadaten(post({ titel: `<b>${"x".repeat(200)}`, hashtags: "#shorts" }));
    expect(m.snippet.title.length).toBeLessThanOrEqual(100);
    expect(m.snippet.title).not.toMatch(/[<>]/);
    expect(m.snippet.description.match(/#shorts/gi)).toHaveLength(1);
  });
});

describe("YouTube: Einrichtung und Anmeldung", () => {
  it("braucht Google-Zugang und Schlüssel", () => {
    expect(youtubeEingerichtet(ENV)).toBe(true);
    expect(youtubeEingerichtet({ ...ENV, GOOGLE_CLIENT_ID: "" })).toBe(false);
    expect(youtubeEingerichtet({ ...ENV, HQ_VERSCHLUESSELUNG_SCHLUESSEL: "" })).toBe(false);
  });
  it("Anmelde-Adresse: eigener Rückruf, nur der YouTube-Bereich, dauerhafter Zugang", () => {
    const u = new URL(youtubeAutorisierungsUrl("zustand", ENV));
    expect(u.searchParams.get("redirect_uri")).toBe("https://team.prepped.at/api/youtube/callback");
    expect(u.searchParams.get("scope")).toBe("https://www.googleapis.com/auth/youtube.force-ssl");
    expect(u.searchParams.get("access_type")).toBe("offline");
    expect(u.searchParams.get("state")).toBe("zustand");
  });
  it("tauscht den Code gegen Token und verlangt einen Refresh-Token", async () => {
    youtubeHttpSetzen(async () => json({ access_token: "a", refresh_token: "r", expires_in: 3600 }));
    expect(await youtubeCodeTauschen("c", 1000, ENV)).toEqual({ refresh: "r", zugriff: "a", laeuftAb: 1000 + 3_600_000 });
    youtubeHttpSetzen(async () => json({ access_token: "a", expires_in: 3600 }));
    await expect(youtubeCodeTauschen("c", 0, ENV)).rejects.toThrow(/dauerhaften Zugang/);
  });
  it("widerrufener Zugang (invalid_grant) heißt: neu verbinden", async () => {
    youtubeHttpSetzen(async () => json({ error: "invalid_grant" }, 400));
    const f = await youtubeTokenErneuern({ refresh: "r", zugriff: "a", laeuftAb: 0 }, 0, ENV).catch((x: unknown) => x);
    expect(f).toBeInstanceOf(YoutubeFehler);
    expect((f as YoutubeFehler).neuVerbinden).toBe(true);
  });
  it("liest den Kanalnamen", async () => {
    youtubeHttpSetzen(async () => json({ items: [{ id: "UC1", snippet: { title: "Prepped" } }] }));
    expect(await youtubeKanal("a")).toEqual({ id: "UC1", name: "Prepped" });
    youtubeHttpSetzen(async () => json({}));
    expect(await youtubeKanal("a")).toBeNull();
  });
});

describe("YouTube: Upload und Status", () => {
  it("startet den Upload mit Metadaten, schickt dann die Bytes und gibt die Video-ID zurück", async () => {
    const aufrufe: { url: string; methode: string; kopf: Headers; body: unknown }[] = [];
    youtubeHttpSetzen(async (url, init) => {
      aufrufe.push({ url, methode: init?.method ?? "GET", kopf: new Headers(init?.headers), body: init?.body });
      return url.includes("uploadType=resumable") ? new Response(null, { status: 200, headers: { location: "https://upload.example/abc" } }) : json({ id: "vid1" });
    });
    const r = await youtubeHochladen("tok", post(), { bytes: new Uint8Array([1, 2, 3]), mime: "video/mp4" });
    expect(r).toEqual({ videoId: "vid1" });
    expect(aufrufe[0]?.kopf.get("authorization")).toBe("Bearer tok");
    expect(aufrufe[0]?.kopf.get("x-upload-content-length")).toBe("3");
    expect(JSON.parse(String(aufrufe[0]?.body)).status.privacyStatus).toBe("private");
    expect(aufrufe[1]?.url).toBe("https://upload.example/abc");
    expect(aufrufe[1]?.methode).toBe("PUT");
  });
  it("sagt klar, wenn das Tageslimit erreicht ist oder der Zugang fehlt", async () => {
    youtubeHttpSetzen(async () => json({ error: { errors: [{ reason: "quotaExceeded" }] } }, 403));
    await expect(youtubeHochladen("tok", post(), { bytes: new Uint8Array([1]), mime: "video/mp4" })).rejects.toThrow(/Tageslimit/);
    youtubeHttpSetzen(async () => json({}, 401));
    await expect(youtubeHochladen("tok", post(), { bytes: new Uint8Array([1]), mime: "video/mp4" })).rejects.toThrow(/neu verbinden/);
  });
  it("Status: öffentlich = veröffentlicht (mit Aufrufen), privat mit Termin = geplant, gelöscht oder abgelehnt = Fehler", async () => {
    youtubeHttpSetzen(async () => json({ items: [{ status: { uploadStatus: "processed", privacyStatus: "public" }, statistics: { viewCount: "42" } }] }));
    expect(await youtubeStatus("tok", "v")).toEqual({ status: "veroeffentlicht", kennzahlen: { reichweite: 42 } });
    youtubeHttpSetzen(async () => json({ items: [{ status: { uploadStatus: "uploaded", privacyStatus: "private" } }] }));
    expect((await youtubeStatus("tok", "v")).status).toBe("geplant");
    youtubeHttpSetzen(async () => json({ items: [{ status: { uploadStatus: "rejected", rejectionReason: "duplicate" } }] }));
    expect(await youtubeStatus("tok", "v")).toMatchObject({ status: "fehler", fehler: expect.stringContaining("duplicate") });
    youtubeHttpSetzen(async () => json({ items: [] }));
    expect((await youtubeStatus("tok", "v")).status).toBe("fehler");
  });
});

describe("YouTube: Vorschaubild", () => {
  it("schickt das Bild an thumbnails.set", async () => {
    let aufruf: { url: string; ct: string | null } | null = null;
    youtubeHttpSetzen(async (url, init) => { aufruf = { url, ct: new Headers(init?.headers).get("content-type") }; return json({}); });
    await youtubeVorschaubild("tok", "vid1", { bytes: new Uint8Array([1, 2]), mime: "image/png" });
    expect(aufruf).toMatchObject({ ct: "image/png" });
    expect((aufruf as unknown as { url: string }).url).toContain("videoId=vid1");
  });
  it("lehnt falsche Typen und zu große Bilder ab, ohne YouTube zu fragen", async () => {
    let gefragt = false;
    youtubeHttpSetzen(async () => { gefragt = true; return json({}); });
    await expect(youtubeVorschaubild("t", "v", { bytes: new Uint8Array([1]), mime: "image/gif" })).rejects.toThrow(/PNG oder JPEG/);
    await expect(youtubeVorschaubild("t", "v", { bytes: new Uint8Array(2 * 1024 * 1024 + 1), mime: "image/png" })).rejects.toThrow(/2 MB/);
    expect(gefragt).toBe(false);
  });
  it("sagt klar, wenn der Kanal keine eigenen Vorschaubilder darf", async () => {
    youtubeHttpSetzen(async () => json({}, 403));
    await expect(youtubeVorschaubild("t", "v", { bytes: new Uint8Array([1]), mime: "image/jpeg" })).rejects.toThrow(/bestätigen/);
  });
});

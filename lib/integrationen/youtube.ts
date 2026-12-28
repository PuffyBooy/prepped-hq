import "server-only";
import { BufferFehler, type BufferStatus, type FreigegebenerPost } from "@/lib/integrationen/buffer";
import { schluesselDa } from "@/lib/verschluesselung";
import type { Kennzahlen } from "@/lib/social-regeln";
import type { PostZahlen } from "@/lib/social-zahlen-regeln";

/**
 * YouTube direkt (ohne Buffer): Videos als Short hochladen und zum festen Zeitpunkt veröffentlichen lassen.
 *
 * Wie es geht (Google-Doku, geprüft am 28.12.2026): Die YouTube Data API v3 nimmt Videos per `videos.insert` (Upload in einem Stück
 * nach dem Muster „resumable“). Ein Upload kostet 1 Einheit, erlaubt sind 100 pro Tag und Projekt. Videos aus Projekten ohne Prüfung
 * (Audit) bleiben NICHT mehr privat, ein Audit braucht man nur für mehr Kontingent. Gegen echtes YouTube wurde das hier NICHT
 * getestet (kein Zugang in der Entwicklung); die Tests laufen gegen einen nachgebauten Google-Server.
 *
 * Planung: Das Video wird sofort als „privat“ hochgeladen und mit `status.publishAt` versehen. YouTube schaltet es zum Termin selbst
 * auf „öffentlich“. Das HQ postet also nie „jetzt“, und ohne `FreigegebenerPost` (lib/social/freigabe.ts) kommt nichts hierher.
 *
 * Zugang: dieselbe Google-Anmeldedaten-Familie wie der Kalender (GOOGLE_CLIENT_ID und GOOGLE_CLIENT_SECRET), aber eigener Rückruf
 * (/api/youtube/callback) und eigener Bereich (`youtube.force-ssl`: hochladen, Status lesen, eigenes Video wieder löschen).
 * Fehler erben von `BufferFehler`, damit die Übergabe und der Abgleich sie wie die von Buffer behandeln.
 */

export const YOUTUBE_STATE_COOKIE = "hq_youtube_state";
export const YOUTUBE_SCOPE = "https://www.googleapis.com/auth/youtube.force-ssl";
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const API = "https://www.googleapis.com/youtube/v3";
const UPLOAD = "https://www.googleapis.com/upload/youtube/v3/videos";

export class YoutubeFehler extends BufferFehler {
  constructor(message: string, readonly neuVerbinden = false) {
    super(message);
    this.name = "YoutubeFehler";
  }
}

export type YoutubeHttp = (url: string, init?: RequestInit) => Promise<Response>;
const echtesHttp: YoutubeHttp = (url, init) => fetch(url, init);
let http: YoutubeHttp = echtesHttp;
/** Nur für Tests: eigene Funktion statt echtem `fetch` (ohne Argument wieder das echte) */
export function youtubeHttpSetzen(f?: YoutubeHttp): void {
  http = f ?? echtesHttp;
}

export const youtubeEingerichtet = (env: NodeJS.ProcessEnv = process.env): boolean =>
  Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) && schluesselDa(env.HQ_VERSCHLUESSELUNG_SCHLUESSEL);

export function youtubeFehlt(env: NodeJS.ProcessEnv = process.env): string | null {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return "GOOGLE_CLIENT_ID und GOOGLE_CLIENT_SECRET fehlen in der .env am Server.";
  if (!schluesselDa(env.HQ_VERSCHLUESSELUNG_SCHLUESSEL)) return "HQ_VERSCHLUESSELUNG_SCHLUESSEL fehlt oder ist ungültig.";
  return null;
}

const hqUrl = (env: NodeJS.ProcessEnv = process.env): string => (env.HQ_URL ?? "http://localhost:3040").replace(/\/$/, "");
export const youtubeRedirectUri = (env: NodeJS.ProcessEnv = process.env): string => `${hqUrl(env)}/api/youtube/callback`;

// ---------- OAuth ----------

export type YoutubeToken = { refresh: string; zugriff: string; laeuftAb: number };

export function youtubeAutorisierungsUrl(state: string, env: NodeJS.ProcessEnv = process.env): string {
  const p = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID ?? "", redirect_uri: youtubeRedirectUri(env), response_type: "code", scope: YOUTUBE_SCOPE,
    // offline + consent: nur so gibt Google einen dauerhaften Zugang (Refresh-Token) heraus
    access_type: "offline", prompt: "consent", state,
  });
  return `${AUTH_URL}?${p.toString()}`;
}

async function tokenAnfrage(felder: Record<string, string>, env: NodeJS.ProcessEnv): Promise<{ access_token: string; refresh_token?: string; expires_in: number }> {
  const antwort = await http(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID ?? "", client_secret: env.GOOGLE_CLIENT_SECRET ?? "", ...felder }).toString(),
  });
  let json: { access_token?: string; refresh_token?: string; expires_in?: number; error?: string } = {};
  try { json = JSON.parse(await antwort.text()); } catch { /* keine JSON-Antwort */ }
  if (!antwort.ok || !json.access_token) {
    throw new YoutubeFehler(`Google lehnt den YouTube-Zugang ab (${json.error ?? antwort.status}). Bitte YouTube neu verbinden.`, json.error === "invalid_grant" || antwort.status === 400 || antwort.status === 401);
  }
  return { access_token: json.access_token, refresh_token: json.refresh_token, expires_in: json.expires_in ?? 3600 };
}

export async function youtubeCodeTauschen(code: string, jetzt = Date.now(), env: NodeJS.ProcessEnv = process.env): Promise<YoutubeToken> {
  const t = await tokenAnfrage({ code, grant_type: "authorization_code", redirect_uri: youtubeRedirectUri(env) }, env);
  if (!t.refresh_token) throw new YoutubeFehler("Google hat keinen dauerhaften Zugang erlaubt. Bitte noch einmal verbinden und alle Häkchen setzen.", true);
  return { refresh: t.refresh_token, zugriff: t.access_token, laeuftAb: jetzt + t.expires_in * 1000 };
}

export async function youtubeTokenErneuern(token: YoutubeToken, jetzt = Date.now(), env: NodeJS.ProcessEnv = process.env): Promise<YoutubeToken> {
  const t = await tokenAnfrage({ refresh_token: token.refresh, grant_type: "refresh_token" }, env);
  return { refresh: t.refresh_token ?? token.refresh, zugriff: t.access_token, laeuftAb: jetzt + t.expires_in * 1000 };
}

/** Beim Trennen den Zugang bei Google widerrufen. Ein Fehler hier ist egal, der Zugang wird im HQ trotzdem gelöscht. */
export async function youtubeTokenWiderrufen(token: YoutubeToken): Promise<void> {
  try {
    await http(REVOKE_URL, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: token.refresh }).toString() });
  } catch {
    // Google nicht erreichbar: egal
  }
}

// ---------- API ----------

async function api<T>(zugriff: string, pfad: string, query: Record<string, string>, methode = "GET"): Promise<T | null> {
  let res: Response;
  try {
    res = await http(`${API}${pfad}?${new URLSearchParams(query).toString()}`, { method: methode, headers: { authorization: `Bearer ${zugriff}` }, signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new YoutubeFehler("YouTube ist gerade nicht erreichbar.");
  }
  if (res.status === 204) return null;
  if (res.status === 401 || res.status === 403) {
    const text = await res.text().catch(() => "");
    if (/quotaExceeded|rateLimitExceeded/.test(text)) throw new YoutubeFehler("Das YouTube-Tageskontingent ist aufgebraucht. Morgen (Pazifik-Mitternacht) geht es wieder.");
    throw new YoutubeFehler("YouTube hat den Zugang abgelehnt. Bitte YouTube neu verbinden.", true);
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new YoutubeFehler(`YouTube antwortet mit Fehler ${res.status}.`);
  return (await res.json().catch(() => null)) as T | null;
}

/** Der eigene Kanal der angemeldeten Person (Name nur zur Anzeige) */
export async function youtubeKanal(zugriff: string): Promise<{ id: string; name: string } | null> {
  const d = await api<{ items?: { id: string; snippet?: { title?: string } }[] }>(zugriff, "/channels", { part: "snippet", mine: "true" });
  const k = d?.items?.[0];
  return k ? { id: k.id, name: k.snippet?.title ?? "" } : null;
}

export { MAX_YOUTUBE_TITEL } from "@/lib/social-regeln";
const MAX_TITEL = 100;
export const MAX_VORSCHAUBILD_BYTES = 2 * 1024 * 1024;

/** Titel, Beschreibung und Zeit so, wie sie an YouTube gehen. Rein, damit man es testen kann. */
export function youtubeMetadaten(post: Pick<FreigegebenerPost, "titel" | "text" | "hashtags" | "geplantFuer"> & { format?: string }): { snippet: { title: string; description: string; categoryId: string }; status: { privacyStatus: "private"; publishAt: string; selfDeclaredMadeForKids: false } } {
  const beschreibung = [post.text.trim(), post.hashtags.trim()].filter(Boolean).join("\n\n");
  // Lange Videos (Format „langvideo“) bekommen kein #Shorts, alles andere läuft als Short
  const mitShorts = post.format === "langvideo" || /#shorts\b/i.test(beschreibung) ? beschreibung : [beschreibung, "#Shorts"].filter(Boolean).join("\n\n");
  const titel = post.titel.trim().slice(0, MAX_TITEL) || "Prepped";
  return {
    // Kategorie 27 = Bildung. Titel darf kein < oder > enthalten.
    snippet: { title: titel.replace(/[<>]/g, ""), description: mitShorts.replace(/[<>]/g, ""), categoryId: "27" },
    // „private“ + publishAt: YouTube schaltet das Video zum Termin selbst öffentlich
    status: { privacyStatus: "private", publishAt: post.geplantFuer.toISOString(), selfDeclaredMadeForKids: false },
  };
}

export async function youtubeHochladen(zugriff: string, post: FreigegebenerPost, video: { bytes: Uint8Array; mime: string }): Promise<{ videoId: string }> {
  const meta = youtubeMetadaten(post);
  let start: Response;
  try {
    start = await http(`${UPLOAD}?${new URLSearchParams({ uploadType: "resumable", part: "snippet,status" }).toString()}`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${zugriff}`, "content-type": "application/json; charset=UTF-8",
        "x-upload-content-length": String(video.bytes.byteLength), "x-upload-content-type": video.mime,
      },
      body: JSON.stringify(meta),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new YoutubeFehler("YouTube ist gerade nicht erreichbar.");
  }
  if (start.status === 401 || start.status === 403) {
    const text = await start.text().catch(() => "");
    if (/quotaExceeded|uploadLimitExceeded|rateLimitExceeded/.test(text)) throw new YoutubeFehler("Das YouTube-Tageslimit für Uploads ist erreicht. Bitte morgen noch einmal übergeben.");
    throw new YoutubeFehler("YouTube hat den Zugang abgelehnt. Bitte YouTube neu verbinden.", true);
  }
  const ort = start.headers.get("location");
  if (!start.ok || !ort) throw new YoutubeFehler(`YouTube nimmt den Upload nicht an (Fehler ${start.status}).`);
  let ende: Response;
  try {
    ende = await http(ort, {
      method: "PUT",
      headers: { authorization: `Bearer ${zugriff}`, "content-type": video.mime, "content-length": String(video.bytes.byteLength) },
      body: video.bytes as unknown as BodyInit,
      signal: AbortSignal.timeout(30 * 60_000),
    });
  } catch {
    throw new YoutubeFehler("Beim Hochladen zu YouTube ist die Verbindung abgebrochen.");
  }
  if (!ende.ok) throw new YoutubeFehler(`YouTube hat das Video nicht angenommen (Fehler ${ende.status}).`);
  const roh = (await ende.json().catch(() => null)) as { id?: unknown } | null;
  if (!roh || typeof roh.id !== "string") throw new YoutubeFehler("Die Antwort von YouTube zum Hochladen ist unbrauchbar.");
  return { videoId: roh.id };
}

export async function youtubeLoeschen(zugriff: string, videoId: string): Promise<void> {
  await api(zugriff, "/videos", { id: videoId }, "DELETE");
}

export async function youtubeStatus(zugriff: string, videoId: string): Promise<BufferStatus> {
  const d = await api<{ items?: { status?: { uploadStatus?: string; privacyStatus?: string; failureReason?: string; rejectionReason?: string }; statistics?: { viewCount?: string } }[] }>(zugriff, "/videos", { part: "status,statistics", id: videoId });
  const v = d?.items?.[0];
  if (!v) return { status: "fehler", fehler: "Das Video gibt es bei YouTube nicht mehr (gelöscht?)." };
  const s = v.status ?? {};
  if (s.uploadStatus === "failed" || s.uploadStatus === "rejected") return { status: "fehler", fehler: `YouTube: ${s.failureReason ?? s.rejectionReason ?? "Upload fehlgeschlagen"}.` };
  const aufrufe = Number(v.statistics?.viewCount ?? 0);
  const kennzahlen: Partial<Kennzahlen> = Number.isFinite(aufrufe) && aufrufe > 0 ? { reichweite: aufrufe } : {};
  if (s.privacyStatus === "public") return { status: "veroeffentlicht", kennzahlen };
  return { status: "geplant" };
}

/** Vorschaubild (Thumbnail) für ein Video setzen: PNG oder JPEG bis 2 MB. YouTube erlaubt das nur bei bestätigten Kanälen (Telefonnummer). */
export async function youtubeVorschaubild(zugriff: string, videoId: string, bild: { bytes: Uint8Array; mime: string }): Promise<void> {
  if (!/^image\/(png|jpeg)$/.test(bild.mime)) throw new YoutubeFehler("Das Vorschaubild muss ein PNG oder JPEG sein.");
  if (bild.bytes.byteLength > MAX_VORSCHAUBILD_BYTES) throw new YoutubeFehler("Das Vorschaubild ist größer als 2 MB.");
  let res: Response;
  try {
    res = await http(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?${new URLSearchParams({ videoId, uploadType: "media" }).toString()}`, {
      method: "POST",
      headers: { authorization: `Bearer ${zugriff}`, "content-type": bild.mime, "content-length": String(bild.bytes.byteLength) },
      body: bild.bytes as unknown as BodyInit,
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw new YoutubeFehler("YouTube ist beim Setzen des Vorschaubilds nicht erreichbar.");
  }
  if (res.status === 403) throw new YoutubeFehler("YouTube erlaubt dem Kanal keine eigenen Vorschaubilder (Kanal in YouTube Studio per Telefon bestätigen).");
  if (!res.ok) throw new YoutubeFehler(`YouTube hat das Vorschaubild nicht angenommen (Fehler ${res.status}).`);
}

export type YoutubeVideoZahlen = { id: string; titel: string; veroeffentlichtAm: Date; zahlen: PostZahlen };

/**
 * Aufrufe, Likes und Kommentare der öffentlichen Videos des Kanals seit `seit` (auch Videos, die nicht über das HQ kamen).
 * Nur Summen je Video, nie Daten von Zuschauer:innen. Kostet etwa 1 Einheit je Seite (Tageskontingent 10.000): Der Kanal hat eine
 * Liste „Uploads“ (neueste zuerst), daraus werden die IDs gelesen, danach die Zahlen in Gruppen zu 50.
 */
export async function youtubeVideosMitZahlen(zugriff: string, seit: Date, maxSeiten = 5): Promise<YoutubeVideoZahlen[]> {
  const kanal = await api<{ items?: { contentDetails?: { relatedPlaylists?: { uploads?: string } } }[] }>(zugriff, "/channels", { part: "contentDetails", mine: "true" });
  const uploads = kanal?.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!uploads) return [];
  const ids: string[] = [];
  let seite: string | undefined;
  for (let i = 0; i < maxSeiten; i++) {
    const d = await api<{ items?: { contentDetails?: { videoId?: string; videoPublishedAt?: string } }[]; nextPageToken?: string }>(zugriff, "/playlistItems", { part: "contentDetails", playlistId: uploads, maxResults: "50", ...(seite ? { pageToken: seite } : {}) });
    let zuAlt = false;
    for (const e of d?.items ?? []) {
      const id = e.contentDetails?.videoId;
      const am = e.contentDetails?.videoPublishedAt ? new Date(e.contentDetails.videoPublishedAt) : null;
      if (!id) continue;
      if (am && !Number.isNaN(am.getTime()) && am < seit) { zuAlt = true; continue; }
      ids.push(id);
    }
    seite = d?.nextPageToken;
    if (!seite || zuAlt) break;
  }
  const aus: YoutubeVideoZahlen[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const d = await api<{ items?: { id: string; snippet?: { title?: string; publishedAt?: string }; status?: { privacyStatus?: string }; statistics?: { viewCount?: string; likeCount?: string; commentCount?: string } }[] }>(
      zugriff, "/videos", { part: "snippet,status,statistics", id: ids.slice(i, i + 50).join(",") },
    );
    for (const v of d?.items ?? []) {
      // Nur öffentliche Videos: Geplante (privat mit Termin) und nicht gelistete gehören nicht in die Auswertung
      if (v.status?.privacyStatus !== "public") continue;
      const am = v.snippet?.publishedAt ? new Date(v.snippet.publishedAt) : null;
      if (!am || Number.isNaN(am.getTime()) || am < seit) continue;
      const n = (w: string | undefined): number => { const x = Number(w ?? 0); return Number.isFinite(x) && x >= 0 ? Math.round(x) : 0; };
      aus.push({ id: v.id, titel: v.snippet?.title ?? "", veroeffentlichtAm: am, zahlen: { aufrufe: n(v.statistics?.viewCount), likes: n(v.statistics?.likeCount), kommentare: n(v.statistics?.commentCount), reichweite: 0, shares: 0, saves: 0 } });
    }
  }
  return aus;
}

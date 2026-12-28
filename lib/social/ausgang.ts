import "server-only";
import { and, count, eq, like } from "drizzle-orm";
import { medienLesen } from "@/lib/dateien-speicher";
import { db } from "@/lib/db";
import { socialKanalPost, youtubeVerbindung } from "@/lib/db/schema";
import { bufferClient, BufferFehler, type BufferStatus, type FreigegebenerPost } from "@/lib/integrationen/buffer";
import {
  youtubeCodeTauschen, youtubeEingerichtet, youtubeHochladen, youtubeKanal, youtubeVideosMitZahlen, youtubeVorschaubild, youtubeLoeschen, youtubeStatus, youtubeTokenErneuern, youtubeTokenWiderrufen, YoutubeFehler,
  type YoutubeToken,
} from "@/lib/integrationen/youtube";
import { entschluessele, verschluessele } from "@/lib/verschluesselung";
import { Eingabefehler } from "@/lib/team/fehler";
import { protokolliere, type Akteur } from "@/lib/protokoll";

/**
 * Wohin geht ein freigegebener Post? Instagram, TikTok und LinkedIn gehen über Buffer. YouTube geht direkt zu YouTube, sobald der
 * Owner den Kanal verbunden hat (Social-Seite → „YouTube verbinden“), sonst wie bisher über Buffer. Die Kennung in
 * `social_kanal_post.buffer_id` verrät den Weg: `yt:<Video-ID>` = YouTube direkt, alles andere = Buffer.
 * Alles hier setzt einen `FreigegebenerPost` voraus (lib/social/freigabe.ts), nichts geht ohne Freigabe nach außen.
 */

const PRAEFIX = "yt:";
export const istYoutubeKennung = (id: string): boolean => id.startsWith(PRAEFIX);

export type YoutubeAnzeige = { eingerichtet: boolean; verbunden: boolean; kanalName: string; fehler: string | null };

async function zeile() {
  const [v] = await db().select().from(youtubeVerbindung);
  return v ?? null;
}

export async function youtubeVerbunden(): Promise<boolean> {
  return (await zeile()) !== null;
}

export async function youtubeAnzeige(): Promise<YoutubeAnzeige> {
  const v = await zeile();
  return { eingerichtet: youtubeEingerichtet(), verbunden: v !== null, kanalName: v?.kanalName ?? "", fehler: v?.fehler ?? null };
}

const tokenLesen = (enc: string): YoutubeToken => JSON.parse(entschluessele(enc)) as YoutubeToken;
const tokenSchreiben = (t: YoutubeToken): string => verschluessele(JSON.stringify(t));

/** Gibt es YouTube-Videos, die noch auf ihren Termin warten? Dann darf der Zugang weder getrennt noch gewechselt werden, sonst blieben sie unbemerkt geplant. */
async function geplanteYoutubeVideos(): Promise<number> {
  const [n] = await db().select({ n: count() }).from(socialKanalPost).where(and(like(socialKanalPost.bufferId, `${PRAEFIX}%`), eq(socialKanalPost.status, "geplant")));
  return n?.n ?? 0;
}
const NOCH_GEPLANT = "Es sind noch YouTube-Videos geplant. Ziehe sie zuerst im Social-Planer zurück oder warte, bis sie veröffentlicht sind.";

/** Speichert die Verbindung (ersetzt eine alte). Der Kanalname kommt von YouTube; fehlt der Kanal, ist das Google-Konto kein YouTube-Kanal. */
export async function youtubeVerbinden(akteur: Akteur, code: string): Promise<{ kanalName: string }> {
  const token = await youtubeCodeTauschen(code);
  const kanal = await youtubeKanal(token.zugriff);
  if (!kanal) throw new YoutubeFehler("Zu diesem Google-Konto gibt es keinen YouTube-Kanal. Melde dich mit dem Konto an, dem der Prepped-Kanal gehört.");
  const alt = await zeile();
  if (alt && alt.kanalId !== kanal.id && (await geplanteYoutubeVideos()) > 0) throw new YoutubeFehler(NOCH_GEPLANT);
  const werte = { verbundenVon: akteur.id, kanalId: kanal.id, kanalName: kanal.name, tokenEnc: tokenSchreiben(token), fehler: null, geaendertAm: new Date() };
  await db().insert(youtubeVerbindung).values(werte).onConflictDoUpdate({ target: youtubeVerbindung.einzig, set: werte });
  await protokolliere(akteur, "YouTube verbunden", kanal.name || kanal.id, "social");
  return { kanalName: kanal.name };
}

export async function youtubeTrennen(akteur: Akteur): Promise<boolean> {
  const v = await zeile();
  if (!v) return false;
  if ((await geplanteYoutubeVideos()) > 0) throw new Eingabefehler(NOCH_GEPLANT);
  try { await youtubeTokenWiderrufen(tokenLesen(v.tokenEnc)); } catch { /* Token nicht lesbar: nur im HQ löschen */ }
  await db().delete(youtubeVerbindung).where(eq(youtubeVerbindung.id, v.id));
  await protokolliere(akteur, "YouTube getrennt", v.kanalName || v.kanalId, "social");
  return true;
}

async function zugriffstoken(jetzt = Date.now()): Promise<string> {
  const v = await zeile();
  if (!v) throw new YoutubeFehler("YouTube ist nicht verbunden.");
  let token = tokenLesen(v.tokenEnc);
  if (token.laeuftAb - 60_000 <= jetzt) {
    try {
      token = await youtubeTokenErneuern(token, jetzt);
    } catch (f) {
      if (f instanceof YoutubeFehler && f.neuVerbinden) await db().update(youtubeVerbindung).set({ fehler: "Der Zugang ist abgelaufen oder wurde widerrufen. Bitte YouTube neu verbinden.", geaendertAm: new Date() }).where(eq(youtubeVerbindung.id, v.id));
      throw f;
    }
    await db().update(youtubeVerbindung).set({ tokenEnc: tokenSchreiben(token), fehler: null, geaendertAm: new Date() }).where(eq(youtubeVerbindung.id, v.id));
  }
  return token.zugriff;
}

/** Geht dieser Kanal gerade direkt zu YouTube? */
export async function geheDirektZuYoutube(kanal: string): Promise<boolean> {
  return kanal === "youtube" && (await youtubeVerbunden());
}

/**
 * `hinweis` kommt zurück, wenn das Video angenommen wurde, aber etwas Kleineres nicht klappte (zum Beispiel das Vorschaubild).
 * Shorts brauchen genau ein Video. Ein Langvideo (Format „langvideo“) darf zusätzlich genau ein Bild haben: Das wird das Vorschaubild.
 */
export async function ausgangPlanen(post: FreigegebenerPost): Promise<{ bufferId: string; hinweis?: string }> {
  if (!(await geheDirektZuYoutube(post.kanal))) return bufferClient().planen(post);
  const lang = post.format === "langvideo";
  const videos = post.medien.filter((m) => m.art === "video");
  const bilder = post.medien.filter((m) => m.art === "foto");
  if (videos.length !== 1 || (lang ? bilder.length > 1 : bilder.length > 0)) {
    throw new YoutubeFehler(lang ? "Ein YouTube-Langvideo braucht genau ein Video und höchstens ein Bild (das Vorschaubild)." : "YouTube braucht genau ein Video am Post (keine Bilder). Für ein langes Video wähle das Format „Langvideo“.");
  }
  const video = videos[0]!;
  if (!video.pfad) throw new YoutubeFehler("Die Videodatei wurde nicht gefunden.");
  const bytes = await medienLesen(video.pfad).catch(() => { throw new YoutubeFehler("Die Videodatei ist nicht mehr da."); });
  const zugriff = await zugriffstoken();
  const { videoId } = await youtubeHochladen(zugriff, post, { bytes, mime: video.mime });
  const ergebnis: { bufferId: string; hinweis?: string } = { bufferId: `${PRAEFIX}${videoId}` };
  const bild = bilder[0];
  if (lang && bild?.pfad) {
    try {
      await youtubeVorschaubild(zugriff, videoId, { bytes: await medienLesen(bild.pfad), mime: bild.mime });
    } catch (f) {
      // Das Video ist schon bei YouTube und geplant: das Bild darf nicht alles kippen, aber die Person soll es erfahren
      ergebnis.hinweis = `Das Video ist geplant, aber das Vorschaubild fehlt: ${f instanceof Error ? f.message : "unbekannter Fehler"} Setze es in YouTube Studio von Hand.`;
    }
  }
  return ergebnis;
}

export async function ausgangZurueckziehen(kennung: string): Promise<void> {
  if (!istYoutubeKennung(kennung)) return bufferClient().zurueckziehen(kennung);
  await youtubeLoeschen(await zugriffstoken(), kennung.slice(PRAEFIX.length));
  await protokolliere({ id: null, name: "System" }, "YouTube-Video gelöscht", kennung, "social");
}

export async function ausgangStatus(kennung: string): Promise<BufferStatus> {
  if (!istYoutubeKennung(kennung)) return bufferClient().status(kennung);
  return youtubeStatus(await zugriffstoken(), kennung.slice(PRAEFIX.length));
}

/** Zahlen der öffentlichen YouTube-Videos seit `seit` (leer, wenn YouTube nicht verbunden ist) */
export async function ausgangYoutubeZahlen(seit: Date): Promise<Awaited<ReturnType<typeof youtubeVideosMitZahlen>>> {
  if (!(await youtubeVerbunden())) return [];
  return youtubeVideosMitZahlen(await zugriffstoken(), seit);
}

/** Für den Abgleich: Kann diese Kennung gerade abgefragt werden? (Buffer-Posts brauchen BUFFER_TOKEN, YouTube-Posts die Verbindung.) */
export async function ausgangErreichbar(kennung: string): Promise<boolean> {
  return istYoutubeKennung(kennung) ? youtubeVerbunden() : bufferClient().eingerichtet();
}

export { BufferFehler };

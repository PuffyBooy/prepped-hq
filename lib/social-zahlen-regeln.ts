import { istKanal, type Kanal } from "@/lib/social-regeln";

/**
 * Zahlen zu veröffentlichten Posts aus Buffer (nur Summen je Post, nie Daten einzelner Personen).
 * Buffer liefert je Kanal andere Namen: Instagram/TikTok „views“, LinkedIn „impressions“, TikTok „reactions“ = Likes.
 */
export type PostZahlen = { aufrufe: number; likes: number; kommentare: number; reichweite: number; shares: number; saves: number };
export const LEERE_POST_ZAHLEN: PostZahlen = { aufrufe: 0, likes: 0, kommentare: 0, reichweite: 0, shares: 0, saves: 0 };
export type BufferMetrik = { type: string; value: number };

const zaehler = (w: unknown): number => (typeof w === "number" && Number.isFinite(w) && w >= 0 ? Math.round(w) : 0);

export function metrikenZuZahlen(metriken: BufferMetrik[] | null | undefined): PostZahlen | null {
  if (!metriken) return null;
  const m = new Map(metriken.map((x) => [x.type, x.value]));
  return {
    aufrufe: zaehler(m.get("views") ?? m.get("impressions")),
    likes: zaehler(m.get("reactions")),
    kommentare: zaehler(m.get("comments")),
    reichweite: zaehler(m.get("reach")),
    shares: zaehler(m.get("shares")),
    saves: zaehler(m.get("saves")),
  };
}

export function postZahlenLesen(json: string | null | undefined): PostZahlen | null {
  if (!json) return null;
  try {
    const roh: unknown = JSON.parse(json);
    if (typeof roh !== "object" || roh === null) return null;
    const r = roh as Record<string, unknown>;
    return { aufrufe: zaehler(r.aufrufe), likes: zaehler(r.likes), kommentare: zaehler(r.kommentare), reichweite: zaehler(r.reichweite), shares: zaehler(r.shares), saves: zaehler(r.saves) };
  } catch {
    return null;
  }
}

/** Buffer-Dienst auf unseren Kanal (YouTube-Zahlen kommen direkt von YouTube, nicht über Buffer) */
export const kanalVonDienst = (dienst: string): Kanal | null => (istKanal(dienst) ? dienst : null);

/** Kürzt den Text für die Liste: erste Zeile, höchstens `max` Zeichen */
export function textAnfang(text: string, max = 90): string {
  const z = (text.split("\n").find((l) => l.trim()) ?? "").trim();
  return z.length > max ? `${z.slice(0, max - 1).trimEnd()}…` : z;
}

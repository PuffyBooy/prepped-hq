import "server-only";
import { z } from "zod";
import { istKanal, type Kanal, type Kennzahlen } from "@/lib/social-regeln";

/**
 * Buffer-Anbindung (docs/ARCHITEKTUR.md, „Integrationen“): Social-Posts planen, Status und Summen lesen.
 * Diese Datei kennt NUR die Schnittstelle `BufferClient`. Die echte Umsetzung (`GraphqlBuffer`) ist austauschbar:
 * Tests setzen mit `bufferClientSetzen` einen Nachbau ein, es geht nie ein Test-Aufruf an Buffer.
 *
 * SICHERHEIT (CLAUDE.md: „Nach außen senden nur nach Bestätigung durch einen Menschen“): `planen` verlangt einen
 * `FreigegebenerPost`. Den gibt es nur über lib/social/freigabe.ts (`freigegebenerPost`), und der prüft Status, Person
 * (Owner) und den Fingerabdruck der Freigabe. Außerdem plant dieser Client immer mit festem Zeitpunkt (`customScheduled`),
 * nie „sofort veröffentlichen“ und nie „in die Warteschlange“ (kein Auto-Posten).
 *
 * STAND: gegen das echte Buffer NICHT geprüft (kein Zugang in der Entwicklung). Die GraphQL-Aufrufe unten sind nach der
 * öffentlichen Buffer-API gebaut, Namen und Felder beim ersten Verbinden mit einem echten Token prüfen (docs/BETRIEB.md).
 * Medien gibt es nicht automatisch: Dateien im HQ sind privat, Buffer bräuchte öffentliche Links.
 */

declare const freigabeMarke: unique symbol;
/** Ein Post, den der Owner in genau dieser Fassung freigegeben hat. Nur lib/social/freigabe.ts stellt so etwas aus. */
export type FreigegebenerPost = {
  readonly [freigabeMarke]: true;
  postId: string;
  nummer: number;
  titel: string;
  text: string;
  hashtags: string;
  geplantFuer: Date;
  kanal: Kanal;
};

/** Nur lib/social/freigabe.ts darf das aufrufen (Name sagt es) */
export function freigegebenerPostAusstellen(daten: Omit<FreigegebenerPost, typeof freigabeMarke>): FreigegebenerPost {
  return daten as FreigegebenerPost;
}

export type BufferStatus = { status: "geplant" | "veroeffentlicht" | "fehler" | "unbekannt"; fehler?: string; kennzahlen?: Partial<Kennzahlen> };
export type BufferKanalInfo = { id: string; kanal: Kanal; name: string };

export interface BufferClient {
  /** Ist ein Zugang (BUFFER_TOKEN) eingerichtet? Ohne zeigt das HQ „Buffer ist noch nicht verbunden“. */
  eingerichtet(): boolean;
  kanaele(): Promise<BufferKanalInfo[]>;
  /** Plant den Post zum festen Zeitpunkt. Gibt die Buffer-ID zurück. */
  planen(post: FreigegebenerPost): Promise<{ bufferId: string }>;
  zurueckziehen(bufferId: string): Promise<void>;
  status(bufferId: string): Promise<BufferStatus>;
}

export class BufferFehler extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BufferFehler";
  }
}

export const bufferEingerichtet = (env: NodeJS.ProcessEnv = process.env): boolean => Boolean(env.BUFFER_TOKEN?.trim());

const ZEITLIMIT_MS = 10_000;
const antwort = z.object({ data: z.unknown().optional(), errors: z.array(z.object({ message: z.string() })).optional() });

type Http = (url: string, init?: RequestInit) => Promise<Response>;

/** Buffer über die GraphQL-Schnittstelle (https://api.buffer.com), Zugang per `BUFFER_TOKEN` */
export class GraphqlBuffer implements BufferClient {
  constructor(private readonly env: NodeJS.ProcessEnv = process.env, private readonly http: Http = (u, i) => fetch(u, i)) {}

  eingerichtet() {
    return bufferEingerichtet(this.env);
  }

  private async abfrage<T>(query: string, variablen: Record<string, unknown>): Promise<T> {
    const token = this.env.BUFFER_TOKEN?.trim();
    if (!token) throw new BufferFehler("Buffer ist noch nicht verbunden.");
    const url = this.env.BUFFER_URL?.trim() || "https://api.buffer.com";
    let res: Response;
    try {
      res = await this.http(url, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ query, variables: variablen }),
        signal: AbortSignal.timeout(ZEITLIMIT_MS),
      });
    } catch {
      throw new BufferFehler("Buffer ist gerade nicht erreichbar.");
    }
    if (res.status === 401 || res.status === 403) throw new BufferFehler("Buffer hat den Zugang abgelehnt (BUFFER_TOKEN prüfen).");
    if (!res.ok) throw new BufferFehler(`Buffer antwortet mit Fehler ${res.status}.`);
    const roh = antwort.safeParse(await res.json().catch(() => null));
    if (!roh.success) throw new BufferFehler("Die Antwort von Buffer ist unbrauchbar.");
    if (roh.data.errors?.length) throw new BufferFehler(`Buffer: ${roh.data.errors[0]?.message ?? "Fehler"}`);
    return roh.data.data as T;
  }

  async kanaele(): Promise<BufferKanalInfo[]> {
    const d = await this.abfrage<{ channels?: { id: string; service: string; name?: string }[] }>("query { channels { id service name } }", {});
    return (d.channels ?? [])
      .map((c) => ({ id: c.id, kanal: c.service === "googlebusiness" ? null : c.service, name: c.name ?? c.service }))
      .filter((c): c is { id: string; kanal: Kanal; name: string } => istKanal(c.kanal));
  }

  async planen(post: FreigegebenerPost): Promise<{ bufferId: string }> {
    const kanal = (await this.kanaele()).find((k) => k.kanal === post.kanal);
    if (!kanal) throw new BufferFehler(`In Buffer ist kein Kanal für ${post.kanal} verbunden.`);
    const text = [post.text.trim(), post.hashtags.trim()].filter(Boolean).join("\n\n");
    const d = await this.abfrage<{ createPost?: { id?: string; message?: string } }>(
      "mutation($input: CreatePostInput!) { createPost(input: $input) { ... on PostActionSuccess { post { id } } ... on MutationError { message } } }",
      // customScheduled = fester Zeitpunkt. Nie „shareNow“ und nie „addToQueue“ (kein Auto-Posten).
      { input: { channelId: kanal.id, text, schedulingType: "notification", mode: "customScheduled", dueAt: post.geplantFuer.toISOString() } },
    );
    const roh = d.createPost as { id?: string; post?: { id?: string }; message?: string } | undefined;
    const id = roh?.post?.id ?? roh?.id;
    if (!id) throw new BufferFehler(roh?.message ? `Buffer: ${roh.message}` : "Buffer hat den Post nicht angenommen.");
    return { bufferId: id };
  }

  async zurueckziehen(bufferId: string): Promise<void> {
    await this.abfrage("mutation($id: PostId!) { deletePost(input: { id: $id }) { ... on DeletePostSuccess { id } ... on MutationError { message } } }", { id: bufferId });
  }

  async status(bufferId: string): Promise<BufferStatus> {
    const d = await this.abfrage<{ post?: { status?: string; error?: string; statistics?: Record<string, number | null> } | null }>(
      "query($id: PostId!) { post(input: { id: $id }) { status error statistics { reach saves shares clicks } } }",
      { id: bufferId },
    );
    const p = d.post;
    if (!p) return { status: "unbekannt" };
    const s = p.status === "sent" ? "veroeffentlicht" : p.status === "error" ? "fehler" : p.status === "scheduled" || p.status === "draft" ? "geplant" : "unbekannt";
    const st = p.statistics ?? {};
    const kennzahlen: Partial<Kennzahlen> = {};
    if (typeof st.reach === "number") kennzahlen.reichweite = st.reach;
    if (typeof st.saves === "number") kennzahlen.saves = st.saves;
    if (typeof st.shares === "number") kennzahlen.shares = st.shares;
    if (typeof st.clicks === "number") kennzahlen.klicks = st.clicks;
    return { status: s, fehler: p.error ?? undefined, kennzahlen };
  }
}

let aktuell: BufferClient | null = null;
/** Nur für Tests: eigener Client statt dem echten (ohne Argument wieder der echte) */
export function bufferClientSetzen(c?: BufferClient): void {
  aktuell = c ?? null;
}
export const bufferClient = (): BufferClient => aktuell ?? new GraphqlBuffer();

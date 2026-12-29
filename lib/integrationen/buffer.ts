import "server-only";
import { z } from "zod";
import { istKanal, type Kanal, type Kennzahlen } from "@/lib/social-regeln";
import { kanalVonDienst, metrikenZuZahlen, type BufferMetrik, type PostZahlen } from "@/lib/social-zahlen-regeln";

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
 * Medien: Dateien im HQ sind privat; für Buffer gibt es kurzlebige signierte Links (lib/social/medien-link.ts), die Buffer beim Übergeben sofort holt.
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
  /** Format des Posts (reel, short, langvideo …); YouTube unterscheidet damit Shorts von langen Videos */
  format: string;
  kanal: Kanal;
  /** Bilder und Videos des Posts in der Reihenfolge des Hochladens, jeweils mit einem kurzlebigen öffentlichen Link (30 Minuten), den Buffer sofort holt */
  medien: PostMedium[];
};
export type PostMedium = { url: string; name: string; mime: string; art: "foto" | "video"; /** Ablage im Datenspeicher (für den direkten Upload zu YouTube, Buffer braucht nur `url`) */ pfad?: string };

/** Nur lib/social/freigabe.ts darf das aufrufen (Name sagt es) */
export function freigegebenerPostAusstellen(daten: Omit<FreigegebenerPost, typeof freigabeMarke>): FreigegebenerPost {
  return daten as FreigegebenerPost;
}

export type BufferStatus = { status: "geplant" | "veroeffentlicht" | "fehler" | "unbekannt"; fehler?: string; kennzahlen?: Partial<Kennzahlen> };
/** Ein bei Buffer veröffentlichter Post mit Zahlen (egal ob im HQ oder direkt in Buffer geplant) */
export type BufferPostZahlen = { bufferId: string; kanal: Kanal; text: string; gesendetAm: Date; zahlen: PostZahlen | null; zahlenStand: Date | null };
export type BufferKanalInfo = { id: string; kanal: Kanal; name: string };

export interface BufferClient {
  /** Ist ein Zugang (BUFFER_TOKEN) eingerichtet? Ohne zeigt das HQ „Buffer ist noch nicht verbunden“. */
  eingerichtet(): boolean;
  kanaele(): Promise<BufferKanalInfo[]>;
  /** Plant den Post zum festen Zeitpunkt. Gibt die Buffer-ID zurück. */
  planen(post: FreigegebenerPost): Promise<{ bufferId: string }>;
  zurueckziehen(bufferId: string): Promise<void>;
  status(bufferId: string): Promise<BufferStatus>;
  /** Veröffentlichte Posts seit einem Datum mit Aufrufen, Likes usw. (Buffer aktualisiert die Zahlen etwa täglich) */
  gesendetePosts(seit: Date): Promise<BufferPostZahlen[]>;
}

/** Buffer-Zahlen brauchen einen persönlichen Schlüssel mit dem Recht „Insights lesen“ (insightsRead). Fehlt es, soll der Grund auf der Seite stehen. */
export function insightsHinweis(f: unknown): unknown {
  if (f instanceof BufferFehler && /scope|permission|insight|forbidden|not authori[sz]ed|unauthori[sz]ed|abgelehnt/i.test(f.message)) {
    return new BufferFehler(`${f.message} Der Buffer-Schlüssel braucht das Recht „Insights lesen“ (insightsRead): in Buffer unter Einstellungen, API einen neuen persönlichen Schlüssel mit diesem Recht erstellen und BUFFER_TOKEN ersetzen.`);
  }
  return f;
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

  /** Buffer holt jede Datei beim Hochladen (POST uploads.buffer.com/uploads/url), nicht erst zum Posttermin. Danach zählt nur noch die Asset-ID. */
  private async medienHochladen(medien: PostMedium[]): Promise<{ foto: boolean; id: string }[]> {
    const token = this.env.BUFFER_TOKEN?.trim();
    if (!token) throw new BufferFehler("Buffer ist noch nicht verbunden.");
    const orgId = this.env.BUFFER_ORGANISATION?.trim();
    if (!orgId) throw new BufferFehler("BUFFER_ORGANISATION fehlt (Buffer-Organisations-ID), ohne sie können keine Bilder und Videos übergeben werden.");
    const basis = this.env.BUFFER_UPLOAD_URL?.trim() || "https://uploads.buffer.com/uploads/url";
    const ergebnis: { foto: boolean; id: string }[] = [];
    for (const m of medien) {
      let res: Response;
      try {
        res = await this.http(basis, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${token}`, prefer: "wait=60" },
          body: JSON.stringify({ url: m.url, metadata: { filename: m.name, organizationId: orgId } }),
          signal: AbortSignal.timeout(90_000),
        });
      } catch {
        throw new BufferFehler("Buffer ist beim Hochladen der Datei nicht erreichbar.");
      }
      if (res.status === 401 || res.status === 403) throw new BufferFehler("Buffer hat den Zugang abgelehnt (BUFFER_TOKEN braucht das Recht assets:write).");
      if (res.status === 202) throw new BufferFehler(`Buffer lädt „${m.name}“ noch. Bitte in einer Minute erneut übergeben.`);
      if (res.status === 422 || res.status === 502 || res.status === 504) throw new BufferFehler(`Buffer konnte „${m.name}“ nicht von diesem HQ holen (Fehler ${res.status}).`);
      if (!res.ok) throw new BufferFehler(`Buffer lehnt die Datei „${m.name}“ ab (Fehler ${res.status}).`);
      const roh = (await res.json().catch(() => null)) as { id?: unknown } | null;
      if (!roh || typeof roh.id !== "string") throw new BufferFehler("Die Antwort von Buffer zum Hochladen ist unbrauchbar.");
      ergebnis.push({ foto: m.art === "foto", id: roh.id });
    }
    return ergebnis;
  }

  async planen(post: FreigegebenerPost): Promise<{ bufferId: string }> {
    const kanal = (await this.kanaele()).find((k) => k.kanal === post.kanal);
    if (!kanal) throw new BufferFehler(`In Buffer ist kein Kanal für ${post.kanal} verbunden.`);
    const text = [post.text.trim(), post.hashtags.trim()].filter(Boolean).join("\n\n");
    const hochgeladen = post.medien.length > 0 ? await this.medienHochladen(post.medien) : [];
    const assets = hochgeladen.map((m) => (m.foto ? { image: { id: m.id } } : { video: { id: m.id } }));
    // Instagram: mit Video ein Reel, sonst ein normaler Beitrag (mehrere Bilder = Karussell). Felder gegen das echte Buffer noch nicht geprüft.
    const metadata = post.kanal === "instagram" && assets.length > 0 ? { instagram: { type: post.medien.some((m) => m.art === "video") ? "reel" : "post", shouldShareToFeed: true } } : undefined;
    const d = await this.abfrage<{ createPost?: { id?: string; message?: string } }>(
      "mutation($input: CreatePostInput!) { createPost(input: $input) { ... on PostActionSuccess { post { id } } ... on MutationError { message } } }",
      // customScheduled = fester Zeitpunkt, automatic = Buffer postet selbst zum Termin. Nie „shareNow“ und nie „addToQueue“.
      { input: { channelId: kanal.id, text, schedulingType: "automatic", mode: "customScheduled", dueAt: post.geplantFuer.toISOString(), assets, ...(metadata ? { metadata } : {}) } },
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
    const d = await this.abfrage<{ post?: { status?: string; error?: { message?: string } | string | null; metrics?: BufferMetrik[] | null } | null }>(
      "query($id: PostId!) { post(input: { id: $id }) { status error { message } metrics { type value } } }",
      { id: bufferId },
    );
    const p = d.post;
    if (!p) return { status: "unbekannt" };
    const s = p.status === "sent" ? "veroeffentlicht" : p.status === "error" ? "fehler" : p.status === "scheduled" || p.status === "draft" ? "geplant" : "unbekannt";
    const z = metrikenZuZahlen(p.metrics);
    const kennzahlen: Partial<Kennzahlen> = z ? { reichweite: z.reichweite, saves: z.saves, shares: z.shares } : {};
    const fehler = typeof p.error === "string" ? p.error : p.error?.message;
    return { status: s, fehler: fehler ?? undefined, kennzahlen };
  }

  async gesendetePosts(seit: Date): Promise<BufferPostZahlen[]> {
    const orgId = this.env.BUFFER_ORGANISATION?.trim();
    if (!orgId) throw new BufferFehler("BUFFER_ORGANISATION fehlt (Buffer-Organisations-ID), ohne sie gibt es keine Zahlen.");
    type Knoten = { id: string; text?: string; sentAt?: string | null; channelService?: string; metrics?: BufferMetrik[] | null; metricsUpdatedAt?: string | null };
    const alle: BufferPostZahlen[] = [];
    let nach: string | null = null;
    // höchstens 10 Seiten à 50 Posts je Lauf (Schutz vor Endlosschleifen)
    for (let seite = 0; seite < 10; seite++) {
      const d: { posts?: { edges?: { node: Knoten }[]; pageInfo?: { hasNextPage?: boolean; endCursor?: string | null } } } = await this.abfrage<never>(
        "query($first: Int!, $after: String, $input: PostsInput!) { posts(first: $first, after: $after, input: $input) { edges { node { id text sentAt channelService metricsUpdatedAt metrics { type value } } } pageInfo { hasNextPage endCursor } } }",
        { first: 50, after: nach, input: { organizationId: orgId, sort: [{ field: "dueAt", direction: "desc" }], filter: { status: ["sent"], startDate: seit.toISOString() } } },
      ).catch((f: unknown) => { throw insightsHinweis(f); });
      for (const { node } of d.posts?.edges ?? []) {
        const kanal = kanalVonDienst(node.channelService ?? "");
        const gesendet = node.sentAt ? new Date(node.sentAt) : null;
        if (!kanal || !gesendet || Number.isNaN(gesendet.getTime()) || gesendet < seit) continue;
        const stand = node.metricsUpdatedAt ? new Date(node.metricsUpdatedAt) : null;
        alle.push({ bufferId: node.id, kanal, text: node.text ?? "", gesendetAm: gesendet, zahlen: metrikenZuZahlen(node.metrics), zahlenStand: stand && !Number.isNaN(stand.getTime()) ? stand : null });
      }
      if (!d.posts?.pageInfo?.hasNextPage || !d.posts.pageInfo.endCursor) break;
      nach = d.posts.pageInfo.endCursor;
    }
    return alle;
  }
}

let aktuell: BufferClient | null = null;
/** Nur für Tests: eigener Client statt dem echten (ohne Argument wieder der echte) */
export function bufferClientSetzen(c?: BufferClient): void {
  aktuell = c ?? null;
}
export const bufferClient = (): BufferClient => aktuell ?? new GraphqlBuffer();

import "server-only";
import { z } from "zod";

/**
 * GitHub-Anbindung (docs/ARCHITEKTUR.md, „Integrationen“): gemergte PRs und Tags von PuffyBooy/Prepped LESEN. Nur GET, der Token
 * (`GITHUB_TOKEN`, fine-grained, nur Lesen) kann nichts ändern. Ohne Token ist das HQ „nicht verbunden“ und zeigt einen ruhigen Hinweis.
 * Diese Datei kennt NUR die Schnittstelle `GithubClient`; die echte Umsetzung (`RestGithub`) ist austauschbar, Tests setzen mit
 * `githubClientSetzen` einen Nachbau ein, es geht nie ein Test-Aufruf an GitHub.
 *
 * STAND: gegen das echte GitHub NICHT geprüft (kein Zugang in der Entwicklung). Die Aufrufe folgen der öffentlichen REST-API
 * (`GET /repos/{repo}/pulls`, `/tags`, `/commits/{sha}`); beim ersten Verbinden mit einem echten Token Felder und Rechte prüfen (docs/BETRIEB.md).
 */

export const GITHUB_REPO = "PuffyBooy/Prepped";

export type GithubPr = { nummer: number; titel: string; text: string; url: string; gemergtAm: Date; labels: string[] };
export type GithubTag = { name: string; url: string; datum: Date };

export interface GithubClient {
  /** Ist ein Zugang (GITHUB_TOKEN) eingerichtet? Ohne zeigt das HQ „GitHub ist noch nicht verbunden“. */
  eingerichtet(): boolean;
  /** Die zuletzt gemergten PRs, neueste zuerst */
  gemergtePrs(): Promise<GithubPr[]>;
  /** Die neuesten Tags mit Datum, neueste zuerst */
  tags(): Promise<GithubTag[]>;
}

export class GithubFehler extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GithubFehler";
  }
}

export const githubEingerichtet = (env: NodeJS.ProcessEnv = process.env): boolean => Boolean(env.GITHUB_TOKEN?.trim());

const ZEITLIMIT_MS = 10_000;
const MAX_TAGS = 10;

const prSchema = z.array(
  z.object({
    number: z.number().int(),
    title: z.string(),
    body: z.string().nullable().optional(),
    html_url: z.string(),
    merged_at: z.string().nullable(),
    labels: z.array(z.object({ name: z.string() })).optional(),
  }),
);
const tagSchema = z.array(z.object({ name: z.string(), commit: z.object({ sha: z.string() }) }));
const commitSchema = z.object({ commit: z.object({ committer: z.object({ date: z.string() }).nullable() }) });

type Http = (url: string, init?: RequestInit) => Promise<Response>;

export class RestGithub implements GithubClient {
  constructor(private readonly env: NodeJS.ProcessEnv = process.env, private readonly http: Http = (u, i) => fetch(u, i)) {}

  eingerichtet() {
    return githubEingerichtet(this.env);
  }

  /** Ein GET-Aufruf mit Zeitlimit, geprüft gegen ein Schema. Nur lesen: es gibt hier keine andere Methode. */
  private async lesen<S extends z.ZodType>(pfad: string, schema: S): Promise<z.infer<S>> {
    const token = this.env.GITHUB_TOKEN?.trim();
    if (!token) throw new GithubFehler("GitHub ist noch nicht verbunden.");
    const basis = (this.env.GITHUB_API_URL?.trim() || "https://api.github.com").replace(/\/$/, "");
    let res: Response;
    try {
      res = await this.http(`${basis}${pfad}`, {
        method: "GET",
        headers: { accept: "application/vnd.github+json", authorization: `Bearer ${token}`, "x-github-api-version": "2022-11-28", "user-agent": "prepped-hq" },
        signal: AbortSignal.timeout(ZEITLIMIT_MS),
        cache: "no-store",
      });
    } catch {
      throw new GithubFehler("GitHub ist gerade nicht erreichbar.");
    }
    if (res.status === 401 || res.status === 403) throw new GithubFehler("GitHub hat den Zugang abgelehnt (GITHUB_TOKEN prüfen).");
    if (res.status === 404) throw new GithubFehler("GitHub findet das Repository nicht (Token ohne Zugriff auf PuffyBooy/Prepped?).");
    if (!res.ok) throw new GithubFehler(`GitHub antwortet mit Fehler ${res.status}.`);
    const roh = schema.safeParse(await res.json().catch(() => null));
    if (!roh.success) throw new GithubFehler("Die Antwort von GitHub ist unbrauchbar.");
    return roh.data;
  }

  async gemergtePrs(): Promise<GithubPr[]> {
    const liste = await this.lesen(`/repos/${GITHUB_REPO}/pulls?state=closed&sort=updated&direction=desc&per_page=50`, prSchema);
    return liste
      .filter((p) => p.merged_at)
      .map((p) => ({ nummer: p.number, titel: p.title, text: p.body ?? "", url: p.html_url, gemergtAm: new Date(p.merged_at as string), labels: (p.labels ?? []).map((l) => l.name) }))
      .filter((p) => !Number.isNaN(p.gemergtAm.getTime()))
      .sort((a, b) => b.gemergtAm.getTime() - a.gemergtAm.getTime());
  }

  async tags(): Promise<GithubTag[]> {
    const liste = (await this.lesen(`/repos/${GITHUB_REPO}/tags?per_page=${MAX_TAGS}`, tagSchema)).slice(0, MAX_TAGS);
    const r: GithubTag[] = [];
    for (const t of liste) {
      const c = await this.lesen(`/repos/${GITHUB_REPO}/commits/${encodeURIComponent(t.commit.sha)}`, commitSchema);
      const datum = c.commit.committer ? new Date(c.commit.committer.date) : null;
      if (datum && !Number.isNaN(datum.getTime())) r.push({ name: t.name, url: `https://github.com/${GITHUB_REPO}/releases/tag/${encodeURIComponent(t.name)}`, datum });
    }
    return r.sort((a, b) => b.datum.getTime() - a.datum.getTime());
  }
}

let aktuell: GithubClient | null = null;
/** Nur für Tests: eigener Client statt dem echten (ohne Argument wieder der echte) */
export function githubClientSetzen(c?: GithubClient): void {
  aktuell = c ?? null;
}
export const githubClient = (): GithubClient => aktuell ?? new RestGithub();

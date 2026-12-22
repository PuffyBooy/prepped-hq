import "server-only";
import { z } from "zod";

/**
 * GitHub für die Einrichtung neuer Personen: Einladung als Mitarbeiter:in in ein Repository und die Liste der offenen PRs.
 * Getrennt von `github.ts` (das nur liest), weil das Einladen mehr Rechte braucht.
 *
 * - `GITHUB_EINLADUNG_TOKEN`: fine-grained Token auf PuffyBooy/Prepped und PuffyBooy/prepped-hq mit Repository-Recht
 *   „Administration: Lesen und Schreiben“ (das ist das Mindeste, um Mitarbeiter:innen einzuladen; GitHub kennt kein kleineres Recht dafür).
 *   Ohne diesen Token zeigt das HQ der einladenden Person die Schritte zum Selbermachen.
 * - Offene PRs liest das HQ mit `GITHUB_TOKEN` (nur Lesen, „Pull requests: Lesen“), sonst mit dem Einladungs-Token.
 * Tests setzen mit `githubTeamClientSetzen` einen Nachbau ein, es geht nie ein Test-Aufruf an GitHub.
 */

export const GITHUB_REPOS = ["PuffyBooy/Prepped", "PuffyBooy/prepped-hq"] as const;
export type GithubRepo = (typeof GITHUB_REPOS)[number];
export const istGithubRepo = (r: string): r is GithubRepo => (GITHUB_REPOS as readonly string[]).includes(r);

/** GitHub-Benutzernamen: 1–39 Zeichen, Buchstaben, Ziffern und einzelne Bindestriche, nicht am Rand */
export const GITHUB_NAME = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;

export type OffenerPr = { repo: GithubRepo; nummer: number; titel: string; autor: string; url: string; seit: Date; entwurf: boolean };
export type EinladungsErgebnis = "eingeladen" | "schon_dabei";

export interface GithubTeamClient {
  einladenEingerichtet(): boolean;
  lesenEingerichtet(): boolean;
  /** Schreibrecht („push“) in einem Repository geben: GitHub schickt der Person eine Einladung per Mail */
  mitarbeiterEinladen(repo: GithubRepo, login: string): Promise<EinladungsErgebnis>;
  offenePrs(repo: GithubRepo): Promise<OffenerPr[]>;
}

export class GithubTeamFehler extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GithubTeamFehler";
  }
}

const prSchema = z.array(
  z.object({
    number: z.number().int(),
    title: z.string(),
    html_url: z.string(),
    draft: z.boolean().optional(),
    created_at: z.string(),
    user: z.object({ login: z.string() }).nullable().optional(),
  }),
);

type Http = (url: string, init?: RequestInit) => Promise<Response>;

export class RestGithubTeam implements GithubTeamClient {
  constructor(private readonly env: NodeJS.ProcessEnv = process.env, private readonly http: Http = (u, i) => fetch(u, i)) {}

  private einladeToken() {
    return this.env.GITHUB_EINLADUNG_TOKEN?.trim() || "";
  }
  private leseToken() {
    return this.env.GITHUB_TOKEN?.trim() || this.einladeToken();
  }
  einladenEingerichtet() {
    return Boolean(this.einladeToken());
  }
  lesenEingerichtet() {
    return Boolean(this.leseToken());
  }

  private async aufruf(token: string, methode: "GET" | "PUT", pfad: string, body?: unknown): Promise<Response> {
    const basis = (this.env.GITHUB_API_URL?.trim() || "https://api.github.com").replace(/\/$/, "");
    try {
      return await this.http(`${basis}${pfad}`, {
        method: methode,
        headers: { accept: "application/vnd.github+json", authorization: `Bearer ${token}`, "x-github-api-version": "2022-11-28", "user-agent": "prepped-hq", ...(body ? { "content-type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(10_000),
        cache: "no-store",
      });
    } catch {
      throw new GithubTeamFehler("GitHub ist gerade nicht erreichbar.");
    }
  }

  async mitarbeiterEinladen(repo: GithubRepo, login: string): Promise<EinladungsErgebnis> {
    const token = this.einladeToken();
    if (!token) throw new GithubTeamFehler("GitHub-Einladungen sind noch nicht eingerichtet (GITHUB_EINLADUNG_TOKEN fehlt).");
    if (!istGithubRepo(repo)) throw new GithubTeamFehler("Dieses Repository ist nicht erlaubt.");
    if (!GITHUB_NAME.test(login)) throw new GithubTeamFehler("Das ist kein gültiger GitHub-Benutzername.");
    const res = await this.aufruf(token, "PUT", `/repos/${repo}/collaborators/${encodeURIComponent(login)}`, { permission: "push" });
    if (res.status === 204) return "schon_dabei";
    if (res.status === 201) return "eingeladen";
    if (res.status === 401 || res.status === 403) throw new GithubTeamFehler("GitHub hat den Zugang abgelehnt (GITHUB_EINLADUNG_TOKEN braucht „Administration: Lesen und Schreiben“).");
    if (res.status === 404) throw new GithubTeamFehler("GitHub kennt diesen Benutzernamen oder das Repository nicht.");
    if (res.status === 422) throw new GithubTeamFehler("GitHub lehnt die Einladung ab (Benutzername prüfen).");
    throw new GithubTeamFehler(`GitHub antwortet mit Fehler ${res.status}.`);
  }

  async offenePrs(repo: GithubRepo): Promise<OffenerPr[]> {
    const token = this.leseToken();
    if (!token) throw new GithubTeamFehler("GitHub ist noch nicht verbunden.");
    const res = await this.aufruf(token, "GET", `/repos/${repo}/pulls?state=open&sort=created&direction=desc&per_page=30`);
    if (res.status === 401 || res.status === 403) throw new GithubTeamFehler("GitHub hat den Zugang abgelehnt (GITHUB_TOKEN prüfen).");
    if (res.status === 404) throw new GithubTeamFehler(`GitHub findet ${repo} nicht (Token ohne Zugriff?).`);
    if (!res.ok) throw new GithubTeamFehler(`GitHub antwortet mit Fehler ${res.status}.`);
    const roh = prSchema.safeParse(await res.json().catch(() => null));
    if (!roh.success) throw new GithubTeamFehler("Die Antwort von GitHub ist unbrauchbar.");
    return roh.data
      .map((p) => ({ repo, nummer: p.number, titel: p.title, autor: p.user?.login ?? "unbekannt", url: p.html_url, seit: new Date(p.created_at), entwurf: p.draft ?? false }))
      .filter((p) => !Number.isNaN(p.seit.getTime()));
  }
}

let aktuell: GithubTeamClient | null = null;
/** Nur für Tests */
export function githubTeamClientSetzen(c?: GithubTeamClient): void {
  aktuell = c ?? null;
}
export const githubTeamClient = (): GithubTeamClient => aktuell ?? new RestGithubTeam();

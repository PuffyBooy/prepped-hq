import { describe, expect, it } from "vitest";
import { GITHUB_NAME, GithubTeamFehler, RestGithubTeam } from "@/lib/integrationen/github-team";
import { Eingabefehler } from "./fehler";
import { einrichtungPruefen, einrichtungText } from "./einrichtung";
import { EINGEBAUTE_VORLAGEN, designAufgabe, vorlageFuellen, texteAufgabe, textePrompt } from "./einrichtung-vorlagen";

describe("einrichtungPruefen", () => {
  it("nimmt leere Wünsche als keine Einrichtung", () => {
    expect(einrichtungPruefen(undefined)).toBeNull();
    expect(einrichtungPruefen({ github: " ", vorlage: "" })).toBeNull();
  });
  it("bereinigt @ und prüft Name, Repo und Vorlage", () => {
    expect(einrichtungPruefen({ github: "@mia-muster", repo: "PuffyBooy/Prepped", vorlage: "texte" })).toEqual({ github: "mia-muster", repo: "PuffyBooy/Prepped", vorlage: "texte" });
    expect(() => einrichtungPruefen({ github: "mia muster", repo: "PuffyBooy/Prepped" })).toThrow(Eingabefehler);
    expect(() => einrichtungPruefen({ github: "mia", repo: "fremd/repo" })).toThrow(Eingabefehler);
    expect(() => einrichtungPruefen({ github: "mia" })).toThrow(Eingabefehler);
    expect(() => einrichtungPruefen({ vorlage: "unbekannt", repo: "PuffyBooy/Prepped" })).toThrow(Eingabefehler);
    expect(() => einrichtungPruefen({ vorlage: "texte" })).toThrow(Eingabefehler);
  });
  it("beschreibt die Einrichtung in einem Satz", () => {
    expect(einrichtungText({ github: "mia", repo: "PuffyBooy/Prepped", vorlage: "texte" })).toBe("GitHub mia → PuffyBooy/Prepped, Aufgabe „Texte auf Prepped überarbeiten“");
    expect(einrichtungText(null)).toBe("");
  });
});

describe("GitHub-Benutzername", () => {
  it("erlaubt nur gültige Namen", () => {
    for (const ok of ["a", "mia-muster", "A1b2"]) expect(GITHUB_NAME.test(ok)).toBe(true);
    for (const schlecht of ["-mia", "mia-", "mi--a", "mia muster", "", "a".repeat(40), "mia/../x"]) expect(GITHUB_NAME.test(schlecht)).toBe(false);
  });
});

describe("Start-Aufgabe Texte", () => {
  it("enthält Auftrag, Regeln und den Hinweis, dass nur Alex mergt", () => {
    const a = texteAufgabe("PuffyBooy/Prepped", "Mia");
    expect(a.titel).toBe("Texte auf Prepped überarbeiten");
    expect(a.beschreibung).toContain("Mia");
    expect(a.beschreibung).toContain(textePrompt("PuffyBooy/Prepped"));
    expect(textePrompt("PuffyBooy/Prepped")).toContain("PREPPED_WRITING_GUIDELINES.md");
    expect(textePrompt("PuffyBooy/Prepped")).toMatch(/Mergen darf nur Alex/);
  });
});

describe("Start-Aufgabe Design", () => {
  it("nennt Marke, Vorher/Nachher und dass nur Alex mergt", () => {
    const a = designAufgabe("PuffyBooy/Prepped", "Elias");
    expect(a.titel).toBe("Design und Oberfläche von Prepped überarbeiten");
    expect(a.beschreibung).toContain("Elias");
    expect(a.beschreibung).toContain("#c6f432");
    expect(a.beschreibung).toContain("Vorher");
    expect(a.beschreibung).toMatch(/Mergen darf nur Alex/);
    expect(einrichtungPruefen({ repo: "PuffyBooy/Prepped", vorlage: "design" })).toEqual({ repo: "PuffyBooy/Prepped", vorlage: "design" });
  });
});

describe("RestGithubTeam", () => {
  const antwort = (status: number, body?: unknown) => async () => new Response(body === undefined ? null : JSON.stringify(body), { status });
  it("lädt mit Schreibrecht „push“ ein und liest die Antworten", async () => {
    let gesehen: { url: string; init?: RequestInit } | null = null;
    const c = new RestGithubTeam({ GITHUB_EINLADUNG_TOKEN: "t" } as never, async (url, init) => {
      gesehen = { url, init };
      return new Response("{}", { status: 201 });
    });
    expect(await c.mitarbeiterEinladen("PuffyBooy/Prepped", "mia")).toBe("eingeladen");
    expect(gesehen!.url).toContain("/repos/PuffyBooy/Prepped/collaborators/mia");
    expect(JSON.parse(String(gesehen!.init?.body))).toEqual({ permission: "push" });
    expect(await new RestGithubTeam({ GITHUB_EINLADUNG_TOKEN: "t" } as never, antwort(204)).mitarbeiterEinladen("PuffyBooy/Prepped", "mia")).toBe("schon_dabei");
    await expect(new RestGithubTeam({ GITHUB_EINLADUNG_TOKEN: "t" } as never, antwort(404)).mitarbeiterEinladen("PuffyBooy/Prepped", "mia")).rejects.toThrow(GithubTeamFehler);
  });
  it("lädt ohne Token, mit falschem Repo oder Namen nie ein", async () => {
    let aufrufe = 0;
    const http = async () => { aufrufe++; return new Response("{}", { status: 201 }); };
    await expect(new RestGithubTeam({} as never, http).mitarbeiterEinladen("PuffyBooy/Prepped", "mia")).rejects.toThrow(/nicht eingerichtet/);
    await expect(new RestGithubTeam({ GITHUB_EINLADUNG_TOKEN: "t" } as never, http).mitarbeiterEinladen("fremd/repo" as never, "mia")).rejects.toThrow(GithubTeamFehler);
    await expect(new RestGithubTeam({ GITHUB_EINLADUNG_TOKEN: "t" } as never, http).mitarbeiterEinladen("PuffyBooy/Prepped", "../x")).rejects.toThrow(GithubTeamFehler);
    expect(aufrufe).toBe(0);
  });
  it("liest offene PRs", async () => {
    const c = new RestGithubTeam({ GITHUB_TOKEN: "t" } as never, antwort(200, [{ number: 7, title: "Texte Start", html_url: "https://github.com/x/y/pull/7", draft: false, created_at: "2026-12-22T10:00:00Z", user: { login: "mia" } }]));
    const prs = await c.offenePrs("PuffyBooy/Prepped");
    expect(prs).toHaveLength(1);
    expect(prs[0]).toMatchObject({ nummer: 7, autor: "mia", entwurf: false });
  });
});

describe("Vorlagen mit Platzhaltern", () => {
  it("füllt {{name}} und {{repo}} und kennt die eingebauten Vorlagen", () => {
    expect(vorlageFuellen("Hallo {{name}}, Repo {{repo}} und {{name}}", "Elias", "PuffyBooy/Prepped")).toBe("Hallo Elias, Repo PuffyBooy/Prepped und Elias");
    expect(EINGEBAUTE_VORLAGEN.map((v) => v.schluessel)).toEqual(["texte", "design"]);
    for (const v of EINGEBAUTE_VORLAGEN) {
      expect(v.beschreibung).toContain("{{name}}");
      expect(vorlageFuellen(v.beschreibung, "Elias", "PuffyBooy/Prepped")).not.toContain("{{");
    }
  });
  it("erlaubt eigene Schlüssel, wenn sie bekannt sind", () => {
    expect(einrichtungPruefen({ repo: "PuffyBooy/Prepped", vorlage: "social" }, ["texte", "design", "social"])).toEqual({ repo: "PuffyBooy/Prepped", vorlage: "social" });
    expect(() => einrichtungPruefen({ repo: "PuffyBooy/Prepped", vorlage: "social" })).toThrow(Eingabefehler);
  });
});

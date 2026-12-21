import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { bearerAus, challengeGueltig, challengeVon, geschuetzteRessourceMetadaten, kiVonClient, mcpAdresse, pkceStimmt, redirectUriErlaubt, redirectUriGueltig, ressourceOk, serverMetadaten } from "./oauth-regeln";
import { ausListe, darfVerbinden, kiStufeFuer, KI_BEREICHE, standardKiStufe, stufeGenuegt } from "./regeln";
import { sichererPfad } from "@/lib/weiter";
import { neuesToken, tokenHash } from "./token";
import { bremseGreift } from "./bremse";

describe("KI-Rechte: Rolle ∩ ki_recht ∩ eigene Einschränkung", () => {
  const basis = { bereich: "aufgaben", rolleSchluessel: "social", rolleStufe: "voll" as const, kiRecht: undefined, aus: [] as string[] };
  it("Standard: voll = Entwurf, lesen = lesen, keins = keins", () => {
    expect(kiStufeFuer(basis)).toBe("entwurf");
    expect(kiStufeFuer({ ...basis, rolleStufe: "lesen" })).toBe("lesen");
    expect(kiStufeFuer({ ...basis, rolleStufe: "keins" })).toBe("keins");
  });
  it("der Owner darf einer Rolle weniger geben, nie mehr als die Rolle selbst hat", () => {
    expect(kiStufeFuer({ ...basis, kiRecht: "lesen" })).toBe("lesen");
    expect(kiStufeFuer({ ...basis, kiRecht: "keins" })).toBe("keins");
    // ki_recht sagt „entwurf“, die Rolle darf aber nur lesen: es bleibt „lesen“
    expect(kiStufeFuer({ ...basis, rolleStufe: "lesen", kiRecht: "entwurf" })).toBe("lesen");
    expect(kiStufeFuer({ ...basis, rolleStufe: "keins", kiRecht: "entwurf" })).toBe("keins");
  });
  it("Bereiche ohne Entwurf (Zahlen) bleiben bei „lesen“, auch wenn ki_recht mehr sagt", () => {
    for (const b of ["zahlen"]) expect(kiStufeFuer({ ...basis, bereich: b, kiRecht: "entwurf" })).toBe("lesen");
  });
  it("Bereiche, die es für die KI nicht gibt (Nutzer, Team, Meldungen, Schulen), sind immer „keins“", () => {
    for (const b of ["nutzer", "server", "meldungen", "schulen", "ki", "heute"]) expect(kiStufeFuer({ ...basis, bereich: b, kiRecht: "entwurf" })).toBe("keins");
    expect(KI_BEREICHE.map((b) => b.bereich).sort()).toEqual(["aufgaben", "chat", "foerderungen", "kalender", "postfach", "social", "team", "wissen", "zahlen"]);
  });
  it("Kalender und Chat erlauben Entwürfe, Zahlen nur Lesen", () => {
    expect(kiStufeFuer({ ...basis, bereich: "kalender", kiRecht: "entwurf" })).toBe("entwurf");
    // ohne ausdrückliche Erlaubnis sieht keine KI Chat oder Zahlen
    for (const b of ["chat", "zahlen", "team"]) expect(kiStufeFuer({ ...basis, bereich: b })).toBe("keins");
    expect(kiStufeFuer({ ...basis, bereich: "chat", kiRecht: "entwurf" })).toBe("entwurf");
    expect(kiStufeFuer({ ...basis, bereich: "zahlen", kiRecht: "entwurf" })).toBe("lesen");
  });
  it("Team (Einladen, Zugänge, Rechte) gibt es für die KI nur für den Owner und nur auf ausdrücklichen Wunsch", () => {
    const owner = { ...basis, bereich: "team", rolleSchluessel: "owner" };
    expect(KI_BEREICHE.find((b) => b.bereich === "team")).toMatchObject({ nurOwner: true, entwurf: true });
    expect(kiStufeFuer(owner)).toBe("keins");
    expect(kiStufeFuer({ ...owner, kiRecht: "entwurf" })).toBe("entwurf");
    // auch mit ki_recht „entwurf“ und voller Rolle: kein Owner, kein Team-Bereich (Admin, Social Media, …)
    for (const r of ["admin", "social", "support", "entwicklung", "extern", "lesen", null]) expect(kiStufeFuer({ ...owner, rolleSchluessel: r, kiRecht: "entwurf" })).toBe("keins");
  });
  it("Fristen erlauben jetzt Entwürfe (anlegen und ändern), Lesen bleibt die Obergrenze der Rolle", () => {
    expect(kiStufeFuer({ ...basis, bereich: "foerderungen" })).toBe("entwurf");
    expect(kiStufeFuer({ ...basis, bereich: "foerderungen", rolleStufe: "lesen" })).toBe("lesen");
  });
  it("eigene Einschränkung: Entwürfe aus = nur lesen, Lesen aus = nichts", () => {
    expect(kiStufeFuer({ ...basis, aus: ["aufgaben:entwurf"] })).toBe("lesen");
    expect(kiStufeFuer({ ...basis, aus: ["aufgaben:lesen"] })).toBe("keins");
    expect(kiStufeFuer({ ...basis, aus: ["social:lesen"] })).toBe("entwurf");
  });
  it("Externe haben ohne Einstellung des Owners nur Social Media", () => {
    expect(standardKiStufe("extern", "voll", "aufgaben")).toBe("keins");
    expect(standardKiStufe("extern", "lesen", "social")).toBe("lesen");
    expect(kiStufeFuer({ ...basis, rolleSchluessel: "extern", rolleStufe: "voll" })).toBe("keins");
  });
  it("stufeGenuegt und ausListe (kaputte Werte werden ignoriert)", () => {
    expect(stufeGenuegt("entwurf", "lesen")).toBe(true);
    expect(stufeGenuegt("lesen", "entwurf")).toBe(false);
    expect(stufeGenuegt("keins", "lesen")).toBe(false);
    expect(ausListe('["aufgaben:lesen","x","kalender:schreiben",5]')).toEqual(["aufgaben:lesen"]);
    expect(ausListe("kein json")).toEqual([]);
    expect(ausListe(null)).toEqual([]);
  });
  it("wer darf verbinden: alle internen, auch Externe, niemand (auch nicht der Owner)", () => {
    expect(darfVerbinden("intern", false, false)).toBe(true);
    expect(darfVerbinden("intern", true, false)).toBe(false);
    expect(darfVerbinden("extern", true, false)).toBe(true);
    expect(darfVerbinden("niemand", false, true)).toBe(false);
  });
});

describe("OAuth 2.1: PKCE, Weiterleitungs-Adressen, Metadaten", () => {
  it("PKCE S256 stimmt mit dem Beispiel aus RFC 7636 überein", () => {
    const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    expect(challengeVon(verifier)).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
    expect(pkceStimmt(verifier, "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM")).toBe(true);
  });
  it("PKCE lehnt falschen, zu kurzen und unzulässigen Verifier ab (kein „plain“)", () => {
    const challenge = challengeVon("a".repeat(50));
    expect(pkceStimmt("b".repeat(50), challenge)).toBe(false);
    expect(pkceStimmt("a".repeat(42), challengeVon("a".repeat(42)))).toBe(false);
    expect(pkceStimmt("a".repeat(129), challengeVon("a".repeat(129)))).toBe(false);
    expect(pkceStimmt(`${"a".repeat(49)}!`, challengeVon(`${"a".repeat(49)}!`))).toBe(false);
    // „plain“ wäre challenge === verifier: das darf nicht durchgehen
    expect(pkceStimmt("a".repeat(50), "a".repeat(50))).toBe(false);
    expect(challengeGueltig(challenge)).toBe(true);
    expect(challengeGueltig("kurz")).toBe(false);
  });
  it("Weiterleitungs-Adressen: https ja, http nur localhost, eigene App-Schemen ja, gefährliche und Fragmente nein", () => {
    for (const ok of ["https://claude.ai/api/mcp/auth_callback", "http://localhost:33418/callback", "http://127.0.0.1:8080/cb", "cursor://anysphere.cursor-retrieval/oauth/callback"]) expect(redirectUriGueltig(ok), ok).toBe(true);
    for (const nein of ["http://example.com/cb", "javascript:alert(1)", "data:text/html,x", "file:///etc/passwd", "https://claude.ai/cb#frag", "https://user:pw@claude.ai/cb", "nicht-uri", "https://x.at/" + "a".repeat(600)]) expect(redirectUriGueltig(nein), nein).toBe(false);
  });
  it("der Client darf nur seine eigenen Adressen benutzen; nur bei localhost darf der Port wechseln", () => {
    expect(redirectUriErlaubt("https://claude.ai/cb", ["https://claude.ai/cb"])).toBe(true);
    expect(redirectUriErlaubt("https://claude.ai/anders", ["https://claude.ai/cb"])).toBe(false);
    expect(redirectUriErlaubt("https://böse.at/cb", ["https://claude.ai/cb"])).toBe(false);
    expect(redirectUriErlaubt("http://localhost:5555/callback", ["http://localhost:3000/callback"])).toBe(true);
    expect(redirectUriErlaubt("http://localhost:5555/anders", ["http://localhost:3000/callback"])).toBe(false);
    expect(redirectUriErlaubt("http://evil.at:3000/callback", ["http://localhost:3000/callback"])).toBe(false);
  });
  it("die Ressource (RFC 8707) muss dieser MCP-Server sein", () => {
    expect(ressourceOk(undefined, "https://team.prepped.at")).toBe(true);
    expect(ressourceOk("https://team.prepped.at/mcp", "https://team.prepped.at")).toBe(true);
    expect(ressourceOk("https://team.prepped.at/mcp/", "https://team.prepped.at/")).toBe(true);
    expect(ressourceOk("https://anders.at/mcp", "https://team.prepped.at")).toBe(false);
  });
  it("Metadaten nennen S256, öffentliche Clients, Registrierung und Widerruf", () => {
    const m = serverMetadaten("https://team.prepped.at/");
    expect(m.issuer).toBe("https://team.prepped.at");
    expect(m.code_challenge_methods_supported).toEqual(["S256"]);
    expect(m.token_endpoint_auth_methods_supported).toEqual(["none"]);
    expect(m.registration_endpoint).toBe("https://team.prepped.at/oauth/registrieren");
    expect(m.revocation_endpoint).toBe("https://team.prepped.at/oauth/widerrufen");
    expect(m.grant_types_supported).toEqual(["authorization_code", "refresh_token"]);
    const r = geschuetzteRessourceMetadaten("https://team.prepped.at");
    expect(r.resource).toBe(mcpAdresse("https://team.prepped.at"));
    expect(r.authorization_servers).toEqual(["https://team.prepped.at"]);
  });
  it("Bearer-Kopf und KI-Erkennung", () => {
    expect(bearerAus("Bearer hqa_abc-DEF_123")).toBe("hqa_abc-DEF_123");
    expect(bearerAus("bearer x")).toBe("x");
    expect(bearerAus("Basic abc")).toBeNull();
    expect(bearerAus(null)).toBeNull();
    expect(kiVonClient("Claude Code (hq)", ["http://localhost:1/cb"])).toBe("claude");
    expect(kiVonClient("ChatGPT", ["https://chatgpt.com/connector_platform_oauth_redirect"])).toBe("chatgpt");
    expect(kiVonClient("Cursor", ["cursor://x"])).toBe("andere");
  });
  it("Tokens sind lang, erkennbar und werden nur als SHA-256 gespeichert", () => {
    const t = neuesToken("zugriff");
    expect(t.token.startsWith("hqa_")).toBe(true);
    expect(t.token.length).toBeGreaterThan(40);
    expect(t.hash).toBe(createHash("sha256").update(t.token).digest("hex"));
    expect(t.hash).not.toContain(t.token);
    expect(tokenHash(t.token)).toBe(t.hash);
    expect(neuesToken("refresh").token.startsWith("hqr_")).toBe(true);
    expect(neuesToken("zugriff").token).not.toBe(t.token);
  });
  it("„weiter“ nach der Anmeldung nur zu Pfaden im HQ (kein Open Redirect)", () => {
    expect(sichererPfad("/oauth/autorisieren?client_id=x")).toBe("/oauth/autorisieren?client_id=x");
    for (const nein of ["https://boese.at", "//boese.at", "/\\boese.at", "boese", "/a\nb", "", undefined, null]) expect(sichererPfad(nein as string | undefined), String(nein)).toBeNull();
    expect(sichererPfad(["/ki", "/x"])).toBe("/ki");
  });
  it("die Bremse greift nach dem Limit und verfällt nach einer Minute", () => {
    const t0 = 1_000_000;
    for (let i = 0; i < 3; i++) expect(bremseGreift("x", 3, t0)).toBe(false);
    expect(bremseGreift("x", 3, t0)).toBe(true);
    expect(bremseGreift("x", 3, t0 + 61_000)).toBe(false);
  });
});

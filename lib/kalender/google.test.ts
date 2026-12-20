import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db, schliesseDb } from "@/lib/db";
import { googleLoeschung, googleVerbindung, protokoll, termin } from "@/lib/db/schema";
import {
  autorisierungsUrl, codeTauschen, googleEingerichtet, googleFehlt, googleHttpSetzen, googleZuTermin, GoogleFehler, stammtAusHq, terminZuGoogle,
  tokenErneuern, type GoogleEreignis, type GoogleHttp,
} from "@/lib/integrationen/google-kalender";
import { terminEingabe, type TerminEingabe } from "@/lib/kalender-schemas";
import { tagVon, wienerZeit } from "@/lib/kalender-regeln";
import { datenLesen } from "@/lib/kalender/lesen";
import { alleAbgleichen, personAbgleichen, tokenLesen, verbindungSpeichern, verbindungTrennen } from "@/lib/kalender/google-sync";
import { terminAendern, terminAnlegen, terminLoeschen } from "@/lib/kalender/schreiben";
import { entschluessele } from "@/lib/verschluesselung";
import { datenbankDa, datenbankZuruecksetzen, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

/**
 * Ein nachgebauter Google-Server (Kalender-API und Token-Adresse) hinter der austauschbaren HTTP-Funktion. Es geht NIE ein
 * echter Aufruf nach draußen. Bewusst nur das, was das HQ benutzt; das echte Google ist damit NICHT geprüft.
 */
function googleMock() {
  const ereignisse = new Map<string, GoogleEreignis & { _v: number }>();
  const aufrufe: { methode: string; url: string; auth: string | null; body: unknown }[] = [];
  const s = { version: 0, zaehler: 0, tokenZaehler: 0, widerrufen: 0, refreshFehler: false, syncTokenAbgelaufen: false, ohneRefreshToken: false };

  const antwort = (status: number, json?: unknown) => new Response(json === undefined ? null : JSON.stringify(json), { status });
  const http: GoogleHttp = async (url, init) => {
    const u = new URL(url);
    const methode = (init?.method ?? "GET").toUpperCase();
    const auth = new Headers(init?.headers).get("authorization");
    const roh = typeof init?.body === "string" ? init.body : undefined;
    const body = roh && roh.startsWith("{") ? JSON.parse(roh) : roh ? Object.fromEntries(new URLSearchParams(roh)) : undefined;
    aufrufe.push({ methode, url, auth, body });

    if (u.origin === "https://oauth2.googleapis.com" && u.pathname === "/token") {
      const b = body as Record<string, string>;
      if (b.grant_type === "refresh_token") {
        if (s.refreshFehler) return antwort(400, { error: "invalid_grant" });
        return antwort(200, { access_token: `zugriff-${++s.tokenZaehler}`, expires_in: 3600 });
      }
      return antwort(200, { access_token: "zugriff-0", expires_in: 3600, ...(s.ohneRefreshToken ? {} : { refresh_token: "refresh-geheim" }) });
    }
    if (u.origin === "https://oauth2.googleapis.com" && u.pathname === "/revoke") { s.widerrufen++; return antwort(200, {}); }
    if (!auth?.startsWith("Bearer zugriff-")) return antwort(401, { error: { message: "Invalid Credentials" } });

    if (u.pathname === "/calendar/v3/calendars/primary") return antwort(200, { id: "alex@example.test" });
    const m = /^\/calendar\/v3\/calendars\/primary\/events(?:\/(.+))?$/.exec(u.pathname);
    if (!m) return antwort(404, { error: { message: "nicht gefunden" } });
    const id = m[1] ? decodeURIComponent(m[1]) : null;

    if (methode === "GET" && !id) {
      const token = u.searchParams.get("syncToken");
      if (token && s.syncTokenAbgelaufen) { s.syncTokenAbgelaufen = false; return antwort(410, { error: { message: "Sync token is no longer valid" } }); }
      const seit = token ? Number(token.replace("v", "")) : -1;
      const items = [...ereignisse.entries()].filter(([, e]) => e._v > seit && (token || e.status !== "cancelled")).map(([k, e]) => ({ ...e, id: k, _v: undefined }));
      return antwort(200, { items, nextSyncToken: `v${s.version}` });
    }
    if (methode === "POST" && !id) { const neu = `g${++s.zaehler}`; ereignisse.set(neu, { ...(body as GoogleEreignis), id: neu, etag: `"e${++s.version}"`, _v: s.version }); return antwort(200, { id: neu, etag: ereignisse.get(neu)?.etag }); }
    if (methode === "PUT" && id) {
      if (!ereignisse.has(id) || ereignisse.get(id)?.status === "cancelled") return antwort(404, { error: { message: "Not Found" } });
      ereignisse.set(id, { ...(body as GoogleEreignis), id, etag: `"e${++s.version}"`, _v: s.version });
      return antwort(200, { id, etag: ereignisse.get(id)?.etag });
    }
    if (methode === "DELETE" && id) {
      if (!ereignisse.has(id)) return antwort(410, { error: { message: "Resource has been deleted" } });
      ereignisse.set(id, { id, status: "cancelled", _v: ++s.version });
      return antwort(204);
    }
    return antwort(400);
  };

  /** Eine Änderung „in Google selbst“ (Person tippt im Google-Kalender) */
  const inGoogle = (id: string, e: Partial<GoogleEreignis>) => ereignisse.set(id, { ...e, id, etag: `"e${++s.version}"`, _v: s.version });
  const absagen = (id: string) => ereignisse.set(id, { id, status: "cancelled", _v: ++s.version });
  return { http, ereignisse, aufrufe, s, inGoogle, absagen, aufrufeVon: (methode: string) => aufrufe.filter((a) => a.methode === methode && a.url.includes("/events")) };
}

const JETZT = new Date("2026-12-16T11:00:00Z");
const eingabe = (e: Partial<TerminEingabe> = {}): TerminEingabe => terminEingabe.parse({ titel: "Team-Call", datum: "2026-12-16", start: "18:00", ende: "19:00", ebene: "team", ...e });
const altEnv = { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET, schluessel: process.env.HQ_VERSCHLUESSELUNG_SCHLUESSEL, url: process.env.HQ_URL };

beforeAll(() => {
  process.env.GOOGLE_CLIENT_ID = "test-client-id";
  process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
  process.env.HQ_VERSCHLUESSELUNG_SCHLUESSEL = randomBytes(32).toString("base64");
  process.env.HQ_URL = "https://team.example.test";
});
afterAll(() => {
  const setze = (k: string, v: string | undefined) => { if (v === undefined) delete process.env[k]; else process.env[k] = v; };
  setze("GOOGLE_CLIENT_ID", altEnv.id); setze("GOOGLE_CLIENT_SECRET", altEnv.secret); setze("HQ_VERSCHLUESSELUNG_SCHLUESSEL", altEnv.schluessel); setze("HQ_URL", altEnv.url);
});
afterEach(() => googleHttpSetzen());

describe("Google Kalender: Einrichtung und Umwandlung (ohne Datenbank)", () => {
  it("ist nur aktiv, wenn Client-Id, Secret und Verschlüsselungsschlüssel da sind", () => {
    const key = randomBytes(32).toString("base64");
    expect(googleEingerichtet({ GOOGLE_CLIENT_ID: "a", GOOGLE_CLIENT_SECRET: "b", HQ_VERSCHLUESSELUNG_SCHLUESSEL: key } as unknown as NodeJS.ProcessEnv)).toBe(true);
    expect(googleEingerichtet({ GOOGLE_CLIENT_ID: "a", HQ_VERSCHLUESSELUNG_SCHLUESSEL: key } as unknown as NodeJS.ProcessEnv)).toBe(false);
    expect(googleEingerichtet({ GOOGLE_CLIENT_ID: "a", GOOGLE_CLIENT_SECRET: "b" } as unknown as NodeJS.ProcessEnv)).toBe(false);
    expect(googleEingerichtet({} as unknown as NodeJS.ProcessEnv)).toBe(false);
    expect(googleFehlt({} as unknown as NodeJS.ProcessEnv)).toMatch(/GOOGLE_CLIENT_ID/);
    expect(googleFehlt({ GOOGLE_CLIENT_ID: "a", GOOGLE_CLIENT_SECRET: "b" } as unknown as NodeJS.ProcessEnv)).toMatch(/VERSCHLUESSELUNG/);
    expect(googleFehlt({ GOOGLE_CLIENT_ID: "a", GOOGLE_CLIENT_SECRET: "b", HQ_VERSCHLUESSELUNG_SCHLUESSEL: key } as unknown as NodeJS.ProcessEnv)).toBeNull();
  });

  it("baut die Adresse zum Erlauben mit Scope calendar, Rückruf-Adresse, offline-Zugang und state", () => {
    const u = new URL(autorisierungsUrl("zufall123"));
    expect(u.origin + u.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(Object.fromEntries(u.searchParams)).toMatchObject({
      client_id: "test-client-id", redirect_uri: "https://team.example.test/api/google/callback", response_type: "code",
      scope: "https://www.googleapis.com/auth/calendar", access_type: "offline", prompt: "consent", state: "zufall123",
    });
  });

  it("wandelt HQ-Termine in Google-Ereignisse (ohne Gäste, mit Markierung, ganztägig mit Enddatum danach)", () => {
    const zeit = terminZuGoogle({ id: "t1", titel: "Call", start: wienerZeit("2026-12-16", "18:00"), ende: wienerZeit("2026-12-16", "19:00"), ganztag: false, wiederholung: "woche", erinnerungMin: 10, notiz: "Agenda" });
    expect(zeit).toMatchObject({
      summary: "Call", description: "Agenda", start: { dateTime: "2026-12-16T17:00:00.000Z", timeZone: "Europe/Vienna" }, end: { dateTime: "2026-12-16T18:00:00.000Z" },
      recurrence: ["RRULE:FREQ=WEEKLY"], reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 10 }] }, extendedProperties: { private: { hqTermin: "t1" } },
    });
    expect(JSON.stringify(zeit)).not.toContain("attendees");
    const ganz = terminZuGoogle({ id: "t2", titel: "Urlaub", start: wienerZeit("2026-12-23", "00:00"), ende: wienerZeit("2027-01-07", "00:00"), ganztag: true, wiederholung: "keine", erinnerungMin: 0, notiz: "" });
    expect(ganz.start).toEqual({ date: "2026-12-23" });
    expect(ganz.end).toEqual({ date: "2027-01-07" });
    expect(ganz.recurrence).toBeUndefined();
    expect(stammtAusHq(zeit)).toBe("t1");
  });

  it("wandelt Google-Ereignisse in Termine, überspringt abgesagte und Arbeitsorte", () => {
    const t = googleZuTermin({ id: "a", etag: "\"1\"", summary: "Elternabend", location: "Schule", start: { dateTime: "2026-12-15T19:00:00+01:00" }, end: { dateTime: "2026-12-15T20:00:00+01:00" } });
    expect(t).toMatchObject({ titel: "Elternabend", ganztag: false, notiz: "Ort: Schule" });
    expect(t?.start.toISOString()).toBe("2026-12-15T18:00:00.000Z");
    const ganz = googleZuTermin({ id: "b", summary: "", start: { date: "2026-12-24" }, end: { date: "2026-12-25" } });
    expect(ganz).toMatchObject({ titel: "(ohne Titel)", ganztag: true });
    expect(tagVon(ganz?.start ?? new Date(0))).toBe("2026-12-24");
    expect(googleZuTermin({ id: "c", status: "cancelled" })).toBeNull();
    expect(googleZuTermin({ id: "d", eventType: "workingLocation", start: { date: "2026-12-24" }, end: { date: "2026-12-25" } })).toBeNull();
    expect(googleZuTermin({ id: "e", summary: "ohne Zeit" })).toBeNull();
  });
});

describe("Google Kalender: OAuth-Tokenaustausch (Mock)", () => {
  it("tauscht den Code gegen Token und verlangt einen Refresh-Token", async () => {
    const g = googleMock();
    googleHttpSetzen(g.http);
    const t = await codeTauschen("code-123", 1_000_000);
    expect(t).toEqual({ refresh: "refresh-geheim", zugriff: "zugriff-0", laeuftAb: 1_000_000 + 3_600_000 });
    expect(g.aufrufe[0]?.body).toMatchObject({ code: "code-123", grant_type: "authorization_code", client_id: "test-client-id", client_secret: "test-client-secret", redirect_uri: "https://team.example.test/api/google/callback" });
    g.s.ohneRefreshToken = true;
    await expect(codeTauschen("code-123")).rejects.toThrow(/dauerhaften Zugang/);
  });

  it("meldet einen widerrufenen Zugang als „neu verbinden“", async () => {
    const g = googleMock();
    googleHttpSetzen(g.http);
    g.s.refreshFehler = true;
    const fehler = await tokenErneuern({ refresh: "x", zugriff: "y", laeuftAb: 0 }).catch((e) => e);
    expect(fehler).toBeInstanceOf(GoogleFehler);
    expect(fehler.neuVerbinden).toBe(true);
  });
});

describe.skipIf(!datenbankDa)("Google Kalender: Abgleich (mit Datenbank und Mock)", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;
  let g: ReturnType<typeof googleMock>;
  afterAll(schliesseDb);
  beforeEach(async () => {
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
    g = googleMock();
    googleHttpSetzen(g.http);
    await verbindungSpeichern(team.alex, { refresh: "refresh-geheim", zugriff: "zugriff-start", laeuftAb: JETZT.getTime() + 3_600_000 }, "alex@example.test");
  });

  const termine = () => db().select().from(termin);

  it("speichert Token verschlüsselt: weder Refresh- noch Zugriffs-Token stehen im Klartext in der Datenbank", async () => {
    const [v] = await db().select().from(googleVerbindung);
    expect(v?.tokenEnc.startsWith("v1:")).toBe(true);
    expect(v?.tokenEnc).not.toContain("refresh-geheim");
    expect(v?.tokenEnc).not.toContain("zugriff-start");
    expect(JSON.parse(entschluessele(v?.tokenEnc ?? ""))).toMatchObject({ refresh: "refresh-geheim" });
    expect(tokenLesen(v?.tokenEnc ?? "").zugriff).toBe("zugriff-start");
    expect(JSON.stringify(v)).not.toContain("refresh-geheim");
  });

  it("HQ → Google: ein im HQ angelegter Termin steht danach in Google, genau einmal und ohne Einladungs-Mails", async () => {
    const alex = await zugriffVon(team.alex);
    const { id } = await terminAnlegen(alex, eingabe({ titel: "Team-Call", teilnehmer: [team.mia], notiz: "Agenda" }));
    expect(await personAbgleichen(team.alex, JETZT)).toMatchObject({ geschrieben: 1, geloescht: 0 });
    const [t] = await termine();
    expect(t?.googleId).toBeTruthy();
    const g1 = g.ereignisse.get(t?.googleId ?? "");
    expect(g1).toMatchObject({ summary: "Team-Call", description: "Agenda", extendedProperties: { private: { hqTermin: id } } });
    expect(JSON.stringify(g1)).not.toContain("attendees");
    const post = g.aufrufe.find((a) => a.methode === "POST" && a.url.includes("/events"));
    expect(post?.url).toContain("sendUpdates=none");
    expect(post?.auth).toBe("Bearer zugriff-start");
    // zweiter Lauf: nichts mehr zu tun, und der eigene Termin kommt nicht als Google-Duplikat zurück
    expect(await personAbgleichen(team.alex, JETZT)).toMatchObject({ geschrieben: 0, gelesen: 0 });
    expect(await termine()).toHaveLength(1);
    expect(g.aufrufeVon("POST")).toHaveLength(1);
  });

  it("HQ → Google: Änderungen im HQ werden nach Google geschrieben, Änderungen in Google an HQ-Terminen nicht übernommen", async () => {
    const alex = await zugriffVon(team.alex);
    const { id } = await terminAnlegen(alex, eingabe());
    await personAbgleichen(team.alex, JETZT);
    const googleId = (await termine())[0]?.googleId ?? "";
    // jemand ändert den Titel in Google: das HQ bestimmt, also bleibt es im HQ beim alten Titel
    g.inGoogle(googleId, { ...g.ereignisse.get(googleId), summary: "In Google umbenannt" });
    await personAbgleichen(team.alex, JETZT);
    expect((await termine())[0]?.titel).toBe("Team-Call");
    // Änderung im HQ überschreibt Google
    await new Promise((r) => setTimeout(r, 15));
    await terminAendern(alex, id, eingabe({ titel: "Team-Call (neu)", start: "19:00", ende: "20:00" }));
    expect(await personAbgleichen(team.alex, JETZT)).toMatchObject({ geschrieben: 1 });
    expect(g.ereignisse.get(googleId)?.summary).toBe("Team-Call (neu)");
    expect(g.aufrufeVon("PUT")).toHaveLength(1);
    expect(await termine()).toHaveLength(1);
  });

  it("HQ → Google: wurde der Termin in Google gelöscht, legt ihn die nächste Änderung im HQ dort neu an", async () => {
    const alex = await zugriffVon(team.alex);
    const { id } = await terminAnlegen(alex, eingabe());
    await personAbgleichen(team.alex, JETZT);
    const alt = (await termine())[0]?.googleId ?? "";
    g.absagen(alt);
    await personAbgleichen(team.alex, JETZT);
    expect(await termine()).toHaveLength(1); // das HQ folgt dem Löschen in Google nicht
    await new Promise((r) => setTimeout(r, 15));
    await terminAendern(alex, id, eingabe({ titel: "Noch da" }));
    await personAbgleichen(team.alex, JETZT);
    const neu = (await termine())[0]?.googleId;
    expect(neu).toBeTruthy();
    expect(neu).not.toBe(alt);
    expect(g.ereignisse.get(neu ?? "")?.summary).toBe("Noch da");
  });

  it("HQ → Google: Löschen im HQ löscht auch in Google", async () => {
    const alex = await zugriffVon(team.alex);
    const { id } = await terminAnlegen(alex, eingabe());
    await personAbgleichen(team.alex, JETZT);
    const googleId = (await termine())[0]?.googleId ?? "";
    await terminLoeschen(alex, id);
    expect(await db().select().from(googleLoeschung)).toHaveLength(1);
    expect(await personAbgleichen(team.alex, JETZT)).toMatchObject({ geloescht: 1 });
    expect(g.ereignisse.get(googleId)?.status).toBe("cancelled");
    expect(await db().select().from(googleLoeschung)).toHaveLength(0);
    expect(await termine()).toHaveLength(0);
  });

  it("Google → HQ: liest Termine (zeitlich und ganztägig) als Spiegel, Änderungen und Absagen folgen", async () => {
    g.inGoogle("ev1", { summary: "Elternabend (privat)", description: "Raum 3b", start: { dateTime: "2026-12-15T19:00:00+01:00" }, end: { dateTime: "2026-12-15T20:00:00+01:00" } });
    g.inGoogle("ev2", { summary: "Schulfrei", start: { date: "2026-12-24" }, end: { date: "2026-12-25" } });
    expect(await personAbgleichen(team.alex, JETZT)).toMatchObject({ gelesen: 2 });
    let liste = await termine();
    expect(liste.map((t) => [t.quelle, t.ebene, t.titel, t.ganztag, t.erstellerId === team.alex]).sort()).toEqual([
      ["google", "google", "Elternabend (privat)", false, true], ["google", "google", "Schulfrei", true, true],
    ]);
    // spätere Änderung in Google (nur der Unterschied kommt per Sync-Token)
    g.inGoogle("ev1", { summary: "Elternabend (verschoben)", start: { dateTime: "2026-12-15T19:30:00+01:00" }, end: { dateTime: "2026-12-15T20:30:00+01:00" } });
    expect(await personAbgleichen(team.alex, JETZT)).toMatchObject({ gelesen: 1 });
    liste = await termine();
    expect(liste.find((t) => t.googleId === "ev1")?.titel).toBe("Elternabend (verschoben)");
    expect(liste).toHaveLength(2);
    // Absage in Google
    g.absagen("ev2");
    expect(await personAbgleichen(team.alex, JETZT)).toMatchObject({ entfernt: 1 });
    expect((await termine()).map((t) => t.googleId)).toEqual(["ev1"]);
    const [v] = await db().select().from(googleVerbindung);
    expect(v?.fehler).toBeNull();
    expect(v?.letzterSync?.getTime()).toBe(JETZT.getTime());
  });

  it("Google → HQ: andere sehen die gespiegelten Termine nur als „Beschäftigt“, Google-Termine lassen sich im HQ nicht ändern", async () => {
    g.inGoogle("ev1", { summary: "Elternabend (privat)", description: "Raum 3b", start: { dateTime: "2026-12-15T19:00:00+01:00" }, end: { dateTime: "2026-12-15T20:00:00+01:00" } });
    await personAbgleichen(team.alex, JETZT);
    const mia = (await datenLesen(await zugriffVon(team.mia), "2026-12-14", "2026-12-20", JETZT)).eintraege;
    expect(mia).toHaveLength(1);
    expect(JSON.stringify(mia)).not.toMatch(/Elternabend|Raum/);
    expect(mia[0]).toMatchObject({ titel: "Beschäftigt", beschaeftigt: true });
    const alex = (await datenLesen(await zugriffVon(team.alex), "2026-12-14", "2026-12-20", JETZT)).eintraege;
    expect(alex[0]).toMatchObject({ titel: "Elternabend (privat)", darfAendern: false });
    await expect(terminAendern(await zugriffVon(team.alex), (await termine())[0]?.id ?? "", eingabe())).rejects.toThrow(/nur dort änderbar/);
  });

  it("Sync-Token abgelaufen (410): liest alles neu und entfernt, was es in Google nicht mehr gibt", async () => {
    g.inGoogle("ev1", { summary: "Bleibt", start: { dateTime: "2026-12-16T10:00:00+01:00" }, end: { dateTime: "2026-12-16T11:00:00+01:00" } });
    g.inGoogle("ev2", { summary: "Wird gelöscht", start: { dateTime: "2026-12-17T10:00:00+01:00" }, end: { dateTime: "2026-12-17T11:00:00+01:00" } });
    await personAbgleichen(team.alex, JETZT);
    expect(await termine()).toHaveLength(2);
    // ev2 verschwindet spurlos (ohne „cancelled“-Meldung), und der Token ist abgelaufen
    g.ereignisse.delete("ev2");
    g.s.syncTokenAbgelaufen = true;
    await personAbgleichen(team.alex, JETZT);
    expect((await termine()).map((t) => t.titel)).toEqual(["Bleibt"]);
  });

  it("erneuert einen abgelaufenen Zugriffs-Token und speichert den neuen wieder verschlüsselt", async () => {
    await verbindungSpeichern(team.alex, { refresh: "refresh-geheim", zugriff: "alt", laeuftAb: JETZT.getTime() - 1000 }, "alex@example.test");
    g.inGoogle("ev1", { summary: "X", start: { dateTime: "2026-12-16T10:00:00+01:00" }, end: { dateTime: "2026-12-16T11:00:00+01:00" } });
    await personAbgleichen(team.alex, JETZT);
    expect(g.aufrufe.filter((a) => a.url.endsWith("/token"))).toHaveLength(1);
    expect(g.aufrufe.find((a) => a.url.includes("/events"))?.auth).toBe("Bearer zugriff-1");
    const [v] = await db().select().from(googleVerbindung);
    expect(v?.tokenEnc).not.toContain("zugriff-1");
    expect(tokenLesen(v?.tokenEnc ?? "").zugriff).toBe("zugriff-1");
  });

  it("widerrufener Zugang: Fehler steht in der Verbindung („neu verbinden“), der Abgleich wirft, der Job läuft weiter", async () => {
    await verbindungSpeichern(team.alex, { refresh: "refresh-geheim", zugriff: "alt", laeuftAb: JETZT.getTime() - 1000 }, "alex@example.test");
    await verbindungSpeichern(team.mia, { refresh: "refresh-mia", zugriff: "zugriff-mia", laeuftAb: JETZT.getTime() + 3_600_000 }, "mia@example.test");
    g.s.refreshFehler = true;
    await expect(personAbgleichen(team.alex, JETZT)).rejects.toThrow();
    const summe = await alleAbgleichen(JETZT);
    expect(summe).toMatchObject({ personen: 1, fehler: 1 });
    const v = (await db().select().from(googleVerbindung)).find((x) => x.kontoId === team.alex);
    expect(v?.fehler).toMatch(/neu verbinden/);
    const m = (await db().select().from(googleVerbindung)).find((x) => x.kontoId === team.mia);
    expect(m?.fehler).toBeNull();
    expect(m?.letzterSync).not.toBeNull();
  });

  it("schreibt nur beim Schreiben ins Protokoll, nicht beim Lesen", async () => {
    g.inGoogle("ev1", { summary: "Nur lesen", start: { dateTime: "2026-12-16T10:00:00+01:00" }, end: { dateTime: "2026-12-16T11:00:00+01:00" } });
    await alleAbgleichen(JETZT);
    expect(await db().select().from(protokoll).where(eq(protokoll.art, "kalender"))).toHaveLength(0);
    await terminAnlegen(await zugriffVon(team.alex), eingabe());
    await db().delete(protokoll);
    await alleAbgleichen(JETZT);
    const p = await db().select().from(protokoll);
    expect(p.map((x) => [x.was, x.werName, x.ziel])).toEqual([["Google-Abgleich: Termine nach Google geschrieben", "System", "1 angelegt/geändert, 0 gelöscht"]]);
  });

  it("Trennen: Zugang bei Google widerrufen, Token und gespiegelte Termine weg, eigene HQ-Termine bleiben", async () => {
    await terminAnlegen(await zugriffVon(team.alex), eingabe({ titel: "Eigener Termin" }));
    g.inGoogle("ev1", { summary: "Gespiegelt", start: { dateTime: "2026-12-16T10:00:00+01:00" }, end: { dateTime: "2026-12-16T11:00:00+01:00" } });
    await personAbgleichen(team.alex, JETZT);
    expect(await termine()).toHaveLength(2);
    expect(await verbindungTrennen(team.alex)).toBe(true);
    expect(g.s.widerrufen).toBe(1);
    expect(await db().select().from(googleVerbindung)).toHaveLength(0);
    expect((await termine()).map((t) => t.titel)).toEqual(["Eigener Termin"]);
    expect(await verbindungTrennen(team.alex)).toBe(false);
    expect(await personAbgleichen(team.alex, JETZT)).toEqual({ geschrieben: 0, geloescht: 0, gelesen: 0, entfernt: 0 });
  });

  it("jede Person hat nur ihre eigene Verbindung: Alex' Abgleich fasst Mias Termine nie an", async () => {
    await terminAnlegen(await zugriffVon(team.mia), eingabe({ titel: "Mias Termin" }));
    expect(await personAbgleichen(team.alex, JETZT)).toMatchObject({ geschrieben: 0 });
    expect(g.aufrufeVon("POST")).toHaveLength(0);
  });
});

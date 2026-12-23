import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { absenderAnlegen, brevoHttpSetzen } from "@/lib/integrationen/brevo";
import {
  aliasEntfernen, aliasHinzufuegen, domainSicherstellen, erreichbareKonten, mailUeberStalwartSenden, neueMailsHolen, passwortSetzen, postfachAnlegen, relayEinrichten,
  stalwartHttpSetzen, StalwartFehler,
} from "@/lib/integrationen/stalwart";
import { neuerStalwartMock } from "@/test/stalwart-mock";

const ENV = { STALWART_URL: "http://127.0.0.1:8080", STALWART_ADMIN_TOKEN: "API_geheimer-token" };
let alt: NodeJS.ProcessEnv;
beforeEach(() => { alt = { ...process.env }; Object.assign(process.env, ENV); });
afterEach(() => { stalwartHttpSetzen(); brevoHttpSetzen(); process.env = alt; });

describe("Stalwart (gegen nachgebauten Server, NICHT gegen echten)", () => {
  it("legt ein Postfach an und schickt den Admin-Schlüssel nur als Bearer-Header an /jmap/", async () => {
    const m = neuerStalwartMock();
    stalwartHttpSetzen(m.handler);
    const id = await postfachAnlegen({ lokal: "mia", anzeigename: "Mia Berger" });
    expect(id).toBe("acc1");
    const a = m.aufrufe.at(-1)!;
    expect(a.url).toBe("http://127.0.0.1:8080/jmap/");
    expect(a.authorization).toBe("Bearer API_geheimer-token");
    const [name, args] = a.aufrufe[0]!;
    expect(name).toBe("x:Account/set");
    const neu = (args.create as Record<string, Record<string, unknown>>).neu!;
    expect(neu).toMatchObject({ "@type": "User", name: "mia", domainId: "d1" });
    // Passwort setzt die Person später selbst: beim Anlegen gibt es keine Zugangsdaten
    expect(neu.credentials).toEqual({});
  });

  it("meldet Fehler je Eintrag verständlich (z. B. Adresse gibt es schon)", async () => {
    const m = neuerStalwartMock();
    stalwartHttpSetzen(m.handler);
    await postfachAnlegen({ lokal: "mia", anzeigename: "Mia" });
    await expect(postfachAnlegen({ lokal: "mia", anzeigename: "Mia" })).rejects.toThrow(/abgelehnt \(alreadyExists\)/);
  });

  it("fügt Aliase hinzu, ohne vorhandene zu verlieren, und doppelt hinzufügen ist unschädlich", async () => {
    const m = neuerStalwartMock();
    stalwartHttpSetzen(m.handler);
    const id = await postfachAnlegen({ lokal: "alex", anzeigename: "Alex" });
    await aliasHinzufuegen(id, "presse");
    await aliasHinzufuegen(id, "hallo");
    await aliasHinzufuegen(id, "presse");
    expect(m.konten[0]!.aliases).toEqual({ "0": { name: "presse", domainId: "d1", enable: true }, "1": { name: "hallo", domainId: "d1", enable: true } });
  });

  it("setzt das Passwort nur durchgereicht und legt die Domain an, wenn sie fehlt", async () => {
    const m = neuerStalwartMock();
    stalwartHttpSetzen(m.handler);
    const id = await postfachAnlegen({ lokal: "lena", anzeigename: "Lena" });
    await passwortSetzen(id, "ein-langes-passwort-123");
    expect(m.konten[0]!.credentials).toEqual({ "0": { "@type": "Password", secret: "ein-langes-passwort-123" } });
    expect(await domainSicherstellen()).toBe("d1");
  });

  it("ersetzt ein vorhandenes Passwort an seiner Position und lässt andere Zugangsdaten stehen; sendet nie ein Array", async () => {
    const m = neuerStalwartMock();
    stalwartHttpSetzen(m.handler);
    const id = await postfachAnlegen({ lokal: "mia", anzeigename: "Mia" });
    m.konten[0]!.credentials = { "0": { "@type": "AppPassword", secret: "x" }, "1": { "@type": "Password", secret: "alt" } };
    await passwortSetzen(id, "ein-neues-passwort-456");
    expect(m.konten[0]!.credentials).toEqual({ "0": { "@type": "AppPassword", secret: "x" }, "1": { "@type": "Password", secret: "ein-neues-passwort-456" } });
  });

  it("entfernt einen Alias einzeln per Pfad", async () => {
    const m = neuerStalwartMock();
    stalwartHttpSetzen(m.handler);
    const id = await postfachAnlegen({ lokal: "jonas", anzeigename: "Jonas" });
    await aliasHinzufuegen(id, "a");
    await aliasHinzufuegen(id, "b");
    await aliasEntfernen(id, "a");
    expect(m.konten[0]!.aliases).toEqual({ "1": { name: "b", domainId: "d1", enable: true } });
  });

  it("richtet das Brevo-Relay ein (Basic-Anmeldung, STARTTLS-Port 587, Route mit Namen)", async () => {
    const m = neuerStalwartMock();
    stalwartHttpSetzen(m.handler);
    await relayEinrichten({ host: "smtp-relay.brevo.com", port: 587, benutzer: "u", passwort: "p" });
    const anlegen = m.aufrufe.flatMap((a) => a.aufrufe).find(([n]) => n === "x:MtaRoute/set")!;
    expect(JSON.stringify(anlegen[1])).toContain('"host":"smtp-relay.brevo.com"');
    expect(JSON.stringify(anlegen[1])).toContain('"implicitTls":false');
    expect((anlegen[1].create as Record<string, Record<string, unknown>>).neu!.name).toBe("brevo");
    const strategie = m.aufrufe.at(-1)!.aufrufe[0]!;
    expect(strategie[0]).toBe("x:MtaOutboundStrategy/set");
    // die Strategie nennt die Route beim Namen, nicht bei der Id
    expect(JSON.stringify(strategie[1])).toContain("'brevo'");
    expect(JSON.stringify(strategie[1])).not.toContain("route1");
  });

  it("legt die Relay-Route nicht doppelt an, wenn es sie schon gibt (z. B. von Hand), und setzt trotzdem die Strategie", async () => {
    const m = neuerStalwartMock({ routen: [{ name: "brevo" }] });
    stalwartHttpSetzen(m.handler);
    await relayEinrichten({ host: "smtp-relay.brevo.com", port: 587, benutzer: "u", passwort: "p" });
    const namen = m.aufrufe.flatMap((a) => a.aufrufe).map(([n]) => n);
    expect(namen).not.toContain("x:MtaRoute/set");
    expect(namen).toContain("x:MtaOutboundStrategy/set");
  });

  it("liest den Eingang: Text, Absender, Message-IDs und Antwort-Bezug", async () => {
    const m = neuerStalwartMock({
      eingang: [{
        id: "e1", messageId: ["<Neu@Example.AT>"], inReplyTo: ["<alt@prepped.at>"], references: ["<alt@prepped.at>"], subject: "Re: Frage",
        from: [{ name: "Thomas R.", email: "Thomas.R@Example.at" }], to: [{ email: "support@prepped.at" }], receivedAt: "2026-12-18T09:31:00Z",
        textBody: [{ partId: "1" }], htmlBody: [], bodyValues: { "1": { value: "Wie lege ich eine Klasse an?" } },
      }],
    });
    stalwartHttpSetzen(m.handler);
    const r = await neueMailsHolen("acc1", null);
    expect(r.stand).toBe("s2");
    expect(r.mails).toEqual([expect.objectContaining({ messageId: "neu@example.at", inReplyTo: ["alt@prepped.at"], vonAdresse: "thomas.r@example.at", vonName: "Thomas R.", text: "Wie lege ich eine Klasse an?", betreff: "Re: Frage" })]);
    // mit Stand: nur Änderungen
    await neueMailsHolen("acc1", "s1");
    expect(m.aufrufe.flatMap((a) => a.aufrufe.map((x) => x[0]))).toContain("Email/changes");
  });

  it("sendet über JMAP-Submission mit eigener Message-ID, Antwort-Bezug, Text und HTML", async () => {
    const m = neuerStalwartMock();
    stalwartHttpSetzen(m.handler);
    const r = await mailUeberStalwartSenden("acc1", { vonAdresse: "support@prepped.at", vonName: "Prepped-Team", an: "lea.s@example.at", betreff: "Re: Hilfe", text: "Hallo", html: "<p>Hallo</p>", inReplyTo: "<x@y>", references: ["<x@y>"] });
    expect(r.messageId).toMatch(/^[0-9a-f-]{36}@prepped\.at$/);
    const mail = m.gesendet[0]!;
    expect(mail).toMatchObject({ subject: "Re: Hilfe", messageId: [r.messageId], inReplyTo: ["<x@y>"], to: [{ email: "lea.s@example.at" }], from: [{ name: "Prepped-Team", email: "support@prepped.at" }] });
    expect(mail.htmlBody).toBeDefined();
    const sub = m.aufrufe.at(-1)!.aufrufe.find((x) => x[0] === "EmailSubmission/set")!;
    expect(JSON.stringify(sub[1])).toContain('"identityId":"ident1"');
  });

  it("verrät den Admin-Schlüssel in keiner Fehlermeldung", async () => {
    stalwartHttpSetzen(neuerStalwartMock({ ablehnen: 401 }).handler);
    const f = await postfachAnlegen({ lokal: "x", anzeigename: "x" }).catch((e: unknown) => e);
    expect(f).toBeInstanceOf(StalwartFehler);
    expect(String((f as Error).message)).not.toContain("geheimer");
    expect(String((f as Error).message)).toMatch(/lehnt den Admin-Schlüssel ab/);
  });

  it("zeigt, auf welche Konten der Admin-Schlüssel zugreifen darf", async () => {
    stalwartHttpSetzen(neuerStalwartMock({ konten: ["a", "b"] }).handler);
    expect(await erreichbareKonten()).toEqual(["a", "b"]);
  });

  it("ohne STALWART_URL oder Token: ruhiger Hinweis statt Absturz", async () => {
    delete process.env.STALWART_ADMIN_TOKEN;
    await expect(postfachAnlegen({ lokal: "x", anzeigename: "x" })).rejects.toThrow(/STALWART_ADMIN_TOKEN fehlt/);
  });
});

describe("Brevo (gegen nachgebautes Brevo)", () => {
  it("legt den Absender an und danach nicht noch einmal", async () => {
    process.env.BREVO_API_KEY = "geheim-brevo";
    const posts: { url: string; key: string | null; body: unknown }[] = [];
    const liste: { id: number; email: string; name: string }[] = [];
    brevoHttpSetzen(async (url, init) => {
      const key = (init?.headers as Record<string, string>)["api-key"] ?? null;
      if (init?.method === "GET") return Response.json({ senders: liste });
      posts.push({ url, key, body: JSON.parse(String(init?.body)) });
      liste.push({ id: 7, email: "mia@prepped.at", name: "Mia" });
      return Response.json({ id: 7 }, { status: 201 });
    });
    expect(await absenderAnlegen({ name: "Mia", email: "mia@prepped.at" })).toEqual({ id: "7", neu: true });
    expect(await absenderAnlegen({ name: "Mia", email: "MIA@prepped.at" })).toEqual({ id: "7", neu: false });
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({ url: "https://api.brevo.com/v3/senders", key: "geheim-brevo", body: { name: "Mia", email: "mia@prepped.at" } });
  });

  it("meldet fehlenden Schlüssel und Brevo-Fehler ohne den Schlüssel zu nennen", async () => {
    delete process.env.BREVO_API_KEY;
    await expect(absenderAnlegen({ name: "x", email: "x@prepped.at" })).rejects.toThrow(/BREVO_API_KEY fehlt/);
    process.env.BREVO_API_KEY = "geheim-brevo";
    brevoHttpSetzen(async () => Response.json({ message: "Sender already exists" }, { status: 400 }));
    const f = (await absenderAnlegen({ name: "x", email: "x@prepped.at" }).catch((e: unknown) => e)) as Error;
    expect(f.message).toContain("400");
    expect(f.message).not.toContain("geheim-brevo");
  });
});

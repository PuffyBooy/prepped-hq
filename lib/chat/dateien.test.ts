import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db, schliesseDb } from "@/lib/db";
import { anhang, kanal } from "@/lib/db/schema";
import { bildTypErkennen, dateiLesen, dateiWurzel, hochladen } from "@/lib/chat/dateien";
import { kanalAnlegen } from "@/lib/chat/kanaele";
import { senden } from "@/lib/chat/schreiben";
import { detailsLesen, verlaufLesen } from "@/lib/chat/verlauf";
import { datenbankDa, datenbankZuruecksetzen, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const text = (s: string) => new TextEncoder().encode(s);

describe("Chat: Bildtyp wird an den Bytes erkannt, nicht am Namen", () => {
  it("erkennt PNG, JPEG, GIF, WebP; alles andere (auch SVG/HTML) nicht", () => {
    expect(bildTypErkennen(PNG)).toBe("image/png");
    expect(bildTypErkennen(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(bildTypErkennen(text("GIF89a"))).toBe("image/gif");
    expect(bildTypErkennen(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]))).toBe("image/webp");
    expect(bildTypErkennen(text("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"))).toBeNull();
    expect(bildTypErkennen(text("<html><script>alert(1)</script>"))).toBeNull();
    expect(bildTypErkennen(new Uint8Array([]))).toBeNull();
  });
});

describe.skipIf(!datenbankDa)("Chat: Hochladen und Ausliefern (mit Datenbank und Temp-Ordner)", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;
  let general = "";
  let ordner = "";
  beforeAll(() => {
    ordner = mkdtempSync(join(tmpdir(), "hq-dateien-test-"));
    process.env.HQ_DATEIEN = ordner;
  });
  afterAll(async () => {
    rmSync(ordner, { recursive: true, force: true });
    await schliesseDb();
  });
  beforeEach(async () => {
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
    const [g] = await db().select({ id: kanal.id }).from(kanal).where(eq(kanal.name, "general"));
    general = g!.id;
  });

  it("hochladen, mit der Nachricht senden, herunterladen: gleicher Inhalt, echter Name", async () => {
    const mia = await zugriffVon(team.mia);
    const d = await hochladen(mia, general, { name: "Bericht Q4.pdf", groesse: 5, bytes: text("hallo") });
    expect(d).toMatchObject({ name: "Bericht Q4.pdf", groesse: 5, bild: false });
    await senden(mia, { kanalId: general, text: "Anbei", anhangIds: [d.id] });
    const jonas = await zugriffVon(team.jonas);
    expect((await verlaufLesen(jonas, general)).nachrichten[0]?.anhaenge).toEqual([{ id: d.id, name: "Bericht Q4.pdf", groesse: 5, bild: false }]);
    const gelesen = await dateiLesen(jonas, d.id);
    expect(gelesen.inhalt.toString()).toBe("hallo");
    expect(gelesen.mime).toBe("application/octet-stream");
    expect((await detailsLesen(mia, general)).dateien.map((x) => x.name)).toEqual(["Bericht Q4.pdf"]);
  });

  it("auf der Platte liegt die Datei unter zufälligem Namen, nicht unter dem echten", async () => {
    await hochladen(await zugriffVon(team.mia), general, { name: "geheim.pdf", groesse: 3, bytes: text("abc") });
    const [a] = await db().select({ pfad: anhang.pfad }).from(anhang);
    expect(a?.pfad).toMatch(/^chat\/\d{4}\/\d{2}\/[a-f0-9]{32}$/);
    expect(existsSync(join(dateiWurzel(), a!.pfad))).toBe(true);
    expect(a?.pfad).not.toContain("geheim");
  });

  it("ein Bild wird am Inhalt erkannt, auch wenn es „.txt“ heißt; ein „.png“ mit HTML darin ist kein Bild", async () => {
    const mia = await zugriffVon(team.mia);
    expect((await hochladen(mia, general, { name: "tarnung.txt", groesse: PNG.length, bytes: PNG })).bild).toBe(true);
    const falsch = await hochladen(mia, general, { name: "bild.png", groesse: 25, bytes: text("<script>alert(1)</script>") });
    expect(falsch.bild).toBe(false);
    expect((await dateiLesen(mia, falsch.id)).mime).toBe("application/octet-stream");
  });

  it("Nicht-Mitglieder und Externe bekommen die Datei nicht", async () => {
    const mia = await zugriffVon(team.mia);
    const { id: privat } = await kanalAnlegen(mia, { name: "intern", beschreibung: "", privat: true });
    const d = await hochladen(mia, privat, { name: "plan.pdf", groesse: 4, bytes: text("plan") });
    await senden(mia, { kanalId: privat, text: "Plan", anhangIds: [d.id] });
    await expect(dateiLesen(await zugriffVon(team.jonas), d.id)).rejects.toThrow(/keinen Zugriff/);
    await expect(dateiLesen(await zugriffVon(team.sarah), d.id)).rejects.toThrow();
    await expect(hochladen(await zugriffVon(team.jonas), privat, { name: "x.txt", groesse: 1, bytes: text("x") })).rejects.toThrow(/keinen Zugriff/);
  });

  it("eine noch nicht gesendete Datei sieht nur, wer sie hochgeladen hat", async () => {
    const mia = await zugriffVon(team.mia);
    const d = await hochladen(mia, general, { name: "entwurf.txt", groesse: 2, bytes: text("hi") });
    await expect(dateiLesen(await zugriffVon(team.jonas), d.id)).rejects.toThrow(/keinen Zugriff/);
    await expect(dateiLesen(mia, d.id)).resolves.toBeDefined();
  });
});

import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db, schliesseDb } from "@/lib/db";
import { anhang, kanal } from "@/lib/db/schema";
import { dateiLesen, dateiWurzel, hochladen, verwaisteUploadsRaeumen } from "@/lib/chat/dateien";
import { loeschen, senden } from "@/lib/chat/schreiben";
import { MAX_DATEI_BYTES } from "@/lib/chat-regeln";
import { datenbankDa, datenbankZuruecksetzen, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

const text = (s: string) => new TextEncoder().encode(s);

describe.skipIf(!datenbankDa)("Chat: Dateien senden, löschen, aufräumen (mit Datenbank und Temp-Ordner)", () => {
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

  it("senden: fremde oder doppelte Dateien werden abgelehnt, eine Datei hängt nur an einer Nachricht", async () => {
    const mia = await zugriffVon(team.mia);
    const jonas = await zugriffVon(team.jonas);
    const d = await hochladen(mia, general, { name: "a.txt", groesse: 1, bytes: text("a") });
    await expect(senden(jonas, { kanalId: general, text: "meins", anhangIds: [d.id] })).rejects.toThrow(/gibt es nicht mehr/);
    await senden(mia, { kanalId: general, text: "erste", anhangIds: [d.id] });
    await expect(senden(mia, { kanalId: general, text: "zweite", anhangIds: [d.id] })).rejects.toThrow(/gibt es nicht mehr/);
    const e = await hochladen(mia, general, { name: "b.txt", groesse: 1, bytes: text("b") });
    await expect(senden(mia, { kanalId: general, text: "doppelt", anhangIds: [e.id, e.id] })).rejects.toThrow();
  });

  it("leere und zu große Dateien werden abgelehnt", async () => {
    const mia = await zugriffVon(team.mia);
    await expect(hochladen(mia, general, { name: "leer.txt", groesse: 0, bytes: new Uint8Array() })).rejects.toThrow(/leer/);
    await expect(hochladen(mia, general, { name: "riesig.bin", groesse: MAX_DATEI_BYTES + 1, bytes: new Uint8Array() })).rejects.toThrow(/50 MB/);
  });

  it("Nachricht löschen entfernt auch die Datei (Zeile und Platte)", async () => {
    const mia = await zugriffVon(team.mia);
    const d = await hochladen(mia, general, { name: "weg.txt", groesse: 3, bytes: text("weg") });
    const { id } = await senden(mia, { kanalId: general, text: "bald weg", anhangIds: [d.id] });
    const [a] = await db().select({ pfad: anhang.pfad }).from(anhang);
    expect(existsSync(join(dateiWurzel(), a!.pfad))).toBe(true);
    await loeschen(mia, id);
    expect(await db().select({ id: anhang.id }).from(anhang)).toEqual([]);
    expect(existsSync(join(dateiWurzel(), a!.pfad))).toBe(false);
    await expect(dateiLesen(mia, d.id)).rejects.toThrow();
  });

  it("der Worker räumt Uploads ohne Nachricht nach 24 Stunden weg, frische und gesendete nicht", async () => {
    const mia = await zugriffVon(team.mia);
    const alt = await hochladen(mia, general, { name: "alt.txt", groesse: 1, bytes: text("a") });
    await hochladen(mia, general, { name: "frisch.txt", groesse: 1, bytes: text("b") });
    const gesendet = await hochladen(mia, general, { name: "ok.txt", groesse: 1, bytes: text("c") });
    await senden(mia, { kanalId: general, text: "ok", anhangIds: [gesendet.id] });
    const vor25h = new Date(Date.now() - 25 * 60 * 60 * 1000);
    await db().update(anhang).set({ erstelltAm: vor25h }).where(eq(anhang.id, alt.id));
    await db().update(anhang).set({ erstelltAm: vor25h }).where(eq(anhang.id, gesendet.id));
    expect(await verwaisteUploadsRaeumen()).toBe(1);
    expect((await db().select({ name: anhang.name }).from(anhang)).map((r) => r.name).sort()).toEqual(["frisch.txt", "ok.txt"]);
  });
});

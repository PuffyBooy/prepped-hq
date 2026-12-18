import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db, schliesseDb } from "@/lib/db";
import { kanal } from "@/lib/db/schema";
import { kanalAnlegen } from "@/lib/chat/kanaele";
import { senden, speichern } from "@/lib/chat/schreiben";
import { kanaeleSuchen, nachrichtenSuchen } from "@/lib/chat/suche";
import { gespeicherteLesen, verlaufLesen } from "@/lib/chat/verlauf";
import { datenbankDa, datenbankZuruecksetzen, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

describe.skipIf(!datenbankDa)("Chat: Suche und Gespeichertes (mit Datenbank)", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;
  let general = "";
  afterAll(schliesseDb);
  beforeEach(async () => {
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
    const [g] = await db().select({ id: kanal.id }).from(kanal).where(eq(kanal.name, "general"));
    general = g!.id;
  });

  it("speichern ist privat: nur ich sehe meine gespeicherten Nachrichten", async () => {
    const mia = await zugriffVon(team.mia);
    const { id } = await senden(mia, { kanalId: general, text: "Merken!", anhangIds: [] });
    const jonas = await zugriffVon(team.jonas);
    await speichern(jonas, id, true);
    expect((await gespeicherteLesen(jonas)).map((n) => n.text)).toEqual(["Merken!"]);
    expect(await gespeicherteLesen(mia)).toEqual([]);
    expect((await verlaufLesen(jonas, general)).nachrichten[0]?.gespeichert).toBe(true);
    expect((await verlaufLesen(mia, general)).nachrichten[0]?.gespeichert).toBe(false);
    await speichern(jonas, id, false);
    expect(await gespeicherteLesen(jonas)).toEqual([]);
  });

  it("die Suche findet Nachrichten (Wortanfang, Groß/Klein) nur in eigenen Kanälen", async () => {
    const mia = await zugriffVon(team.mia);
    await senden(mia, { kanalId: general, text: "Der Upload-Fehler tritt bei großen Dateien auf", anhangIds: [] });
    const { id: privat } = await kanalAnlegen(mia, { name: "intern", beschreibung: "", privat: true });
    await senden(mia, { kanalId: privat, text: "Upload nur intern besprechen", anhangIds: [] });
    const jonas = await zugriffVon(team.jonas);
    expect((await nachrichtenSuchen(jonas, "UPLOAD")).map((t) => t.kanalName)).toEqual(["#general"]);
    expect(await nachrichtenSuchen(mia, "upload")).toHaveLength(2);
    expect(await nachrichtenSuchen(jonas, "uplo")).toHaveLength(1);
    expect(await nachrichtenSuchen(jonas, "'; drop table nachricht; --")).toEqual([]);
    expect(await nachrichtenSuchen(jonas, "   ")).toEqual([]);
  });

  it("Kanäle in der Suche: eigene und öffentliche, nie fremde private", async () => {
    const mia = await zugriffVon(team.mia);
    await kanalAnlegen(mia, { name: "zebra-team", beschreibung: "", privat: true });
    const jonas = await zugriffVon(team.jonas);
    expect((await kanaeleSuchen(jonas, "zebra")).map((k) => k.name)).toEqual([]);
    expect((await kanaeleSuchen(mia, "zebra")).map((k) => k.name)).toEqual(["zebra-team"]);
    expect((await kanaeleSuchen(jonas, "bug")).map((k) => k.name)).toContain("bugs");
  });
});

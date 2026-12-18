import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { benachrichtigungenLesen } from "@/lib/benachrichtigungen";
import { db, schliesseDb } from "@/lib/db";
import { kanal } from "@/lib/db/schema";
import { kanalAnlegen, meineKanaele } from "@/lib/chat/kanaele";
import { reagieren, senden } from "@/lib/chat/schreiben";
import { alsGelesenMarkieren, threadLesen, verlaufLesen } from "@/lib/chat/verlauf";
// Hinweis: Dateien dazu stehen in dateien.test.ts, Ändern/Löschen/Anheften/Suche in aendern.test.ts
import { datenbankDa, datenbankZuruecksetzen, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

describe.skipIf(!datenbankDa)("Chat: Threads, Ungelesen, Reaktionen (mit Datenbank)", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;
  let general = "";
  afterAll(schliesseDb);
  beforeEach(async () => {
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
    const [g] = await db().select({ id: kanal.id }).from(kanal).where(eq(kanal.name, "general"));
    general = g!.id;
  });

  const verlauf = async (wer: string) => (await verlaufLesen(await zugriffVon(wer), general)).nachrichten;

  it("Thread-Antwort erzeugt eine Benachrichtigung bei der Autorin der Ausgangsnachricht", async () => {
    const mia = await zugriffVon(team.mia);
    const { id } = await senden(mia, { kanalId: general, text: "Frage in die Runde", anhangIds: [] });
    await senden(await zugriffVon(team.jonas), { kanalId: general, text: "Meine Antwort", elternId: id, anhangIds: [] });
    const b = await benachrichtigungenLesen(team.mia);
    expect(b).toHaveLength(1);
    expect(b[0]?.text).toContain("Jonas Leitner hat in #general geantwortet");
    expect(b[0]?.link).toContain(`thread=${id}`);
    // Die Antwort steht im Thread, nicht im Hauptverlauf; der Zähler an der Nachricht stimmt
    const haupt = await verlauf(team.mia);
    expect(haupt).toHaveLength(1);
    expect(haupt[0]?.antworten).toBe(1);
    expect((await threadLesen(mia, id)).antworten.map((a) => a.text)).toEqual(["Meine Antwort"]);
  });

  it("Antworten nur auf Hauptnachrichten im selben Kanal", async () => {
    const mia = await zugriffVon(team.mia);
    const { id: haupt } = await senden(mia, { kanalId: general, text: "Start", anhangIds: [] });
    const { id: antwort } = await senden(mia, { kanalId: general, text: "Antwort", elternId: haupt, anhangIds: [] });
    await expect(senden(mia, { kanalId: general, text: "Antwort auf Antwort", elternId: antwort, anhangIds: [] })).rejects.toThrow(/nicht antworten/);
    const { id: anderer } = await kanalAnlegen(mia, { name: "anderer", beschreibung: "", privat: false });
    await expect(senden(mia, { kanalId: anderer, text: "falscher Kanal", elternId: haupt, anhangIds: [] })).rejects.toThrow(/nicht antworten/);
  });

  it("einen Thread eines fremden privaten Kanals kann man nicht lesen, auch nicht mit der Nachrichten-ID", async () => {
    const mia = await zugriffVon(team.mia);
    const { id: privat } = await kanalAnlegen(mia, { name: "privat-x", beschreibung: "", privat: true });
    const { id } = await senden(mia, { kanalId: privat, text: "vertraulich", anhangIds: [] });
    await expect(threadLesen(await zugriffVon(team.jonas), id)).rejects.toThrow(/keinen Zugriff/);
  });

  it("Ungelesen-Zähler: zählt fremde Nachrichten, sinkt nach dem Lesen", async () => {
    await senden(await zugriffVon(team.mia), { kanalId: general, text: "eins", anhangIds: [] });
    await senden(await zugriffVon(team.mia), { kanalId: general, text: "zwei", anhangIds: [] });
    const jonas = await zugriffVon(team.jonas);
    const zahl = async (z = jonas) => (await meineKanaele(z)).find((k) => k.id === general)?.ungelesen;
    expect(await zahl()).toBe(2);
    expect(await zahl(await zugriffVon(team.mia))).toBe(0);
    await alsGelesenMarkieren(jonas, general);
    expect(await zahl()).toBe(0);
  });

  it("Reaktion setzen und zurücknehmen", async () => {
    const mia = await zugriffVon(team.mia);
    const { id } = await senden(mia, { kanalId: general, text: "super", anhangIds: [] });
    await reagieren(await zugriffVon(team.jonas), id, "+1");
    await reagieren(mia, id, "+1");
    expect((await verlauf(team.jonas))[0]?.reaktionen).toEqual([{ zeichen: "+1", n: 2, ich: true }]);
    await reagieren(await zugriffVon(team.jonas), id, "+1");
    expect((await verlauf(team.jonas))[0]?.reaktionen).toEqual([{ zeichen: "+1", n: 1, ich: false }]);
  });
});

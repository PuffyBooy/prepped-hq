import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { benachrichtigungenLesen } from "@/lib/benachrichtigungen";
import { db, schliesseDb } from "@/lib/db";
import { kanal } from "@/lib/db/schema";
import { kanalAnlegen, meldungenSetzen } from "@/lib/chat/kanaele";
import { senden } from "@/lib/chat/schreiben";
import { nachrichtenSuchen } from "@/lib/chat/suche";
import { verlaufLesen } from "@/lib/chat/verlauf";
import { datenbankDa, datenbankZuruecksetzen, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

describe.skipIf(!datenbankDa)("Chat: Senden, Erwähnungen, Threads (mit Datenbank)", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;
  let general = "";
  afterAll(schliesseDb);
  beforeEach(async () => {
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
    const [g] = await db().select({ id: kanal.id }).from(kanal).where(eq(kanal.name, "general"));
    general = g!.id;
  });

  const verlauf = async (wer: string, kanalId = general) => (await verlaufLesen(await zugriffVon(wer), kanalId)).nachrichten;

  it("senden: die Nachricht liegt im Verlauf, mit Autor und Zeit", async () => {
    await senden(await zugriffVon(team.mia), { kanalId: general, text: "  Hallo Team  ", anhangIds: [] });
    const v = await verlauf(team.jonas);
    expect(v).toHaveLength(1);
    expect(v[0]).toMatchObject({ text: "Hallo Team", autorName: "Mia Berger", geloescht: false, antworten: 0 });
    await expect(senden(await zugriffVon(team.mia), { kanalId: general, text: "   ", anhangIds: [] })).rejects.toThrow(/Schreibe etwas/);
  });

  it("nur Mitglieder dürfen schreiben und finden: Lena kommt in einen privaten Kanal weder schreibend noch per Suche", async () => {
    const mia = await zugriffVon(team.mia);
    const { id } = await kanalAnlegen(mia, { name: "intern", beschreibung: "", privat: true });
    await expect(senden(await zugriffVon(team.lena), { kanalId: id, text: "hallo", anhangIds: [] })).rejects.toThrow(/keinen Zugriff/);
    await senden(mia, { kanalId: id, text: "geheimer Plan", anhangIds: [] });
    await expect(nachrichtenSuchen(await zugriffVon(team.lena), "geheimer")).resolves.toEqual([]);
    expect(await nachrichtenSuchen(mia, "geheimer")).toHaveLength(1);
  });

  it("Erwähnung mit @ erzeugt eine Benachrichtigung bei der richtigen Person und bei niemandem sonst", async () => {
    await senden(await zugriffVon(team.mia), { kanalId: general, text: "@Jonas kannst du das prüfen?", anhangIds: [] });
    const jonas = await benachrichtigungenLesen(team.jonas);
    expect(jonas).toHaveLength(1);
    expect(jonas[0]?.text).toContain("Mia Berger hat dich in #general erwähnt");
    expect(jonas[0]?.link).toContain(`/chat?kanal=${general}`);
    expect(await benachrichtigungenLesen(team.alex)).toHaveLength(0);
    expect(await benachrichtigungenLesen(team.mia)).toHaveLength(0);
  });

  it("ohne Erwähnung gibt es im Kanal keine Benachrichtigung, es sei denn „alle Nachrichten“ ist gewählt", async () => {
    await senden(await zugriffVon(team.mia), { kanalId: general, text: "Guten Morgen", anhangIds: [] });
    expect(await benachrichtigungenLesen(team.jonas)).toHaveLength(0);
    await meldungenSetzen(await zugriffVon(team.jonas), general, "alle");
    await senden(await zugriffVon(team.mia), { kanalId: general, text: "Noch was", anhangIds: [] });
    expect(await benachrichtigungenLesen(team.jonas)).toHaveLength(1);
  });

  it("stumm: auch bei @ keine Benachrichtigung", async () => {
    await meldungenSetzen(await zugriffVon(team.jonas), general, "stumm");
    await senden(await zugriffVon(team.mia), { kanalId: general, text: "@Jonas bitte", anhangIds: [] });
    expect(await benachrichtigungenLesen(team.jonas)).toHaveLength(0);
  });
});

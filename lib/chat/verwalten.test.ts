import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db, schliesseDb } from "@/lib/db";
import { kanal, protokoll } from "@/lib/db/schema";
import { mitgliedschaftenFuerRolle } from "@/lib/chat/standard";
import { alleKanaele, archivSetzen, beitreten, kanalAnlegen, meineKanaele, mitgliedEntfernen, mitgliedHinzufuegen, verlassen } from "@/lib/chat/kanaele";
import { verlaufLesen } from "@/lib/chat/verlauf";
import { rolleAendern } from "@/lib/team/konten";
import { datenbankDa, datenbankZuruecksetzen, externChatErlauben, rolleId, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

describe.skipIf(!datenbankDa)("Chat: Kanäle verwalten (mit Datenbank)", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;
  afterAll(schliesseDb);
  beforeEach(async () => {
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
  });

  it("Mitglieder verwalten dürfen nur Ersteller:in, Admin und Owner; Verlassen geht immer", async () => {
    const mia = await zugriffVon(team.mia);
    const { id } = await kanalAnlegen(mia, { name: "Launch", beschreibung: "", privat: false });
    const jonas = await zugriffVon(team.jonas);
    await beitreten(jonas, id);
    await expect(mitgliedHinzufuegen(jonas, id, team.lena)).rejects.toThrow(/nur, wer den Kanal angelegt/);
    await expect(mitgliedEntfernen(jonas, id, team.mia)).rejects.toThrow();
    await mitgliedHinzufuegen(mia, id, team.lena);
    await mitgliedEntfernen(mia, id, team.lena);
    await verlassen(jonas, id);
    expect((await meineKanaele(await zugriffVon(team.jonas))).map((k) => k.name)).not.toContain("launch");
    // Auch der Owner sieht einen Kanal nicht von außen: Er muss Mitglied sein (öffentliche Kanäle kann er selbst betreten)
    const alex = await zugriffVon(team.alex);
    await expect(mitgliedHinzufuegen(alex, id, team.lena)).rejects.toThrow(/keinen Zugriff/);
    await beitreten(alex, id);
    await mitgliedHinzufuegen(alex, id, team.lena);
    expect((await meineKanaele(await zugriffVon(team.lena))).map((k) => k.name)).toContain("launch");
  });

  it("ein privater Kanal bleibt auch dem Owner verschlossen, solange ihn niemand hinzufügt", async () => {
    const mia = await zugriffVon(team.mia);
    const { id } = await kanalAnlegen(mia, { name: "intern", beschreibung: "", privat: true });
    const alex = await zugriffVon(team.alex);
    await expect(beitreten(alex, id)).rejects.toThrow();
    await expect(verlaufLesen(alex, id)).rejects.toThrow(/keinen Zugriff/);
    await mitgliedHinzufuegen(mia, id, team.alex);
    await expect(verlaufLesen(alex, id)).resolves.toBeDefined();
  });

  it("Externe lassen sich gezielt in einen Kanal einladen und sehen dann nur diesen", async () => {
    // Ohne das Recht „Chat“ für Extern fehlt Sarah in der Auswahl (Standard „keins“)
    const miaZuerst = await zugriffVon(team.mia);
    const { id: zuerst } = await kanalAnlegen(miaZuerst, { name: "ohne-recht", beschreibung: "", privat: true });
    await expect(mitgliedHinzufuegen(miaZuerst, zuerst, team.sarah)).rejects.toThrow(/keinen Zugang zum Chat/);
    await externChatErlauben();
    const mia = await zugriffVon(team.mia);
    const { id } = await kanalAnlegen(mia, { name: "Grafik-Projekt", beschreibung: "", privat: true });
    await mitgliedHinzufuegen(mia, id, team.sarah);
    const sarah = await zugriffVon(team.sarah);
    expect((await meineKanaele(sarah)).map((k) => k.name)).toEqual(["grafik-projekt"]);
    expect((await alleKanaele(sarah)).map((k) => k.name)).toEqual(["grafik-projekt"]);
    const [general] = await db().select({ id: kanal.id }).from(kanal).where(eq(kanal.name, "general"));
    await expect(verlaufLesen(sarah, general!.id)).rejects.toThrow();
  });

  it("wer zu „Extern“ wechselt, verliert alle Mitgliedschaften; wer von Extern wechselt, bekommt die Start-Kanäle", async () => {
    await mitgliedschaftenFuerRolle(db() as never, team.mia, "extern");
    expect(await meineKanaele(await zugriffVon(team.mia))).toEqual([]);
    await mitgliedschaftenFuerRolle(db() as never, team.mia, "social");
    expect((await meineKanaele(await zugriffVon(team.mia))).map((k) => k.name)).toEqual(["announcements", "general"]);
  });

  it("der Rollenwechsel durch den Owner passt die Mitgliedschaften an", async () => {
    const alex = await zugriffVon(team.alex);
    await rolleAendern(alex, { kontoId: team.sarah, rolleId: await rolleId("support") });
    expect((await meineKanaele(await zugriffVon(team.sarah))).map((k) => k.name)).toEqual(["announcements", "general"]);
  });

  it("archivieren: nur Verwalter, #general nie; im archivierten Kanal wird nicht geschrieben", async () => {
    const mia = await zugriffVon(team.mia);
    const { id } = await kanalAnlegen(mia, { name: "alt", beschreibung: "", privat: false });
    await expect(archivSetzen(await zugriffVon(team.jonas), id, true)).rejects.toThrow();
    await archivSetzen(mia, id, true);
    const zeile = (await meineKanaele(mia)).find((k) => k.id === id);
    expect(zeile?.archiviert).toBe(true);
    expect(zeile?.schreiben).toBe(false);
    const [general] = await db().select({ id: kanal.id }).from(kanal).where(eq(kanal.name, "general"));
    await expect(archivSetzen(await zugriffVon(team.alex), general!.id, true)).rejects.toThrow(/#general/);
  });

  it("Kanal anlegen, Mitglied hinzufügen und archivieren stehen im Protokoll", async () => {
    const mia = await zugriffVon(team.mia);
    const { id } = await kanalAnlegen(mia, { name: "protokoll-test", beschreibung: "", privat: false });
    await mitgliedHinzufuegen(mia, id, team.lena);
    await archivSetzen(mia, id, true);
    const eintraege = await db().select({ was: protokoll.was }).from(protokoll).where(eq(protokoll.art, "chat"));
    expect(eintraege.map((e) => e.was).sort()).toEqual(["Chat-Kanal angelegt", "Chat-Kanal archiviert", "Person zu Chat-Kanal hinzugefügt"]);
  });
});

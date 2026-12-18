import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db, schliesseDb } from "@/lib/db";
import { kanal, nachricht } from "@/lib/db/schema";
import { anheften, bearbeiten, loeschen, loesen, senden } from "@/lib/chat/schreiben";
import { nachrichtenSuchen } from "@/lib/chat/suche";
import { detailsLesen, threadLesen, verlaufLesen } from "@/lib/chat/verlauf";
import { datenbankDa, datenbankZuruecksetzen, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

describe.skipIf(!datenbankDa)("Chat: Ändern, Löschen, Anheften, Lösen (mit Datenbank)", () => {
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

  it("bearbeiten: nur die eigene Nachricht, mit Markierung „bearbeitet“", async () => {
    const mia = await zugriffVon(team.mia);
    const { id } = await senden(mia, { kanalId: general, text: "Tippfehlr", anhangIds: [] });
    await expect(bearbeiten(await zugriffVon(team.jonas), id, "gehackt")).rejects.toThrow(/nur deine eigenen/);
    await expect(bearbeiten(await zugriffVon(team.alex), id, "Owner ändert Wortlaut")).rejects.toThrow(/nur deine eigenen/);
    await bearbeiten(mia, id, "Tippfehler");
    expect((await verlauf(team.jonas))[0]).toMatchObject({ text: "Tippfehler", bearbeitet: true });
  });

  it("löschen: der Text ist weg (nicht nur versteckt), Antworten bleiben, fremde nur durch Owner/Admin", async () => {
    const mia = await zugriffVon(team.mia);
    const { id } = await senden(mia, { kanalId: general, text: "vertrauliches Passwort hunter2", anhangIds: [] });
    await senden(await zugriffVon(team.jonas), { kanalId: general, text: "Antwort", elternId: id, anhangIds: [] });
    await expect(loeschen(await zugriffVon(team.lena), id)).rejects.toThrow(/nur deine eigenen/);
    await loeschen(await zugriffVon(team.alex), id);
    expect((await verlauf(team.jonas))[0]).toMatchObject({ text: "", geloescht: true, antworten: 1 });
    expect(JSON.stringify(await verlauf(team.jonas))).not.toContain("hunter2");
    const [roh] = await db().select({ text: nachricht.text }).from(nachricht).where(eq(nachricht.id, id));
    expect(roh?.text).toBe("");
    await expect(bearbeiten(mia, id, "wiederbelebt")).rejects.toThrow(/gelöscht/);
    await expect(senden(mia, { kanalId: general, text: "x", elternId: id, anhangIds: [] })).rejects.toThrow(/gelöscht/);
    expect((await threadLesen(mia, id)).eltern.text).toBe("");
  });

  it("gelöschte Nachrichten werden von der Suche nicht mehr gefunden", async () => {
    const mia = await zugriffVon(team.mia);
    const { id } = await senden(mia, { kanalId: general, text: "Quartalszahlen veröffentlichen", anhangIds: [] });
    expect(await nachrichtenSuchen(mia, "Quartalszahlen")).toHaveLength(1);
    await loeschen(mia, id);
    expect(await nachrichtenSuchen(mia, "Quartalszahlen")).toEqual([]);
  });

  it("anheften: gilt für den Kanal, nur Hauptnachrichten, erscheint in den Details", async () => {
    const mia = await zugriffVon(team.mia);
    const { id } = await senden(mia, { kanalId: general, text: "Wichtig: Regeln", anhangIds: [] });
    const { id: antwort } = await senden(mia, { kanalId: general, text: "Antwort", elternId: id, anhangIds: [] });
    await expect(anheften(mia, antwort, true)).rejects.toThrow(/Nur Nachrichten im Verlauf/);
    await anheften(await zugriffVon(team.jonas), id, true);
    expect((await detailsLesen(mia, general)).angeheftet.map((n) => n.text)).toEqual(["Wichtig: Regeln"]);
    await anheften(mia, id, false);
    expect((await detailsLesen(mia, general)).angeheftet).toEqual([]);
  });

  it("lösen: der Anfang eines Threads wird als gelöst markiert und wieder geöffnet", async () => {
    const mia = await zugriffVon(team.mia);
    const { id } = await senden(mia, { kanalId: general, text: "Bug im Upload", anhangIds: [] });
    await loesen(await zugriffVon(team.jonas), id, true);
    expect((await verlauf(team.mia))[0]?.geloest).toBe(true);
    await loesen(mia, id, false);
    expect((await verlauf(team.mia))[0]?.geloest).toBe(false);
  });
});

import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { benachrichtigungenLesen } from "@/lib/benachrichtigungen";
import { schliesseDb } from "@/lib/db";
import { feldAendern, loeschen } from "@/lib/aufgaben/aendern";
import { alleAlsGesehenMarkieren, alsGesehenMarkieren, detailLesen, listeLesen } from "@/lib/aufgaben/lesen";
import { anlegen } from "@/lib/aufgaben/schreiben";
import { datenbankDa, datenbankZuruecksetzen, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

describe.skipIf(!datenbankDa)("Aufgaben: Anlegen und „Neu für dich“ (mit Datenbank)", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;
  afterAll(schliesseDb);
  beforeEach(async () => {
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
  });

  it("PRE-Nummern laufen fortlaufend ab 100 und werden nie neu vergeben", async () => {
    const mia = await zugriffVon(team.mia);
    const a = await anlegen(mia, { titel: "Erste" });
    const b = await anlegen(mia, { titel: "Zweite" });
    expect([a.nummer, b.nummer]).toEqual([100, 101]);
    await loeschen(mia, b.id);
    expect((await anlegen(mia, { titel: "Dritte" })).nummer).toBe(102);
  });

  it("anlegen: Titel bereinigt, im Eingang, im Verlauf steht „hat die Aufgabe angelegt“", async () => {
    const mia = await zugriffVon(team.mia);
    const { id } = await anlegen(mia, { titel: "  Buffer   verbinden  " });
    const d = await detailLesen(mia, id);
    expect(d).toMatchObject({ titel: "Buffer verbinden", status: "eingang", prio: "mittel", zustaendigId: null });
    expect(d.verlauf.map((v) => [v.autorName, v.text, v.system])).toEqual([["Mia Berger", "hat die Aufgabe angelegt", true]]);
    await expect(anlegen(mia, { titel: "   " })).rejects.toThrow(/Titel/);
    await expect(anlegen(mia, { titel: "x".repeat(201) })).rejects.toThrow(/200/);
  });

  it("Zuweisen: die Person sieht es sofort als „Neu für dich“ und bekommt eine Benachrichtigung, andere nicht", async () => {
    const mia = await zugriffVon(team.mia);
    const jonas = await zugriffVon(team.jonas);
    const { id, nummer } = await anlegen(mia, { titel: "Passkey auf iOS prüfen", zustaendigId: team.jonas });
    const meine = (await listeLesen(jonas)).aufgaben.find((a) => a.id === id);
    expect(meine).toMatchObject({ neu: true, zustaendigName: "Jonas Leitner", geaendertVonName: "Mia Berger" });
    // Wer es angelegt hat, sieht es nicht als neu; Dritte ebenfalls nicht
    expect((await listeLesen(mia)).aufgaben.find((a) => a.id === id)?.neu).toBe(false);
    expect((await listeLesen(await zugriffVon(team.lena))).aufgaben.find((a) => a.id === id)?.neu).toBe(false);
    const b = await benachrichtigungenLesen(team.jonas);
    expect(b).toHaveLength(1);
    expect(b[0]?.text).toContain(`Mia Berger hat dir PRE-${nummer} zugewiesen`);
    expect(b[0]?.link).toBe(`/aufgaben?aufgabe=${id}`);
    expect(await benachrichtigungenLesen(team.lena)).toHaveLength(0);
    expect(await benachrichtigungenLesen(team.mia)).toHaveLength(0);
  });

  it("sich selbst etwas zuweisen ist nicht „Neu für dich“ und erzeugt keine Benachrichtigung", async () => {
    const mia = await zugriffVon(team.mia);
    const { id } = await anlegen(mia, { titel: "Für mich", zustaendigId: team.mia });
    expect((await listeLesen(mia)).aufgaben.find((a) => a.id === id)?.neu).toBe(false);
    expect(await benachrichtigungenLesen(team.mia)).toHaveLength(0);
  });

  it("Ansehen und „Alle als gelesen“ löschen „Neu für dich“, eine spätere Änderung macht es wieder neu", async () => {
    const mia = await zugriffVon(team.mia);
    const jonas = await zugriffVon(team.jonas);
    const a = await anlegen(mia, { titel: "Eins", zustaendigId: team.jonas });
    const b = await anlegen(mia, { titel: "Zwei", zustaendigId: team.jonas });
    const neu = async () => (await listeLesen(jonas)).aufgaben.filter((x) => x.neu).map((x) => x.id).sort();
    expect(await neu()).toEqual([a.id, b.id].sort());
    await alsGesehenMarkieren(jonas, a.id);
    expect(await neu()).toEqual([b.id]);
    await alleAlsGesehenMarkieren(jonas);
    expect(await neu()).toEqual([]);
    await new Promise((r) => setTimeout(r, 15));
    await feldAendern(mia, a.id, { prio: "hoch" });
    expect(await neu()).toEqual([a.id]);
  });

  it("Neu zuweisen: die alte Person sieht es nicht mehr als neu, die neue schon; alles steht im Verlauf", async () => {
    const mia = await zugriffVon(team.mia);
    const { id } = await anlegen(mia, { titel: "Wechsel", zustaendigId: team.jonas });
    await feldAendern(mia, id, { zustaendigId: team.lena });
    expect((await listeLesen(await zugriffVon(team.jonas))).aufgaben.find((a) => a.id === id)?.neu).toBe(false);
    expect((await listeLesen(await zugriffVon(team.lena))).aufgaben.find((a) => a.id === id)?.neu).toBe(true);
    expect((await detailLesen(mia, id)).verlauf.map((v) => v.text)).toContain("hat die Aufgabe Lena Kraus zugewiesen");
  });
});

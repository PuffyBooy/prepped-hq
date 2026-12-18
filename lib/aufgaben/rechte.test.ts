import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db, schliesseDb } from "@/lib/db";
import { rolleRecht } from "@/lib/db/schema";
import { feldAendern, loeschen, projektAnlegen } from "@/lib/aufgaben/aendern";
import { detailLesen, listeLesen } from "@/lib/aufgaben/lesen";
import { anlegen, kommentieren, statusSetzen } from "@/lib/aufgaben/schreiben";
import { datenbankDa, datenbankZuruecksetzen, kontoAnlegen, rolleId, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

describe.skipIf(!datenbankDa)("Aufgaben: Rechte (mit Datenbank)", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;
  afterAll(schliesseDb);
  beforeEach(async () => {
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
  });

  /** Alex gibt der Rolle „Extern“ das Recht „Aufgaben“ (Standard ist „keins“) */
  async function externAufgabenErlauben() {
    await db().update(rolleRecht).set({ stufe: "voll" }).where(eq(rolleRecht.rolleId, await rolleId("extern")));
  }

  it("Standard: Extern hat kein Recht „Aufgaben“ und sieht nichts", async () => {
    const { id } = await anlegen(await zugriffVon(team.mia), { titel: "Intern" });
    await expect(listeLesen(await zugriffVon(team.sarah))).rejects.toThrow(/keine Berechtigung/);
    await expect(detailLesen(await zugriffVon(team.sarah), id)).rejects.toThrow(/keine Berechtigung/);
  });

  it("„Nur lesen“ sieht die Aufgaben, ändert aber nichts", async () => {
    const { id } = await anlegen(await zugriffVon(team.mia), { titel: "Sichtbar" });
    const lesen = await zugriffVon(await kontoAnlegen("Nora Lesen", "nora@prepped.at", "lesen"));
    expect((await listeLesen(lesen)).aufgaben).toHaveLength(1);
    expect((await listeLesen(lesen)).darfAendern).toBe(false);
    await expect(statusSetzen(lesen, id, "erledigt")).rejects.toThrow(/keine Berechtigung/);
    await expect(kommentieren(lesen, id, "Hallo")).rejects.toThrow(/keine Berechtigung/);
    await expect(anlegen(lesen, { titel: "Neu" })).rejects.toThrow(/keine Berechtigung/);
    await expect(feldAendern(lesen, id, { prio: "hoch" })).rejects.toThrow();
  });

  it("Externe sehen nur zugewiesene Aufgaben, dürfen Status ändern und kommentieren, sonst nichts", async () => {
    await externAufgabenErlauben();
    const mia = await zugriffVon(team.mia);
    const meine = await anlegen(mia, { titel: "Infoblatt Schulpaket", zustaendigId: team.sarah });
    const fremde = await anlegen(mia, { titel: "Intern", zustaendigId: team.jonas });
    const sarah = await zugriffVon(team.sarah);
    const liste = await listeLesen(sarah);
    expect(liste.aufgaben.map((a) => a.id)).toEqual([meine.id]);
    expect([liste.projekte, liste.personen, liste.darfAendern]).toEqual([[], [], false]);
    await statusSetzen(sarah, meine.id, "review");
    await kommentieren(sarah, meine.id, "Entwurf ist fertig");
    await expect(feldAendern(sarah, meine.id, { prio: "hoch" })).rejects.toThrow(/nur, wer Aufgaben bearbeiten/);
    await expect(feldAendern(sarah, meine.id, { zustaendigId: team.jonas })).rejects.toThrow();
    await expect(anlegen(sarah, { titel: "Eigene" })).rejects.toThrow();
    await expect(loeschen(sarah, meine.id)).rejects.toThrow();
    await expect(projektAnlegen(sarah, "Geheim")).rejects.toThrow();
    await expect(statusSetzen(sarah, fremde.id, "erledigt")).rejects.toThrow(/keinen Zugriff/);
    // dieselbe Antwort wie bei einer Aufgabe, die es nicht gibt
    const a = await detailLesen(sarah, fremde.id).catch((f: Error) => f.message);
    const b = await detailLesen(sarah, "00000000-0000-4000-8000-000000000000").catch((f: Error) => f.message);
    expect(a).toBe(b);
  });

  it("Social, Support und Entwicklung ändern Felder (Recht „Aufgaben“ voll)", async () => {
    const { id } = await anlegen(await zugriffVon(team.mia), { titel: "Frist" });
    await feldAendern(await zugriffVon(team.lena), id, { prio: "niedrig" });
    expect((await detailLesen(await zugriffVon(team.jonas), id)).prio).toBe("niedrig");
  });

  it("Eine Zuweisung an eine Person ohne Recht „Aufgaben“ wird abgelehnt", async () => {
    const mia = await zugriffVon(team.mia);
    await expect(anlegen(mia, { titel: "An Sarah", zustaendigId: team.sarah })).rejects.toThrow(/keinen Zugang zu den Aufgaben/);
    await externAufgabenErlauben();
    await expect(anlegen(mia, { titel: "An Sarah", zustaendigId: team.sarah })).resolves.toBeDefined();
  });
});

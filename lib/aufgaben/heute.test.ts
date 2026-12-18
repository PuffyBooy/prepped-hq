import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { schliesseDb } from "@/lib/db";
import { feldAendern } from "@/lib/aufgaben/aendern";
import { meineAufgabenHeute } from "@/lib/aufgaben/heute";
import { anlegen, statusSetzen } from "@/lib/aufgaben/schreiben";
import { tageDazu } from "@/lib/aufgaben-regeln";
import { wienerTag } from "@/lib/datum";
import { datenbankDa, datenbankZuruecksetzen, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

describe.skipIf(!datenbankDa)("Aufgaben auf der Seite Heute (mit Datenbank)", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;
  afterAll(schliesseDb);
  beforeEach(async () => {
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
  });
  const heute = wienerTag();

  it("zeigt nur meine offenen Aufgaben, die heute fällig oder überfällig sind, überfällige zuerst", async () => {
    const mia = await zugriffVon(team.mia);
    await anlegen(mia, { titel: "Überfällig", zustaendigId: team.mia, frist: tageDazu(heute, -2) });
    await anlegen(mia, { titel: "Heute", zustaendigId: team.mia, frist: heute });
    await anlegen(mia, { titel: "Morgen", zustaendigId: team.mia, frist: tageDazu(heute, 1) });
    await anlegen(mia, { titel: "Ohne Frist", zustaendigId: team.mia });
    await anlegen(mia, { titel: "Von Jonas", zustaendigId: team.jonas, frist: heute });
    const e = await anlegen(mia, { titel: "Erledigt", zustaendigId: team.mia, frist: heute });
    await statusSetzen(mia, e.id, "erledigt");
    const d = await meineAufgabenHeute(mia);
    expect(d.aufgaben.map((a) => a.titel)).toEqual(["Überfällig", "Heute"]);
    expect(d).toMatchObject({ gesamt: 2, ueberfaellig: 1 });
    expect(d.aufgaben[0]?.ueberfaellig).toBe(true);
  });

  it("zeigt höchstens 8, zählt aber alle; Hoch kommt innerhalb eines Tages zuerst", async () => {
    const mia = await zugriffVon(team.mia);
    for (let i = 0; i < 10; i++) await anlegen(mia, { titel: `Heute ${i}`, zustaendigId: team.mia, frist: heute, prio: i === 9 ? "hoch" : "mittel" });
    const d = await meineAufgabenHeute(mia);
    expect(d.aufgaben).toHaveLength(8);
    expect(d.gesamt).toBe(10);
    expect(d.aufgaben[0]?.titel).toBe("Heute 9");
  });

  it("eine Änderung der Frist wirkt sofort, ohne Recht „Aufgaben“ gibt es nichts", async () => {
    const mia = await zugriffVon(team.mia);
    const { id } = await anlegen(mia, { titel: "Später", zustaendigId: team.mia, frist: tageDazu(heute, 3) });
    expect((await meineAufgabenHeute(mia)).gesamt).toBe(0);
    await feldAendern(mia, id, { frist: heute });
    expect((await meineAufgabenHeute(mia)).gesamt).toBe(1);
    // Sarah (extern) hat standardmäßig kein Recht „Aufgaben“
    expect(await meineAufgabenHeute(await zugriffVon(team.sarah))).toEqual({ aufgaben: [], gesamt: 0, ueberfaellig: 0 });
  });
});

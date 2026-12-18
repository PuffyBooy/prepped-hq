import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db, schliesseDb } from "@/lib/db";
import { aufgabe, aufgabeKommentar } from "@/lib/db/schema";
import { feldAendern, loeschen, projektAnlegen } from "@/lib/aufgaben/aendern";
import { detailLesen, listeLesen } from "@/lib/aufgaben/lesen";
import { anlegen, kommentieren, statusSetzen } from "@/lib/aufgaben/schreiben";
import { datenbankDa, datenbankZuruecksetzen, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

describe.skipIf(!datenbankDa)("Aufgaben: Ändern, Unteraufgaben, Projekte, Löschen (mit Datenbank)", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;
  afterAll(schliesseDb);
  beforeEach(async () => {
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
  });

  it("Status ändern: Verlauf, erledigt_am; Rückgängig ist ein weiterer Statuswechsel", async () => {
    const mia = await zugriffVon(team.mia);
    const { id } = await anlegen(mia, { titel: "Status" });
    expect(await statusSetzen(mia, id, "in_arbeit")).toEqual({ von: "eingang" });
    await statusSetzen(mia, id, "erledigt");
    const [fertig] = await db().select({ erledigtAm: aufgabe.erledigtAm }).from(aufgabe).where(eq(aufgabe.id, id));
    expect(fertig?.erledigtAm).not.toBeNull();
    await statusSetzen(mia, id, "in_arbeit");
    const [offen] = await db().select({ erledigtAm: aufgabe.erledigtAm }).from(aufgabe).where(eq(aufgabe.id, id));
    expect(offen?.erledigtAm).toBeNull();
    const texte = (await detailLesen(mia, id)).verlauf.map((v) => v.text);
    expect(texte).toContain("hat den Status geändert: Eingang → In Arbeit");
    expect(texte).toContain("hat den Status geändert: In Arbeit → Erledigt");
  });

  it("Felder ändern: Priorität, Frist, Projekt, Titel; gleiche Werte erzeugen keinen Verlaufseintrag", async () => {
    const mia = await zugriffVon(team.mia);
    const { id: projektId } = await projektAnlegen(mia, "Matura 2027");
    const { id } = await anlegen(mia, { titel: "Felder" });
    await feldAendern(mia, id, { prio: "hoch", frist: "2026-12-18", projektId, titel: "Felder neu", beschreibung: "Mehr Text" });
    const d = await detailLesen(mia, id);
    expect(d).toMatchObject({ prio: "hoch", frist: "2026-12-18", projektName: "Matura 2027", titel: "Felder neu", beschreibung: "Mehr Text" });
    const vorher = d.verlauf.length;
    await feldAendern(mia, id, { prio: "hoch", frist: "2026-12-18" });
    expect((await detailLesen(mia, id)).verlauf).toHaveLength(vorher);
    await feldAendern(mia, id, { projektId: null, frist: null });
    expect(await detailLesen(mia, id)).toMatchObject({ projektName: null, frist: null });
    await expect(feldAendern(mia, id, { titel: "  " })).rejects.toThrow(/Titel/);
  });

  it("Kommentare stehen im Verlauf, leere werden abgelehnt", async () => {
    const mia = await zugriffVon(team.mia);
    const { id } = await anlegen(mia, { titel: "Kommentar" });
    await kommentieren(await zugriffVon(team.jonas), id, "  Sieht gut aus  ");
    await expect(kommentieren(mia, id, "   ")).rejects.toThrow(/nicht leer/);
    expect((await detailLesen(mia, id)).verlauf.filter((v) => !v.system).map((v) => [v.autorName, v.text])).toEqual([["Jonas Leitner", "Sieht gut aus"]]);
  });

  it("Unteraufgaben: eine Ebene, zählen am Elternteil mit, stehen nicht einzeln im Board", async () => {
    const mia = await zugriffVon(team.mia);
    const { id } = await anlegen(mia, { titel: "Reel schneiden" });
    const u1 = await anlegen(mia, { titel: "Schnitt", elternId: id });
    await anlegen(mia, { titel: "Untertitel", elternId: id });
    await expect(anlegen(mia, { titel: "zu tief", elternId: u1.id })).rejects.toThrow(/keine eigenen Unteraufgaben/);
    await statusSetzen(mia, u1.id, "erledigt");
    const liste = (await listeLesen(mia)).aufgaben;
    expect(liste.map((a) => a.titel)).toEqual(["Reel schneiden"]);
    expect(liste[0]).toMatchObject({ unterGesamt: 2, unterFertig: 1 });
    expect((await detailLesen(mia, id)).unter.map((u) => [u.titel, u.status])).toEqual([["Schnitt", "erledigt"], ["Untertitel", "eingang"]]);
  });

  it("Projekte: Name eindeutig (auch in anderer Schreibweise), zu kurz abgelehnt", async () => {
    const mia = await zugriffVon(team.mia);
    await projektAnlegen(mia, "Neues Pricing");
    await expect(projektAnlegen(mia, "neues PRICING")).rejects.toThrow(/gibt es schon/);
    await expect(projektAnlegen(mia, "x")).rejects.toThrow(/mindestens 2/);
    expect((await listeLesen(mia)).projekte.map((p) => p.name)).toEqual(["Neues Pricing"]);
  });

  it("Löschen: nur eigene oder als Owner/Admin; Kommentare und Unteraufgaben gehen mit", async () => {
    const mia = await zugriffVon(team.mia);
    const { id } = await anlegen(mia, { titel: "Weg" });
    await anlegen(mia, { titel: "Teil", elternId: id });
    await kommentieren(mia, id, "Hallo");
    await expect(loeschen(await zugriffVon(team.jonas), id)).rejects.toThrow(/selbst angelegt/);
    await loeschen(await zugriffVon(team.alex), id);
    expect(await db().select({ id: aufgabeKommentar.id }).from(aufgabeKommentar)).toEqual([]);
    expect(await db().select({ id: aufgabe.id }).from(aufgabe)).toEqual([]);
  });

  it("Erledigtes verschwindet nach 14 Tagen aus der Liste", async () => {
    const mia = await zugriffVon(team.mia);
    const { id } = await anlegen(mia, { titel: "Alt" });
    await statusSetzen(mia, id, "erledigt");
    expect((await listeLesen(mia)).aufgaben).toHaveLength(1);
    await db().update(aufgabe).set({ erledigtAm: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000) }).where(eq(aufgabe.id, id));
    expect((await listeLesen(mia)).aufgaben).toEqual([]);
  });
});

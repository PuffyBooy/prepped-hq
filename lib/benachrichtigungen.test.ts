import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { alleAlsGelesen, alsGelesen, benachrichtige, benachrichtigungenLesen, sicherLink, ungelesenZahl } from "@/lib/benachrichtigungen";
import { db, schliesseDb } from "@/lib/db";
import { benachrichtigung } from "@/lib/db/schema";
import { datenbankDa, datenbankZuruecksetzen, teamAnlegen } from "@/test/db-hilfe";

describe("Benachrichtigungen: Link-Regel", () => {
  it("erlaubt nur Pfade im HQ", () => {
    expect(sicherLink("/team")).toBe("/team");
    expect(sicherLink("/team?tab=rechte")).toBe("/team?tab=rechte");
    expect(sicherLink("https://fremd.example/x")).toBeNull();
    expect(sicherLink("//fremd.example/x")).toBeNull();
    expect(sicherLink("javascript:alert(1)")).toBeNull();
    expect(sicherLink("")).toBeNull();
    expect(sicherLink(null)).toBeNull();
  });
});

describe.skipIf(!datenbankDa)("Benachrichtigungen (mit Datenbank)", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;
  afterAll(schliesseDb);
  beforeEach(async () => {
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
  });

  it("landet nur bei der richtigen Person, nicht bei anderen", async () => {
    await benachrichtige(team.mia, { art: "test", text: "Nur für Mia", link: "/team" });
    expect(await benachrichtigungenLesen(team.mia)).toHaveLength(1);
    expect(await benachrichtigungenLesen(team.jonas)).toHaveLength(0);
    expect(await benachrichtigungenLesen(team.alex)).toHaveLength(0);
    expect(await ungelesenZahl(team.mia)).toBe(1);
    expect(await ungelesenZahl(team.jonas)).toBe(0);
  });

  it("jede Person kann nur ihre eigenen als gelesen markieren (nicht die von anderen)", async () => {
    const id = await benachrichtige(team.mia, { art: "test", text: "Für Mia" });
    await alsGelesen(team.jonas, [id]); // fremde ID: darf nichts ändern
    expect(await ungelesenZahl(team.mia)).toBe(1);
    await alsGelesen(team.mia, [id]);
    expect(await ungelesenZahl(team.mia)).toBe(0);
  });

  it("„Alle als gelesen“ fasst nur die eigenen an", async () => {
    await benachrichtige(team.mia, { art: "test", text: "Mia 1" });
    await benachrichtige(team.mia, { art: "test", text: "Mia 2" });
    await benachrichtige(team.jonas, { art: "test", text: "Jonas 1" });
    await alleAlsGelesen(team.mia);
    expect(await ungelesenZahl(team.mia)).toBe(0);
    expect(await ungelesenZahl(team.jonas)).toBe(1);
  });

  it("neueste zuerst und höchstens die gewünschte Zahl", async () => {
    for (let i = 1; i <= 5; i++) await benachrichtige(team.mia, { art: "test", text: `Nr ${i}` });
    const liste = await benachrichtigungenLesen(team.mia, 3);
    expect(liste).toHaveLength(3);
    expect(liste[0]?.text).toBe("Nr 5");
  });

  it("speichert keinen fremden Link und kürzt zu lange Texte", async () => {
    const id = await benachrichtige(team.mia, { art: "test", text: "x".repeat(500), link: "https://boese.example" });
    const [z] = await db().select().from(benachrichtigung).where(eq(benachrichtigung.id, id));
    expect(z?.link).toBeNull();
    expect(z?.text).toHaveLength(300);
  });

  it("verschwindet mit dem Konto (kein Rest bei gelöschten Personen)", async () => {
    await benachrichtige(team.sarah, { art: "test", text: "Für Sarah" });
    await db().execute(`delete from konto where id = '${team.sarah}'` as never);
    expect(await db().select().from(benachrichtigung)).toHaveLength(0);
  });
});

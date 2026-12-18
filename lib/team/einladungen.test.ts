import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db, schliesseDb } from "@/lib/db";
import { einladung, konto } from "@/lib/db/schema";
import { einladen, einladungPruefen } from "@/lib/team/einladungen";
import { kontoAusEinladungAnlegen } from "@/lib/team/konto-anlegen";
import { tokenHash } from "@/lib/token";
import { datenbankDa, datenbankZuruecksetzen, rolleId, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

const PW = "ein-sicheres-passwort-1";

describe.skipIf(!datenbankDa)("Einladungen annehmen (mit Datenbank)", () => {
  let alex: Awaited<ReturnType<typeof zugriffVon>>;

  afterAll(schliesseDb);
  beforeEach(async () => {
    await datenbankZuruecksetzen();
    alex = await zugriffVon((await teamAnlegen()).alex);
  });

  it("speichert nur den Hash des Tokens, nie den Token selbst", async () => {
    const e = await einladen(alex, { mail: "neu@example.at", rolleId: await rolleId("social") });
    const [zeile] = await db().select().from(einladung).where(eq(einladung.id, e.id));
    expect(zeile?.tokenHash).toBe(tokenHash(e.token));
    expect(JSON.stringify(zeile)).not.toContain(e.token);
  });

  it("gilt 7 Tage", async () => {
    const e = await einladen(alex, { mail: "neu@example.at", rolleId: await rolleId("social") });
    const tage = (e.gueltigBis.getTime() - Date.now()) / 86_400_000;
    expect(tage).toBeGreaterThan(6.99);
    expect(tage).toBeLessThanOrEqual(7);
  });

  it("legt aus der Einladung ein Konto mit Rolle, Bereichen und Ablaufdatum an", async () => {
    const e = await einladen(alex, { mail: "sarah-neu@example.at", rolleId: await rolleId("extern"), bereiche: ["social"], bis: "2027-01-31" });
    const neu = await kontoAusEinladungAnlegen({ token: e.token, name: "Sarah Test", passwort: PW, datenschutzGelesen: true });
    const [k] = await db().select().from(konto).where(eq(konto.id, neu.kontoId));
    expect(k?.email).toBe("sarah-neu@example.at");
    expect(k?.rolleId).toBe(await rolleId("extern"));
    expect(k?.bereiche).toEqual(["social"]);
    expect(k?.bis?.toISOString()).toBe("2027-01-31T22:59:59.000Z");
  });

  it("lässt eine Einladung nur einmal benutzen", async () => {
    const e = await einladen(alex, { mail: "einmal@example.at", rolleId: await rolleId("support") });
    await kontoAusEinladungAnlegen({ token: e.token, name: "Erste Person", passwort: PW, datenschutzGelesen: true });
    await expect(kontoAusEinladungAnlegen({ token: e.token, name: "Zweite Person", passwort: PW, datenschutzGelesen: true })).rejects.toThrow(/abgelaufen|benutzt/);
    expect(await einladungPruefen(e.token)).toBeNull();
  });

  it("zwei gleichzeitige Klicks legen nur ein Konto an", async () => {
    const e = await einladen(alex, { mail: "doppelt@example.at", rolleId: await rolleId("support") });
    const eingabe = { token: e.token, name: "Doppelt Klick", passwort: PW, datenschutzGelesen: true };
    const ergebnisse = await Promise.allSettled([kontoAusEinladungAnlegen(eingabe), kontoAusEinladungAnlegen(eingabe)]);
    expect(ergebnisse.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await db().select().from(konto).where(eq(konto.email, "doppelt@example.at"))).toHaveLength(1);
  });

  it("lehnt eine abgelaufene Einladung ab", async () => {
    const e = await einladen(alex, { mail: "alt@example.at", rolleId: await rolleId("support") });
    await db().update(einladung).set({ gueltigBis: new Date(Date.now() - 1000) }).where(eq(einladung.id, e.id));
    expect(await einladungPruefen(e.token)).toBeNull();
    await expect(kontoAusEinladungAnlegen({ token: e.token, name: "Zu Spät", passwort: PW, datenschutzGelesen: true })).rejects.toThrow();
  });

  it("lehnt einen falschen Token ab, ohne zu verraten, warum", async () => {
    expect(await einladungPruefen("x".repeat(43))).toBeNull();
    expect(await einladungPruefen("kurz")).toBeNull();
  });
});

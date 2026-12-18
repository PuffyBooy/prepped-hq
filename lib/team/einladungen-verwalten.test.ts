import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db, schliesseDb } from "@/lib/db";
import { protokoll } from "@/lib/db/schema";
import { einladen, einladungErneuern, einladungPruefen, einladungZurueckziehen } from "@/lib/team/einladungen";
import { kontoAusEinladungAnlegen } from "@/lib/team/konto-anlegen";
import { datenbankDa, datenbankZuruecksetzen, rolleId, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

describe.skipIf(!datenbankDa)("Einladungen verwalten (mit Datenbank)", () => {
  let alex: Awaited<ReturnType<typeof zugriffVon>>;

  afterAll(schliesseDb);
  beforeEach(async () => {
    await datenbankZuruecksetzen();
    alex = await zugriffVon((await teamAnlegen()).alex);
  });

  it("„Erneut senden“ macht den alten Link ungültig", async () => {
    const e = await einladen(alex, { mail: "erneut@example.at", rolleId: await rolleId("support") });
    const neu = await einladungErneuern(alex, e.id);
    expect(neu.token).not.toBe(e.token);
    expect(await einladungPruefen(e.token)).toBeNull();
    expect(await einladungPruefen(neu.token)).not.toBeNull();
  });

  it("„Zurückziehen“ macht den Link ungültig", async () => {
    const e = await einladen(alex, { mail: "weg@example.at", rolleId: await rolleId("support") });
    await einladungZurueckziehen(alex, e.id);
    expect(await einladungPruefen(e.token)).toBeNull();
  });

  it("eine zweite Einladung an dieselbe Adresse ersetzt die erste", async () => {
    const a = await einladen(alex, { mail: "zweimal@example.at", rolleId: await rolleId("support") });
    const b = await einladen(alex, { mail: "zweimal@example.at", rolleId: await rolleId("lesen") });
    expect(await einladungPruefen(a.token)).toBeNull();
    expect(await einladungPruefen(b.token)).not.toBeNull();
  });

  it("lädt niemanden ein, der schon ein Konto hat, und vergibt die Rolle Owner nie", async () => {
    await expect(einladen(alex, { mail: "mia@prepped.at", rolleId: await rolleId("social") })).rejects.toThrow(/schon ein Konto/);
    await expect(einladen(alex, { mail: "chef@example.at", rolleId: await rolleId("owner") })).rejects.toThrow(/Owner/);
  });

  it("verlangt für Externe ein Ablaufdatum und lehnt ein Datum in der Vergangenheit ab", async () => {
    await expect(einladen(alex, { mail: "ext@example.at", rolleId: await rolleId("extern") })).rejects.toThrow(/Ablaufdatum/);
    await expect(einladen(alex, { mail: "ext@example.at", rolleId: await rolleId("extern"), bis: "2020-01-01" })).rejects.toThrow(/Vergangenheit/);
  });

  it("schreibt Einladen, Konto anlegen und Zurückziehen ins Protokoll", async () => {
    const e = await einladen(alex, { mail: "log@example.at", rolleId: await rolleId("support") });
    await kontoAusEinladungAnlegen({ token: e.token, name: "Log Person", passwort: "ein-sicheres-passwort-1", datenschutzGelesen: true });
    const e2 = await einladen(alex, { mail: "log2@example.at", rolleId: await rolleId("support") });
    await einladungZurueckziehen(alex, e2.id);
    const was = (await db().select({ was: protokoll.was }).from(protokoll)).map((p) => p.was);
    expect(was).toEqual(expect.arrayContaining([expect.stringMatching(/Eingeladen als Support/), "Konto über Einladung angelegt", "Einladung zurückgezogen"]));
  });
});

import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db, schliesseDb } from "@/lib/db";
import { konto, teamSitzung } from "@/lib/db/schema";
import { abgelaufeneSperrenAufheben } from "@/lib/jobs/aufraeumen";
import { zugriffFuerKonto } from "@/lib/rechte";
import { personAbmelden, personBearbeiten, personSperren } from "@/lib/team/personen";
import { datenbankDa, datenbankZuruecksetzen, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

describe.skipIf(!datenbankDa)("Personen verwalten (mit Datenbank)", () => {
  let alex: Awaited<ReturnType<typeof zugriffVon>>;
  let t: Awaited<ReturnType<typeof teamAnlegen>>;

  afterAll(schliesseDb);
  beforeEach(async () => {
    await datenbankZuruecksetzen();
    t = await teamAnlegen();
    alex = await zugriffVon(t.alex);
  });

  it("ändert Name und Mail, aber keine Mail, die ein anderes Konto hat", async () => {
    await personBearbeiten(alex, { kontoId: t.mia, name: "Mia Neu", email: "MIA.neu@prepped.at" });
    const [k] = await db().select().from(konto).where(eq(konto.id, t.mia));
    expect(k).toMatchObject({ name: "Mia Neu", email: "mia.neu@prepped.at" });
    await expect(personBearbeiten(alex, { kontoId: t.mia, name: "Mia", email: "lena@prepped.at" })).rejects.toThrow(/schon ein Konto/);
  });

  it("sperrt vorübergehend: sofort draußen, nach dem Datum von selbst wieder drin", async () => {
    await db().insert(teamSitzung).values({ expiresAt: new Date(Date.now() + 1e8), token: "t-mia", userId: t.mia });
    await personSperren(alex, t.mia, "2099-01-01");
    expect(await zugriffFuerKonto(t.mia)).toBeNull();
    expect(await db().select().from(teamSitzung).where(eq(teamSitzung.userId, t.mia))).toHaveLength(0);
    expect(await zugriffFuerKonto(t.mia, new Date("2099-01-03"))).not.toBeNull();
    await db().update(konto).set({ gesperrtBis: new Date("2020-01-01") }).where(eq(konto.id, t.mia));
    expect(await abgelaufeneSperrenAufheben()).toBe(1);
    expect(await zugriffFuerKonto(t.mia)).not.toBeNull();
  });

  it("meldet ab, und der Owner und das eigene Konto sind tabu", async () => {
    await db().insert(teamSitzung).values({ expiresAt: new Date(Date.now() + 1e8), token: "t-lena", userId: t.lena });
    expect((await personAbmelden(alex, t.lena)).geraete).toBe(1);
    await expect(personSperren(alex, t.alex, null)).rejects.toThrow();
    const mia = await zugriffVon(t.mia);
    await expect(personSperren(mia, t.lena, null)).rejects.toThrow();
  });
});

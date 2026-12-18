import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { schliesseDb } from "@/lib/db";
import { db } from "@/lib/db";
import { konto } from "@/lib/db/schema";
import { suchen } from "@/lib/suche";
import { eq } from "drizzle-orm";
import { datenbankDa, datenbankZuruecksetzen, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

// Rechte der Suche mit echter Datenbank: Was eine Person nicht sehen darf, findet sie auch nicht.
describe.skipIf(!datenbankDa)("Suche mit Datenbank und Rechten", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;
  afterAll(schliesseDb);
  beforeEach(async () => {
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
  });

  it("Alex (Owner) findet „mia“ als Person mit Rolle, aber ohne E-Mail", async () => {
    const e = await suchen(await zugriffVon(team.alex), "mia");
    expect(e.personen.map((p) => p.name)).toEqual(["Mia Berger"]);
    expect(e.personen[0]?.wo).toBe("Person · Social Media");
    expect(JSON.stringify(e)).not.toContain("@");
  });

  it("findet auch über die E-Mail-Adresse, zeigt sie aber nicht", async () => {
    const e = await suchen(await zugriffVon(team.alex), "jonas@prepped");
    expect(e.personen.map((p) => p.name)).toEqual(["Jonas Leitner"]);
  });

  it("Alex findet die Seite „Team & Zugänge“, Jonas (Entwicklung) nicht", async () => {
    expect((await suchen(await zugriffVon(team.alex), "team")).seiten.map((s) => s.name)).toContain("Team & Zugänge");
    expect((await suchen(await zugriffVon(team.jonas), "team")).seiten.map((s) => s.name)).not.toContain("Team & Zugänge");
  });

  it("Sarah (Extern) findet keine Personen und keine fremden Seiten", async () => {
    const z = await zugriffVon(team.sarah);
    expect((await suchen(z, "mia")).personen).toEqual([]);
    expect((await suchen(z, "alex")).personen).toEqual([]);
    expect((await suchen(z, "team")).seiten.map((s) => s.name)).not.toContain("Team & Zugänge");
    expect((await suchen(z, "")).seiten.map((s) => s.name)).toEqual(["Social Media", "Marken-Ordner", "Mein Konto"]);
  });

  it("findet keine gesperrten und keine abgelaufenen Konten", async () => {
    const alex = await zugriffVon(team.alex);
    await db().update(konto).set({ status: "gesperrt" }).where(eq(konto.id, team.lena));
    expect((await suchen(alex, "lena")).personen).toEqual([]);
    await db().update(konto).set({ bis: new Date(Date.now() - 60_000) }).where(eq(konto.id, team.sarah));
    expect((await suchen(alex, "sarah")).personen).toEqual([]);
  });

  it("Sonderzeichen in der Suche sind unschädlich (% findet nicht alle)", async () => {
    const e = await suchen(await zugriffVon(team.alex), "%");
    expect(e.personen).toEqual([]);
  });

  it("schickt Personen ohne Team-Recht nicht auf die Team-Seite", async () => {
    const e = await suchen(await zugriffVon(team.jonas), "mia");
    expect(e.personen[0]?.href).toBe("/");
    expect((await suchen(await zugriffVon(team.alex), "mia")).personen[0]?.href).toBe("/team");
  });
});

import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { desc, eq } from "drizzle-orm";
import { db, schliesseDb } from "@/lib/db";
import { konto, protokoll } from "@/lib/db/schema";
import { ERKLAERUNG_FASSUNG } from "@/lib/erklaerung";
import { zugriffFuerKonto } from "@/lib/rechte";
import { erklaerungZustimmen } from "@/lib/team/erklaerung";
import { datenbankDa, datenbankZuruecksetzen, kontoAnlegen } from "@/test/db-hilfe";

describe.skipIf(!datenbankDa)("Mitarbeitererklärung (mit Datenbank)", () => {
  afterAll(schliesseDb);
  beforeEach(datenbankZuruecksetzen);

  it("sperrt alles, bis zugestimmt ist, und merkt sich Fassung, Zeit und Protokoll", async () => {
    const id = await kontoAnlegen("Mia Berger", "mia@prepped.at", "social", { erklaerungFassung: null, erklaerungAm: null });
    // Ohne Zustimmung: kein Zugriff (KI, API, Aktionen), nur die Zustimmungsseite fragt mit `ohneErklaerung`
    expect(await zugriffFuerKonto(id)).toBeNull();
    const offen = await zugriffFuerKonto(id, new Date(), { ohneErklaerung: true });
    expect(offen?.konto.erklaerungOffen).toBe(true);

    await erklaerungZustimmen(offen!);
    const z = await zugriffFuerKonto(id);
    expect(z?.konto.erklaerungOffen).toBe(false);
    const [k] = await db().select().from(konto).where(eq(konto.id, id));
    expect(k?.erklaerungFassung).toBe(ERKLAERUNG_FASSUNG);
    expect(k?.erklaerungAm).toBeInstanceOf(Date);
    const [p] = await db().select().from(protokoll).orderBy(desc(protokoll.zeit)).limit(1);
    expect(p).toMatchObject({ werName: "Mia Berger", art: "konto", ziel: `Fassung ${ERKLAERUNG_FASSUNG}` });
  });

  it("verlangt bei einer älteren Fassung eine neue Zustimmung", async () => {
    const id = await kontoAnlegen("Jonas Leitner", "jonas@prepped.at", "entwicklung", { erklaerungFassung: 0 });
    expect(await zugriffFuerKonto(id)).toBeNull();
  });
});

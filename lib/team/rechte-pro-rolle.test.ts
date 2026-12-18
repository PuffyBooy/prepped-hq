import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { schliesseDb } from "@/lib/db";
import { KeinZugriffFehler, darf, pruefe, zugriffFuerKonto } from "@/lib/rechte";
import { BEREICHE } from "@/lib/rechte-regeln";
import { einladen } from "@/lib/team/einladungen";
import { rolleAendern, zugangEntfernen } from "@/lib/team/konten";
import { rechtAendern } from "@/lib/team/rollen";
import { zugangGeben } from "@/lib/team/zugaenge";
import { datenbankDa, datenbankZuruecksetzen, kontoAnlegen, rolleId, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

// Rechte am Server für JEDE Rolle (CLAUDE.md, docs/PLAN.md „Für jede Etappe“)
describe.skipIf(!datenbankDa)("Rechte am Server, je Rolle (mit Datenbank)", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;

  beforeAll(datenbankZuruecksetzen);
  afterAll(schliesseDb);
  beforeEach(async () => {
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
  });

  it("Owner darf alles", async () => {
    const z = await zugriffVon(team.alex);
    for (const b of BEREICHE) {
      expect(darf(z, b, "lesen"), b).toBe(true);
      expect(darf(z, b, "schreiben"), b).toBe(true);
    }
  });

  it("Sarah (Extern) sieht nur Social Media und Marken-Ordner, überall sonst „Kein Zugriff“", async () => {
    const z = await zugriffVon(team.sarah);
    const sichtbar = BEREICHE.filter((b) => darf(z, b, "lesen"));
    expect(sichtbar).toEqual(["social", "marke"]);
    for (const b of ["team", "heute", "chat", "postfach", "nutzer", "zahlen"]) expect(() => pruefe(z, b, "lesen")).toThrow(KeinZugriffFehler);
  });

  it("Mia (Social Media): Social ja, Team und Prepped-Nutzer nein", async () => {
    const z = await zugriffVon(team.mia);
    expect(darf(z, "social", "schreiben")).toBe(true);
    expect(darf(z, "team", "lesen")).toBe(false);
    expect(darf(z, "nutzer", "lesen")).toBe(false);
  });

  it("Jonas (Entwicklung) und Lena (Support) dürfen das Team nicht verwalten", async () => {
    for (const id of [team.jonas, team.lena]) {
      const z = await zugriffVon(id);
      await expect(einladen(z, { mail: "x@example.at", rolleId: await rolleId("lesen") })).rejects.toThrow(KeinZugriffFehler);
      await expect(zugangEntfernen(z, team.mia)).rejects.toThrow(KeinZugriffFehler);
      await expect(zugangGeben(z, { dienst: "Buffer", kontoId: team.mia, rolleDort: "Lesen" })).rejects.toThrow(KeinZugriffFehler);
    }
  });

  it("nur der Owner ändert Rollen und Rechte-Matrix, auch ein Admin nicht", async () => {
    const admin = await zugriffVon(await kontoAnlegen("Test Admin", "admin@prepped.at", "admin"));
    await expect(rolleAendern(admin, { kontoId: team.mia, rolleId: await rolleId("support") })).rejects.toThrow(KeinZugriffFehler);
    await expect(rechtAendern(admin, { rolleId: await rolleId("social"), bereich: "team", stufe: "voll" })).rejects.toThrow(KeinZugriffFehler);
  });

  it("ein Admin darf keine Admin-Einladung verschicken (Macht nicht selbst vergeben)", async () => {
    const admin = await zugriffVon(await kontoAnlegen("Test Admin", "admin@prepped.at", "admin"));
    await expect(einladen(admin, { mail: "neu@example.at", rolleId: await rolleId("admin") })).rejects.toThrow(KeinZugriffFehler);
  });

  it("ein Admin kann Jonas einladen und Zugang entfernen, aber nicht den Owner", async () => {
    const admin = await zugriffVon(await kontoAnlegen("Test Admin", "admin@prepped.at", "admin"));
    await expect(einladen(admin, { mail: "neu@example.at", rolleId: await rolleId("entwicklung") })).resolves.toBeTruthy();
    await expect(zugangEntfernen(admin, team.alex)).rejects.toThrow();
  });

  it("ein gesperrtes Konto bekommt sofort keinen Zugriff mehr", async () => {
    const alex = await zugriffVon(team.alex);
    expect(await zugriffFuerKonto(team.mia)).not.toBeNull();
    await zugangEntfernen(alex, team.mia);
    expect(await zugriffFuerKonto(team.mia)).toBeNull();
  });

  it("ein abgelaufenes Konto bekommt sofort keinen Zugriff mehr (auch bevor der Worker sperrt)", async () => {
    expect(await zugriffFuerKonto(team.sarah, new Date("2027-01-30T12:00:00Z"))).not.toBeNull();
    expect(await zugriffFuerKonto(team.sarah, new Date("2027-02-01T00:00:00Z"))).toBeNull();
  });

  it("die Rechte-Matrix wirkt sofort: ändert der Owner ein Recht, gilt es bei der nächsten Anfrage", async () => {
    const alex = await zugriffVon(team.alex);
    expect(darf(await zugriffVon(team.mia), "team", "lesen")).toBe(false);
    await rechtAendern(alex, { rolleId: await rolleId("social"), bereich: "team", stufe: "lesen" });
    expect(darf(await zugriffVon(team.mia), "team", "lesen")).toBe(true);
    expect(darf(await zugriffVon(team.mia), "team", "schreiben")).toBe(false);
  });

  it("die Rechte des Owners sind gesperrt", async () => {
    const alex = await zugriffVon(team.alex);
    await expect(rechtAendern(alex, { rolleId: await rolleId("owner"), bereich: "team", stufe: "keins" })).rejects.toThrow();
  });
});

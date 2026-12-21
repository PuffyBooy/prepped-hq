import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db, schliesseDb } from "@/lib/db";
import { konto, markeDatei, protokoll, teamSitzung } from "@/lib/db/schema";
import { abgelaufeneKontenSperren, aufraeumen, gepostetVideosLoeschen } from "@/lib/jobs/aufraeumen";
import { zugriffFuerKonto } from "@/lib/rechte";
import { datenbankDa, datenbankZuruecksetzen, kontoAnlegen, teamAnlegen } from "@/test/db-hilfe";

// „Externe Konten sperren sich am Ablaufdatum selbst (Worker-Job)“ (docs/PLAN.md, Etappe 1)
describe.skipIf(!datenbankDa)("Worker: Ablaufdatum und Aufräumen (mit Datenbank)", () => {
  afterAll(schliesseDb);
  beforeEach(datenbankZuruecksetzen);

  async function sitzungAnlegen(kontoId: string, bis: Date) {
    await db().insert(teamSitzung).values({ token: `t-${kontoId}-${bis.getTime()}`, userId: kontoId, expiresAt: bis });
  }

  it("sperrt Sarah nach dem 31.1.2027, beendet ihre Sitzungen und schreibt es ins Protokoll", async () => {
    const team = await teamAnlegen();
    await sitzungAnlegen(team.sarah, new Date("2027-03-01T00:00:00Z"));
    const n = await abgelaufeneKontenSperren(new Date("2027-02-01T08:00:00Z"));
    expect(n).toBe(1);
    const [s] = await db().select({ status: konto.status }).from(konto).where(eq(konto.id, team.sarah));
    expect(s?.status).toBe("gesperrt");
    expect(await db().select().from(teamSitzung).where(eq(teamSitzung.userId, team.sarah))).toHaveLength(0);
    const eintraege = await db().select({ was: protokoll.was, name: protokoll.werName }).from(protokoll);
    expect(eintraege).toEqual([expect.objectContaining({ was: "Konto am Ablaufdatum automatisch gesperrt", name: "System" })]);
  });

  it("lässt alle anderen Konten unberührt, auch am Tag des Ablaufs vor Mitternacht", async () => {
    const team = await teamAnlegen();
    expect(await abgelaufeneKontenSperren(new Date("2027-01-31T21:00:00Z"))).toBe(0);
    const alle = await db().select({ id: konto.id, status: konto.status }).from(konto);
    expect(alle.every((k) => k.status === "aktiv")).toBe(true);
    expect(await zugriffFuerKonto(team.sarah, new Date("2027-01-31T21:00:00Z"))).not.toBeNull();
  });

  it("sperrt unbefristete Konten nie", async () => {
    await kontoAnlegen("Ohne Ablauf", "ohne@example.at", "support");
    expect(await abgelaufeneKontenSperren(new Date("2035-01-01T00:00:00Z"))).toBe(0);
  });

  it("eine zweite Ausführung sperrt nicht noch einmal und schreibt nichts doppelt", async () => {
    await teamAnlegen();
    await abgelaufeneKontenSperren(new Date("2027-02-01T08:00:00Z"));
    expect(await abgelaufeneKontenSperren(new Date("2027-02-01T08:01:00Z"))).toBe(0);
    expect(await db().select().from(protokoll)).toHaveLength(1);
  });

  it("räumt abgelaufene Sitzungen weg, lässt gültige und das junge Protokoll stehen", async () => {
    const team = await teamAnlegen();
    await sitzungAnlegen(team.mia, new Date("2026-12-01T00:00:00Z"));
    await sitzungAnlegen(team.jonas, new Date("2027-12-01T00:00:00Z"));
    await db().insert(protokoll).values([
      { werName: "Alt", was: "uralt", art: "system", zeit: new Date("2025-01-01T00:00:00Z") },
      { werName: "Neu", was: "frisch", art: "system", zeit: new Date("2026-12-10T00:00:00Z") },
    ]);
    await aufraeumen(new Date("2026-12-17T00:00:00Z"));
    expect(await db().select().from(teamSitzung)).toHaveLength(1);
    expect((await db().select({ was: protokoll.was }).from(protokoll)).map((p) => p.was)).toEqual(["frisch"]);
  });

  it("Videodatenbank: gepostete Videos verlieren nach 14 Tagen die Datei, Angaben und andere Videos bleiben", async () => {
    const basis = { name: "v.mp4", art: "video", kanal: "tiktok", lizenz: "eigen", freigabe: "freigegeben", mime: "video/mp4", groesse: 1000, pfad: "marke/2026/12/00000000000000000000000000000000" };
    const gepostet = new Date("2026-12-01T10:00:00Z");
    const [alt, frisch, bereit] = await db().insert(markeDatei).values([
      { ...basis, motiv: "Alt gepostet", thema: "Schlaf", videoStatus: "verwendet", verwendetAm: gepostet },
      { ...basis, motiv: "Frisch gepostet", videoStatus: "verwendet", verwendetAm: new Date("2026-12-20T10:00:00Z") },
      { ...basis, motiv: "Noch bereit", videoStatus: "bereit" },
    ]).returning();
    expect(await gepostetVideosLoeschen(new Date("2026-12-21T10:00:00Z"))).toBe(1);
    const lies = async (id: string) => (await db().select().from(markeDatei).where(eq(markeDatei.id, id)))[0]!;
    expect((await lies(alt!.id)).dateiGeloeschtAm).not.toBeNull();
    expect((await lies(alt!.id)).thema).toBe("Schlaf");
    expect((await lies(frisch!.id)).dateiGeloeschtAm).toBeNull();
    expect((await lies(bereit!.id)).dateiGeloeschtAm).toBeNull();
    expect(await gepostetVideosLoeschen(new Date("2026-12-21T10:00:00Z"))).toBe(0);
  });
});

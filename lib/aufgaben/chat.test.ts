import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db, schliesseDb } from "@/lib/db";
import { kanal } from "@/lib/db/schema";
import { ausNachricht, proKanal, zuNachrichten } from "@/lib/aufgaben/chat";
import { feldAendern } from "@/lib/aufgaben/aendern";
import { detailLesen, listeLesen } from "@/lib/aufgaben/lesen";
import { direktnachrichtOeffnen, kanalAnlegen, mitgliedHinzufuegen } from "@/lib/chat/kanaele";
import { loeschen as nachrichtLoeschen, senden } from "@/lib/chat/schreiben";
import { datenbankDa, datenbankZuruecksetzen, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

describe.skipIf(!datenbankDa)("Aufgaben aus dem Chat (mit Datenbank)", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;
  let general = "";
  afterAll(schliesseDb);
  beforeEach(async () => {
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
    const [g] = await db().select({ id: kanal.id }).from(kanal).where(eq(kanal.name, "general"));
    general = g!.id;
  });

  it("Als Aufgabe: Titel ohne @, Herkunft mit Kanal und Nachricht, zweimal klicken legt nichts doppelt an", async () => {
    const { id: n } = await senden(await zugriffVon(team.mia), { kanalId: general, text: "@Jonas Upload bricht bei großen PDFs ab", anhangIds: [] });
    const jonas = await zugriffVon(team.jonas);
    const a = await ausNachricht(jonas, n);
    expect(a).toMatchObject({ nummer: 100, schonDa: false });
    expect((await ausNachricht(jonas, n)).schonDa).toBe(true);
    const d = await detailLesen(jonas, a.id);
    expect(d).toMatchObject({ titel: "Upload bricht bei großen PDFs ab", status: "eingang", zustaendigName: "Jonas Leitner", quelle: "chat" });
    expect(d.herkunft).toMatchObject({ kanalName: "#general", nachrichtId: n, darfOeffnen: true });
    expect(d.verlauf[0]?.text).toBe("hat die Aufgabe aus einer Nachricht in #general angelegt");
    expect((await zuNachrichten(jonas, [n]))[n]).toMatchObject({ id: a.id, nummer: 100 });
    expect((await proKanal(jonas, general)).aufgaben.map((x) => x.id)).toEqual([a.id]);
  });

  it("Gelöschte Nachrichten und fremde Kanäle lassen sich nicht zur Aufgabe machen", async () => {
    const mia = await zugriffVon(team.mia);
    const { id: privat } = await kanalAnlegen(mia, { name: "intern", beschreibung: "", privat: true });
    const { id: n } = await senden(mia, { kanalId: privat, text: "Gehaltsverhandlung vorbereiten", anhangIds: [] });
    await expect(ausNachricht(await zugriffVon(team.jonas), n)).rejects.toThrow(/keinen Zugriff/);
    await expect(proKanal(await zugriffVon(team.jonas), privat)).rejects.toThrow(/keinen Zugriff/);
    const { id: weg } = await senden(mia, { kanalId: general, text: "Wird gelöscht", anhangIds: [] });
    await nachrichtLoeschen(mia, weg);
    await expect(ausNachricht(mia, weg)).rejects.toThrow(/gelöscht/);
  });

  it("Eine Aufgabe aus einem privaten Kanal sieht nur, wer Mitglied, zuständig oder Ersteller:in ist", async () => {
    const mia = await zugriffVon(team.mia);
    const { id: privat } = await kanalAnlegen(mia, { name: "intern", beschreibung: "", privat: true });
    await mitgliedHinzufuegen(mia, privat, team.lena);
    const { id: n } = await senden(mia, { kanalId: privat, text: "Gehaltsverhandlung vorbereiten", anhangIds: [] });
    const { id } = await ausNachricht(mia, n);
    expect((await listeLesen(await zugriffVon(team.lena))).aufgaben.map((a) => a.id)).toEqual([id]);
    const jonas = await zugriffVon(team.jonas);
    expect(JSON.stringify(await listeLesen(jonas))).not.toContain("Gehaltsverhandlung");
    await expect(detailLesen(jonas, id)).rejects.toThrow(/keinen Zugriff/);
    expect(Object.keys(await zuNachrichten(jonas, [n]))).toEqual([]);
    // Wird ihm die Aufgabe zugewiesen, sieht er sie, aber nicht den Kanal dahinter (kein Name, kein Link)
    await feldAendern(mia, id, { zustaendigId: team.jonas });
    expect((await detailLesen(jonas, id)).herkunft).toMatchObject({ kanalName: null, darfOeffnen: false });
  });

  it("Direktnachrichten: die Aufgabe bleibt bei den Beteiligten, der Titel steht nirgends sonst", async () => {
    const mia = await zugriffVon(team.mia);
    const { id: dm } = await direktnachrichtOeffnen(mia, [team.jonas]);
    const { id: n } = await senden(mia, { kanalId: dm, text: "Vertrag mit Schule 19 anschauen", anhangIds: [] });
    const { id } = await ausNachricht(mia, n);
    expect((await detailLesen(mia, id)).verlauf[0]?.text).toBe("hat die Aufgabe aus einer Direktnachricht angelegt");
    expect((await listeLesen(await zugriffVon(team.jonas))).aufgaben.map((a) => a.id)).toEqual([id]);
    expect(JSON.stringify(await listeLesen(await zugriffVon(team.lena)))).not.toContain("Vertrag mit Schule");
  });
});

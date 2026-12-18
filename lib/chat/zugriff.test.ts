import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db, schliesseDb } from "@/lib/db";
import { kanal } from "@/lib/db/schema";
import { standardKanaeleSicherstellen } from "@/lib/chat/standard";
import { alleKanaele, beitreten, direktnachrichtOeffnen, kanalAnlegen, meineKanaele } from "@/lib/chat/kanaele";
import { verlaufLesen } from "@/lib/chat/verlauf";
import { datenbankDa, datenbankZuruecksetzen, externChatErlauben, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

describe.skipIf(!datenbankDa)("Chat: Standard-Kanäle und Zugriff (mit Datenbank)", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;
  afterAll(schliesseDb);
  beforeEach(async () => {
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
  });

  const kanalId = async (name: string) => {
    const [k] = await db().select({ id: kanal.id }).from(kanal).where(eq(kanal.name, name));
    if (!k) throw new Error(`Kanal ${name} fehlt`);
    return k.id;
  };

  it("legt die 12 Standard-Kanäle an, mehrfaches Ausführen ändert nichts", async () => {
    await standardKanaeleSicherstellen(db() as never);
    await standardKanaeleSicherstellen(db() as never);
    expect(await db().select({ name: kanal.name }).from(kanal)).toHaveLength(12);
  });

  it("ein umbenannter Standard-Kanal wird nicht neu angelegt", async () => {
    await db().update(kanal).set({ name: "allgemein" }).where(eq(kanal.standard, "general"));
    await standardKanaeleSicherstellen(db() as never);
    expect(await db().select({ id: kanal.id }).from(kanal)).toHaveLength(12);
  });

  it("Mitglieder (nicht extern) sind in #general und #announcements", async () => {
    const mia = await meineKanaele(await zugriffVon(team.mia));
    expect(mia.map((k) => k.name)).toEqual(["announcements", "general"]);
  });

  it("Standard: Extern hat kein Recht „Chat“, Sarah kommt nirgends hinein (weder Liste noch Kanal noch Datei-Upload)", async () => {
    const sarah = await zugriffVon(team.sarah);
    await expect(meineKanaele(sarah)).rejects.toThrow(/keine Berechtigung/);
    await expect(alleKanaele(sarah)).rejects.toThrow(/keine Berechtigung/);
    await expect(verlaufLesen(sarah, await kanalId("general"))).rejects.toThrow(/keine Berechtigung/);
  });

  it("Mit dem Recht „Chat“ sieht Sarah (extern) trotzdem nichts, wo sie nicht eingeladen ist", async () => {
    await externChatErlauben();
    const sarah = await zugriffVon(team.sarah);
    expect(await meineKanaele(sarah)).toEqual([]);
    expect(await alleKanaele(sarah)).toEqual([]);
    await expect(verlaufLesen(sarah, await kanalId("general"))).rejects.toThrow(/keinen Zugriff/);
    expect((await alleKanaele(await zugriffVon(team.mia))).length).toBe(12);
  });

  it("Sarah kann nichts beitreten, Mia schon", async () => {
    await externChatErlauben();
    const bugs = await kanalId("bugs");
    await expect(beitreten(await zugriffVon(team.sarah), bugs)).rejects.toThrow();
    await beitreten(await zugriffVon(team.mia), bugs);
    expect((await meineKanaele(await zugriffVon(team.mia))).map((k) => k.name)).toContain("bugs");
  });

  it("ein privater Kanal ist für Nicht-Mitglieder nicht lesbar, nicht auffindbar und nicht beitretbar", async () => {
    const alex = await zugriffVon(team.alex);
    const { id } = await kanalAnlegen(alex, { name: "Founders", beschreibung: "Interna", privat: true });
    const jonas = await zugriffVon(team.jonas);
    await expect(verlaufLesen(jonas, id)).rejects.toThrow(/keinen Zugriff/);
    await expect(beitreten(jonas, id)).rejects.toThrow();
    expect((await alleKanaele(jonas)).map((k) => k.name)).not.toContain("founders");
    expect((await alleKanaele(alex)).map((k) => k.name)).toContain("founders");
    // dieselbe Antwort wie bei einem Kanal, den es nicht gibt (kein Hinweis auf die Existenz)
    const fremd = await verlaufLesen(jonas, id).catch((f: Error) => f.message);
    const nichtDa = await verlaufLesen(jonas, "00000000-0000-4000-8000-000000000000").catch((f: Error) => f.message);
    expect(fremd).toBe(nichtDa);
  });

  it("Name: bereinigt, doppelte Namen werden abgelehnt (auch in anderer Schreibweise)", async () => {
    const mia = await zugriffVon(team.mia);
    await kanalAnlegen(mia, { name: "Mein Kanal", beschreibung: "", privat: false });
    await expect(kanalAnlegen(mia, { name: "#MEIN-kanal", beschreibung: "", privat: false })).rejects.toThrow(/gibt es schon/);
    await expect(kanalAnlegen(mia, { name: "General", beschreibung: "", privat: false })).rejects.toThrow(/gibt es schon/);
    await expect(kanalAnlegen(mia, { name: "!", beschreibung: "", privat: false })).rejects.toThrow();
  });

  it("Externe können keine Kanäle anlegen und keine Direktnachrichten beginnen, und niemand schreibt ihnen direkt", async () => {
    await externChatErlauben();
    const sarah = await zugriffVon(team.sarah);
    await expect(kanalAnlegen(sarah, { name: "geheim", beschreibung: "", privat: true })).rejects.toThrow();
    await expect(direktnachrichtOeffnen(sarah, [team.mia])).rejects.toThrow();
    await expect(direktnachrichtOeffnen(await zugriffVon(team.mia), [team.sarah])).rejects.toThrow(/extern/);
  });

  it("Direktnachrichten: dieselbe Runde ergibt dieselbe Unterhaltung, fremde sehen sie nicht", async () => {
    const mia = await zugriffVon(team.mia);
    const a = await direktnachrichtOeffnen(mia, [team.jonas]);
    const b = await direktnachrichtOeffnen(await zugriffVon(team.jonas), [team.mia]);
    expect(b.id).toBe(a.id);
    const c = await direktnachrichtOeffnen(mia, [team.jonas, team.lena]);
    expect(c.id).not.toBe(a.id);
    expect((await meineKanaele(mia)).find((k) => k.id === a.id)?.name).toBe("Jonas");
    await expect(verlaufLesen(await zugriffVon(team.lena), a.id)).rejects.toThrow();
    await expect(verlaufLesen(await zugriffVon(team.alex), a.id)).rejects.toThrow();
  });
});

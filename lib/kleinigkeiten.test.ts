import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { and, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { berichtHeute } from "@/lib/bericht/heute";
import { berichtHeuteSatz } from "@/lib/bericht-regeln";
import { db, schliesseDb } from "@/lib/db";
import { protokoll, rolleRecht, socialKanalPost, socialPost, wochenbericht } from "@/lib/db/schema";
import { bufferClientSetzen, type BufferClient, type FreigegebenerPost } from "@/lib/integrationen/buffer";
import { tagVon, uhrVon } from "@/lib/kalender-regeln";
import { freigeben, postAnlegen, postVerschieben, zurFreigabe } from "@/lib/social/schreiben";
import { kanaeleNachVerschieben } from "@/lib/social-regeln";
import { suchen } from "@/lib/suche";
import { seiteAnlegen, seiteSpeichern, sichtbarkeitSetzen } from "@/lib/wissen/schreiben";
import { datenbankDa, datenbankZuruecksetzen, rolleId, teamAnlegen, zugriffVon } from "@/test/db-hilfe";

/**
 * Etappe 13 (Kleinigkeiten): ⌘K findet Wissen-Seiten und Social-Posts (nur mit Recht und Sichtbarkeit), der Wochenplan verschiebt Posts
 * (Freigabe fällt weg), die Heute-Karte „Wochenbericht“ erscheint nur für den Owner und nur, wenn etwas ansteht. Alle Daten erfunden.
 */

describe("Kanäle beim Verschieben (reine Regel)", () => {
  it("tauscht den Kanal, ohne Doppelte, in fester Reihenfolge", () => {
    expect(kanaeleNachVerschieben(["instagram", "tiktok"], "instagram", "linkedin")).toEqual(["tiktok", "linkedin"]);
    expect(kanaeleNachVerschieben(["instagram", "tiktok"], "instagram", "tiktok")).toEqual(["tiktok"]);
    expect(kanaeleNachVerschieben(["instagram"], "instagram", "instagram")).toEqual(["instagram"]);
    expect(kanaeleNachVerschieben(["instagram"], "youtube", "tiktok")).toBeNull();
  });
});

describe("Satz der Heute-Karte (reine Regel)", () => {
  it("nur Entwurf und geprüft ergeben einen Satz, gesendet bleibt leise", () => {
    expect(berichtHeuteSatz("entwurf", 52)).toBe("Der Bericht für KW 52 liegt als Entwurf bereit.");
    expect(berichtHeuteSatz("geprueft", 52)).toBe("Der Bericht für KW 52 ist geprüft und kann gesendet werden.");
    expect(berichtHeuteSatz("gesendet", 52)).toBeNull();
  });
});

class BufferMock implements BufferClient {
  geplant: FreigegebenerPost[] = [];
  eingerichtet() { return true; }
  async kanaele() { return []; }
  async planen(p: FreigegebenerPost) { this.geplant.push(p); return { bufferId: `buf-${this.geplant.length}` }; }
  async zurueckziehen() {}
  async status() { return { status: "geplant" as const }; }
  async gesendetePosts() { return []; }
}

const zukunft = (tage: number) => new Date(Date.now() + tage * 86_400_000).toISOString().slice(0, 10);

describe.skipIf(!datenbankDa)("Etappe 13 mit Datenbank", () => {
  let team: Awaited<ReturnType<typeof teamAnlegen>>;
  let buffer: BufferMock;
  let ordner: string;
  let alt: NodeJS.ProcessEnv;
  afterAll(schliesseDb);
  beforeEach(async () => {
    alt = { ...process.env };
    ordner = mkdtempSync(join(tmpdir(), "hq-dateien-"));
    process.env.HQ_DATEIEN = ordner;
    await datenbankZuruecksetzen();
    team = await teamAnlegen();
    buffer = new BufferMock();
    bufferClientSetzen(buffer);
  });
  afterEach(() => { bufferClientSetzen(); process.env = alt; rmSync(ordner, { recursive: true, force: true }); });

  const alex = () => zugriffVon(team.alex);
  const mia = () => zugriffVon(team.mia);
  const sarah = () => zugriffVon(team.sarah);
  const protokollText = async () => (await db().select().from(protokoll).where(eq(protokoll.art, "social"))).map((p) => `${p.was} | ${p.ziel}`);
  const postMit = async (extra: Record<string, unknown> = {}) => (await postAnlegen(await mia(), { titel: "Reel Vergessenskurve", format: "reel", datum: zukunft(5), uhr: "18:30", kanaele: ["instagram", "tiktok"], text: "Nach 24 Stunden ist mehr als die Hälfte wieder weg.", hashtags: "lernen", ...extra })).id;
  const holen = async (id: string) => (await db().select().from(socialPost).where(eq(socialPost.id, id)))[0];
  const kanaeleVon = async (id: string) => (await db().select({ k: socialKanalPost.kanal }).from(socialKanalPost).where(eq(socialKanalPost.postId, id))).map((x) => x.k).sort();
  const externWissen = async (stufe: "lesen" | "keins") => { await db().update(rolleRecht).set({ stufe }).where(and(eq(rolleRecht.rolleId, await rolleId("extern")), eq(rolleRecht.bereich, "wissen"))); };

  describe("⌘K-Suche: Wissen und Social-Posts", () => {
    it("findet Wissen-Seiten nach Titel und Bereich, aber nie nach Text, und führt zur Seite", async () => {
      const a = await alex();
      const { id } = await seiteAnlegen(a, { titel: "Zusammen lernen", bereich: "produkt" });
      await seiteSpeichern(a, { id, inhalt: "Geheimwort Kürbis" });
      const m = await mia();
      const t = (await suchen(m, "zusammen")).inhalte;
      expect(t).toEqual([{ art: "wissen", name: "Zusammen lernen", wo: "Wissen · produkt", href: expect.stringContaining("/wissen?seite=") }]);
      expect((await suchen(m, "produkt")).inhalte.map((x) => x.name)).toEqual(["Zusammen lernen"]);
      expect((await suchen(m, "Kürbis")).inhalte).toEqual([]);
      expect((await suchen(m, "")).inhalte).toEqual([]);
    });

    it("zeigt „Nur Owner & Admin“-Seiten nur Alex, nicht Mia, Jonas oder Lena", async () => {
      const a = await alex();
      const { id } = await seiteAnlegen(a, { titel: "Förderungen intern", bereich: "firma" });
      await sichtbarkeitSetzen(a, { id, sicht: "owner_admin" });
      expect((await suchen(a, "Förderungen")).inhalte.map((x) => x.name)).toEqual(["Förderungen intern"]);
      for (const wer of [team.mia, team.jonas, team.lena]) expect((await suchen(await zugriffVon(wer), "Förderungen")).inhalte).toEqual([]);
    });

    it("Extern findet ohne Wissen-Recht nichts, mit Recht nur „extern sichtbar“", async () => {
      const a = await alex();
      await seiteAnlegen(a, { titel: "Interne Regeln", bereich: "team" });
      const { id } = await seiteAnlegen(a, { titel: "Hashtag-Regeln", bereich: "marketing" });
      await sichtbarkeitSetzen(a, { id, sicht: "extern" });
      expect((await suchen(await sarah(), "regeln")).inhalte).toEqual([]);
      await externWissen("lesen");
      expect((await suchen(await sarah(), "regeln")).inhalte.map((x) => x.name)).toEqual(["Hashtag-Regeln"]);
      await externWissen("keins");
    });

    it("findet Social-Post-Titel nur mit Social-Recht, nie für Extern (auch nicht bei eigenem Auftrag), nie Caption", async () => {
      const id = await postMit();
      const m = await mia();
      const treffer = (await suchen(m, "vergessens")).inhalte;
      expect(treffer).toEqual([{ art: "post", name: "Reel Vergessenskurve", wo: expect.stringMatching(/^Social-Post · SM-\d+$/), href: `/social?post=${id}` }]);
      expect((await suchen(m, "Hälfte")).inhalte).toEqual([]);
      expect((await suchen(await alex(), "vergessens")).inhalte).toHaveLength(1);
      // Jonas und Lena lesen Social
      expect((await suchen(await zugriffVon(team.jonas), "vergessens")).inhalte).toHaveLength(1);
      await db().update(socialPost).set({ grafikVon: team.sarah }).where(eq(socialPost.id, id));
      expect((await suchen(await sarah(), "vergessens")).inhalte).toEqual([]);
      // Ohne Social-Recht: Lena auf „keins“ gesetzt
      await db().update(rolleRecht).set({ stufe: "keins" }).where(and(eq(rolleRecht.rolleId, await rolleId("support")), eq(rolleRecht.bereich, "social")));
      expect((await suchen(await zugriffVon(team.lena), "vergessens")).inhalte).toEqual([]);
    });

    it("Sonderzeichen sind unschädlich", async () => {
      await postMit();
      expect((await suchen(await mia(), "%")).inhalte).toEqual([]);
    });
  });

  describe("Wochenplan: Post verschieben", () => {
    it("Entwurf: Tag und Kanal ändern sich, die Uhrzeit bleibt, das Protokoll nennt alt und neu", async () => {
      const id = await postMit();
      const r = await postVerschieben(await mia(), { id, von: "instagram", nach: "linkedin", datum: zukunft(7) });
      expect(r.zurueckAnEntwurf).toBe(false);
      const p = await holen(id);
      expect(p && tagVon(p.geplantFuer as Date)).toBe(zukunft(7));
      expect(p && uhrVon(p.geplantFuer as Date)).toBe("18:30");
      expect(await kanaeleVon(id)).toEqual(["linkedin", "tiktok"]);
      expect((await protokollText()).some((t) => t.startsWith("Social-Post im Wochenplan verschoben") && t.includes("Instagram") && t.includes("LinkedIn"))).toBe(true);
    });

    it("nur der Tag (gleicher Kanal) und nur der Kanal (gleicher Tag) gehen auch", async () => {
      const id = await postMit();
      await postVerschieben(await mia(), { id, von: "tiktok", nach: "tiktok", datum: zukunft(6) });
      expect(await kanaeleVon(id)).toEqual(["instagram", "tiktok"]);
      expect(tagVon((await holen(id))?.geplantFuer as Date)).toBe(zukunft(6));
      await postVerschieben(await mia(), { id, von: "tiktok", nach: "youtube", datum: zukunft(6) });
      expect(await kanaeleVon(id)).toEqual(["instagram", "youtube"]);
      // auf einen Kanal ziehen, den der Post schon hat: nur der alte fällt weg
      await postVerschieben(await mia(), { id, von: "youtube", nach: "instagram", datum: zukunft(6) });
      expect(await kanaeleVon(id)).toEqual(["instagram"]);
    });

    it("ein freigegebener Post fällt auf Entwurf zurück, die Freigabe ist weg und geht nicht ohne neue Freigabe zu Buffer", async () => {
      const id = await postMit();
      await zurFreigabe(await mia(), { id });
      await postVerschieben(await mia(), { id, von: "instagram", nach: "instagram", datum: zukunft(8) }).then((r) => expect(r.zurueckAnEntwurf).toBe(true));
      expect(await holen(id)).toMatchObject({ status: "entwurf", freigabeVon: null, freigabePruefsumme: null });

      await zurFreigabe(await mia(), { id });
      buffer.geplant = [];
      const f = await freigeben(await alex(), { id });
      expect(f.uebergeben).toBe(true);
      expect(buffer.geplant).toHaveLength(2);
      // geplant in Buffer: verschieben ist gesperrt
      await expect(postVerschieben(await mia(), { id, von: "instagram", nach: "linkedin", datum: zukunft(9) })).rejects.toThrow(/Buffer geplant/);
    });

    it("freigegeben (noch nicht an Buffer): Verschieben hebt die Freigabe auf", async () => {
      buffer.eingerichtet = () => false;
      const id = await postMit();
      await zurFreigabe(await mia(), { id });
      await freigeben(await alex(), { id });
      expect((await holen(id))?.status).toBe("freigegeben");
      const r = await postVerschieben(await alex(), { id, von: "tiktok", nach: "linkedin", datum: zukunft(5) });
      expect(r.zurueckAnEntwurf).toBe(true);
      expect(await holen(id)).toMatchObject({ status: "entwurf", freigabeVon: null, freigabeAm: null, freigabePruefsumme: null });
      expect(await kanaeleVon(id)).toEqual(["instagram", "linkedin"]);
      expect((await protokollText()).some((t) => t.startsWith("Social-Post nach Freigabe geändert"))).toBe(true);
    });

    it("Rechte am Server: Jonas und Lena (nur lesen) und Sarah (Extern) dürfen nicht verschieben", async () => {
      const id = await postMit();
      for (const wer of [team.jonas, team.lena]) {
        await expect(postVerschieben(await zugriffVon(wer), { id, von: "instagram", nach: "linkedin", datum: zukunft(7) })).rejects.toThrow(/keine Berechtigung/);
      }
      await db().update(socialPost).set({ grafikVon: team.sarah }).where(eq(socialPost.id, id));
      await expect(postVerschieben(await sarah(), { id, von: "instagram", nach: "linkedin", datum: zukunft(7) })).rejects.toThrow(/Teammitglieder/);
      expect(await kanaeleVon(id)).toEqual(["instagram", "tiktok"]);
    });

    it("lehnt falsche Angaben ab: Kanal, den der Post nicht hat, ungültiges Datum, veröffentlichter Post", async () => {
      const id = await postMit();
      await expect(postVerschieben(await mia(), { id, von: "youtube", nach: "linkedin", datum: zukunft(7) })).rejects.toThrow(/läuft in diesem Kanal nicht/);
      await expect(postVerschieben(await mia(), { id, von: "instagram", nach: "linkedin", datum: "morgen" })).rejects.toThrow(/Datum/);
      await expect(postVerschieben(await mia(), { id: "nicht-uuid", von: "instagram", nach: "linkedin", datum: zukunft(7) })).rejects.toThrow();
      await db().update(socialPost).set({ status: "veroeffentlicht" }).where(eq(socialPost.id, id));
      await expect(postVerschieben(await mia(), { id, von: "instagram", nach: "linkedin", datum: zukunft(7) })).rejects.toThrow(/veröffentlicht/);
    });
  });

  describe("Heute-Karte Wochenbericht", () => {
    const bericht = async (status: string, extra: Partial<typeof wochenbericht.$inferInsert> = {}) => {
      await db().insert(wochenbericht).values({ kw: 52, jahr: 2026, von: "2026-12-14", bis: "2026-12-20", titel: "KW 52 · 14.–20.12.2026", status, zahlenJson: "{}", ...extra });
    };

    it("Alex sieht die Karte bei Entwurf und bei geprüftem Bericht, nur mit Status und KW", async () => {
      await bericht("entwurf");
      const k = await berichtHeute(await alex());
      expect(k?.satz).toBe("Der Bericht für KW 52 liegt als Entwurf bereit.");
      await db().update(wochenbericht).set({ status: "geprueft" });
      expect((await berichtHeute(await alex()))?.satz).toBe("Der Bericht für KW 52 ist geprüft und kann gesendet werden.");
      expect(Object.keys((await berichtHeute(await alex())) ?? {}).sort()).toEqual(["id", "satz"]);
    });

    it("bleibt leise: nichts da, schon gesendet oder nur ein Beispiel-Bericht", async () => {
      expect(await berichtHeute(await alex())).toBeNull();
      await bericht("gesendet");
      expect(await berichtHeute(await alex())).toBeNull();
      await db().delete(wochenbericht);
      await bericht("entwurf", { beispiel: true });
      expect(await berichtHeute(await alex())).toBeNull();
    });

    it("zeigt immer den neuesten echten Bericht (älterer Entwurf zählt nicht, wenn der neuere gesendet ist)", async () => {
      await bericht("entwurf");
      await bericht("gesendet", { kw: 1, jahr: 2027, von: "2026-12-28", bis: "2027-01-03", titel: "KW 1" });
      expect(await berichtHeute(await alex())).toBeNull();
    });

    it("nur der Owner: Mia, Jonas, Lena und Sarah sehen die Karte nicht", async () => {
      await bericht("entwurf");
      for (const wer of [team.mia, team.jonas, team.lena, team.sarah]) expect(await berichtHeute(await zugriffVon(wer))).toBeNull();
    });
  });
});

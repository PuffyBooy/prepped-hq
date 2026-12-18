import { describe, expect, it } from "vitest";
import { empfaengerBestimmen, erwaehnteMitglieder, erwaehnteVornamen, istReaktion, kanalNameBereinigen, STANDARD_KANAELE } from "@/lib/chat-regeln";

describe("Chat: Kanalnamen", () => {
  it("macht aus freiem Text einen sauberen Namen", () => {
    expect(kanalNameBereinigen("#Mein Kanal")).toEqual({ ok: true, name: "mein-kanal" });
    expect(kanalNameBereinigen("  Förderungen & Fristen ")).toEqual({ ok: true, name: "foerderungen-fristen" });
    expect(kanalNameBereinigen("Bugs_2027")).toEqual({ ok: true, name: "bugs-2027" });
  });
  it("lehnt zu kurze und zu lange Namen ab", () => {
    expect(kanalNameBereinigen("a").ok).toBe(false);
    expect(kanalNameBereinigen("###").ok).toBe(false);
    expect(kanalNameBereinigen("x".repeat(41)).ok).toBe(false);
    expect(kanalNameBereinigen("x".repeat(40)).ok).toBe(true);
  });
  it("hat die 12 Standard-Kanäle aus dem Entwurf", () => {
    expect(STANDARD_KANAELE.map((k) => k.schluessel)).toEqual([
      "general", "announcements", "product", "development", "bugs", "design", "social", "marketing", "support", "ideas", "releases", "growth",
    ]);
  });
});

describe("Chat: Erwähnungen mit @", () => {
  it("findet Vornamen, auch mit Umlauten und Groß/Klein", () => {
    expect(erwaehnteVornamen("@Alex hast du Zeit? Und @mia auch")).toEqual(["alex", "mia"]);
    expect(erwaehnteVornamen("@Jörg bitte")).toEqual(["joerg"]);
  });
  it("hält E-Mail-Adressen nicht für Erwähnungen", () => {
    expect(erwaehnteVornamen("schreib an support@prepped.at")).toEqual([]);
    expect(erwaehnteVornamen("a@b.at und mia@x")).toEqual([]);
  });
  it("ordnet Vornamen den Mitgliedern zu", () => {
    const m = [{ id: "1", name: "Alex Hoebe" }, { id: "2", name: "Mia Berger" }, { id: "3", name: "Jonas Leitner" }];
    expect(erwaehnteMitglieder("@Mia und @alex", m).map((x) => x.id)).toEqual(["1", "2"]);
    expect(erwaehnteMitglieder("@Niemand", m)).toEqual([]);
    expect(erwaehnteMitglieder("kein at", m)).toEqual([]);
  });
});

describe("Chat: Wer bekommt eine Benachrichtigung", () => {
  const mitglieder = [
    { id: "alex", name: "Alex Hoebe", meldungen: "erwaehnungen" },
    { id: "mia", name: "Mia Berger", meldungen: "erwaehnungen" },
    { id: "jonas", name: "Jonas Leitner", meldungen: "alle" },
    { id: "lena", name: "Lena Kraus", meldungen: "stumm" },
  ];
  it("Kanal: Erwähnte bekommen eine, wer „alle“ eingestellt hat auch, die Autorin nie", () => {
    const e = empfaengerBestimmen({ art: "kanal", text: "@Mia schau mal", autorId: "alex", mitglieder });
    expect([...e]).toEqual([["mia", "erwaehnung"], ["jonas", "nachricht"]]);
  });
  it("stumm bekommt nichts, auch nicht bei Erwähnung", () => {
    const e = empfaengerBestimmen({ art: "kanal", text: "@Lena bitte", autorId: "alex", mitglieder });
    expect(e.has("lena")).toBe(false);
  });
  it("Thread: Autor der Ausgangsnachricht und frühere Antwortende bekommen „Antwort“", () => {
    const e = empfaengerBestimmen({ art: "kanal", text: "Danke", autorId: "jonas", mitglieder, elternAutorId: "alex", threadTeilnehmer: ["mia"] });
    expect(e.get("alex")).toBe("antwort");
    expect(e.get("mia")).toBe("antwort");
    expect(e.has("jonas")).toBe(false);
  });
  it("die stärkere Art gewinnt: Erwähnung vor Antwort vor Nachricht", () => {
    const e = empfaengerBestimmen({ art: "kanal", text: "@Jonas ja", autorId: "alex", mitglieder, elternAutorId: "jonas" });
    expect(e.get("jonas")).toBe("erwaehnung");
  });
  it("Direktnachricht: alle anderen, außer stumm", () => {
    const e = empfaengerBestimmen({ art: "dm", text: "hi", autorId: "alex", mitglieder });
    expect([...e.keys()].sort()).toEqual(["jonas", "mia"]);
  });
  it("Reaktionen sind Texte, keine Emojis", () => {
    expect(istReaktion("+1")).toBe(true);
    expect(istReaktion("ha")).toBe(true);
    expect(istReaktion("😀")).toBe(false);
    expect(istReaktion(1)).toBe(false);
  });
});

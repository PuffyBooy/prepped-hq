import { describe, expect, it } from "vitest";
import { dateinameBereinigen, dmTitel, groesseText, istBild, istSichererDateipfad, tagLabel, textTeile, tsqueryAus, vorschau } from "@/lib/chat-regeln";

describe("Chat: Suchanfrage", () => {
  it("baut eine Suchanfrage aus Wörtern (Wortanfänge), ohne Sonderzeichen", () => {
    expect(tsqueryAus("Upload Bug")).toBe("upload:* & bug:*");
    expect(tsqueryAus("  (hallo) | & ! ")).toBe("hallo:*");
    expect(tsqueryAus("''; drop table")).toBe("drop:* & table:*");
    expect(tsqueryAus("   ")).toBeNull();
    expect(tsqueryAus("%%%")).toBeNull();
  });
});

describe("Chat: Anzeige", () => {
  it("kürzt Vorschauen und räumt Leerraum auf", () => {
    expect(vorschau("a\n\n  b", 10)).toBe("a b");
    expect(vorschau("x".repeat(100), 10)).toHaveLength(10);
    expect(vorschau("x".repeat(100), 10).endsWith("…")).toBe(true);
  });
  it("Titel einer Direktnachricht: Vornamen, sortiert", () => {
    expect(dmTitel(["Mia Berger", "Jonas Leitner"])).toBe("Jonas, Mia");
    expect(dmTitel([])).toBe("Nur du");
  });
  it("Tagestrenner in Wiener Zeit", () => {
    const jetzt = new Date("2026-12-17T10:00:00Z");
    expect(tagLabel(new Date("2026-12-17T09:00:00Z"), jetzt)).toBe("Heute");
    expect(tagLabel(new Date("2026-12-16T12:00:00Z"), jetzt)).toBe("Gestern");
    expect(tagLabel(new Date("2026-12-10T12:00:00Z"), jetzt)).toBe("10.12.2026");
    // 23:30 UTC am 16.12. ist in Wien schon der 17.12.
    expect(tagLabel(new Date("2026-12-16T23:30:00Z"), jetzt)).toBe("Heute");
  });
  it("Größen", () => {
    expect(groesseText(500)).toBe("500 B");
    expect(groesseText(340 * 1024)).toBe("340 KB");
    expect(groesseText(1.2 * 1024 * 1024)).toBe("1,2 MB");
  });
});

describe("Chat: Text, Erwähnungen und Links", () => {
  it("trennt Text, bekannte @Erwähnungen und Links", () => {
    const t = textTeile("Hi @Alex, siehe https://prepped.at/hilfe. Danke @Unbekannt", "Alex", ["Alex", "Mia"]);
    expect(t).toEqual([
      { art: "text", text: "Hi " },
      { art: "erwaehnung", text: "@Alex", ich: true },
      { art: "text", text: ", siehe " },
      { art: "link", text: "https://prepped.at/hilfe", href: "https://prepped.at/hilfe" },
      { art: "text", text: "." },
      { art: "text", text: " Danke " },
      { art: "text", text: "@Unbekannt" },
    ]);
  });
  it("markiert Erwähnungen anderer nicht als „ich“", () => {
    expect(textTeile("@Mia", "Alex", ["Mia"])).toEqual([{ art: "erwaehnung", text: "@Mia", ich: false }]);
  });
  it("macht nur http(s) zu Links, nie javascript: oder Adressen", () => {
    const t = textTeile("javascript:alert(1) und support@prepped.at und ftp://x.at", "Alex", ["Alex"]);
    expect(t.every((x) => x.art === "text")).toBe(true);
    expect(t.map((x) => x.text).join("")).toBe("javascript:alert(1) und support@prepped.at und ftp://x.at");
  });
  it("HTML bleibt Text (wird später nie als HTML ausgegeben)", () => {
    const t = textTeile("<img src=x onerror=alert(1)> <b>fett</b>", "Alex", []);
    expect(t).toEqual([{ art: "text", text: "<img src=x onerror=alert(1)> <b>fett</b>" }]);
  });
  it("ein leerer Text ergibt keine Teile", () => {
    expect(textTeile("", "Alex", [])).toEqual([]);
  });
});

describe("Chat: Dateien", () => {
  it("nur vier Bildtypen gelten als Bild, SVG und HTML nie", () => {
    expect(istBild("image/png")).toBe(true);
    expect(istBild("image/svg+xml")).toBe(false);
    expect(istBild("text/html")).toBe(false);
    expect(istBild("application/octet-stream")).toBe(false);
  });
  it("Dateinamen: ohne Pfad, ohne Steuerzeichen, mit Endung gekürzt", () => {
    expect(dateinameBereinigen("../../etc/passwd")).toBe("passwd");
    expect(dateinameBereinigen("C:\\Users\\x\\bild.png")).toBe("bild.png");
    expect(dateinameBereinigen("a\u0000b\"c.txt")).toBe("abc.txt");
    expect(dateinameBereinigen("..")).toBe("datei");
    expect(dateinameBereinigen("")).toBe("datei");
    const lang = dateinameBereinigen(`${"x".repeat(200)}.pdf`);
    expect(lang).toHaveLength(120);
    expect(lang.endsWith(".pdf")).toBe(true);
  });
  it("Dateipfade nur in der erwarteten Form (kein „../“)", () => {
    expect(istSichererDateipfad("chat/2026/12/" + "a".repeat(32))).toBe(true);
    expect(istSichererDateipfad("chat/2026/12/../../../etc/passwd")).toBe(false);
    expect(istSichererDateipfad("/etc/passwd")).toBe(false);
    expect(istSichererDateipfad("chat/2026/12/" + "A".repeat(32))).toBe(false);
  });
});

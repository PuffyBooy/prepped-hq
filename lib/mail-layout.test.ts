import { describe, expect, it } from "vitest";
import { mailHtml } from "./mail-layout";

describe("mailHtml", () => {
  it("zeigt Titel, Knopf in Limette mit dunklem Text und den Link zum Kopieren", () => {
    const h = mailHtml({ titel: "Du bist eingeladen", absaetze: ["Hallo"], knopf: { text: "Konto anlegen", link: "https://team.prepped.at/einladung/abc" }, klein: ["Gilt 7 Tage."] });
    expect(h).toContain("Du bist eingeladen");
    expect(h).toContain("background:#c6f432;color:#111111");
    expect(h.match(/https:\/\/team\.prepped\.at\/einladung\/abc/g)).toHaveLength(2);
    expect(h).toContain("Gilt 7 Tage.");
  });
  it("maskiert Eingaben", () => {
    const h = mailHtml({ titel: "<b>x</b>", absaetze: ['Mia "<script>"'] });
    expect(h).not.toContain("<script>");
    expect(h).not.toContain("<b>x</b>");
  });
});

import PDFDocument from "pdfkit";
import { ERKLAERUNG_ABSCHNITTE, ERKLAERUNG_FASSUNG, ERKLAERUNG_STAND } from "@/lib/erklaerung";

/**
 * Die Mitarbeitererklärung als PDF mit Beleg-Kasten (wer, wann, welche Fassung). Hängt an der Bestätigungs-Mail.
 * Eingebaute Schrift (Helvetica), damit nichts nachgeladen werden muss; Umlaute und „…“ gehen damit.
 */

const INK = "#111111";
const MUTED = "#555555";
const PAPIER = "#f2f2ec";
const LINIE = "#cfcfc6";

export function zustimmungDatum(am: Date): string {
  const teile = new Intl.DateTimeFormat("de-AT", { timeZone: "Europe/Vienna", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).formatToParts(am);
  const t = (art: string) => teile.find((x) => x.type === art)?.value ?? "";
  return `${t("day")}.${t("month")}.${t("year")} um ${t("hour")}:${t("minute")}`;
}

export function erklaerungPdf(wer: { name: string; am: Date }): Promise<Buffer> {
  return new Promise((ok, fehler) => {
    const doc = new PDFDocument({ size: "A4", margins: { top: 62, bottom: 62, left: 57, right: 57 }, info: { Title: "Mitarbeitererklärung Prepped", Author: "Prepped HQ" } });
    const teile: Buffer[] = [];
    doc.on("data", (c: Buffer) => teile.push(c));
    doc.on("end", () => ok(Buffer.concat(teile)));
    doc.on("error", fehler);

    const breite = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const links = doc.page.margins.left;

    doc.fillColor(INK).font("Helvetica-Bold").fontSize(20).text("Prepped ", links, 62, { continued: true }).font("Helvetica").fillColor(MUTED).text("HQ");
    doc.font("Helvetica").fontSize(9).fillColor(MUTED).text(`Fassung ${ERKLAERUNG_FASSUNG} · gültig ab ${ERKLAERUNG_STAND}`, links, 68, { width: breite, align: "right" });
    doc.moveTo(links, 94).lineTo(links + breite, 94).lineWidth(2).strokeColor(INK).stroke();

    doc.y = 112;
    doc.fillColor(INK).font("Helvetica-Bold").fontSize(24).text("Mitarbeitererklärung", links, doc.y);
    doc.moveDown(0.2).font("Helvetica").fontSize(11).fillColor(MUTED).text("Für alle, die freiwillig bei Prepped mithelfen.");

    for (const a of ERKLAERUNG_ABSCHNITTE) {
      doc.moveDown(1).fillColor(INK).font("Helvetica-Bold").fontSize(12).text(a.titel);
      doc.moveDown(0.2).font("Helvetica").fontSize(10.5).text(a.text, { lineGap: 2.5 });
    }

    // Beleg-Kasten: wer, wann, welche Fassung, wo
    const zeilen: [string, string][] = [
      ["Zugestimmt von", wer.name],
      ["Am", `${zustimmungDatum(wer.am)} (Wiener Zeit)`],
      ["Fassung", String(ERKLAERUNG_FASSUNG)],
      ["Wo", "team.prepped.at, per Häkchen"],
    ];
    const hoehe = 24 + zeilen.length * 17;
    if (doc.y + 30 + hoehe > doc.page.height - doc.page.margins.bottom) doc.addPage();
    const oben = doc.y + 26;
    doc.roundedRect(links, oben, breite, hoehe, 6).fillAndStroke(PAPIER, LINIE);
    zeilen.forEach(([k, v], i) => {
      const y = oben + 12 + i * 17;
      doc.fillColor(INK).font("Helvetica-Bold").fontSize(10.5).text(k, links + 14, y, { width: 110, lineBreak: false });
      doc.font("Helvetica").text(v, links + 130, y, { width: breite - 144, lineBreak: false });
    });
    doc.fillColor(MUTED).font("Helvetica").fontSize(8.5).text("Diese Erklärung wurde im HQ elektronisch bestätigt und im Protokoll gespeichert. Bei Fragen schreib an Alex.", links, oben + hoehe + 14, { width: breite });
    doc.end();
  });
}

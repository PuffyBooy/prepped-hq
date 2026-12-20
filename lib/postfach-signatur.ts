/**
 * Mail-Signaturen als HTML (Tabellen + Inline-Stile, mailtauglich). Die Vorlagen stammen aus dem Prepped-Signatur-Paket
 * (nur-signatur-a1, -c2, -h1, -h2): A1/C2 für Personen, H1/H2 für Team-Postfächer (ohne Handynummer). Texte aus dem Profil werden
 * escaped. Die Bilder liegen auf https://prepped.at/bilder/signatur/ (nichts davon liegt im HQ).
 * Nur „groß“ (neue Mails) und „kompakt“ (Antworten) sind nötig: Beim Senden aus dem HQ nimmt das Postfach „groß“ für neue Mails
 * und „kompakt“ für Antworten.
 */

export const SIGNATUR_BILDER = "https://prepped.at/bilder/signatur";
export const SIGNATUR_LINKEDIN = "https://www.linkedin.com/company/prepped-at/";
const T = "#111111", GRAU = "#6b6b66", LIM = "#c6f432";
const FONT = "font-family:Helvetica,Arial,sans-serif";

export type SignaturDaten = {
  vorlage: "persoenlich" | "team";
  /** Name der Person oder des Teams, z. B. „Mia Berger“ oder „Prepped-Team“ */
  name: string;
  /** Rolle der Person, z. B. „Social Media“ (persönlich); bei Team die Zeile unter dem Namen */
  rolle: string;
  /** nur persönlich, optional */
  telefon: string;
  /** die Adresse, die in der Signatur steht */
  mail: string;
};

export const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Telefonnummer für den tel:-Link: nur Ziffern und führendes + */
const telLink = (t: string): string => `tel:${t.replace(/[^\d+]/g, "")}`;

const a = (href: string, text: string, extra = "") => `<a href="${esc(href)}" style="color:${T};text-decoration:none;${extra}">${text}</a>`;
const img = (datei: string, w: number, h: number, alt: string) => `<img src="${SIGNATUR_BILDER}/${datei}" width="${w}" height="${h}" alt="${esc(alt)}" style="display:block;border:0;outline:none;width:${w}px;height:${h}px;">`;
const zeile = (icon: string, alt: string, inhalt: string) =>
  `<tr><td style="padding:0 8px 6px 0;vertical-align:middle;width:20px">${img(icon, 20, 20, alt)}</td><td style="padding:0 0 6px 0;vertical-align:middle;${FONT};font-size:13px;line-height:20px;color:${T}">${inhalt}</td></tr>`;
const prepared = `Be <span style="background-color:${LIM};color:${T};padding:1px 5px;border-radius:4px">prepared</span>.`;
const kopf = `<table cellpadding="0" cellspacing="0" border="0" role="presentation" style="border-collapse:collapse;${FONT};color:${T}">`;

function gross(d: SignaturDaten): string {
  const team = d.vorlage === "team";
  const unter = team ? (d.rolle || "Lernplattform für Schulen in Österreich") : d.rolle;
  const zeilen = [
    zeile("icon-mail.png", "E-Mail", a(`mailto:${d.mail}`, esc(d.mail))),
    !team && d.telefon ? zeile("icon-telefon.png", "Telefon", a(telLink(d.telefon), esc(d.telefon))) : "",
    zeile("icon-web.png", "Website", a("https://prepped.at", "prepped.at", "font-weight:bold")),
    team ? zeile("icon-info.png", "Hilfe", a("https://prepped.at/hilfe", "Hilfe &amp; Antworten")) : "",
    zeile("icon-linkedin.png", "LinkedIn", a(SIGNATUR_LINKEDIN, "Prepped auf LinkedIn")),
  ].join("");
  return `${kopf}<tr><td style="padding:0 16px 0 0;vertical-align:top">${a("https://prepped.at", img("symbol.png", 72, 72, "Prepped"))}</td><td style="padding:0 0 0 16px;vertical-align:top;border-left:3px solid ${LIM}">
<div style="${FONT};font-size:17px;line-height:22px;font-weight:bold;color:${T}">${esc(d.name)}</div>${unter ? `<div style="${FONT};font-size:13px;line-height:18px;color:${GRAU}">${esc(unter)}</div>` : ""}
<div style="${FONT};font-size:14px;line-height:20px;font-weight:bold;color:${T};padding:6px 0 10px 0">${prepared}</div>${kopf}${zeilen}</table></td></tr></table>`;
}

function kompakt(d: SignaturDaten): string {
  const team = d.vorlage === "team";
  const punkt = `<span style="color:${GRAU}">·</span>`;
  const kopfzeile = team
    ? `<b>${esc(d.name)}</b> ${punkt} <b>${prepared}</b>`
    : `<b>${esc(d.name)}</b> <span style="color:${GRAU}">· ${esc(d.rolle ? `${d.rolle}, Prepped` : "Prepped")} ·</span> <b>${prepared}</b>`;
  const links = [
    !team && d.telefon ? a(telLink(d.telefon), esc(d.telefon)) : "",
    a(`mailto:${d.mail}`, esc(d.mail)),
    a("https://prepped.at", "prepped.at", "font-weight:bold"),
    team ? a("https://prepped.at/hilfe", "Hilfe &amp; Antworten") : "",
    a(SIGNATUR_LINKEDIN, "LinkedIn"),
  ].filter(Boolean).join(` ${punkt} `);
  return `${kopf}<tr><td style="padding:0 10px 0 0;vertical-align:top">${a("https://prepped.at", img("symbol-klein.png", 28, 28, "Prepped"))}</td>
<td style="vertical-align:top;padding:0 0 0 10px;border-left:3px solid ${LIM};${FONT};font-size:13px;line-height:19px;color:${T}">${kopfzeile}<br>
${links}</td></tr></table>`;
}

/** Beide Fassungen: groß (A1 bzw. H1) und kompakt (C2 bzw. H2) */
export function signaturErzeugen(d: SignaturDaten): { gross: string; kompakt: string; codeGross: string; codeKompakt: string } {
  const team = d.vorlage === "team";
  return { gross: gross(d), kompakt: kompakt(d), codeGross: team ? "H1" : "A1", codeKompakt: team ? "H2" : "C2" };
}

/** Signatur als reiner Text (für den Text-Teil der Mail) */
export function signaturText(d: SignaturDaten): string {
  const team = d.vorlage === "team";
  return [
    "--",
    d.name + (d.rolle && !team ? ` · ${d.rolle}` : ""),
    !team && d.telefon ? d.telefon : "",
    d.mail,
    "prepped.at",
  ].filter(Boolean).join("\n");
}

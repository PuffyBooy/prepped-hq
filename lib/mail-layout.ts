/**
 * Einfaches HTML für Mails aus dem HQ im Prepped-Look (Papier, Ink, Limette). Nur Tabellen und Inline-Stile, weil Mail-Programme
 * kein CSS aus Dateien laden. Alles, was Menschen eingeben (Namen, Adressen), wird maskiert. Der Text-Teil der Mail bleibt daneben bestehen.
 */

const maskiert = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type MailInhalt = {
  titel: string;
  /** Absätze in Klartext */
  absaetze: string[];
  /** Hauptknopf (Limette, Text auf Limette immer #111) */
  knopf?: { text: string; link: string };
  /** kleingedruckt unter dem Knopf */
  klein?: string[];
};

export function mailHtml(m: MailInhalt): string {
  const schrift = "Inter,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";
  const absaetze = m.absaetze.map((a) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#111111">${maskiert(a).replace(/\n/g, "<br>")}</p>`).join("");
  const knopf = m.knopf
    ? `<p style="margin:22px 0 22px"><a href="${maskiert(m.knopf.link)}" style="display:inline-block;background:#c6f432;color:#111111;font-weight:600;font-size:15px;text-decoration:none;padding:11px 20px;border-radius:8px">${maskiert(m.knopf.text)}</a></p>
<p style="margin:0 0 14px;font-size:12px;line-height:1.5;color:#555555">Funktioniert der Knopf nicht? Kopiere diesen Link in den Browser:<br><span style="word-break:break-all">${maskiert(m.knopf.link)}</span></p>`
    : "";
  const klein = (m.klein ?? []).map((k) => `<p style="margin:0 0 8px;font-size:12px;line-height:1.5;color:#555555">${maskiert(k)}</p>`).join("");
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${maskiert(m.titel)}</title></head>
<body style="margin:0;padding:0;background:#f2f2ec;font-family:${schrift}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f2ec"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
<tr><td style="padding:0 4px 14px;font-size:16px;font-weight:800;color:#111111;letter-spacing:-0.2px">Prepped <span style="font-weight:500;color:#555555">HQ</span></td></tr>
<tr><td style="background:#ffffff;border:1px solid #deded5;border-radius:10px;padding:26px 24px">
<h1 style="margin:0 0 16px;font-size:20px;line-height:1.25;font-weight:800;color:#111111">${maskiert(m.titel)}</h1>
${absaetze}${knopf}${klein}
</td></tr>
<tr><td style="padding:14px 4px 0;font-size:12px;color:#777777">Diese Mail kommt automatisch vom Prepped HQ (team.prepped.at).</td></tr>
</table></td></tr></table></body></html>`;
}

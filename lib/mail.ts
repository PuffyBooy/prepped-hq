import "server-only";
import nodemailer from "nodemailer";

/**
 * Mails aus dem HQ über das Brevo-SMTP-Relay (docs/MAIL.md, „bis der Mail-Bereich steht“).
 * Ohne BREVO_SMTP_USER und BREVO_SMTP_PASSWORT wird nichts verschickt: `mailSenden` meldet „nicht verbunden“,
 * und das HQ zeigt dann z. B. den Einladungs-Link zum Kopieren (kein Fehler, docs/ARCHITEKTUR.md, „Integrationen“).
 * Nach außen senden nur auf Aktion eines Menschen (Einladen, Passwort vergessen).
 */

export type MailErgebnis = { gesendet: true } | { gesendet: false; grund: "nicht-verbunden" | "fehler" };

export function mailVerbunden(): boolean {
  return Boolean(process.env.BREVO_SMTP_USER && process.env.BREVO_SMTP_PASSWORT);
}

export function absender(): string {
  return process.env.MAIL_ABSENDER?.trim() || "Prepped HQ <hallo@prepped.at>";
}

export type MailAnhang = { dateiname: string; inhalt: Buffer; typ: string };

export async function mailSenden(an: string, betreff: string, text: string, html?: string, anhaenge?: MailAnhang[]): Promise<MailErgebnis> {
  if (!mailVerbunden()) {
    // Nur für Tests: Ist HQ_MAIL_TESTDATEI gesetzt, landet die Mail als eine JSON-Zeile in dieser Datei, damit ein
    // Browser-Test den Link lesen kann. Im Betrieb ist die Variable nie gesetzt (steht nicht in .env.example).
    const testdatei = process.env.HQ_MAIL_TESTDATEI;
    if (testdatei) {
      const { appendFile } = await import("node:fs/promises");
      await appendFile(testdatei, `${JSON.stringify({ an, betreff, text })}\n`);
    } else if (process.env.NODE_ENV !== "production") {
      // Beim Entwickeln (nie im Betrieb, dort stünden Links mit Token im Protokoll): Mail in der Konsole zeigen
      console.log(`[Mail nicht verbunden] an ${an}: ${betreff}\n${text}`);
    }
    return { gesendet: false, grund: "nicht-verbunden" };
  }
  try {
    const sender = nodemailer.createTransport({
      host: "smtp-relay.brevo.com",
      port: 587,
      secure: false,
      requireTLS: true,
      auth: { user: process.env.BREVO_SMTP_USER, pass: process.env.BREVO_SMTP_PASSWORT },
    });
    await sender.sendMail({ from: absender(), to: an, subject: betreff, text, ...(html ? { html } : {}), ...(anhaenge?.length ? { attachments: anhaenge.map((a) => ({ filename: a.dateiname, content: a.inhalt, contentType: a.typ })) } : {}) });
    return { gesendet: true };
  } catch (fehler) {
    // keine Zugangsdaten und keine Empfänger:in ins Protokoll, nur die Art des Fehlers
    console.error("Mail konnte nicht gesendet werden:", fehler instanceof Error ? fehler.name : "Fehler");
    return { gesendet: false, grund: "fehler" };
  }
}

import { ERKLAERUNG_FASSUNG } from "@/lib/erklaerung";
import { zustimmungDatum } from "@/lib/erklaerung-pdf";
import { mailHtml } from "@/lib/mail-layout";
import "server-only";
import { mailSenden, type MailErgebnis } from "@/lib/mail";

/** Die Texte der Mails (Deutsch, Österreich). Links bauen sich aus HQ_URL. */

export function hqUrl(): string {
  return (process.env.HQ_URL ?? "http://localhost:3040").replace(/\/$/, "");
}

export const einladungsLink = (token: string) => `${hqUrl()}/einladung/${token}`;
export const passwortLink = (token: string) => `${hqUrl()}/passwort-neu/${token}`;

export function einladungMail(an: string, einladerName: string, rolleName: string, link: string, tage: number): Promise<MailErgebnis> {
  return mailSenden(
    an,
    "Einladung ins Prepped HQ",
    [
      "Hallo,",
      "",
      `${einladerName} lädt dich als ${rolleName} ins Prepped HQ ein, die interne Plattform des Prepped-Teams.`,
      "",
      `Konto anlegen: ${link}`,
      "",
      `Der Link gilt ${tage} Tage und nur einmal. Das HQ ist getrennt von Prepped-Konten: Du legst dort ein eigenes Konto an.`,
      "Wenn du die Einladung nicht erwartet hast, kannst du diese Mail ignorieren.",
      "",
      "Prepped HQ",
    ].join("\n"),
    mailHtml({
      titel: "Du bist im Prepped HQ eingeladen",
      absaetze: [`${einladerName} lädt dich als ${rolleName} ins Prepped HQ ein, die interne Plattform des Prepped-Teams.`, "Lege jetzt dein Konto an. Das HQ ist getrennt von Prepped-Konten: Du bekommst dort ein eigenes Konto."],
      knopf: { text: "Konto anlegen", link },
      klein: [`Der Link gilt ${tage} Tage und nur einmal.`, "Wenn du die Einladung nicht erwartet hast, kannst du diese Mail ignorieren."],
    }),
  );
}

export function passwortVergessenMail(an: string, link: string): Promise<MailErgebnis> {
  return mailSenden(
    an,
    "Neues Passwort für das Prepped HQ",
    [
      "Hallo,",
      "",
      "für dein Konto im Prepped HQ wurde ein neues Passwort angefordert.",
      "",
      `Neues Passwort festlegen: ${link}`,
      "",
      "Der Link gilt 30 Minuten. Wenn du das nicht warst, ignoriere diese Mail. Dein Passwort bleibt dann, wie es ist.",
      "",
      "Prepped HQ",
    ].join("\n"),
    mailHtml({
      titel: "Neues Passwort festlegen",
      absaetze: ["Für dein Konto im Prepped HQ wurde ein neues Passwort angefordert."],
      knopf: { text: "Neues Passwort festlegen", link },
      klein: ["Der Link gilt 30 Minuten.", "Wenn du das nicht warst, ignoriere diese Mail. Dein Passwort bleibt dann, wie es ist."],
    }),
  );
}

export function passwortGeaendertMail(an: string): Promise<MailErgebnis> {
  return mailSenden(
    an,
    "Dein Passwort im Prepped HQ wurde geändert",
    ["Hallo,", "", "das Passwort deines Kontos im Prepped HQ wurde gerade geändert.", "Wenn du das nicht warst, melde dich bitte sofort bei Alex.", "", "Prepped HQ"].join("\n"),
    mailHtml({ titel: "Dein Passwort wurde geändert", absaetze: ["Das Passwort deines Kontos im Prepped HQ wurde gerade geändert.", "Wenn du das nicht warst, melde dich bitte sofort bei Alex."] }),
  );
}

/** Bestätigung nach der Zustimmung zur Mitarbeitererklärung: Datum und Fassung, der volle Text als PDF im Anhang */
export function erklaerungMail(an: string, name: string, am: Date, pdf: Buffer): Promise<MailErgebnis> {
  const vorname = name.trim().split(/\s+/)[0] || name;
  const wann = zustimmungDatum(am);
  const absatz = `du hast am ${wann} der Mitarbeitererklärung von Prepped (Fassung ${ERKLAERUNG_FASSUNG}) zugestimmt. Den vollständigen Text findest du als PDF im Anhang.`;
  const dateiname = `Mitarbeitererklaerung-Prepped-Fassung-${ERKLAERUNG_FASSUNG}.pdf`;
  return mailSenden(
    an,
    "Deine Zustimmung zur Mitarbeitererklärung",
    [`Hallo ${vorname},`, "", absatz, "", "Bitte hebe die Mail und das PDF für dich auf.", "", "Prepped HQ"].join("\n"),
    mailHtml({
      titel: "Danke, deine Zustimmung ist gespeichert",
      absaetze: [`Hallo ${vorname},`, absatz, "Bitte hebe die Mail und das PDF für dich auf."],
      klein: [`Anhang: ${dateiname}`],
    }),
    [{ dateiname, inhalt: pdf, typ: "application/pdf" }],
  );
}

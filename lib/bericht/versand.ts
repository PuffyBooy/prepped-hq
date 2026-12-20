import "server-only";
import { mailSenden, mailVerbunden, type MailErgebnis } from "@/lib/mail";

/**
 * Der Weg, auf dem der Wochenbericht per Mail rausgeht: die bestehende Mail-Funktion (Brevo-SMTP-Relay, lib/mail.ts). Austauschbar,
 * damit Tests nie eine echte Mail auslösen (`berichtMailSetzen`).
 */
export interface MailWeg {
  verbunden(): boolean;
  senden(an: string, betreff: string, text: string): Promise<MailErgebnis>;
}

const ECHT: MailWeg = { verbunden: mailVerbunden, senden: mailSenden };
let aktuell: MailWeg = ECHT;

/** Nur für Tests: eigener Mailweg statt dem echten (ohne Argument wieder der echte) */
export function berichtMailSetzen(w?: MailWeg): void {
  aktuell = w ?? ECHT;
}
export const berichtMail = (): MailWeg => aktuell;

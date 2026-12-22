import { mailHtml } from "@/lib/mail-layout";
import { randomUUID } from "node:crypto";
import { DOMAIN } from "@/lib/postfach-regeln";

/**
 * Einrichtung auf Geräten: Apple-Mail-Profil (.mobileconfig) und Spark-Anleitung. Das Profil enthält NIE ein Passwort
 * (kein Feld `IncomingMailServerPassword`, `OutgoingPassword`): Apple Mail fragt beim Installieren danach. Es enthält nur
 * Servernamen, Ports und die Adresse. Quelle für das Format: Apple „Configuration Profile Reference“, Payload „Mail“
 * (com.apple.mail.managed), Schlüssel EmailAccountType, IncomingMailServerHostName usw.; gegen ein echtes Gerät NICHT geprüft.
 */

export const MAIL_SERVER = `mx.${DOMAIN}`;
export const IMAP_PORT = 993;
export const SMTP_PORT = 465;

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function mobileconfig(adresse: string, name: string, uuid: () => string = randomUUID): string {
  const a = xml(adresse), n = xml(name);
  const inhalt = uuid().toUpperCase(), profil = uuid().toUpperCase();
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>PayloadType</key><string>com.apple.mail.managed</string>
      <key>PayloadVersion</key><integer>1</integer>
      <key>PayloadIdentifier</key><string>at.prepped.hq.mail.${inhalt}</string>
      <key>PayloadUUID</key><string>${inhalt}</string>
      <key>PayloadDisplayName</key><string>Prepped Mail ${a}</string>
      <key>EmailAccountDescription</key><string>${a}</string>
      <key>EmailAccountName</key><string>${n}</string>
      <key>EmailAccountType</key><string>EmailTypeIMAP</string>
      <key>EmailAddress</key><string>${a}</string>
      <key>IncomingMailServerAuthentication</key><string>EmailAuthPassword</string>
      <key>IncomingMailServerHostName</key><string>${MAIL_SERVER}</string>
      <key>IncomingMailServerPortNumber</key><integer>${IMAP_PORT}</integer>
      <key>IncomingMailServerUseSSL</key><true/>
      <key>IncomingMailServerUsername</key><string>${a}</string>
      <key>OutgoingMailServerAuthentication</key><string>EmailAuthPassword</string>
      <key>OutgoingMailServerHostName</key><string>${MAIL_SERVER}</string>
      <key>OutgoingMailServerPortNumber</key><integer>${SMTP_PORT}</integer>
      <key>OutgoingMailServerUseSSL</key><true/>
      <key>OutgoingMailServerUsername</key><string>${a}</string>
      <key>OutgoingPasswordSameAsIncomingPassword</key><true/>
      <key>PreventMove</key><false/>
      <key>SMIMEEnabled</key><false/>
    </dict>
  </array>
  <key>PayloadDisplayName</key><string>Prepped Mail ${a}</string>
  <key>PayloadIdentifier</key><string>at.prepped.hq.profil.${profil}</string>
  <key>PayloadOrganization</key><string>Prepped</string>
  <key>PayloadRemovalDisallowed</key><false/>
  <key>PayloadType</key><string>Configuration</string>
  <key>PayloadUUID</key><string>${profil}</string>
  <key>PayloadVersion</key><integer>1</integer>
</dict>
</plist>
`;
}

/** Kurze Spark-Anleitung (Mac und iPhone), Quelle: sparkmailapp.com/help */
export function sparkAnleitung(adresse: string): string {
  return [
    `Spark einrichten für ${adresse}`,
    "",
    "1. Spark öffnen. Mac: Spark → Konto hinzufügen. iPhone: Menü → Einstellungen → Konto hinzufügen.",
    `2. „Anderes Konto“ (IMAP) wählen und ${adresse} eingeben.`,
    `3. Passwort: das, das du über den Einrichtungs-Link gesetzt hast. Spark findet die Server meist selbst. Sonst von Hand:`,
    `   Eingang (IMAP): ${MAIL_SERVER}, Port ${IMAP_PORT}, SSL/TLS`,
    `   Ausgang (SMTP): ${MAIL_SERVER}, Port ${SMTP_PORT}, SSL/TLS`,
    `   Benutzername: ${adresse}`,
    "4. Signatur: Spark speichert Signaturen selbst. Im HQ (Postfach → Adressen & Signaturen) auf „Signatur kopieren“ klicken,",
    "   dann in Spark: Einstellungen → Signaturen → Signatur erstellen → „HTML“ → einfügen → Speichern.",
    "Mails, die du im HQ beantwortest, bekommen die Signatur automatisch.",
  ].join("\n");
}

/** Text der Einrichtungs-Mail an die Person. Enthält den Einmal-Link, aber KEIN Passwort. */
export function einrichtungsMailHtml(p: { name: string; adresse: string; link: string; gueltigTage: number }): string {
  return mailHtml({
    titel: `Dein Postfach ${p.adresse}`,
    absaetze: [
      `Hallo ${p.name}, für dich gibt es jetzt das Postfach ${p.adresse}.`,
      "Schritt 1: Lege dein Passwort fest.",
      `Schritt 2: Richte das Postfach auf deinem Gerät ein.\nEingang (IMAP): ${MAIL_SERVER}, Port ${IMAP_PORT}, SSL/TLS\nAusgang (SMTP): ${MAIL_SERVER}, Port ${SMTP_PORT}, SSL/TLS\nBenutzername: ${p.adresse}`,
      "Apple Mail: das Profil (.mobileconfig) aus dem HQ installieren. Spark: siehe Anleitung im HQ.",
    ],
    knopf: { text: "Passwort festlegen", link: p.link },
    klein: [`Der Link gilt ${p.gueltigTage} Tage und nur einmal.`, "Das Passwort steht nie in dieser Mail und nirgends im HQ."],
  });
}

export function einrichtungsMailText(p: { name: string; adresse: string; link: string; gueltigTage: number }): string {
  return [
    `Hallo ${p.name},`,
    "",
    `für dich gibt es jetzt das Postfach ${p.adresse}.`,
    "",
    `1. Passwort festlegen (der Link gilt ${p.gueltigTage} Tage und nur einmal):`,
    `   ${p.link}`,
    "2. Danach das Postfach auf deinem Gerät einrichten:",
    `   Eingang (IMAP): ${MAIL_SERVER}, Port ${IMAP_PORT}, SSL/TLS`,
    `   Ausgang (SMTP): ${MAIL_SERVER}, Port ${SMTP_PORT}, SSL/TLS`,
    `   Benutzername: ${p.adresse}`,
    "   Apple Mail: das Profil (.mobileconfig) aus dem HQ installieren. Spark: siehe Anleitung im HQ.",
    "",
    "Das Passwort steht nie in dieser Mail und nirgends im HQ.",
    "Prepped HQ",
  ].join("\n");
}

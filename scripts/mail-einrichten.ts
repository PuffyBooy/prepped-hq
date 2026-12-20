/**
 * Einmalige Einrichtung des Mail-Servers aus dem HQ: `npm run mail:einrichten` (mail/README.md, Schritt 6).
 * Legt die Domain prepped.at in Stalwart an, stellt das Relay auf Brevo und gibt die DNS-Einträge von Stalwart aus.
 * Liest STALWART_URL, STALWART_ADMIN_TOKEN, BREVO_SMTP_USER, BREVO_SMTP_PASSWORT aus der .env. Gibt nie ein Passwort aus.
 * STAND: gegen einen echten Stalwart nicht geprüft (docs/MAIL.md, „Schnittstellen zu Stalwart“).
 */
import { DOMAIN } from "../lib/postfach-regeln";
import { dnsZoneLesen, domainSicherstellen, relayEinrichten, stalwartFehlt } from "../lib/integrationen/stalwart";

export async function mailEinrichten(env: NodeJS.ProcessEnv = process.env, log: (s: string) => void = console.log): Promise<void> {
  const fehlt = stalwartFehlt(env);
  if (fehlt) throw new Error(fehlt);
  const domainId = await domainSicherstellen(DOMAIN, env);
  log(`Domain ${DOMAIN} ist in Stalwart angelegt.`);
  if (env.BREVO_SMTP_USER && env.BREVO_SMTP_PASSWORT) {
    await relayEinrichten({ host: "smtp-relay.brevo.com", port: 587, benutzer: env.BREVO_SMTP_USER, passwort: env.BREVO_SMTP_PASSWORT }, env);
    log("Relay auf Brevo (smtp-relay.brevo.com:587) ist eingetragen.");
  } else {
    log("BREVO_SMTP_USER/BREVO_SMTP_PASSWORT fehlen in der .env: Relay wurde NICHT eingetragen.");
  }
  log("\nDNS-Einträge laut Stalwart (bei World4You setzen, siehe mail/README.md):\n");
  log(await dnsZoneLesen(domainId, env));
}

if (process.argv[1]?.endsWith("mail-einrichten.ts")) {
  mailEinrichten().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : "Unbekannter Fehler");
    process.exit(1);
  });
}

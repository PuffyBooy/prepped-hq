import { writeFileSync } from "node:fs";
import { zustandSchreiben } from "./zustand";
import { vorbereiten } from "./vorbereiten";

/** Läuft einmal vor allen Browser-Tests: Datenbank zurücksetzen, Alex und Jonas anlegen, Zustand schreiben */
export default async function setup() {
  const { alexPasswort, jonasPasswort } = await vorbereiten();
  zustandSchreiben({ alexPw: alexPasswort, jonasPw: jonasPasswort, links: {}, geheimnisse: {} });
  // Mail-Testdatei leeren (lib/mail.ts schreibt dort hinein, solange Brevo nicht verbunden ist)
  if (process.env.HQ_MAIL_TESTDATEI) writeFileSync(process.env.HQ_MAIL_TESTDATEI, "");
}

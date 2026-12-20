/**
 * Legt Alex als Owner an: `npm run owner:erstellen` (docs/ARCHITEKTUR.md, „Anmeldung und Konten“).
 * Fragt Name, E-Mail und Passwort ab; das Passwort wird beim Tippen nicht angezeigt und steht nie in einer Datei
 * oder im Shell-Verlauf. Für Skripte/Tests gehen auch OWNER_NAME, OWNER_MAIL und OWNER_PASSWORT aus der Umgebung.
 * Gibt es schon einen Owner, passiert nichts. Im Docker-Betrieb:
 *   docker compose run --rm hq-app node_modules/.bin/tsx scripts/owner-erstellen.ts
 */
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { schliesseDb } from "../lib/db";
import { Eingabefehler } from "../lib/team/fehler";
import { ownerErstellen } from "../lib/team/owner";

// Eine einzige Eingabe-Schnittstelle für alle Fragen (mehrere nacheinander verlieren sonst bei eingefügten Zeilen Eingaben)
let stumm = false;
const ausgabe = new Writable({
  write(stueck, _kodierung, weiter) {
    if (!stumm) process.stdout.write(stueck);
    weiter();
  },
});
const rl = createInterface({ input: process.stdin, output: ausgabe, terminal: Boolean(process.stdin.isTTY) });

const zeilen = rl[Symbol.asyncIterator]();

async function frage(text: string, geheim = false): Promise<string> {
  process.stdout.write(text);
  stumm = geheim;
  const naechste = await zeilen.next();
  const antwort = naechste.done ? "" : String(naechste.value);
  stumm = false;
  if (geheim) process.stdout.write("\n");
  return antwort.trim();
}

try {
  const name = process.env.OWNER_NAME ?? (await frage("Name (z. B. Alex Hoebe): "));
  const mail = process.env.OWNER_MAIL ?? (await frage("E-Mail (z. B. alex@prepped.at): "));
  let passwort = process.env.OWNER_PASSWORT;
  if (!passwort) {
    passwort = await frage("Passwort (mindestens 12 Zeichen, wird nicht angezeigt): ", true);
    const nochmal = await frage("Passwort wiederholen: ", true);
    if (passwort !== nochmal) throw new Eingabefehler("Die beiden Passwörter sind nicht gleich.");
  }
  await ownerErstellen({ mail, name, passwort });
  console.log(`Fertig: Owner-Konto für ${mail} angelegt. Jetzt unter /anmelden einloggen.`);
} catch (fehler) {
  if (fehler instanceof Eingabefehler) {
    console.error(fehler.message);
    process.exitCode = 1;
  } else {
    console.error("Das hat nicht geklappt:", fehler instanceof Error ? fehler.message : fehler);
    process.exitCode = 1;
  }
} finally {
  rl.close();
  await schliesseDb();
}

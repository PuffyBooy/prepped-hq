/**
 * hq-worker: dasselbe Image wie hq-app, kein Port (HQ_ROLLE=worker).
 * Arbeitet Hintergrund-Jobs aus der Tabelle `job` ab und führt später den Zeitplan aus (Kalender-Sync,
 * Fristen-Erinnerungen, Wochenbericht Mo 7:30, Mail-Abholung …). In Etappe 0 gibt es noch keine Job-Arten;
 * der Worker läuft, hält die Datenbank-Verbindung und meldet dem Docker-Healthcheck, dass er lebt.
 */
import { writeFileSync } from "node:fs";
import { verwaisteUploadsRaeumen } from "../lib/chat/dateien-platte";
import { schliesseDb } from "../lib/db";
import { abgelaufeneKontenSperren, abgelaufeneSperrenAufheben, aufraeumen } from "../lib/jobs/aufraeumen";
import { automationenLaufen } from "../lib/automationen/laufen";
import { fristenErinnern } from "../lib/fristen/erinnern";
import { googleEingerichtet } from "../lib/integrationen/google-kalender";
import { alleAbholen } from "../lib/postfach/eingang";
import { bereicheAbgleichenAlle, preppedAbgleichenAlle } from "../lib/installationen-abgleich";
import { socialAbgleichen } from "../lib/social/abgleich";
import { socialZahlenAbgleichen } from "../lib/social/zahlen";
import { videoVorratMelden } from "../lib/social/video-vorrat";
import { wochenberichtErzeugen } from "../lib/bericht/erzeugen";
import { releasesAbgleichen } from "../lib/releases/abgleich";
import { termineErinnern } from "../lib/kalender/erinnern";
import { alleAbgleichen } from "../lib/kalender/google-sync";
import { SYNC_ALLE_MS } from "../lib/kalender-regeln";
import { fehlerMelden } from "../lib/fehler/melden";
import { jobEinplanen, jobFehler, jobFertig, jobHolen, type Job } from "../lib/jobs/queue";

const LEBENSZEICHEN = process.env.HQ_WORKER_LEBT ?? "/tmp/worker-lebt";
const TAKT_MS = 5_000;

/** Job-Arten und ihre Funktionen. Jede Etappe trägt hier ihre Jobs ein. */
const JOBS: Record<string, (job: Job) => Promise<void>> = {
  // Etappe 1: Externe Konten sperren sich am Ablaufdatum selbst
  "konten-ablauf": async () => {
    const n = await abgelaufeneKontenSperren();
    if (n > 0) console.log(`Worker: ${n} Konto/Konten am Ablaufdatum gesperrt.`);
    const frei = await abgelaufeneSperrenAufheben();
    if (frei > 0) console.log(`Worker: ${frei} vorübergehende Sperre(n) aufgehoben.`);
  },
  aufraeumen: async () => aufraeumen(),
  // Etappe 3: Chat-Uploads, die nie an eine Nachricht gehängt wurden, nach 24 Stunden wegräumen
  "uploads-raeumen": async () => {
    const n = await verwaisteUploadsRaeumen();
    if (n > 0) console.log(`Worker: ${n} nicht gesendete Chat-Datei(en) weggeräumt.`);
  },
  // Etappe 5: Erinnerung 7 und 1 Tag vor einer Frist (idempotent, frühestens ab 7:00 Wiener Zeit)
  "fristen-erinnern": async () => {
    const n = await fristenErinnern();
    if (n > 0) console.log(`Worker: ${n} Fristen-Erinnerung(en) verschickt.`);
  },
  // Etappe 5: Erinnerung vor Terminen (idempotent über den Merkzettel `termin_erinnerung`)
  "termine-erinnern": async () => {
    const n = await termineErinnern();
    if (n > 0) console.log(`Worker: ${n} Termin-Erinnerung(en) verschickt.`);
  },
  // Etappe 7: neue Mails per JMAP holen (Rückfall alle 60 s), nur wenn Stalwart verbunden ist (sonst tut der Job nichts)
  "mail-abholen": async () => {
    const r = await alleAbholen();
    if (r.neu + r.fehler > 0) console.log(`Worker: Postfach: ${r.neu} neue Mail(s) aus ${r.adressen} Adresse(n)${r.fehler ? `, ${r.fehler} Fehler` : ""}.`);
    // Grund mit ins Protokoll (nur Fehlertexte ohne Zugangsdaten, wie in der Adressliste des HQ)
    for (const g of r.gruende) console.log(`Worker: Postfach-Fehler: ${g}`);
  },
  // Etappe 6: Kennzahlen, KI-Kosten und Server-Status von Prepped holen, Alarme auslösen (für jede Installation mit Schlüssel, Etappe 15; tut nichts ohne Schlüssel)
  "prepped-abgleich": async () => {
    const r = await preppedAbgleichenAlle();
    if (r.aktualisiert + r.alarme > 0) console.log(`Worker: Prepped: ${r.aktualisiert} Quelle(n) aktualisiert, ${r.alarme} Alarm(e) gemeldet.`);
  },
  // Etappe 8: Meldungen (24-Stunden-Alarm), Schulanfragen (ins Postfach), Wünsche (Stimmen); tut nichts ohne Schlüssel, für jede Installation
  "bereiche-abgleich": async () => {
    const r = await bereicheAbgleichenAlle();
    if (r.alarme + r.schulAnfragenNeu + r.wuenscheNeu > 0) console.log(`Worker: Bereiche: ${r.alarme} Meldungs-Alarm(e), ${r.schulAnfragenNeu} neue Schulanfrage(n), ${r.wuenscheNeu} neue(r) Wunsch/Wünsche.`);
  },
  // Etappe 9: Status und Summen geplanter Posts aus Buffer lesen; tut nichts ohne BUFFER_TOKEN
  "social-abgleich": async () => {
    await socialAbgleichen();
  },
  // Aufrufe, Likes und Kommentare aller veröffentlichten Buffer-Posts lesen; tut nichts ohne BUFFER_TOKEN und BUFFER_ORGANISATION
  "social-zahlen": async () => {
    const r = await socialZahlenAbgleichen();
    if (r.fehler) console.warn(`Worker: Social-Zahlen: ${r.fehler}`);
  },
  // Warnung, wenn die Videodatenbank fast leer ist (höchstens eine Meldung je Person und 20 Stunden)
  "video-vorrat": async () => {
    const n = await videoVorratMelden();
    if (n > 0) console.log(`Worker: ${n} Warnung(en) zum Videovorrat verschickt.`);
  },
  // Etappe 10: gemergte PRs und Tags aus GitHub lesen (nur lesen, nie posten); tut nichts ohne GITHUB_TOKEN
  "releases-abgleich": async () => {
    const r = await releasesAbgleichen();
    if (r.neu > 0) console.log(`Worker: Releases: ${r.neu} neue Änderung(en) aus GitHub.`);
    if (r.fehler) console.warn(`Worker: Releases: ${r.fehler}`);
  },
  // Etappe 10: Wochenbericht als ENTWURF (Standard Montag 7:30, Wien), feste Vorlage ohne KI; geht nie von selbst nach außen
  "wochenbericht-erzeugen": async () => {
    const r = await wochenberichtErzeugen();
    if (r.erzeugt) console.log("Worker: Wochenbericht-Entwurf erstellt.");
  },
  // Etappe 16: Morgenbriefing (werktags ab 7:30), Sentry-Fehler als Aufgabe, KI-Budget-Warnung; je Person eingeschaltet, idempotent, nichts nach außen
  automationen: async () => {
    const r = await automationenLaufen();
    if (r.briefings + r.aufgaben + r.warnungen > 0) console.log(`Worker: Automationen: ${r.briefings} Briefing(s), ${r.aufgaben} Fehler-Aufgabe(n), ${r.warnungen} Budget-Warnung(en).`);
  },
  // Etappe 5: Abgleich mit Google Kalender, nur wenn Google eingerichtet ist (sonst tut der Job nichts)
  "google-sync": async () => {
    if (!googleEingerichtet()) return;
    const r = await alleAbgleichen();
    if (r.personen + r.fehler > 0) console.log(`Worker: Google-Abgleich für ${r.personen} Person(en): ${r.geschrieben} geschrieben, ${r.geloescht} gelöscht, ${r.gelesen} gelesen, ${r.entfernt} entfernt${r.fehler ? `, ${r.fehler} Fehler` : ""}.`);
    // Grund mit ins Protokoll (nur Fehlertexte ohne Zugangsdaten, wie in der Adressliste des HQ)
    for (const g of r.gruende) console.log(`Worker: Postfach-Fehler: ${g}`);
  },
};

/** Zeitplan: Jede Art läuft alle `alleMs`. Ein Lauf entsteht nur, wenn nicht schon einer wartet oder läuft. */
const ZEITPLAN: { art: string; alleMs: number }[] = [
  { art: "konten-ablauf", alleMs: 60_000 },
  { art: "aufraeumen", alleMs: 24 * 60 * 60_000 },
  { art: "uploads-raeumen", alleMs: 60 * 60_000 },
  { art: "fristen-erinnern", alleMs: 10 * 60_000 },
  { art: "termine-erinnern", alleMs: 60_000 },
  // alle 4 Minuten: höchstens 5 Minuten, bis ein Termin in Google (oder im HQ) steht
  { art: "google-sync", alleMs: SYNC_ALLE_MS },
  { art: "mail-abholen", alleMs: 60_000 },
  { art: "prepped-abgleich", alleMs: 5 * 60_000 },
  { art: "bereiche-abgleich", alleMs: 5 * 60_000 },
  { art: "social-abgleich", alleMs: 10 * 60_000 },
  // Buffer aktualisiert die Zahlen etwa täglich, stündlich reicht
  { art: "social-zahlen", alleMs: 60 * 60_000 },
  { art: "video-vorrat", alleMs: 30 * 60_000 },
  // höchstens 5 Minuten, bis ein neuer Merge in Prepped unter Releases steht (Ziel: innerhalb von 10 Minuten)
  { art: "releases-abgleich", alleMs: 5 * 60_000 },
  { art: "wochenbericht-erzeugen", alleMs: 10 * 60_000 },
  // alle 5 Minuten: Das Morgenbriefing kommt höchstens 5 Minuten nach 7:30 (je Person und Tag nur einmal)
  { art: "automationen", alleMs: 5 * 60_000 },
];
const zuletzt = new Map<string, number>();

let beenden = false;
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    console.log(`Worker: ${signal} erhalten, beende nach dem laufenden Job.`);
    beenden = true;
  });
}

const warten = (ms: number) => new Promise((r) => setTimeout(r, ms));

function lebenszeichen() {
  try {
    writeFileSync(LEBENSZEICHEN, String(Date.now()));
  } catch {
    // nur für den Healthcheck; ein Fehler hier darf den Worker nicht stoppen
  }
}

process.on("unhandledRejection", (grund) => void fehlerMelden(grund, { quelle: "worker", route: "unhandledRejection" }));
console.log("Worker gestartet.");
lebenszeichen();

while (!beenden) {
  try {
    for (const eintrag of ZEITPLAN) {
      if (Date.now() - (zuletzt.get(eintrag.art) ?? 0) < eintrag.alleMs) continue;
      zuletzt.set(eintrag.art, Date.now());
      await jobEinplanen(eintrag.art);
    }
    const job = await jobHolen();
    lebenszeichen();
    if (!job) {
      await warten(TAKT_MS);
      continue;
    }
    const funktion = JOBS[job.art];
    if (!funktion) {
      console.error(`Worker: unbekannte Job-Art „${job.art}“ (${job.id}).`);
      await jobFehler(job.id, Number.MAX_SAFE_INTEGER);
      continue;
    }
    try {
      await funktion(job);
      await jobFertig(job.id);
    } catch (fehler) {
      console.error(`Worker: Job ${job.art} (${job.id}) fehlgeschlagen:`, fehler);
      void fehlerMelden(fehler, { quelle: "worker", route: `job:${job.art}` });
      await jobFehler(job.id, job.versuche);
    }
  } catch (fehler) {
    // Datenbank kurz weg: nicht abstürzen, später nochmal versuchen
    // drizzle verpackt den eigentlichen Datenbank-Fehler in `cause`; nur die Ursache zeigen, nie die Abfrage-Parameter
    const ursache = fehler instanceof Error && fehler.cause instanceof Error ? fehler.cause : fehler;
    const text = ursache instanceof Error ? ursache.message : String(ursache);
    console.error("Worker: Fehler im Takt (Datenbank erreichbar? Migration gelaufen?):", text.split("\n")[0]);
    void fehlerMelden(ursache, { quelle: "worker", route: "takt" });
    await warten(TAKT_MS);
  }
}

await schliesseDb();
console.log("Worker beendet.");

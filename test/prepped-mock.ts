import {
  AKTIONEN_V2, meldungEntscheidenEingabeSchema, PFADE, PFADE_V2, schulZugangVerlaengernEingabeSchema, umfrageEingabeSchema, umfrageStatusEingabeSchema, wunschLiveEingabeSchema,
  type AktionsName, type AktionV2Name,
} from "@/lib/prepped-vertrag";

/**
 * Nachgebautes Prepped für Tests: antwortet so, wie docs/PREPPED-SCHNITTSTELLE.md es beschreibt. Merkt sich jeden Aufruf (mit Kopfzeilen und
 * Body). KEIN Beweis, dass das echte Prepped so antwortet (die Prepped-Seite ist noch nicht gebaut). Alle Daten sind erfunden.
 */
export type Aufruf = { methode: string; pfad: string; query: Record<string, string>; kopf: Record<string, string>; body: unknown };

export const SCHLUESSEL = "hq_test_schluessel_nur_fuer_tests";

const tag = (n: number) => new Date(Date.UTC(2026, 11, 20 - n)).toISOString().slice(0, 10);
export const verlauf = (n: number, f: (i: number) => number) => Array.from({ length: n }, (_, i) => ({ tag: tag(n - 1 - i), n: f(i) }));

export const KENNZAHLEN = {
  zeitraumTage: 30,
  konten: { gesamt: 2900, neu: 41, verlauf: verlauf(7, (i) => 4 + i) },
  aktiv: { dau: 340, wau: 900, mau: 1500, verlauf: verlauf(7, (i) => 300 + i * 5) },
  northStar: { wert: 212, vorwoche: 190, verlauf: [{ woche: "2026-12-07", n: 190 }, { woche: "2026-12-14", n: 212 }] },
  retentionW4: 0.31,
  lernseiten: { summe: 420, verlauf: verlauf(7, () => 60) },
  uebungen: { summe: 5100 },
  uploadZuUebung: 0.64,
  kiKosten: { summe: 38.2, jeAktiv: 0.025 },
  fehlerrate: 0.012,
  offeneSchulAnfragen: 3,
};

export const KI_KOSTEN = {
  waehrung: "EUR" as const,
  woche: { summe: 38.2, vorwoche: 29.2 },
  heute: { erklaerung: 4.5, uebung: 1.2 },
  funktionen: [
    { schluessel: "erklaerung", name: "Erklärung", aufrufe: 1200, durchschnitt: 0.02, summe: 24, trend: 0.31, p50Ms: 900, p95Ms: 2400, fehlerrate: 0.01 },
    { schluessel: "uebung", name: "Übungen erzeugen", aufrufe: 800, durchschnitt: 0.017, summe: 14.2, trend: null, p50Ms: null, p95Ms: null, fehlerrate: 0.02 },
  ],
  tage: [{ tag: "2026-12-19", summe: 5.4 }],
  monate: [{ monat: "2026-11", summe: 120.5 }, { monat: "2026-12", summe: 80 }],
  fehlgeschlagen: { anzahl7Tage: 2, letzte: [{ zeit: "2026-12-19T10:00:00Z", funktion: "Übungen erzeugen", grund: "Zeitüberschreitung" }] },
};

export const SERVER = {
  server: { name: "oci-prepped-1", beschreibung: "Oracle Cloud Frankfurt, ARM" },
  installationen: [{ schluessel: "prepped", name: "prepped.at", rolle: "Lernplattform", status: "ok" as const, version: "v2026.12.16", uptime30Tage: 0.9996, antwortMs: 120, letztesUpdate: "2026-12-16T18:00:00Z" }],
  auslastung: { cpu: { prozent: 21, verlauf24h: [20, 22, 21] }, ram: { prozent: 62, verlauf24h: [60, 62, 63] }, platte: { prozent: 41, verlauf24h: [41, 41, 41] } },
  container: [{ name: "prepped-app", bild: "ghcr.io/puffybooy/prepped", status: "ok" as const, statusText: "läuft", ramMb: 480, neustarts: 0 }],
  updates: [{ zeit: "2026-12-16T18:00:00Z", stand: "a1b2c3d", aenderung: "Chat-Fix", pruefungen: "Tests grün", dauerSek: 94, ergebnis: "ok" as const }],
  backups: { letztes: { zeit: "2026-12-20T02:30:00Z", groesseMb: 312.5, offsite: true } },
  dienste: [{ name: "Datenbank", status: "ok" as const, text: "antwortet" }],
};

export const KONTO = {
  id: "k-2481", nummer: "#2481", benutzername: "lernfuchs", rolle: "schueler" as const, altersgruppe: "ab14" as const, status: "aktiv" as const,
  schule: { id: "s-1", name: "Muster-Gymnasium", form: "AHS" as const }, plan: "gratis", seit: "2026-09-01T08:00:00Z", zuletztAktiv: "2026-12-19T17:00:00Z",
};
export const KONTO_U14 = { ...KONTO, id: "k-77", nummer: "#77", benutzername: "kleinerfuchs", altersgruppe: "u14" as const };
export const NUTZUNG = { lernseiten: 12, uebungen: 140, uploads: 3, tutorAnfragenWoche: 20, tutorLimitTag: 30, tutorHeute: 4 };

export const DATENSCHUTZ = {
  anfragen: [
    { id: "ds-1", art: "auskunft" as const, eingang: "2026-12-01T09:00:00Z", status: "offen" as const, erledigtAm: null, kontoId: "k-2481", kontoNummer: "#2481", identitaetGeprueft: false, unter14: false },
    { id: "ds-2", art: "loeschung" as const, eingang: "2026-11-10T09:00:00Z", status: "offen" as const, erledigtAm: null, kontoId: "k-77", kontoNummer: "#77", identitaetGeprueft: true, unter14: true },
    { id: "ds-3", art: "export" as const, eingang: "2026-11-01T09:00:00Z", status: "erledigt" as const, erledigtAm: "2026-11-05T09:00:00Z", kontoId: null, kontoNummer: null, identitaetGeprueft: true, unter14: false },
  ],
};

// ---------- Version 2 (Etappe 8): alle Daten erfunden ----------

const vor = (stunden: number) => new Date(Date.UTC(2026, 11, 20, 10, 0, 0) - stunden * 3_600_000).toISOString();

export const MELDUNGEN = {
  meldungen: [
    { id: "m-1", nummer: "M-1042", art: "upload" as const, grund: "Unangemessener Inhalt", von: "system" as const, schule: { name: "Muster-Gymnasium", form: "AHS" as const }, gemeldetAm: vor(5), status: "offen" as const, vorpruefungGesperrt: true, adminPfad: "/admin/meldungen/m-1" },
    { id: "m-2", nummer: "M-1043", art: "kommentar" as const, grund: "Beleidigung", von: "schueler" as const, schule: null, gemeldetAm: vor(21), status: "offen" as const, vorpruefungGesperrt: false, adminPfad: "/admin/meldungen/m-2" },
    { id: "m-3", nummer: "M-1040", art: "name" as const, grund: "Spam", von: "lehrkraft" as const, schule: { name: "Muster-HTL", form: "HTL" as const }, gemeldetAm: vor(70), status: "entschieden" as const, vorpruefungGesperrt: false, adminPfad: "/admin/meldungen/m-3" },
  ],
};
export const SCHUL_ANFRAGEN = {
  anfragen: [
    { id: "sa-1", schule: "BORG Beispielstadt", ort: "Beispielstadt", schulform: "BORG" as const, bundesland: "Steiermark", ansprechperson: "Frau Muster", funktion: "Lehrerin Deutsch", kontaktMail: "muster@borg-beispiel.example", nachricht: "Wir möchten Prepped im Frühjahr testen.", klassen: 3, eingang: vor(30), preppedSchuleId: null },
    { id: "sa-2", schule: "HAK Probehausen", ort: "Probehausen", schulform: "HAK" as const, bundesland: "Oberösterreich", ansprechperson: "Herr Probe", funktion: "Direktor", kontaktMail: "probe@hak-probe.example", nachricht: "", klassen: null, eingang: vor(3), preppedSchuleId: "ps-9" },
  ],
};
export const SCHUL_ZUGAENGE = {
  schulen: [
    { id: "ps-1", name: "Muster-Gymnasium", form: "AHS" as const, zugangscode: "MUSTER-27", klassen: 6, lizenzBis: "2027-08-31", nutzerAktiv: 120, nutzerGesamt: 168 },
    { id: "ps-2", name: "Muster-HTL", form: "HTL" as const, zugangscode: "HTL-27", klassen: 2, lizenzBis: "2028-08-31", nutzerAktiv: 40, nutzerGesamt: 52 },
  ],
};
export const WUENSCHE = {
  wuensche: [
    { id: "w-1", text: "Ich möchte Lernkarten exportieren können.", rolle: "schueler" as const, stimmen: 42, zeit: vor(200) },
    { id: "w-2", text: "Eine Klassenübersicht für Lehrkräfte.", rolle: "lehrkraft" as const, stimmen: 17, zeit: vor(100) },
  ],
};
const REGELN = { mindestAlter: 14 as const, nurMitZustimmung: true as const, anonym: true as const, aufbewahrungMonate: 12 as const, proPersonSperreTage: 14 as const };
export const UMFRAGEN = {
  umfragen: [
    {
      id: "u-1", name: "Wie gefällt dir der Tutor?", ausloeser: "nach_tutor_chat" as const, zielgruppe: "schueler_ab14" as const, anteilMax: 0.1, von: "2026-12-10T08:00:00Z", bis: "2026-12-24T08:00:00Z",
      status: "aktiv" as const, gezeigt: 400, antworten: 120, ...REGELN,
      fragen: [
        { typ: "skala" as const, text: "Wie hilfreich war der Tutor?", ergebnis: { typ: "skala" as const, verteilung: [5, 10, 30, 45, 30], schnitt: 3.8 } },
        { typ: "freitext" as const, text: "Was fehlt dir?", ergebnis: { typ: "freitext" as const, antworten: ["Mehr Beispiele bitte.", "Eine Lernkarten-Funktion."] } },
      ],
    },
  ],
};

export type MockOptionen = {
  schluessel?: string;
  /** überschreibt Antworten je Pfad (Objekt = daten, Funktion = eigene Response) */
  antworten?: Record<string, unknown | ((a: Aufruf) => Response)>;
  aktionFehler?: AktionsName | AktionV2Name | "alle";
  /** Nutzung auch bei unter 14 schicken (Prepped-Fehler), um die Absicherung im HQ zu prüfen */
  u14MitNutzung?: boolean;
  /** schickt zusätzliche Felder mit (Mail, Inhalt), die das HQ verwerfen muss */
  zusatzFelder?: boolean;
};

export function neuesPreppedMock(opt: MockOptionen = {}) {
  const aufrufe: Aufruf[] = [];
  const schluessel = opt.schluessel ?? SCHLUESSEL;
  const handler = async (url: string, init?: RequestInit): Promise<Response> => {
    const u = new URL(url);
    const kopf = Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]));
    const a: Aufruf = { methode: init?.method ?? "GET", pfad: u.pathname, query: Object.fromEntries(u.searchParams), kopf, body: init?.body ? JSON.parse(String(init.body)) : null };
    aufrufe.push(a);
    if (kopf.authorization !== `Bearer ${schluessel}`) return Response.json({ fehler: { code: "schluessel_ungueltig" } }, { status: 401 });
    const eigene = opt.antworten?.[a.pfad];
    if (typeof eigene === "function") return (eigene as (x: Aufruf) => Response)(a);
    const stand = "2026-12-20T10:00:00Z";
    const ok = (daten: unknown) => Response.json({ stand, daten });
    if (eigene !== undefined) return ok(eigene);
    if (a.pfad === PFADE.kennzahlen) return ok({ ...KENNZAHLEN, zeitraumTage: Number(a.query.tage ?? 30) });
    if (a.pfad === PFADE.kiKosten) return ok(KI_KOSTEN);
    if (a.pfad === PFADE.server) return ok(SERVER);
    if (a.pfad === PFADE.datenschutz) return ok(DATENSCHUTZ);
    if (a.pfad === PFADE.konten) return ok({ gesamt: 2, seite: 1, proSeite: 50, konten: [KONTO, KONTO_U14].map((k) => (opt.zusatzFelder ? { ...k, email: "schueler@example.at" } : k)) });
    const m = /\/konten\/([^/]+)$/.exec(a.pfad);
    if (m) {
      const k = decodeURIComponent(m[1]!) === KONTO_U14.id ? KONTO_U14 : KONTO;
      return ok({ ...k, nutzung: k.altersgruppe === "u14" && !opt.u14MitNutzung ? null : NUTZUNG, notfallEinsichtAktiv: false, ...(opt.zusatzFelder ? { email: "schueler@example.at", tutorChat: ["Hallo"] } : {}) });
    }
    if (a.pfad === PFADE_V2.meldungen) return ok(MELDUNGEN);
    if (a.pfad === PFADE_V2.schulAnfragen) return ok(SCHUL_ANFRAGEN);
    if (a.pfad === PFADE_V2.schulZugaenge) return ok(SCHUL_ZUGAENGE);
    if (a.pfad === PFADE_V2.wuensche) return ok(WUENSCHE);
    if (a.pfad === PFADE_V2.umfragen) return ok(UMFRAGEN);
    const akt = /\/aktionen\/([a-z-]+)$/.exec(a.pfad);
    if (akt && (AKTIONEN_V2 as readonly string[]).includes(akt[1]!)) {
      // wie Prepped: die Eingabe gegen den Vertrag prüfen, sonst 400
      const name = akt[1] as AktionV2Name;
      const schema = { "meldung-entscheiden": meldungEntscheidenEingabeSchema, "schul-zugang-verlaengern": schulZugangVerlaengernEingabeSchema, "wunsch-live": wunschLiveEingabeSchema, "umfrage-anlegen": umfrageEingabeSchema, "umfrage-status": umfrageStatusEingabeSchema }[name];
      if (!schema.safeParse(a.body).success) return Response.json({ fehler: { code: "eingabe", text: "Eingabe passt nicht zum Vertrag" } }, { status: 400 });
      if (opt.aktionFehler === "alle" || (opt.aktionFehler as string) === name) return Response.json({ fehler: { code: "abgelehnt", text: "Aktion abgelehnt" } }, { status: 409 });
      if (name === "schul-zugang-verlaengern") return ok({ ok: true, lizenzBis: (a.body as { lizenzBis: string }).lizenzBis });
      if (name === "wunsch-live") return ok({ ok: true, empfaenger: 42 });
      if (name === "umfrage-anlegen") return ok({ ok: true, umfrageId: "u-neu" });
      return ok({ ok: true });
    }
    if (akt) {
      if (opt.aktionFehler === "alle" || opt.aktionFehler === akt[1]) return Response.json({ fehler: { code: "abgelehnt", text: "Aktion abgelehnt" } }, { status: 409 });
      if (akt[1] === "notfall-einsicht-start") {
        const dauer = (a.body as { dauerMin?: number }).dauerMin ?? 30;
        return ok({ ok: true, einsichtId: "e-1", bis: new Date(Date.now() + dauer * 60_000).toISOString(), adminPfad: "/admin/einsicht/e-1" });
      }
      return ok({ ok: true });
    }
    return Response.json({ fehler: { code: "nicht_gefunden" } }, { status: 404 });
  };
  return { handler, aufrufe, schluessel };
}

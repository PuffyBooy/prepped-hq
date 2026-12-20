import { PFADE, type AktionsName } from "@/lib/prepped-vertrag";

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

export type MockOptionen = {
  schluessel?: string;
  /** überschreibt Antworten je Pfad (Objekt = daten, Funktion = eigene Response) */
  antworten?: Record<string, unknown | ((a: Aufruf) => Response)>;
  aktionFehler?: AktionsName | "alle";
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
    const akt = /\/aktionen\/([a-z-]+)$/.exec(a.pfad);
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

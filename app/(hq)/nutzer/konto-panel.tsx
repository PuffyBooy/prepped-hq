"use client";

import { useCallback, useEffect, useState } from "react";
import { Fehlerzustand, Ladezustand } from "@/components/leerzustand";
import { Quellenhinweis } from "@/components/quellenhinweis";
import { Status } from "@/components/status";
import { datumKurz, datumZeit, uhrzeit } from "@/lib/datum";
import type { KontoPanel } from "@/lib/nutzer/lesen";
import { ALTER_NAME, KONTO_STATUS_NAME, ROLLE_NAME } from "@/lib/nutzer-regeln";
import { NOTFALL_GRUND_MIN, NOTFALL_MAX_MIN, NOTFALL_STANDARD_MIN, KONTO_AKTION_NAME, type KontoAktion } from "@/lib/zahlen-regeln";
import { einsichtBeendenAktion, einsichtStartenAktion, kontoAktionAktion, kontoPanelAktion } from "./aktionen";

const BESCHREIBUNG: Record<KontoAktion, string> = {
  "passwort-link": "Schickt der Person einen Link zum Zurücksetzen des Passworts an ihre Konto-Mail (bei unter 14 an die Eltern-Mail).",
  sperren: "Sperrt das Konto: Die Person kann sich nicht mehr anmelden.",
  entsperren: "Hebt die Sperre auf.",
  "tutor-limit": "Ändert, wie viele Tutor-Anfragen das Konto pro Tag stellen darf.",
};

/** Panel eines Kontos: Stammdaten, Nutzung (nur Zahlen), private Inhalte (gesperrt), Aktionen mit Bestätigung, Protokoll */
export function KontoPanelInhalt({ kontoId }: { kontoId: string }) {
  const [panel, setPanel] = useState<KontoPanel | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [aktion, setAktion] = useState<KontoAktion | null>(null);
  const [grund, setGrund] = useState("");
  const [limit, setLimit] = useState("");
  const [einsichtFrage, setEinsichtFrage] = useState(false);
  const [dauer, setDauer] = useState(String(NOTFALL_STANDARD_MIN));
  const [bestaetigt, setBestaetigt] = useState(false);

  const laden = useCallback(async () => {
    const a = await kontoPanelAktion({ kontoId });
    if (a.ok) setPanel(a.panel); else setFehler(a.fehler);
  }, [kontoId]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- Daten laden beim Öffnen des Panels (wie im Postfach)
  useEffect(() => { void laden(); }, [laden]);

  if (fehler) return <Fehlerzustand text={fehler} />;
  if (!panel) return <Ladezustand />;
  const a = panel.antwort;
  if (a.zustand !== "ok") return <Quellenhinweis name="Prepped" quelle={a} />;
  const k = a.daten;

  async function ausfuehren() {
    if (!aktion) return;
    const r = await kontoAktionAktion({ aktion, kontoId, bestaetigt: true, grund: grund.trim() || undefined, tutorLimitTag: aktion === "tutor-limit" ? Number(limit) : undefined });
    setMeldung(r.ok ? r.hinweis : r.fehler);
    if (r.ok) { setAktion(null); setGrund(""); setLimit(""); await laden(); }
  }
  async function einsichtStarten() {
    const r = await einsichtStartenAktion({ kontoId, grund: grund.trim(), dauerMin: Number(dauer), bestaetigt: true });
    setMeldung(r.ok ? "Die Einsicht ist geöffnet." : r.fehler);
    if (r.ok) { setEinsichtFrage(false); setGrund(""); setBestaetigt(false); await laden(); }
  }
  async function einsichtBeenden(id: string) {
    const r = await einsichtBeendenAktion({ id });
    setMeldung(r.ok ? "Die Einsicht ist beendet." : r.fehler);
    if (r.ok) await laden();
  }
  const aktive = panel.aktiveEinsicht;
  const grundOk = grund.trim().length >= NOTFALL_GRUND_MIN;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {meldung ? <div role="status" className="meldung">{meldung}</div> : null}

      <section aria-labelledby="kp-stamm">
        <h3 id="kp-stamm">Stammdaten</h3>
        <dl className="nu-feldliste">
          <dt>Benutzername</dt><dd>{k.benutzername}</dd>
          <dt>Nummer</dt><dd>{k.nummer}</dd>
          <dt>Rolle</dt><dd>{ROLLE_NAME[k.rolle]}</dd>
          <dt>Alter</dt><dd>{ALTER_NAME[k.altersgruppe]}</dd>
          <dt>Schule</dt><dd>{k.schule ? `${k.schule.name} (${k.schule.form})` : "–"}</dd>
          <dt>Plan</dt><dd>{k.plan}</dd>
          <dt>Status</dt><dd>{KONTO_STATUS_NAME[k.status]}</dd>
          <dt>Seit</dt><dd>{datumKurz(k.seit)}</dd>
          <dt>Zuletzt aktiv</dt><dd>{k.zuletztAktiv ? datumZeit(k.zuletztAktiv) : "–"}</dd>
        </dl>
      </section>

      <section aria-labelledby="kp-nutzung">
        <h3 id="kp-nutzung">Nutzung (nur Zahlen)</h3>
        {k.nutzung ? (
          <dl className="nu-feldliste">
            <dt>Lernseiten</dt><dd>{k.nutzung.lernseiten}</dd>
            <dt>Übungen</dt><dd>{k.nutzung.uebungen}</dd>
            <dt>Uploads</dt><dd>{k.nutzung.uploads}</dd>
            <dt>Tutor-Anfragen (Woche)</dt><dd>{k.nutzung.tutorAnfragenWoche}</dd>
            <dt>Tutor heute / Limit</dt><dd>{k.nutzung.tutorHeute} / {k.nutzung.tutorLimitTag}</dd>
          </dl>
        ) : <p className="nb">Nutzungsdaten zeigt das HQ bei Konten unter 14 nicht.</p>}
      </section>

      <section aria-labelledby="kp-privat">
        <h3 id="kp-privat">Private Inhalte</h3>
        <div className="nu-sperre">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" style={{ flex: "0 0 auto", marginTop: 2 }}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
          <span>Lernseiten, Tutor-Chats und Uploads sind hier gesperrt. Ausnahme ist nur die Notfall-Einsicht durch den Owner: mit Grund, zeitlich begrenzt und protokolliert, geöffnet im Prepped-Admin (nicht im HQ).</span>
        </div>
        {aktive ? (
          <div className="zh-banner" data-art="warnung" style={{ marginTop: 8 }}>
            <Status art="warnung">Einsicht aktiv</Status>
            <span>bis {uhrzeit(aktive.bis)}, geöffnet von {aktive.vonName}</span>
            {aktive.adminPfad ? <a className="kn" href={aktive.adminPfad} target="_blank" rel="noreferrer noopener">Im Prepped-Admin ansehen ↗</a> : null}
            <button type="button" className="kn" onClick={() => void einsichtBeenden(aktive.id)}>Einsicht jetzt beenden</button>
          </div>
        ) : panel.istOwner ? (
          einsichtFrage ? (
            <form style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }} onSubmit={(e) => { e.preventDefault(); void einsichtStarten(); }}>
              <label className="zh-felder"><span>Grund (Pflicht, mindestens {NOTFALL_GRUND_MIN} Zeichen)</span><textarea className="eing" rows={3} value={grund} onChange={(e) => setGrund(e.target.value)} maxLength={500} /></label>
              <label className="zh-felder"><span>Dauer</span><select className="eing" value={dauer} onChange={(e) => setDauer(e.target.value)}>{[15, NOTFALL_STANDARD_MIN, 60, NOTFALL_MAX_MIN].map((m) => <option key={m} value={m}>{m} Minuten</option>)}</select></label>
              <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={bestaetigt} onChange={(e) => setBestaetigt(e.target.checked)} /> Ich bestätige: Das ist ein Notfall. Die Einsicht wird im HQ und in Prepped protokolliert.</label>
              <span style={{ display: "flex", gap: 8 }}>
                <button type="submit" className="kn voll" disabled={!grundOk || !bestaetigt}>Einsicht öffnen</button>
                <button type="button" className="kn" onClick={() => setEinsichtFrage(false)}>Abbrechen</button>
              </span>
            </form>
          ) : <p style={{ margin: "8px 0 0" }}><button type="button" className="kn" onClick={() => { setEinsichtFrage(true); setAktion(null); setGrund(""); }}>Notfall-Einsicht anfragen</button></p>
        ) : null}
        {panel.istOwner && panel.einsichten.length > 0 ? (
          <ul className="nb" style={{ margin: "8px 0 0", paddingLeft: 18 }}>
            {panel.einsichten.map((e) => <li key={e.id}>{datumZeit(e.gestartetAm)}: {e.grund} ({e.aktiv ? "läuft" : e.beendetAm ? "beendet" : "abgelaufen"})</li>)}
          </ul>
        ) : null}
      </section>

      <section aria-labelledby="kp-aktionen">
        <h3 id="kp-aktionen">Aktionen</h3>
        {panel.aktionen.length === 0 ? <p className="nb">Du darfst hier nichts ändern.</p> : (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {panel.aktionen.filter((x) => (x === "sperren" ? k.status !== "gesperrt" : x === "entsperren" ? k.status === "gesperrt" : true)).map((x) => (
              <button key={x} type="button" className="kn" aria-pressed={aktion === x} onClick={() => { setAktion(x); setEinsichtFrage(false); setGrund(""); setMeldung(null); }}>{KONTO_AKTION_NAME[x]}</button>
            ))}
          </div>
        )}
        {aktion ? (
          <form style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); void ausfuehren(); }}>
            <p style={{ margin: 0 }}><strong>{KONTO_AKTION_NAME[aktion]}</strong> für {k.nummer}? {BESCHREIBUNG[aktion]}</p>
            {aktion === "sperren" || aktion === "entsperren" ? <label className="zh-felder"><span>Grund (Pflicht)</span><input className="eing" value={grund} onChange={(e) => setGrund(e.target.value)} maxLength={500} /></label> : null}
            {aktion === "tutor-limit" ? <label className="zh-felder"><span>Neue Anfragen pro Tag</span><input className="eing" inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value)} /></label> : null}
            <span style={{ display: "flex", gap: 8 }}>
              <button type="submit" className="kn voll">Bestätigen</button>
              <button type="button" className="kn" onClick={() => setAktion(null)}>Abbrechen</button>
            </span>
          </form>
        ) : null}
        <p className="nb" style={{ marginTop: 10 }}>Export und Löschung von Konten laufen im Prepped-Admin.</p>
      </section>

      <section aria-labelledby="kp-log">
        <h3 id="kp-log">Protokoll</h3>
        {panel.protokoll.length === 0 ? <p className="nb">Noch nichts für dieses Konto.</p> : <ul className="nb" style={{ margin: 0, paddingLeft: 18 }}>{panel.protokoll.map((p) => <li key={p.id}>{datumZeit(p.zeit)}: {p.was} ({p.wer})</li>)}</ul>}
      </section>
    </div>
  );
}

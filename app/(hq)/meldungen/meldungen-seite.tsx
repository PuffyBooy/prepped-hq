"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createPortal } from "react-dom";
import { Seitenpanel } from "@/components/dialog";
import { useKopfplatz } from "@/components/kopfplatz";
import { Quellenhinweis } from "@/components/quellenhinweis";
import { Seitenkopf } from "@/components/seitenkopf";
import { Status, type StatusArt } from "@/components/status";
import { Tabelle } from "@/components/tabelle";
import { datumZeit } from "@/lib/datum";
import type { MeldungenSeite as Daten, MeldungZeile } from "@/lib/meldungen/lesen";
import {
  ANTWORT_VORLAGEN, ART_NAME, ENTSCHEIDUNG_KNOPF, ENTSCHEIDUNG_NAME, ENTSCHEIDUNG_WIRKUNG, GRUND_MIN, MODERATIONSREGELN, NOTFALL_TEXT, STATUS_NAME, VON_NAME, brauchtGrund,
} from "@/lib/meldungen-regeln";
import { MELDUNG_ARTEN, MELDUNG_ENTSCHEIDUNGEN, type MeldungEntscheidung } from "@/lib/prepped-vertrag";
import { entscheidenAktion, inhaltAnsehenAktion, naechsteAktion, notfallAktion, uebernehmenAktion, zustaendigAktion } from "./aktionen";

const FRIST_ART: Record<MeldungZeile["fristStufe"], StatusArt> = { erledigt: "ok", ueberfaellig: "kritisch", bald: "warnung", ok: "neutral" };

export function MeldungenSeite({ daten }: { daten: Daten }) {
  const router = useRouter();
  const kopfplatz = useKopfplatz();
  const [offen, setOffen] = useState<string | null>(null);
  const [filterOffen, setFilterOffen] = useState(false);
  const [art, setArt] = useState("");
  const [zust, setZust] = useState("");
  const [nurGesperrt, setNurGesperrt] = useState(false);
  const [mitErledigt, setMitErledigt] = useState(false);
  const [meldung, setMeldung] = useState<string | null>(null);

  const zeilen = daten.zeilen.filter((m) =>
    (mitErledigt || m.fristStufe !== "erledigt") && (!art || m.art === art) && (!nurGesperrt || m.vorpruefungGesperrt) &&
    (!zust || (zust === "niemand" ? !m.zustId : m.zustId === zust)));
  const aktiveFilter = [art, zust, nurGesperrt, mitErledigt].filter(Boolean).length;
  const gewaehlt = daten.zeilen.find((m) => m.id === offen) ?? null;

  async function naechste() {
    const r = await naechsteAktion();
    if (!r.ok) return setMeldung(r.fehler);
    setMeldung(r.nummer ? null : "Keine offene Meldung ohne Zuständige:n.");
    if (r.meldungId) setOffen(r.meldungId);
    router.refresh();
  }

  return (
    <>
      {kopfplatz && daten.darfSchreiben ? createPortal(<button type="button" className="kn voll" onClick={() => void naechste()}>Nächste Meldung übernehmen</button>, kopfplatz) : null}
      <Seitenkopf titel="Meldungen & Moderation" satz={daten.satz} />
      <div className="zh-inhalt">
        <div className="zh-notfall" role="note"><span><strong>Notfall: strafbare Inhalte.</strong> {NOTFALL_TEXT}</span></div>
        <Quellenhinweis name="Prepped" quelle={daten.quelle} />
        {meldung ? <div role="alert" className="meldung fehler-meldung">{meldung}</div> : null}
        <div className="zh-leiste">
          <button type="button" className="kn" aria-expanded={filterOffen} aria-controls="me-filter" onClick={() => setFilterOffen(!filterOffen)}>Filter{aktiveFilter ? ` (${aktiveFilter})` : ""}</button>
          <span className="grow" />
          <span className="nb">{zeilen.length} {zeilen.length === 1 ? "Meldung" : "Meldungen"}</span>
          {filterOffen ? (
            <div id="me-filter" className="filter-felder" style={{ flexBasis: "100%" }}>
              <label>Art<select className="eing" value={art} onChange={(e) => setArt(e.target.value)}><option value="">Alle Arten</option>{MELDUNG_ARTEN.map((a) => <option key={a} value={a}>{ART_NAME[a]}</option>)}</select></label>
              <label>Zuständig<select className="eing" value={zust} onChange={(e) => setZust(e.target.value)}><option value="">Alle</option><option value="niemand">Niemand</option>{daten.personen.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
              <label style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><input type="checkbox" checked={nurGesperrt} onChange={(e) => setNurGesperrt(e.target.checked)} /> Nur von Vorprüfung gesperrt</label>
              <label style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><input type="checkbox" checked={mitErledigt} onChange={(e) => setMitErledigt(e.target.checked)} /> Auch entschiedene</label>
              <button type="button" className="kn" onClick={() => { setArt(""); setZust(""); setNurGesperrt(false); setMitErledigt(false); }}>Filter zurücksetzen</button>
            </div>
          ) : null}
        </div>
        <section className="flaeche" aria-label="Meldungen">
          <Tabelle titel="Meldungen" zeilen={zeilen} zeilenId={(m) => m.id} leerSatz={daten.quelle.zustand === "ok" ? "Keine Meldung zu diesem Filter." : "Ohne Verbindung zu Prepped gibt es hier nichts zu entscheiden."}
            spalten={[
              { id: "a", titel: "Meldung", zelle: (m) => <button type="button" className="kn" style={{ border: 0, background: "transparent", padding: 0, height: "auto", fontWeight: 600 }} onClick={() => setOffen(m.id)}>{ART_NAME[m.art]} <span className="nb">{m.nummer}</span></button> },
              { id: "g", titel: "Grund", zelle: (m) => <>{m.grund}{m.vorpruefungGesperrt ? <> <Status art="warnung">von Vorprüfung gesperrt</Status></> : null}</> },
              { id: "v", titel: "Gemeldet von", zelle: (m) => VON_NAME[m.von] },
              { id: "s", titel: "Schule", zelle: (m) => m.schule?.name ?? "–" },
              { id: "t", titel: "Seit", zelle: (m) => m.seit },
              { id: "f", titel: "Frist", zelle: (m) => <Status art={FRIST_ART[m.fristStufe]}>{m.fristText}</Status> },
              { id: "z", titel: "Zuständig", zelle: (m) => m.zustName ?? "–" },
              { id: "u", titel: "Status", zelle: (m) => (m.entscheidung ? ENTSCHEIDUNG_NAME[m.entscheidung as MeldungEntscheidung] ?? "entschieden" : STATUS_NAME[m.status]) },
            ]} />
        </section>
        <details className="flaeche" style={{ padding: "10px 14px" }}>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>Moderationsregeln</summary>
          <ol style={{ margin: "8px 0 0", paddingLeft: 18 }}>{MODERATIONSREGELN.map((r) => <li key={r.nr}><strong>{r.titel}.</strong> {r.text}</li>)}</ol>
        </details>
      </div>
      <Seitenpanel offen={gewaehlt !== null} beiSchliessen={() => setOffen(null)} titel={gewaehlt ? `Meldung ${gewaehlt.nummer}` : "Meldung"}>
        {gewaehlt ? <Panel key={gewaehlt.id} m={gewaehlt} daten={daten} beiAenderung={() => router.refresh()} /> : null}
      </Seitenpanel>
    </>
  );
}

function Panel({ m, daten, beiAenderung }: { m: MeldungZeile; daten: Daten; beiAenderung: () => void }) {
  const [meldung, setMeldung] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [sichtGrund, setSichtGrund] = useState("");
  const [adminPfad, setAdminPfad] = useState<string | null>(null);
  const [wahl, setWahl] = useState<MeldungEntscheidung | "">("");
  const [grund, setGrund] = useState("");
  const [vorlage, setVorlage] = useState("");
  const [antwort, setAntwort] = useState("");
  const [bestaetigt, setBestaetigt] = useState(false);
  const entschieden = m.fristStufe === "erledigt";
  const ergebnis = <T extends { ok: boolean }>(r: T & ({ ok: true } | { ok: false; fehler: string })) => { if (r.ok) setFehler(null); else setFehler(r.fehler); return r.ok; };

  async function uebernehmen() { if (ergebnis(await uebernehmenAktion({ meldungId: m.id }))) { setMeldung("Übernommen."); beiAenderung(); } }
  async function zuweisen(zustId: string) { if (ergebnis(await zustaendigAktion({ meldungId: m.id, zustId }))) beiAenderung(); }
  async function ansehen() { const r = await inhaltAnsehenAktion({ meldungId: m.id, grund: sichtGrund }); if (ergebnis(r) && r.ok) { setAdminPfad(r.adminPfad); setMeldung("Die Einsicht ist protokolliert."); } }
  async function notfall() { const r = await notfallAktion({ meldungId: m.id }); if (ergebnis(r) && r.ok) setMeldung(`Alex ist informiert (${r.empfaenger} Owner benachrichtigt). Nichts wurde weitergeleitet.`); }
  async function entscheiden() {
    if (!wahl) return;
    const r = await entscheidenAktion({ meldungId: m.id, entscheidung: wahl, grund: grund.trim() || undefined, antwort: antwort.trim() || undefined, bestaetigt: true });
    if (ergebnis(r) && r.ok) { setMeldung(r.hinweis); setWahl(""); setGrund(""); setAntwort(""); setBestaetigt(false); beiAenderung(); }
  }
  const grundOk = !wahl || !brauchtGrund(wahl) || grund.trim().length >= GRUND_MIN;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {meldung ? <div role="status" className="meldung">{meldung}</div> : null}
      {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}

      <section aria-labelledby="me-p-meldung">
        <h3 id="me-p-meldung">Meldung</h3>
        <dl className="nu-feldliste">
          <dt>Art</dt><dd>{ART_NAME[m.art]}</dd>
          <dt>Grund</dt><dd>{m.grund}</dd>
          <dt>Gemeldet von</dt><dd>{VON_NAME[m.von]}{m.schule ? `, ${m.schule.name} (${m.schule.form})` : ""}</dd>
          <dt>Gemeldet</dt><dd>{datumZeit(m.gemeldetAm)} (vor {m.seit})</dd>
          <dt>Frist</dt><dd><Status art={FRIST_ART[m.fristStufe]}>{m.fristText}</Status></dd>
          <dt>Status</dt><dd>{STATUS_NAME[m.status]}{m.entscheidung ? `, im HQ: ${ENTSCHEIDUNG_NAME[m.entscheidung as MeldungEntscheidung] ?? m.entscheidung}` : ""}</dd>
          <dt>Zuständig</dt><dd>{m.zustName ?? "niemand"}</dd>
        </dl>
        {m.vorpruefungGesperrt ? <p className="nb">Von der Vorprüfung automatisch gesperrt. Bitte zuerst ansehen.</p> : null}
      </section>

      {daten.darfSchreiben && !entschieden ? (
        <section aria-labelledby="me-p-zust">
          <h3 id="me-p-zust">Zuständig</h3>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="kn" onClick={() => void uebernehmen()}>Übernehmen</button>
            <label className="nur-screenreader" htmlFor="me-zust">Zuständig setzen</label>
            <select id="me-zust" className="eing" style={{ width: "auto" }} value={m.zustId ?? ""} onChange={(e) => void zuweisen(e.target.value)}><option value="">Niemand</option>{daten.personen.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          </div>
        </section>
      ) : null}

      <section aria-labelledby="me-p-inhalt">
        <h3 id="me-p-inhalt">Inhalt</h3>
        <div className="nu-sperre">
          <span>Das HQ zeigt nie den Inhalt. Wer ihn zur Entscheidung braucht, öffnet ihn im Prepped-Admin. Das steht mit Name, Zeit und Grund im Protokoll. Nichts kopieren oder herunterladen.</span>
        </div>
        {daten.darfSchreiben ? (adminPfad ? (
          <p style={{ margin: "8px 0 0" }}><a className="kn" href={adminPfad} target="_blank" rel="noreferrer noopener">Im Prepped-Admin ansehen ↗</a></p>
        ) : (
          <form style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }} onSubmit={(e) => { e.preventDefault(); void ansehen(); }}>
            <label className="zh-felder"><span>Grund der Einsicht (Pflicht)</span><input className="eing" value={sichtGrund} onChange={(e) => setSichtGrund(e.target.value)} maxLength={500} placeholder="z. B. Meldung prüfen" /></label>
            <span><button type="submit" className="kn" disabled={sichtGrund.trim().length < GRUND_MIN}>Inhalt ansehen (wird protokolliert)</button></span>
          </form>
        )) : null}
      </section>

      {daten.darfSchreiben && !entschieden ? (
        <section aria-labelledby="me-p-entscheid">
          <h3 id="me-p-entscheid">Entscheidung</h3>
          <form style={{ display: "flex", flexDirection: "column", gap: 10 }} onSubmit={(e) => { e.preventDefault(); void entscheiden(); }}>
            <fieldset style={{ border: 0, padding: 0, margin: 0, display: "flex", flexWrap: "wrap", gap: 6 }}>
              <legend className="nur-screenreader">Entscheidung wählen</legend>
              {MELDUNG_ENTSCHEIDUNGEN.map((x) => <button key={x} type="button" className="kn" aria-pressed={wahl === x} onClick={() => { setWahl(x); setBestaetigt(false); }}>{ENTSCHEIDUNG_KNOPF[x]}</button>)}
            </fieldset>
            {wahl ? (
              <>
                <p style={{ margin: 0 }}><strong>{ENTSCHEIDUNG_KNOPF[wahl]}:</strong> {ENTSCHEIDUNG_WIRKUNG[wahl]}</p>
                {brauchtGrund(wahl) ? <label className="zh-felder"><span>Grund (Pflicht, mindestens {GRUND_MIN} Zeichen)</span><textarea className="eing" rows={2} value={grund} onChange={(e) => setGrund(e.target.value)} maxLength={500} /></label> : null}
                <label className="zh-felder"><span>Antwort an die meldende Person (optional, Mitteilung in der App)</span>
                  <select className="eing" value={vorlage} onChange={(e) => { setVorlage(e.target.value); setAntwort(ANTWORT_VORLAGEN.find((v) => v.id === e.target.value)?.text ?? ""); }}>
                    <option value="">Keine Vorlage</option>{ANTWORT_VORLAGEN.map((v) => <option key={v.id} value={v.id}>{v.titel}</option>)}
                  </select>
                  <textarea className="eing" rows={3} value={antwort} onChange={(e) => setAntwort(e.target.value)} maxLength={600} aria-label="Text der Antwort" />
                </label>
                <p className="nb" style={{ margin: 0 }}>Die Antwort enthält keine Angaben zu anderen Personen. Die Entscheidung steht im HQ-Protokoll und im Prepped-Protokoll.</p>
                <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={bestaetigt} onChange={(e) => setBestaetigt(e.target.checked)} /> Ich bestätige: {ENTSCHEIDUNG_KNOPF[wahl]}</label>
                <span style={{ display: "flex", gap: 8 }}>
                  <button type="submit" className="kn voll" disabled={!bestaetigt || !grundOk}>Entscheiden</button>
                  <button type="button" className="kn" onClick={() => setWahl("")}>Abbrechen</button>
                </span>
              </>
            ) : null}
          </form>
        </section>
      ) : null}

      {daten.darfSchreiben ? (
        <section aria-labelledby="me-p-notfall">
          <h3 id="me-p-notfall">Notfall</h3>
          <p className="nb" style={{ margin: "0 0 8px" }}>Strafbare Inhalte: sofort sperren (Entscheidung „Ausblenden“), nichts weiterleiten oder herunterladen, Alex informieren.</p>
          <button type="button" className="kn" onClick={() => void notfall()}>Alex informieren</button>
        </section>
      ) : null}
    </div>
  );
}

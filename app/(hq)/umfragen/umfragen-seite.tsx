"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createPortal } from "react-dom";
import { Dialog, Seitenpanel } from "@/components/dialog";
import { Leerzustand } from "@/components/leerzustand";
import { useKopfplatz } from "@/components/kopfplatz";
import { Quellenhinweis } from "@/components/quellenhinweis";
import { Seitenkopf } from "@/components/seitenkopf";
import { Status } from "@/components/status";
import { Tabelle } from "@/components/tabelle";
import { datumKurz } from "@/lib/datum";
import { AUSLOESER, FRAGE_TYPEN, MAX_FRAGEN, ZIELGRUPPEN } from "@/lib/prepped-vertrag";
import { prozentText } from "@/lib/zahlen-regeln";
import type { UmfrageZeile, UmfragenSeite as Daten } from "@/lib/umfragen/lesen";
import { AUSLOESER_NAME, FRAGE_TYP_NAME, REGELN_SATZ, UMFRAGE_STATUS_NAME, ZIELGRUPPE_NAME } from "@/lib/umfragen-regeln";
import { umfrageAnlegenAktion, umfrageStatusAktion, zuWunschAktion } from "./aktionen";

type FrageForm = { typ: (typeof FRAGE_TYPEN)[number]; text: string; optionen: string };

export function UmfragenSeite({ daten }: { daten: Daten }) {
  const router = useRouter();
  const kopfplatz = useKopfplatz();
  const [neu, setNeu] = useState(false);
  const [offen, setOffen] = useState<string | null>(null);
  const [meldung, setMeldung] = useState<{ art: "ok" | "fehler"; text: string } | null>(null);
  const gewaehlt = daten.umfragen.find((u) => u.id === offen) ?? null;

  async function status(u: UmfrageZeile, nach: "aktiv" | "pausiert" | "beendet") {
    const r = await umfrageStatusAktion({ umfrageId: u.id, status: nach });
    setMeldung(r.ok ? { art: "ok", text: r.hinweis } : { art: "fehler", text: r.fehler });
    if (r.ok) router.refresh();
  }

  return (
    <>
      {kopfplatz && daten.darfSchreiben ? createPortal(<button type="button" className="kn voll" onClick={() => setNeu(true)} aria-haspopup="dialog">Neue Umfrage</button>, kopfplatz) : null}
      <Seitenkopf titel="Umfragen" satz={daten.satz} />
      <div className="zh-inhalt">
        <p className="nb" style={{ margin: 0 }}>{REGELN_SATZ}</p>
        <Quellenhinweis name="Prepped" quelle={daten.quelle} />
        {meldung ? <div role={meldung.art === "ok" ? "status" : "alert"} className={meldung.art === "ok" ? "meldung" : "meldung fehler-meldung"}>{meldung.text}</div> : null}
        <section className="flaeche" aria-label="Umfragen">
          <Tabelle titel="Umfragen" zeilen={daten.umfragen} zeilenId={(u) => u.id}
            leerSatz={daten.quelle.zustand === "ok" ? "Noch keine Umfrage." : "Ohne Verbindung zu Prepped gibt es hier keine Umfragen."}
            leerAktion={daten.darfSchreiben && daten.quelle.zustand === "ok" ? <button type="button" className="kn voll" onClick={() => setNeu(true)}>Neue Umfrage</button> : undefined}
            spalten={[
              { id: "n", titel: "Umfrage · Auslöser", zelle: (u) => <><button type="button" className="kn" style={{ border: 0, background: "transparent", padding: 0, height: "auto", fontWeight: 600 }} onClick={() => setOffen(u.id)}>{u.name}</button><br /><span className="nb">{AUSLOESER_NAME[u.ausloeser]}</span></> },
              { id: "z", titel: "Zielgruppe", zelle: (u) => ZIELGRUPPE_NAME[u.zielgruppe] },
              { id: "a", titel: "Antworten", zelle: (u) => u.antworten },
              { id: "r", titel: "Rücklauf", zelle: (u) => (u.ruecklauf === null ? "–" : prozentText(u.ruecklauf)) },
              { id: "t", titel: "Zeitraum", zelle: (u) => (u.von ? `${datumKurz(u.von)} bis ${u.bis ? datumKurz(u.bis) : "offen"}` : "–") },
              { id: "s", titel: "Status", zelle: (u) => <Status art={u.status === "aktiv" ? "ok" : u.status === "pausiert" ? "warnung" : "neutral"}>{UMFRAGE_STATUS_NAME[u.status]}</Status> },
              { id: "x", titel: "Aktionen", zelle: (u) => !daten.darfSchreiben ? null : (
                <span style={{ display: "flex", gap: 6 }}>
                  {u.status === "entwurf" || u.status === "pausiert" ? <button type="button" className="kn" onClick={() => void status(u, "aktiv")}>{u.status === "entwurf" ? "Starten" : "Fortsetzen"}</button> : null}
                  {u.status === "aktiv" ? <button type="button" className="kn" onClick={() => void status(u, "pausiert")}>Pausieren</button> : null}
                  {u.status !== "beendet" ? <button type="button" className="kn" onClick={() => void status(u, "beendet")}>Beenden</button> : null}
                </span>
              ) },
            ]} />
        </section>
      </div>
      <Dialog offen={neu} beiSchliessen={() => setNeu(false)} titel="Neue Umfrage">
        {neu ? <NeuForm beiFertig={(t) => { setNeu(false); setMeldung({ art: "ok", text: t }); router.refresh(); }} /> : null}
      </Dialog>
      <Seitenpanel offen={gewaehlt !== null} beiSchliessen={() => setOffen(null)} titel={gewaehlt?.name ?? "Umfrage"}>
        {gewaehlt ? <Ergebnisse key={gewaehlt.id} u={gewaehlt} daten={daten} /> : null}
      </Seitenpanel>
    </>
  );
}

function NeuForm({ beiFertig }: { beiFertig: (hinweis: string) => void }) {
  const [fehler, setFehler] = useState<string | null>(null);
  const [fragen, setFragen] = useState<FrageForm[]>([{ typ: "skala", text: "", optionen: "" }]);
  const [bestaetigt, setBestaetigt] = useState(false);
  const [vorschau, setVorschau] = useState(false);
  const aendern = (i: number, teil: Partial<FrageForm>) => setFragen((alt) => alt.map((f, j) => (j === i ? { ...f, ...teil } : f)));

  async function senden(status: "entwurf" | "aktiv", form: HTMLFormElement) {
    const f = new FormData(form);
    const r = await umfrageAnlegenAktion({
      name: String(f.get("name")), ausloeser: String(f.get("ausloeser")), zielgruppe: String(f.get("zielgruppe")), anteilProzent: Number(f.get("anteil")), laufzeitTage: Number(f.get("laufzeit")), status, bestaetigt,
      fragen: fragen.map((q) => ({ typ: q.typ, text: q.text, ...(q.typ === "auswahl" ? { optionen: q.optionen.split("\n").map((o) => o.trim()).filter(Boolean) } : {}) })),
    });
    if (r.ok) beiFertig(r.hinweis); else setFehler(r.fehler);
  }
  return (
    <form id="um-neu" style={{ display: "flex", flexDirection: "column", gap: 12 }} onSubmit={(e) => { e.preventDefault(); void senden((e.nativeEvent as SubmitEvent).submitter?.getAttribute("data-status") === "entwurf" ? "entwurf" : "aktiv", e.currentTarget); }}>
      {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
      <label className="zh-felder"><span>Name der Umfrage</span><input name="name" className="eing" required maxLength={100} data-autofokus /></label>
      {fragen.map((q, i) => (
        <fieldset key={i} style={{ border: "1px solid var(--ln)", borderRadius: 6, padding: 10, display: "flex", flexDirection: "column", gap: 8 }}>
          <legend>Frage {i + 1}</legend>
          <label className="zh-felder"><span>Art</span><select className="eing" value={q.typ} onChange={(e) => aendern(i, { typ: e.target.value as FrageForm["typ"] })}>{FRAGE_TYPEN.map((t) => <option key={t} value={t}>{FRAGE_TYP_NAME[t]}</option>)}</select></label>
          <label className="zh-felder"><span>Frage</span><input className="eing" value={q.text} onChange={(e) => aendern(i, { text: e.target.value })} maxLength={160} required /></label>
          {q.typ === "auswahl" ? <label className="zh-felder"><span>Antworten (eine pro Zeile, 2 bis 6)</span><textarea className="eing" rows={3} value={q.optionen} onChange={(e) => aendern(i, { optionen: e.target.value })} /></label> : null}
          {fragen.length > 1 ? <span><button type="button" className="kn" onClick={() => setFragen((alt) => alt.filter((_, j) => j !== i))}>Frage entfernen</button></span> : null}
        </fieldset>
      ))}
      {fragen.length < MAX_FRAGEN ? <span><button type="button" className="kn" onClick={() => setFragen((alt) => [...alt, { typ: "skala", text: "", optionen: "" }])}>+ Frage ({fragen.length} von {MAX_FRAGEN})</button></span> : <p className="nb" style={{ margin: 0 }}>Höchstens {MAX_FRAGEN} Fragen.</p>}
      <label className="zh-felder"><span>Auslöser</span><select name="ausloeser" className="eing">{AUSLOESER.map((a) => <option key={a} value={a}>{AUSLOESER_NAME[a]}</option>)}</select></label>
      <label className="zh-felder"><span>Zielgruppe (immer ab 14)</span><select name="zielgruppe" className="eing" defaultValue="schueler_ab14">{ZIELGRUPPEN.map((z) => <option key={z} value={z}>{ZIELGRUPPE_NAME[z]}</option>)}</select></label>
      <div className="zh-felder">
        <label>Höchstens so viele fragen (Prozent der Zielgruppe)<input name="anteil" className="eing" type="number" min={1} max={100} defaultValue={10} required /></label>
        <label>Laufzeit in Tagen<input name="laufzeit" className="eing" type="number" min={1} max={90} defaultValue={14} required /></label>
      </div>
      <p className="nb" style={{ margin: 0 }}>{REGELN_SATZ} Höchstens eine Umfrage pro Person in 14 Tagen.</p>
      <button type="button" className="kn" aria-expanded={vorschau} onClick={() => setVorschau(!vorschau)}>Vorschau</button>
      {vorschau ? (
        <div className="flaeche" style={{ padding: 12 }}>
          <p style={{ margin: "0 0 6px", fontWeight: 600 }}>So sieht es in Prepped aus (anonym, jederzeit überspringbar):</p>
          <ol style={{ margin: 0, paddingLeft: 18 }}>{fragen.map((q, i) => <li key={i}>{q.text || "…"} <span className="nb">({FRAGE_TYP_NAME[q.typ]}{q.typ === "skala" ? ": 1 bis 5" : ""})</span></li>)}</ol>
        </div>
      ) : null}
      <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={bestaetigt} onChange={(e) => setBestaetigt(e.target.checked)} /> Ich bestätige: nur mit Zustimmung, nie unter 14, anonym.</label>
      <span style={{ display: "flex", gap: 8 }}>
        <button type="submit" data-status="entwurf" className="kn" disabled={!bestaetigt}>Als Entwurf</button>
        <button type="submit" data-status="aktiv" className="kn voll" disabled={!bestaetigt}>Starten</button>
      </span>
    </form>
  );
}

function Ergebnisse({ u, daten }: { u: UmfrageZeile; daten: Daten }) {
  const router = useRouter();
  const [meldung, setMeldung] = useState<string | null>(null);
  async function zuWunsch(text: string) {
    const r = await zuWunschAktion({ umfrageId: u.id, text });
    setMeldung(r.ok ? "Der Wunsch ist unter Roadmap & Wünsche erfasst." : r.fehler);
    if (r.ok) router.refresh();
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {meldung ? <div role="status" className="meldung">{meldung}</div> : null}
      <p className="nb" style={{ margin: 0 }}>{ZIELGRUPPE_NAME[u.zielgruppe]} · {AUSLOESER_NAME[u.ausloeser]} · {u.antworten} Antworten bei {u.gezeigt} Einblendungen{u.ruecklauf !== null ? ` (${prozentText(u.ruecklauf)})` : ""}. Nur Summen, keine Personen.</p>
      {u.fragen.map((f, i) => (
        <section key={i} aria-labelledby={`um-f-${i}`}>
          <h3 id={`um-f-${i}`}>{i + 1}. {f.text} <span className="nb">{FRAGE_TYP_NAME[f.typ]}</span></h3>
          {f.ergebnis.typ === "skala" ? (
            <>
              <p style={{ margin: "0 0 6px" }}>Durchschnitt: {f.ergebnis.schnitt === null ? "–" : f.ergebnis.schnitt.toLocaleString("de-AT", { maximumFractionDigits: 1 })}</p>
              <ul style={{ margin: 0, paddingLeft: 18 }}>{f.ergebnis.verteilung.map((n, k) => <li key={k}>{k + 1}: {n}</li>)}</ul>
            </>
          ) : f.ergebnis.typ === "auswahl" ? (
            <ul style={{ margin: 0, paddingLeft: 18 }}>{f.ergebnis.optionen.map((o) => <li key={o.text}>{o.text}: {o.n}</li>)}</ul>
          ) : daten.freitextSichtbar ? (
            f.ergebnis.antworten.length === 0 ? <p className="nb">Keine Antworten.</p> : (
              <ul style={{ margin: 0, paddingLeft: 18 }}>{f.ergebnis.antworten.map((a, k) => <li key={k}>{a} <button type="button" className="kn" style={{ height: 24 }} onClick={() => void zuWunsch(a)}>Zu Wunsch machen</button></li>)}</ul>
            )
          ) : <p className="nb">Freitext-Antworten sehen nur Rollen mit dem Recht „Umfragen“ (voll).</p>}
        </section>
      ))}
      {u.fragen.length === 0 ? <Leerzustand satz="Noch keine Ergebnisse." /> : null}
    </div>
  );
}

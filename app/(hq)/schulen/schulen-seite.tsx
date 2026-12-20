"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Dialog, Seitenpanel } from "@/components/dialog";
import { Fehlerzustand, Ladezustand, Leerzustand } from "@/components/leerzustand";
import { useKopfplatz } from "@/components/kopfplatz";
import { Quellenhinweis } from "@/components/quellenhinweis";
import { Seitenkopf } from "@/components/seitenkopf";
import { Status } from "@/components/status";
import { Tabelle } from "@/components/tabelle";
import { Tabs } from "@/components/tabs";
import { datumDe } from "@/lib/fristen-regeln";
import { datumKurz, datumZeit } from "@/lib/datum";
import type { SchuleDetail, SchuleZeile, SchulenSeite as Daten } from "@/lib/schulen/lesen";
import { BUNDESLAENDER, SCHUL_QUELLE_NAME, SCHUL_QUELLEN, SCHUL_STATUS, SCHUL_STATUS_NAME, SCHULFORMEN_CRM, VERLAUF_ART_NAME, type SchulStatus, type VerlaufArt } from "@/lib/schulen-regeln";
import {
  ablehnenRueckgaengigAktion, anfrageAblehnenAktion, anfrageUebernehmenAktion, anfrageZuweisenAktion, aufgabeAktion, detailAktion, schrittAktion, schrittErledigtAktion, schuleAnlegenAktion,
  statusAktion, verlaufAktion, zugangVerlaengernAktion, zustaendigAktion,
} from "./aktionen";

type Ansicht = "board" | "liste";

export function SchulenSeite({ daten, anfangSchule }: { daten: Daten; anfangSchule: string | null }) {
  const router = useRouter();
  const kopfplatz = useKopfplatz();
  const [tab, setTab] = useState("schulen");
  const [ansicht, setAnsicht] = useState<Ansicht>("liste");
  const [offen, setOffen] = useState<string | null>(anfangSchule);
  const [neu, setNeu] = useState(false);
  const [filterOffen, setFilterOffen] = useState(false);
  const [form, setForm] = useState("");
  const [land, setLand] = useState("");
  const [meldung, setMeldung] = useState<string | null>(null);
  const [ablehnen, setAblehnen] = useState<string | null>(null);
  const [ablehnGrund, setAblehnGrund] = useState("");

  const schulen = daten.schulen.filter((s) => (!form || s.schulform === form) && (!land || s.bundesland === land));
  const aktiv = [form, land].filter(Boolean).length;
  const los = async (f: () => Promise<{ ok: boolean; fehler?: string }>, ok?: string) => {
    const r = await f();
    setMeldung(r.ok ? (ok ?? null) : (r.fehler ?? "Das hat nicht geklappt."));
    if (r.ok) router.refresh();
    return r.ok;
  };

  return (
    <>
      {kopfplatz && daten.darfSchreiben ? createPortal(<button type="button" className="kn voll" onClick={() => setNeu(true)} aria-haspopup="dialog">+ Schule</button>, kopfplatz) : null}
      <Seitenkopf titel="Schulen" satz={daten.satz} />
      <Tabs tabs={[{ id: "schulen", name: "Schulen" }, { id: "zugaenge", name: "Schul-Zugänge" }]} aktiv={tab} beiWechsel={setTab} label="Ansicht" />
      <div className="zh-inhalt" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {meldung ? <div role="status" className="meldung">{meldung}</div> : null}
        {tab === "schulen" ? (
          <>
            <Quellenhinweis name="Prepped" quelle={daten.anfragenQuelle} />
            {daten.anfragen.length > 0 || daten.abgelehnt.length > 0 ? (
              <section className="flaeche" aria-labelledby="sc-anfragen">
                <div className="abschnitt-kopf"><h2 id="sc-anfragen">Anfragen aus Prepped</h2><span className="nb">{daten.anfragen.length} offen · nur gelesen</span></div>
                {daten.anfragen.length === 0 ? <p className="nb" style={{ padding: "0 14px" }}>Keine offenen Anfragen aus Prepped.</p> : (
                  <Tabelle titel="Anfragen aus Prepped" zeilen={daten.anfragen} zeilenId={(a) => a.id} leerSatz="Keine offenen Anfragen."
                    spalten={[
                      { id: "s", titel: "Schule", zelle: (a) => <><strong>{a.schule}</strong> <span className="nb">{a.ort}, {a.schulform}{a.klassen ? `, ${a.klassen} Klassen` : ""}</span></> },
                      { id: "p", titel: "Ansprechperson", zelle: (a) => `${a.ansprechperson}${a.funktion ? `, ${a.funktion}` : ""}` },
                      { id: "n", titel: "Nachricht", zelle: (a) => a.nachricht || "–" },
                      { id: "e", titel: "Eingang", zelle: (a) => datumKurz(a.eingang) },
                      { id: "z", titel: "Zuständig", zelle: (a) => daten.darfSchreiben ? (
                        <select className="eing" style={{ width: "auto" }} aria-label={`Zuweisen: ${a.schule}`} value={a.zustId ?? ""} onChange={(e) => void los(() => anfrageZuweisenAktion({ anfrageId: a.id, zustId: e.target.value }))}><option value="">Zuweisen …</option>{daten.personen.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                      ) : (a.zustName ?? "–") },
                      { id: "a", titel: "", zelle: (a) => daten.darfSchreiben ? (
                        <span style={{ display: "flex", gap: 6 }}>
                          <button type="button" className="kn" onClick={() => void los(() => anfrageUebernehmenAktion({ anfrageId: a.id }), `${a.schule} ist jetzt im CRM.`)}>Als Schule anlegen</button>
                          <button type="button" className="kn" onClick={() => { setAblehnen(a.id); setAblehnGrund(""); }}>Ablehnen</button>
                        </span>
                      ) : null },
                    ]} />
                )}
                {daten.abgelehnt.length > 0 ? <p className="nb" style={{ padding: "0 14px 10px", margin: 0 }}>Abgelehnt: {daten.abgelehnt.map((a) => <span key={a.anfrageId}>{a.schule} <button type="button" className="kn" style={{ height: 24 }} onClick={() => void los(() => ablehnenRueckgaengigAktion({ anfrageId: a.anfrageId }))}>Rückgängig</button> </span>)}</p> : null}
              </section>
            ) : null}
            <div className="zh-leiste">
              <button type="button" className="kn" aria-pressed={ansicht === "liste"} onClick={() => setAnsicht("liste")}>Liste</button>
              <button type="button" className="kn" aria-pressed={ansicht === "board"} onClick={() => setAnsicht("board")}>Board</button>
              <button type="button" className="kn" aria-expanded={filterOffen} aria-controls="sc-filter" onClick={() => setFilterOffen(!filterOffen)}>Filter{aktiv ? ` (${aktiv})` : ""}</button>
              <span className="grow" /><span className="nb">{schulen.length} Schulen</span>
              {filterOffen ? (
                <div id="sc-filter" className="filter-felder" style={{ flexBasis: "100%" }}>
                  <label>Schulform<select className="eing" value={form} onChange={(e) => setForm(e.target.value)}><option value="">Alle</option>{SCHULFORMEN_CRM.map((f) => <option key={f}>{f}</option>)}</select></label>
                  <label>Bundesland<select className="eing" value={land} onChange={(e) => setLand(e.target.value)}><option value="">Alle</option>{BUNDESLAENDER.map((f) => <option key={f}>{f}</option>)}</select></label>
                  <button type="button" className="kn" onClick={() => { setForm(""); setLand(""); }}>Zurücksetzen</button>
                </div>
              ) : null}
            </div>
            {daten.schulen.length === 0 ? (
              <section className="flaeche"><Leerzustand satz="Noch keine Schule im CRM." aktion={daten.darfSchreiben ? <button type="button" className="kn voll" onClick={() => setNeu(true)}>Schule anlegen</button> : undefined} /></section>
            ) : ansicht === "liste" ? (
              <section className="flaeche" aria-label="Schulen">
                <Tabelle titel="Schulen" zeilen={schulen} zeilenId={(s) => s.id} leerSatz="Keine Schule passt zum Filter."
                  spalten={[
                    { id: "n", titel: "Schule", zelle: (s) => <button type="button" className="kn" style={{ border: 0, background: "transparent", padding: 0, height: "auto", fontWeight: 600 }} onClick={() => setOffen(s.id)}>{s.name}</button> },
                    { id: "s", titel: "Status", zelle: (s) => <Status art={s.status === "partner" ? "ok" : s.status === "pausiert" ? "neutral" : "aktiv"}>{SCHUL_STATUS_NAME[s.status as SchulStatus] ?? s.status}</Status> },
                    { id: "p", titel: "Ansprechperson", zelle: (s) => `${s.ansprechperson || "–"}${s.funktion ? `, ${s.funktion}` : ""}` },
                    { id: "l", titel: "Letzte Aktivität", zelle: (s) => datumKurz(s.letzteAktivitaet) },
                    { id: "x", titel: "Nächster Schritt", zelle: (s) => s.naechsterSchritt ? <>{s.naechsterSchritt} <span className="nb">{s.faellig ? `bis ${datumDe(s.faellig)}` : ""}</span>{s.faellig && s.faellig <= daten.heute ? <> <Status art="warnung">fällig</Status></> : null}</> : "–" },
                    { id: "k", titel: "Nutzer:innen aktiv", zelle: (s) => s.schueler ?? "–" },
                    { id: "q", titel: "Quelle", zelle: (s) => SCHUL_QUELLE_NAME[s.quelle as keyof typeof SCHUL_QUELLE_NAME] ?? s.quelle },
                  ]} />
              </section>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10 }}>
                {SCHUL_STATUS.map((st) => (
                  <section key={st} className="flaeche" aria-label={SCHUL_STATUS_NAME[st]} style={{ padding: 10 }}>
                    <h2 style={{ fontSize: 13, margin: "0 0 8px" }}>{SCHUL_STATUS_NAME[st]} <span className="nb">{schulen.filter((s) => s.status === st).length}</span></h2>
                    {schulen.filter((s) => s.status === st).map((s) => (
                      <button key={s.id} type="button" className="kn" style={{ display: "block", width: "100%", height: "auto", textAlign: "left", marginBottom: 6, padding: "8px 10px" }} onClick={() => setOffen(s.id)}>
                        <strong>{s.name}</strong><br /><span className="nb">{s.ort} · {s.schulform}</span><br /><span className="nb">{s.naechsterSchritt || "kein Schritt"}{s.faellig ? `, ${datumDe(s.faellig)}` : ""}</span>
                      </button>
                    ))}
                  </section>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <Quellenhinweis name="Prepped" quelle={daten.zugaengeQuelle} />
            <section className="flaeche" aria-labelledby="sc-zug">
              <div className="abschnitt-kopf"><h2 id="sc-zug">Schul-Zugänge</h2><span className="nb">nur Summen je Schule</span></div>
              <Tabelle titel="Schul-Zugänge" zeilen={daten.zugaenge} zeilenId={(z) => z.id} leerSatz="Keine Schul-Zugänge (oder Prepped ist nicht verbunden)."
                spalten={[
                  { id: "s", titel: "Schule", zelle: (z) => <>{z.name} <span className="nb">{z.form}</span></> },
                  { id: "c", titel: "Zugangscode", zelle: (z) => <code>{z.zugangscode}</code> },
                  { id: "k", titel: "Klassen", zelle: (z) => z.klassen },
                  { id: "b", titel: "Lizenz bis", zelle: (z) => (z.lizenzBis ? datumDe(z.lizenzBis) : "–") },
                  { id: "n", titel: "Nutzer:innen aktiv", zelle: (z) => <>{z.nutzerAktiv} <span className="nb">von {z.nutzerGesamt}</span></> },
                  { id: "a", titel: "Aktion", zelle: (z) => !daten.darfSchreiben ? null : z.verlaengern.moeglich ? (
                    <button type="button" className="kn" onClick={() => void los(() => zugangVerlaengernAktion({ preppedSchuleId: z.id, bestaetigt: true }), `${z.name}: verlängert bis ${datumDe(z.verlaengern.moeglich ? z.verlaengern.neu : "")}.`)} aria-label={`Zugang verlängern: ${z.name}`}>Zugang verlängern (bis {datumDe(z.verlaengern.neu)})</button>
                  ) : <span className="nb">{z.verlaengern.grund}</span> },
                ]} />
              <p className="nb" style={{ padding: "8px 14px", margin: 0 }}>Wer genau einen Zugang nutzt und was die Schüler:innen lernen, sieht das HQ nicht. Verlängern: +6 Monate, höchstens bis 31.8.2028.</p>
            </section>
          </>
        )}
      </div>

      <Dialog offen={neu} beiSchliessen={() => setNeu(false)} titel="Neue Schule" fuss={<button type="submit" form="sc-neu" className="kn voll">Schule anlegen</button>}>
        <NeuForm beiFertig={(id, ok) => { setNeu(false); setMeldung(ok); setOffen(id); router.refresh(); }} />
      </Dialog>
      <Dialog offen={ablehnen !== null} beiSchliessen={() => setAblehnen(null)} titel="Anfrage ablehnen" fuss={<button type="button" className="kn voll" disabled={ablehnGrund.trim().length < 10} onClick={() => { void los(() => anfrageAblehnenAktion({ anfrageId: ablehnen, grund: ablehnGrund }), "Die Anfrage ist abgelehnt.").then(() => setAblehnen(null)); }}>Ablehnen</button>}>
        <label className="zh-felder"><span>Grund (Pflicht, mindestens 10 Zeichen)</span><textarea className="eing" rows={3} value={ablehnGrund} onChange={(e) => setAblehnGrund(e.target.value)} maxLength={500} /></label>
      </Dialog>
      <Seitenpanel offen={offen !== null} beiSchliessen={() => setOffen(null)} titel="Schule">
        {offen ? <SchulPanel key={offen} schuleId={offen} daten={daten} beiAenderung={() => router.refresh()} /> : null}
      </Seitenpanel>
    </>
  );
}

function NeuForm({ beiFertig }: { beiFertig: (id: string, ok: string) => void }) {
  const [fehler, setFehler] = useState<string | null>(null);
  async function senden(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const r = await schuleAnlegenAktion(Object.fromEntries(["name", "ort", "ansprechperson", "funktion", "kontaktMail", "schulform", "bundesland", "quelle"].map((k) => [k, String(f.get(k) ?? "")])));
    if (r.ok) beiFertig(r.id, "Die Schule ist angelegt. Erster Schritt: Erstkontakt beantworten (bis übermorgen)."); else setFehler(r.fehler);
  }
  return (
    <form id="sc-neu" onSubmit={(e) => void senden(e)} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
      <label className="zh-felder"><span>Name der Schule</span><input name="name" className="eing" required maxLength={160} data-autofokus /></label>
      <label className="zh-felder"><span>Ort</span><input name="ort" className="eing" maxLength={100} /></label>
      <div className="zh-felder">
        <label>Schulform<select name="schulform" className="eing" defaultValue="andere">{SCHULFORMEN_CRM.map((f) => <option key={f}>{f}</option>)}</select></label>
        <label>Bundesland<select name="bundesland" className="eing" defaultValue=""><option value="">–</option>{BUNDESLAENDER.map((f) => <option key={f}>{f}</option>)}</select></label>
      </div>
      <label className="zh-felder"><span>Ansprechperson</span><input name="ansprechperson" className="eing" maxLength={100} /></label>
      <label className="zh-felder"><span>Funktion</span><input name="funktion" className="eing" maxLength={100} /></label>
      <label className="zh-felder"><span>Mail der Ansprechperson</span><input name="kontaktMail" type="email" className="eing" maxLength={200} /></label>
      <label className="zh-felder"><span>Quelle</span><select name="quelle" className="eing" defaultValue="formular">{SCHUL_QUELLEN.map((q) => <option key={q} value={q}>{SCHUL_QUELLE_NAME[q]}</option>)}</select></label>
      <p className="nb" style={{ margin: 0 }}>Die Schule startet als „Angefragt“ mit dem Schritt „Erstkontakt beantworten“ bis übermorgen.</p>
    </form>
  );
}

function SchulPanel({ schuleId, daten, beiAenderung }: { schuleId: string; daten: Daten; beiAenderung: () => void }) {
  const [d, setD] = useState<SchuleDetail | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [art, setArt] = useState<VerlaufArt>("notiz");
  const [text, setText] = useState("");
  const [schritt, setSchritt] = useState("");
  const [faellig, setFaellig] = useState("");
  const laden = useCallback(async () => { const r = await detailAktion({ schuleId }); if (r.ok) setD(r.detail); else setFehler(r.fehler); }, [schuleId]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- Daten laden beim Öffnen des Panels (wie in Prepped-Nutzer)
  useEffect(() => { void laden(); }, [laden]);
  if (fehler) return <Fehlerzustand text={fehler} />;
  if (!d) return <Ladezustand />;
  const s: SchuleZeile = d.schule;
  const zugang = daten.zugaenge.find((z) => z.id === s.preppedSchuleId);

  async function los(f: () => Promise<{ ok: boolean; fehler?: string }>, ok?: string): Promise<boolean> {
    const r = await f();
    setMeldung(r.ok ? (ok ?? null) : (r.fehler ?? "Das hat nicht geklappt."));
    if (r.ok) { await laden(); beiAenderung(); }
    return r.ok;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {meldung ? <div role="status" className="meldung">{meldung}</div> : null}
      <section aria-labelledby="sc-p-kopf">
        <h3 id="sc-p-kopf">{s.name}</h3>
        <dl className="nu-feldliste">
          <dt>Ort</dt><dd>{s.ort || "–"}{s.bundesland ? `, ${s.bundesland}` : ""} ({s.schulform})</dd>
          <dt>Ansprechperson</dt><dd>{s.ansprechperson || "–"}{s.funktion ? `, ${s.funktion}` : ""}{s.kontaktMail ? ` · ${s.kontaktMail}` : ""}</dd>
          <dt>Quelle</dt><dd>{SCHUL_QUELLE_NAME[s.quelle as keyof typeof SCHUL_QUELLE_NAME] ?? s.quelle}</dd>
          <dt>Status</dt><dd>
            <select className="eing" style={{ width: "auto" }} aria-label="Status" value={s.status} disabled={!daten.darfSchreiben} onChange={(e) => void los(() => statusAktion({ schuleId, status: e.target.value }))}>{SCHUL_STATUS.map((x) => <option key={x} value={x}>{SCHUL_STATUS_NAME[x]}</option>)}</select>
          </dd>
          <dt>Zuständig</dt><dd>
            <select className="eing" style={{ width: "auto" }} aria-label="Zuständig" value={s.zustId ?? ""} disabled={!daten.darfSchreiben} onChange={(e) => void los(() => zustaendigAktion({ schuleId, zustId: e.target.value }))}><option value="">Niemand</option>{daten.personen.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          </dd>
          {zugang ? <><dt>Zugang</dt><dd>Code {zugang.zugangscode}, {zugang.klassen} Klassen, {zugang.nutzerAktiv} aktiv, Lizenz bis {zugang.lizenzBis ? datumDe(zugang.lizenzBis) : "–"}</dd></> : null}
        </dl>
        <p style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "8px 0 0" }}>
          {s.postfachGespraechId && d.darfPostfach ? <a className="kn" href={`/postfach?gespraech=${s.postfachGespraechId}`}>Mail im Postfach öffnen</a> : null}
          {daten.darfSchreiben && d.darfAufgaben ? <button type="button" className="kn" onClick={() => void los(() => aufgabeAktion({ schuleId }), "Die Aufgabe ist angelegt.")}>Aufgabe anlegen</button> : null}
        </p>
        {d.aufgaben.length > 0 ? <p className="nb" style={{ margin: "6px 0 0" }}>Aufgaben: {d.aufgaben.map((a) => <a key={a.id} href={`/aufgaben?aufgabe=${a.id}`}>PRE-{a.nummer} </a>)}</p> : null}
        {s.preppedSchuleId ? <p className="nb" style={{ margin: "6px 0 0" }}>Diese Schule gibt es schon in Prepped. Alles Weitere dort im Prepped-Admin.</p> : null}
      </section>

      <section aria-labelledby="sc-p-schritt">
        <h3 id="sc-p-schritt">Nächster Schritt</h3>
        {s.naechsterSchritt ? (
          <p style={{ margin: "0 0 8px" }}><strong>{s.naechsterSchritt}</strong>, fällig {s.faellig ? datumDe(s.faellig) : "–"}{s.faellig && s.faellig <= daten.heute ? <> <Status art="warnung">fällig</Status></> : null}
            {daten.darfSchreiben ? <> <button type="button" className="kn" onClick={() => void los(() => schrittErledigtAktion({ schuleId }))}>Erledigt</button></> : null}</p>
        ) : <p className="nb">Kein Schritt geplant.</p>}
        {daten.darfSchreiben ? (
          <form style={{ display: "flex", flexDirection: "column", gap: 8 }} onSubmit={(e) => { e.preventDefault(); void los(() => schrittAktion({ schuleId, schritt, faellig, zustId: s.zustId ?? undefined }), "Gesetzt. Die Erinnerung kommt am Vortag und am Tag selbst (auch auf Heute).").then((ok) => { if (ok) { setSchritt(""); setFaellig(""); } }); }}>
            <label className="zh-felder"><span>Was</span><input className="eing" value={schritt} onChange={(e) => setSchritt(e.target.value)} maxLength={160} required /></label>
            <label className="zh-felder"><span>Fällig am</span><input className="eing" type="date" value={faellig} onChange={(e) => setFaellig(e.target.value)} required /></label>
            <span><button type="submit" className="kn">Erinnerung setzen</button></span>
          </form>
        ) : null}
      </section>

      <section aria-labelledby="sc-p-verlauf">
        <h3 id="sc-p-verlauf">Verlauf</h3>
        {daten.darfSchreiben ? (
          <form style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 10 }} onSubmit={(e) => { e.preventDefault(); void los(() => verlaufAktion({ schuleId, art, text })).then((ok) => { if (ok) setText(""); }); }}>
            <label className="zh-felder"><span>Art</span><select className="eing" value={art} onChange={(e) => setArt(e.target.value as VerlaufArt)}>{(["notiz", "anruf", "mail"] as const).map((a) => <option key={a} value={a}>{a === "anruf" ? "Anruf protokollieren" : a === "mail" ? "Mail vermerken" : "Notiz"}</option>)}</select></label>
            <label className="zh-felder"><span>Text</span><textarea className="eing" rows={2} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} required /></label>
            <span><button type="submit" className="kn">Eintragen</button></span>
          </form>
        ) : null}
        {d.verlauf.length === 0 ? <p className="nb">Noch kein Eintrag.</p> : <ul className="nb" style={{ margin: 0, paddingLeft: 18 }}>{d.verlauf.map((v) => <li key={v.id}>{datumZeit(v.zeit)} · {VERLAUF_ART_NAME[v.art as VerlaufArt] ?? v.art}{v.autor ? ` (${v.autor})` : ""}: {v.text}</li>)}</ul>}
      </section>
    </div>
  );
}

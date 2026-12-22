"use client";

import { useCallback, useEffect, useState } from "react";
import { Dialog, Seitenpanel } from "@/components/dialog";
import { Status } from "@/components/status";
import { KATEGORIEN, PRIO_NAME, PRIOS, QUELLE_NAME, STATUS, STATUS_NAME, VERKNUEPFT_ART_NAME, wartezeitText } from "@/lib/postfach-regeln";
import type { GespraechDetail, SeitenDaten } from "@/lib/postfach-typen";
import { ZweistufigKnopf } from "@/components/zweistufig";
import { alsAufgabeAktion, antwortenAktion, eskalierenAktion, gespraechAendernAktion, gespraechLadenAktion, gespraechLoeschenAktion, nachrichtLoeschenAktion, notizAktion } from "./aktionen";

const zeitText = (iso: string) => new Intl.DateTimeFormat("de-AT", { timeZone: "Europe/Vienna", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const STATUS_ART = { offen: "aktiv", wartet: "warnung", erledigt: "ok" } as const;
type AufgabeArt = "aufgabe" | "bug" | "idee";

/** Ein Gespräch: Kopf mit Feldern, Verlauf, Antwort mit Vorlage oder interne Notiz, „→ Aufgabe“, Eskalieren, Person-Panel */
export function GespraechAnsicht({ id, daten, neuLaden }: { id: string; daten: SeitenDaten; neuLaden: () => Promise<void> }) {
  const [d, setD] = useState<GespraechDetail | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [intern, setIntern] = useState(false);
  const [sendet, setSendet] = useState(false);
  const [menue, setMenue] = useState(false);
  const [person, setPerson] = useState(false);
  const [aufgabe, setAufgabe] = useState<AufgabeArt | null>(null);

  const holen = useCallback(async () => {
    const a = await gespraechLadenAktion({ id });
    if (a.ok) { setD(a.detail); setFehler(null); } else setFehler(a.fehler);
  }, [id]);
  // Das Gespräch wird nur geladen, wenn es geöffnet wird (die Liste hat die Verlaufs-Texte nicht)
  // eslint-disable-next-line react-hooks/set-state-in-effect -- Daten laden beim Öffnen
  useEffect(() => { void holen(); }, [holen]);
  // wenn die Liste sich ändert (neue Mail im Gespräch), den Verlauf neu holen
  const zeile = daten.gespraeche.find((g) => g.id === id);
  const stand = zeile ? `${zeile.letzterEingangAm}|${zeile.status}|${zeile.verknuepft.length}` : "";
  // eslint-disable-next-line react-hooks/set-state-in-effect -- Daten nachladen
  useEffect(() => { if (stand) void holen(); }, [stand, holen]);

  async function aendern(felder: Record<string, unknown>) {
    const a = await gespraechAendernAktion({ id, ...felder });
    setFehler(a.ok ? null : a.fehler);
    await Promise.all([holen(), neuLaden()]);
  }
  async function senden() {
    setSendet(true);
    const a = intern ? await notizAktion({ id, text }) : await antwortenAktion({ id, text });
    setSendet(false);
    if (!a.ok) { setFehler(a.fehler); return; }
    setText(""); setFehler(null);
    await Promise.all([holen(), neuLaden()]);
  }
  async function nachrichtWeg(nachrichtId: string) {
    const a = await nachrichtLoeschenAktion({ id: nachrichtId });
    if (!a.ok) { setFehler(a.fehler); return; }
    setFehler(null);
    if (a.gespraechGeloescht) { setD(null); setFehler("Das Gespräch wurde gelöscht."); await neuLaden(); return; }
    await Promise.all([holen(), neuLaden()]);
  }
  async function gespraechWeg() {
    const a = await gespraechLoeschenAktion({ id });
    if (!a.ok) { setFehler(a.fehler); return; }
    setD(null);
    setFehler("Das Gespräch wurde gelöscht.");
    await neuLaden();
  }
  async function eskalieren() {
    setMenue(false);
    const a = await eskalierenAktion({ id });
    setFehler(a.ok ? null : a.fehler);
    await Promise.all([holen(), neuLaden()]);
  }

  if (!d) return <div className="flaeche pf-leer">{fehler ?? "Lädt …"}</div>;
  const schreiben = daten.darfSchreiben;
  const wartet = d.status === "erledigt" ? null : wartezeitText(d.wartetStunden);
  return (
    <div className="flaeche">
      <div className="pf-kopf">
        <div className="pf-titelzeile">
          <div className="pf-titel">
            <h2>{d.betreff}</h2>
            <span className="nb">{[d.vonName || d.vonKurz, d.vonName ? d.vonKurz : "", d.adresse ?? QUELLE_NAME[d.quelle], wartet ? `wartet ${wartet}` : ""].filter(Boolean).join(" · ")}</span>
          </div>
          <button type="button" className="kn" onClick={() => setPerson(true)}>Person</button>
          {schreiben ? (
            <div className="pf-menue-huelle">
              <button type="button" className="kn" aria-haspopup="menu" aria-expanded={menue} aria-label="Weitere Aktionen" onClick={() => setMenue(!menue)}>…</button>
              {menue ? (
                <div role="menu" className="pf-menue" onKeyDown={(e) => { if (e.key === "Escape") setMenue(false); }}>
                  <button type="button" role="menuitem" onClick={() => { setMenue(false); setAufgabe("bug"); }}>→ Bug anlegen</button>
                  <button type="button" role="menuitem" onClick={() => { setMenue(false); setAufgabe("aufgabe"); }}>→ Aufgabe anlegen</button>
                  <button type="button" role="menuitem" onClick={() => { setMenue(false); setAufgabe("idee"); }}>→ Produktidee</button>
                  <button type="button" role="menuitem" className="pf-menue-trenner" onClick={() => void eskalieren()}>Eskalieren an Alex</button>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
        <div className="pf-felder">
          <label className="pf-lb">Zuständig
            <select className="eing" value={d.zustId ?? ""} disabled={!schreiben} onChange={(e) => void aendern({ zustId: e.target.value || null })}>
              <option value="">Niemand</option>{daten.personen.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label className="pf-lb">Status
            <select className="eing" value={d.status} disabled={!schreiben} onChange={(e) => void aendern({ status: e.target.value })}>
              {STATUS.map((s) => <option key={s} value={s}>{STATUS_NAME[s]}</option>)}
            </select>
          </label>
          <label className="pf-lb">Priorität
            <select className="eing" value={d.prio} disabled={!schreiben} onChange={(e) => void aendern({ prio: e.target.value })}>
              {PRIOS.map((p) => <option key={p} value={p}>{PRIO_NAME[p]}</option>)}
            </select>
          </label>
          <label className="pf-lb">Kategorie
            <select className="eing" value={d.kategorie} disabled={!schreiben} onChange={(e) => void aendern({ kategorie: e.target.value })}>
              {KATEGORIEN.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
            </select>
          </label>
        </div>
        <div className="nb" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <Status art={STATUS_ART[d.status]}>{STATUS_NAME[d.status]}</Status>
          {d.verknuepft.length ? <span>Verknüpft: {d.verknuepft.map((v) => <a key={v.id} className="pf-chip" href={`/aufgaben?aufgabe=${v.id}`}>PRE-{v.nummer} {VERKNUEPFT_ART_NAME[v.art]}</a>)}</span> : null}
        </div>
      </div>
      {fehler ? <div role="alert" className="meldung fehler-meldung" style={{ margin: 14 }}>{fehler}</div> : null}
      {schreiben ? <div style={{ margin: "0 14px 8px" }}><ZweistufigKnopf text="Gespräch löschen" frage="Gespräch mit allen Mails löschen?" ausfuehren={() => void gespraechWeg()} /></div> : null}
      <div className="pf-verlauf" aria-label="Verlauf">
        {d.nachrichten.map((n) => (
          <article key={n.id} className="pf-nachricht" data-art={n.richtung}>
            <div className="pf-nachricht-kopf">
              <strong>{n.wer}</strong>
              <span className="nb">{n.richtung === "ein" ? n.werAdresse : n.richtung === "aus" ? "gesendet" : "interne Notiz, nur das Team sieht sie"}</span>
              <span style={{ flex: 1 }} />
              <span className="nb">{zeitText(n.zeit)}</span>
              {schreiben ? <ZweistufigKnopf text="Löschen" frage="Wirklich löschen?" ariaLabel={`Nachricht von ${n.wer} löschen`} ausfuehren={() => void nachrichtWeg(n.id)} /> : null}
            </div>
            <div className="pf-text">{n.text}</div>
          </article>
        ))}
      </div>
      {schreiben ? (
        <form className="pf-antwort" onSubmit={(e) => { e.preventDefault(); void senden(); }}>
          <div className="pf-antwort-zeile">
            <label className="pf-lb pf-lb-zeile">Vorlage
              <select className="eing" value="" onChange={(e) => { const v = daten.vorlagen.find((x) => x.id === e.target.value); if (v) setText((alt) => (alt ? `${alt}\n\n${v.text}` : v.text)); }}>
                <option value="">einfügen …</option>{daten.vorlagen.map((v) => <option key={v.id} value={v.id}>{v.titel}</option>)}
              </select>
            </label>
            <span style={{ flex: 1 }} />
            <label className="pf-haken"><input type="checkbox" checked={intern || !d.kannAntworten} disabled={!d.kannAntworten} onChange={(e) => setIntern(e.target.checked)} />Interne Notiz (nur das Team sieht sie)</label>
          </div>
          <label className="pf-lb">{intern || !d.kannAntworten ? "Notiz" : `Antwort an ${d.antwortAn ?? "…"}`}
            <textarea className="eing pf-textfeld" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder={intern || !d.kannAntworten ? "Notiz schreiben …" : "Antwort schreiben …"} />
          </label>
          <div className="pf-antwort-zeile">
            <span className="nb" style={{ flex: 1 }}>
              {!d.kannAntworten ? "Auf Gespräche aus Prepped gibt es keine Mail-Antwort, nur Notizen." : intern ? "Nur das Team sieht diese Notiz." : d.hatSignatur ? "Die Signatur wird automatisch angehängt. Danach steht das Gespräch auf „Wartet auf Antwort“." : "Für diese Adresse gibt es noch keine Signatur."}
            </span>
            <button type="submit" className="kn voll" disabled={sendet || !text.trim()}>{intern || !d.kannAntworten ? "Notiz speichern" : "Senden"}</button>
          </div>
        </form>
      ) : <p className="nb" style={{ padding: 14 }}>Du darfst dieses Gespräch lesen, aber nicht bearbeiten.</p>}

      <Seitenpanel offen={person} beiSchliessen={() => setPerson(false)} titel="Person">
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <strong>{d.vonName || "Absender:in"}</strong>
          <span className="nb">{d.vonKurz || QUELLE_NAME[d.quelle]}</span>
          {d.preppedKontoRef ? <p className="nb">Prepped-Konto (Verweis): {d.preppedKontoRef}. Konto-Angaben (Rolle, Plan, zuletzt aktiv) stehen unter „Prepped-Nutzer“, nur für Rollen mit diesem Recht.</p>
            : <p className="nb">Konto-Angaben zeigt das Postfach nie; wer das Recht hat, findet sie unter „Prepped-Nutzer“.</p>}
          <p className="nb pf-trenner">Lernseiten, Chats und Uploads dieser Person sind im HQ nicht sichtbar.</p>
        </div>
      </Seitenpanel>
      <AufgabeDialog key={aufgabe ?? "zu"} art={aufgabe} betreff={d.betreff} personen={daten.personen} beiSchliessen={() => setAufgabe(null)} beiAngelegt={async () => { setAufgabe(null); await Promise.all([holen(), neuLaden()]); }} id={id} />
    </div>
  );
}

const ART_TEXT: Record<AufgabeArt, { titel: string; knopf: string }> = { bug: { titel: "Bug anlegen", knopf: "Bug anlegen" }, aufgabe: { titel: "Aufgabe anlegen", knopf: "Aufgabe anlegen" }, idee: { titel: "Produktidee anlegen", knopf: "Idee anlegen" } };

function AufgabeDialog({ art, betreff, personen, id, beiSchliessen, beiAngelegt }: { art: AufgabeArt | null; betreff: string; personen: { id: string; name: string }[]; id: string; beiSchliessen: () => void; beiAngelegt: () => Promise<void> }) {
  const [titel, setTitel] = useState(betreff);
  const [wer, setWer] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  const t = ART_TEXT[art ?? "aufgabe"];
  async function anlegen(e: React.FormEvent) {
    e.preventDefault();
    if (!art) return;
    const a = await alsAufgabeAktion({ id, art, titel, zustaendigId: wer || null });
    if (!a.ok) { setFehler(a.fehler); return; }
    setFehler(null);
    await beiAngelegt();
  }
  return (
    <Dialog offen={art !== null} beiSchliessen={beiSchliessen} titel={t.titel} fuss={<><button type="button" className="kn" onClick={beiSchliessen}>Abbrechen</button><button type="submit" form="pf-aufgabe-form" className="kn voll">{t.knopf}</button></>}>
      <form id="pf-aufgabe-form" className="feld" onSubmit={anlegen} noValidate>
        <p className="nb">Aus dem Gespräch. Ein Link zum Gespräch wird angehängt, keine Personendaten aus der Mail.</p>
        {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
        <label htmlFor="pf-a-titel">Titel</label>
        <input id="pf-a-titel" className="eing" value={titel} maxLength={160} onChange={(e) => setTitel(e.target.value)} data-autofokus />
        <label htmlFor="pf-a-wer">Zuständig</label>
        <select id="pf-a-wer" className="eing" value={wer} onChange={(e) => setWer(e.target.value)}><option value="">Niemand</option>{personen.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
      </form>
    </Dialog>
  );
}

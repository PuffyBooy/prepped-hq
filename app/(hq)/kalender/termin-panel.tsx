"use client";

import Link from "next/link";
import { useState } from "react";
import { Ladeknopf } from "@/components/ladeknopf";
import { Status } from "@/components/status";
import { EBENE_NAME, ERINNERUNG_NAME, SCHULE_BIS, WIEDERHOLUNG_NAME, tagLang, tagMitWochentag, zeitText } from "@/lib/kalender-regeln";
import type { KalenderEintrag, KalenderPerson } from "@/lib/kalender-typen";
import { aufgabeAusNotizAktion, notizSpeichernAktion, terminLoeschenAktion } from "./aktionen";

/** Zeile „Mi, 16.12.2026 · 18:00–18:30“ bzw. „23.12.2026 – 06.01.2027 · ganztägig“ */
function wannText(e: KalenderEintrag): string {
  const tag = e.tagVon === e.tagBis ? tagMitWochentag(e.tagVon) : `${tagLang(e.tagVon)} – ${tagLang(e.tagBis)}`;
  return e.ganztag ? `${tag} · ganztägig` : e.tagVon === e.tagBis ? `${tag} · ${zeitText(e)}` : `${tagLang(e.tagVon)} ${e.startUhr} – ${tagLang(e.tagBis)} ${e.endeUhr}`;
}

const zeilenAus = (text: string): string[] => text.split("\n").map((z) => z.replace(/^\s*(?:[-•*]|\d+[.)]|\[[ x]?\])\s*/i, "").trim()).filter(Boolean).slice(0, 30);

/** Der Inhalt des Seitenpanels zu einem Termin: Wann, Teilnehmer, Meeting-Notizen, „Aufgabe aus Notiz“, Löschen */
export function TerminPanel({
  eintrag, personen, ich, darfAufgabe, beiAendern, beiGeaendert, beiGeloescht,
}: { eintrag: KalenderEintrag; personen: KalenderPerson[]; ich: string; darfAufgabe: boolean; beiAendern: () => void; beiGeaendert: () => void; beiGeloescht: () => void }) {
  const [notiz, setNotiz] = useState(eintrag.notiz);
  const [gespeichert, setGespeichert] = useState(eintrag.notiz);
  const [zeile, setZeile] = useState("");
  const [meldung, setMeldung] = useState<{ art: "ok" | "fehler"; text: string } | null>(null);
  const [aufgabe, setAufgabe] = useState<{ id: string; nummer: number; titel: string } | null>(null);
  const [sicher, setSicher] = useState(false);
  const [laeuft, setLaeuft] = useState(false);
  const [aktion, setAktion] = useState<"notiz" | "aufgabe" | "loeschen" | null>(null);

  const hq = eintrag.quelle === "hq";
  const abgeleitet = eintrag.quelle === "aufgabe" || eintrag.quelle === "frist" || eintrag.quelle === "social";
  const zeilen = zeilenAus(notiz);
  const gewaehlt = zeilen.includes(zeile) ? zeile : (zeilen[0] ?? "");

  async function speichern(): Promise<boolean> {
    if (notiz === gespeichert) return true;
    const a = await notizSpeichernAktion({ id: eintrag.id, notiz });
    if (!a.ok) { setMeldung({ art: "fehler", text: a.fehler }); return false; }
    setGespeichert(notiz);
    beiGeaendert();
    return true;
  }

  async function notizKnopf() {
    setLaeuft(true);
    setAktion("notiz");
    if (await speichern()) setMeldung({ art: "ok", text: "Notiz gespeichert." });
    setLaeuft(false);
    setAktion(null);
  }

  async function ausNotiz() {
    setLaeuft(true);
    setAktion("aufgabe");
    setMeldung(null);
    if (await speichern()) {
      const a = await aufgabeAusNotizAktion({ id: eintrag.id, text: gewaehlt });
      if (a.ok) setAufgabe({ id: a.id, nummer: a.nummer, titel: gewaehlt });
      else setMeldung({ art: "fehler", text: a.fehler });
    }
    setLaeuft(false);
    setAktion(null);
  }

  async function loeschen() {
    setLaeuft(true);
    setAktion("loeschen");
    const a = await terminLoeschenAktion({ id: eintrag.id });
    setLaeuft(false);
    setAktion(null);
    if (!a.ok) { setMeldung({ art: "fehler", text: a.fehler }); setSicher(false); return; }
    beiGeloescht();
  }

  return (
    <div>
      <p style={{ margin: "0 0 4px", fontWeight: 500 }}>{wannText(eintrag)}</p>
      <p className="nb" style={{ margin: "0 0 12px" }}>
        {EBENE_NAME[eintrag.ebene]}
        {hq ? ` · ${eintrag.wiederholung === "keine" ? "Einmalig" : WIEDERHOLUNG_NAME[eintrag.wiederholung]} · Erinnerung ${ERINNERUNG_NAME[eintrag.erinnerungMin] ?? "keine"}` : ""}
        {eintrag.erstellerName && hq ? ` · von ${eintrag.erstellerName}` : ""}
      </p>
      {eintrag.schule ? <p role="status" className="kal-warn" style={{ margin: "0 0 12px", fontSize: 12 }}>Überschneidet sich mit der Schulzeit (Mo–Fr bis {SCHULE_BIS}, nicht verfügbar).</p> : null}
      {eintrag.beschaeftigt ? <p className="nb">{eintrag.googleBesitzer ?? "Die Person"} ist zu dieser Zeit beschäftigt (Google Kalender). Mehr sieht das Team nicht.</p> : null}
      {eintrag.quelle === "google" && !eintrag.beschaeftigt ? <p className="nb">Aus deinem Google Kalender · nur dort änderbar.</p> : null}
      {abgeleitet ? <p className="nb">{eintrag.quelle === "aufgabe" ? "Frist einer Aufgabe." : eintrag.quelle === "social" ? "Geplanter Post aus Social Media." : "Frist aus Förderungen & Fristen."} {eintrag.link ? <Link href={eintrag.link}>{eintrag.quelle === "aufgabe" ? "In Aufgaben öffnen" : eintrag.quelle === "social" ? "Im Social-Planer öffnen" : "In Förderungen & Fristen öffnen"}</Link> : null}</p> : null}

      {eintrag.teilnehmer.length > 0 ? (
        <div className="kal-panel-feld">
          <span className="zt">Teilnehmer</span>
          <ul className="kal-personen">
            {eintrag.teilnehmer.map((p) => {
              const person = personen.find((x) => x.id === p.id) ?? p;
              return (
                <li key={p.id}>
                  <span className="av" aria-hidden="true" style={{ background: person.farbe, width: 22, height: 22, fontSize: 10 }}>{person.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2)}</span>
                  {person.name}{p.id === ich ? " (du)" : ""}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {hq ? (
        <div className="kal-panel-feld">
          <label htmlFor="kp-notiz" className="zt">Meeting-Notizen</label>
          <textarea id="kp-notiz" rows={7} value={notiz} readOnly={!eintrag.darfAendern} onChange={(e) => setNotiz(e.target.value)} maxLength={5000} placeholder={eintrag.darfAendern ? "Was wurde besprochen? Jede Zeile kann eine Aufgabe werden." : ""} />
          <span className="nb">Bleibt am Termin gespeichert, auch nach dem Schließen.</span>
        </div>
      ) : eintrag.notiz ? (
        <div className="kal-panel-feld">
          <span className="zt">Beschreibung</span>
          <p style={{ margin: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{eintrag.notiz}</p>
        </div>
      ) : null}

      {meldung ? <div role={meldung.art === "fehler" ? "alert" : "status"} className={meldung.art === "fehler" ? "meldung fehler-meldung" : "nb"} style={{ marginBottom: 12 }}>{meldung.text}</div> : null}

      {hq && eintrag.darfAendern ? (
        <div className="kal-aktionen">
          <Ladeknopf laedt={aktion === "notiz"} ladetext="Speichert …" onClick={() => void notizKnopf()} disabled={laeuft || notiz === gespeichert}>Notiz speichern</Ladeknopf>
          {darfAufgabe ? (
            <>
              {zeilen.length > 1 ? (
                <select className="eing" style={{ width: "auto", maxWidth: "100%" }} aria-label="Zeile aus der Notiz" value={gewaehlt} onChange={(e) => setZeile(e.target.value)}>
                  {zeilen.map((z) => <option key={z} value={z}>{z.length > 50 ? `${z.slice(0, 49)}…` : z}</option>)}
                </select>
              ) : null}
              <Ladeknopf laedt={aktion === "aufgabe"} ladetext="Legt an …" onClick={() => void ausNotiz()} disabled={laeuft || zeilen.length === 0}>Aufgabe aus Notiz</Ladeknopf>
            </>
          ) : null}
        </div>
      ) : null}

      {aufgabe ? (
        <div role="status" className="kal-erfolg">
          <strong style={{ fontWeight: 600 }}>PRE-{aufgabe.nummer} angelegt</strong>
          <span className="nb">„{aufgabe.titel}“ · Status: Eingang</span>
          <Link href={`/aufgaben?aufgabe=${aufgabe.id}`}>In Aufgaben öffnen</Link>
        </div>
      ) : null}

      {hq && eintrag.darfAendern ? (
        <div className="kal-aktionen">
          <button type="button" className="kn" onClick={beiAendern}>Bearbeiten</button>
          {sicher ? (
            <>
              <Ladeknopf className="kn voll" laedt={aktion === "loeschen"} ladetext="Löscht …" onClick={() => void loeschen()} disabled={laeuft}>Wirklich löschen</Ladeknopf>
              <button type="button" className="kn" onClick={() => setSicher(false)}>Abbrechen</button>
            </>
          ) : (
            <button type="button" className="kn" onClick={() => setSicher(true)}>Termin löschen</button>
          )}
        </div>
      ) : null}
      {eintrag.quelle === "google" ? <Status art="neutral">Google Kalender</Status> : null}
    </div>
  );
}

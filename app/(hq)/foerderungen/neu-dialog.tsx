"use client";

import { useState } from "react";
import { Dialog } from "@/components/dialog";
import { Ladeknopf } from "@/components/ladeknopf";
import { ANTRAG_ART, ANTRAG_ART_NAME, type AntragArt } from "@/lib/fristen-regeln";
import type { PersonFrist } from "@/lib/fristen-typen";
import { antragAnlegenAktion, fristAnlegenAktion } from "./aktionen";

type Art = "frist" | "antrag" | "idee";
const ARTEN: { id: Art; name: string; hinweis: string }[] = [
  { id: "frist", name: "Frist", hinweis: "Eine Frist mit Erinnerung 7 und 1 Tag vorher." },
  { id: "antrag", name: "Antrag", hinweis: "Ein Antrag, an dem ihr schon arbeitet (Status „In Arbeit“)." },
  { id: "idee", name: "Idee", hinweis: "Ein mögliches Programm, noch nicht entschieden." },
];

/** „+ Frist / Antrag“: ein Dialog für Frist, Antrag und Idee (wie im Entwurf) */
export function NeuDialog({
  offen, beiSchliessen, personen, ich, beiAngelegt,
}: { offen: boolean; beiSchliessen: () => void; personen: PersonFrist[]; ich: string; beiAngelegt: (zeigeTab?: "fristen" | "antraege" | "ideen") => void }) {
  const [art, setArt] = useState<Art>("frist");
  const [titel, setTitel] = useState("");
  const [stelle, setStelle] = useState("");
  const [antragArt, setAntragArt] = useState<AntragArt>("foerderung");
  const [datum, setDatum] = useState("");
  const [fristTitel, setFristTitel] = useState("");
  const [wer, setWer] = useState(personen.some((p) => p.id === ich) ? ich : "");
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);

  async function anlegen(e: React.FormEvent) {
    e.preventDefault();
    setLaeuft(true);
    const a = art === "frist"
      ? await fristAnlegenAktion({ titel, datum, zustId: wer || null })
      : await antragAnlegenAktion({ programm: titel, stelle, art: antragArt, status: art === "antrag" ? "in_arbeit" : "idee", zustaendigId: wer || null, fristDatum: datum || null, fristTitel });
    setLaeuft(false);
    if (!a.ok) return setFehler(a.fehler);
    setTitel(""); setStelle(""); setDatum(""); setFristTitel(""); setFehler(null);
    beiAngelegt(art === "frist" ? "fristen" : art === "antrag" ? "antraege" : "ideen");
  }

  const aktuell = ARTEN.find((a) => a.id === art);
  return (
    <Dialog offen={offen} beiSchliessen={beiSchliessen} titel="Neu eintragen" fuss={<>
      <button type="button" className="kn" onClick={beiSchliessen}>Abbrechen</button>
      <Ladeknopf type="submit" form="fr-neu-form" className="kn voll" laedt={laeuft} ladetext="Legt an …">{art === "frist" ? "Frist anlegen" : art === "antrag" ? "Antrag anlegen" : "Idee anlegen"}</Ladeknopf>
    </>}>
      <form id="fr-neu-form" onSubmit={anlegen} noValidate className="feld">
        {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
        <div role="group" aria-label="Was möchtest du eintragen?" style={{ display: "flex", gap: 6 }}>
          {ARTEN.map((a) => (
            <button key={a.id} type="button" className="kn" style={{ flex: 1, justifyContent: "center", ...(art === a.id ? { borderColor: "var(--tx)", fontWeight: 700 } : {}) }} aria-pressed={art === a.id} onClick={() => setArt(a.id)}>{a.name}</button>
          ))}
        </div>
        <span className="nb">{aktuell?.hinweis}</span>
        <label htmlFor="fr-titel">{art === "frist" ? "Was ist fällig" : "Programm"}</label>
        <input id="fr-titel" className="eing" value={titel} onChange={(e) => setTitel(e.target.value)} maxLength={160} placeholder={art === "frist" ? "z. B. Jahresabschluss an Steuerberatung" : "z. B. Gründungsstipendium Hochschule"} data-autofokus />
        {art !== "frist" ? (
          <>
            <label htmlFor="fr-stelle">Förderstelle / Veranstalter</label>
            <input id="fr-stelle" className="eing" value={stelle} onChange={(e) => setStelle(e.target.value)} maxLength={120} placeholder="z. B. Stadt, Agentur, Unternehmen" />
            <label htmlFor="fr-art">Art</label>
            <select id="fr-art" className="eing" value={antragArt} onChange={(e) => setAntragArt(e.target.value as AntragArt)}>
              {ANTRAG_ART.map((a) => <option key={a} value={a}>{ANTRAG_ART_NAME[a]}</option>)}
            </select>
          </>
        ) : null}
        <label htmlFor="fr-datum">{art === "frist" ? "Frist" : "Frist (optional)"}</label>
        <input id="fr-datum" type="date" className="eing" value={datum} onChange={(e) => setDatum(e.target.value)} />
        {art !== "frist" && datum ? (
          <>
            <label htmlFor="fr-was">Was ist an diesem Tag fällig</label>
            <input id="fr-was" className="eing" value={fristTitel} onChange={(e) => setFristTitel(e.target.value)} maxLength={160} placeholder="Einreichung" />
          </>
        ) : null}
        <label htmlFor="fr-wer">Verantwortlich</label>
        <select id="fr-wer" className="eing" value={wer} onChange={(e) => setWer(e.target.value)}>
          <option value="">Niemand</option>
          {personen.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <span className="nb">Programmnamen, Beträge und Fristen vor Einreichung prüfen.</span>
      </form>
    </Dialog>
  );
}

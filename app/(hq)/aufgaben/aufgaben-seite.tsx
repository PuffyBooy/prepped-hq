"use client";

import { useCallback, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Dialog, Seitenpanel } from "@/components/dialog";
import { useEchtzeitLaden } from "@/components/echtzeit-client";
import { Leerzustand } from "@/components/leerzustand";
import { useKopfplatz } from "@/components/kopfplatz";
import { passtInBereich, passtZurSuche, type Bereich } from "@/lib/aufgaben-board";
import { naechsterStatus, STATUS_NAME, preNummer, type Status } from "@/lib/aufgaben-regeln";
import type { ListeDaten } from "@/lib/aufgaben-typen";
import { alleGesehenAktion, listeLadenAktion, projektAnlegenAktion, statusAktion } from "./aktionen";
import { AufgabenLinks } from "./aufgaben-seite-links";
import { AufgabenListe } from "./aufgaben-liste";
import { Board } from "./board";
import { DetailPanel } from "./detail-panel";
import { NeuFuerDich } from "./neu-fuer-dich";
import { SchnellEingabe } from "./schnell-eingabe";

type Rueckgaengig = { id: string; nummer: number; von: Status; nach: Status } | null;

/**
 * Die Aufgaben-Seite (docs/SEITEN.md, Entwurf C): links Projekte und Filter, in der Mitte „Neu für dich“, die Eingabezeile
 * und das Board (oder die Liste), das Detail im Seitenpanel. Die EINE Haupt-Aktion ist „+ Aufgabe“ in der Kopfzeile (sie
 * springt in die Eingabezeile). Änderungen von anderen kommen über die Echtzeit-Verbindung (Ereignis „aufgabe“).
 * Jede Statusänderung zeigt „Rückgängig“ (ein Klick, gilt auch nach dem Neuladen der Liste).
 */
export function AufgabenSeite({ start, extern, anfangAufgabe }: { start: ListeDaten; extern: boolean; anfangAufgabe: string | null }) {
  const kopfplatz = useKopfplatz();
  const [daten, setDaten] = useState(start);
  const [bereich, setBereich] = useState<Bereich>(extern ? { art: "meine" } : { art: "alle" });
  const [ansicht, setAnsicht] = useState<"board" | "liste">("board");
  const [suche, setSuche] = useState("");
  const [offen, setOffen] = useState<string | null>(anfangAufgabe);
  const [rueck, setRueck] = useState<Rueckgaengig>(null);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [projektDialog, setProjektDialog] = useState(false);
  const [projektName, setProjektName] = useState("");
  const [projektFehler, setProjektFehler] = useState<string | null>(null);

  const laden = useCallback(async () => {
    const a = await listeLadenAktion();
    // Nur ersetzen, wenn sich wirklich etwas geändert hat: Ein gleicher Stand soll keine neue Zeichnung auslösen
    if (a.ok) setDaten((alt) => (JSON.stringify(alt) === JSON.stringify(a.liste) ? alt : a.liste));
  }, []);
  useEchtzeitLaden("aufgabe", () => void laden());

  const { aufgaben, heute, ich, projekte, personen, darfAendern, darfSchreiben } = daten;
  const zahlen = useMemo(() => {
    const zaehle = (b: Bereich) => aufgaben.filter((a) => a.status !== "erledigt" && passtInBereich(a, b, ich, heute)).length;
    return { meine: zaehle({ art: "meine" }), heute: zaehle({ art: "heute" }), ueber: zaehle({ art: "ueber" }), alle: aufgaben.filter((a) => a.status !== "erledigt").length, neu: aufgaben.filter((a) => a.neu).length };
  }, [aufgaben, ich, heute]);
  const sicht = useMemo(() => aufgaben.filter((a) => passtInBereich(a, bereich, ich, heute) && passtZurSuche(a, suche)), [aufgaben, bereich, ich, heute, suche]);
  const neue = useMemo(() => aufgaben.filter((a) => a.neu), [aufgaben]);

  async function verschieben(id: string, nach: Status, mitRueck = true) {
    const a = aufgaben.find((x) => x.id === id);
    const r = await statusAktion({ id, status: nach });
    if (!r.ok) return setMeldung(r.fehler);
    setMeldung(null);
    if (a && mitRueck) setRueck({ id, nummer: a.nummer, von: r.von, nach });
    await laden();
  }

  async function rueckgaengig() {
    if (!rueck) return;
    const r = rueck;
    setRueck(null);
    await verschieben(r.id, r.von, false);
  }

  async function projektAnlegen(e: React.FormEvent) {
    e.preventDefault();
    const a = await projektAnlegenAktion({ name: projektName });
    if (!a.ok) return setProjektFehler(a.fehler);
    setProjektName("");
    setProjektFehler(null);
    setProjektDialog(false);
    await laden();
    setBereich({ art: "projekt", id: a.id });
  }

  const titel = bereich.art === "projekt" ? (projekte.find((p) => p.id === bereich.id)?.name ?? "Projekt") : ({ meine: "Meine", heute: "Heute", ueber: "Überfällig", alle: "Alle", neu: "Neu für dich" })[bereich.art];
  const projektId = bereich.art === "projekt" ? bereich.id : null;

  return (
    <>
      {kopfplatz && darfAendern
        ? createPortal(<button type="button" className="kn voll" onClick={() => document.getElementById("aufg-neu")?.focus()}>+ Aufgabe</button>, kopfplatz)
        : null}

      <div className="aufg">
        <AufgabenLinks bereich={bereich} zahlen={zahlen} projekte={projekte} extern={extern} darfAendern={darfAendern} beiWahl={setBereich} beiNeuesProjekt={() => setProjektDialog(true)} />

        <div className="aufg-haupt">
          <div className="aufg-kopf">
            <h2># {titel}</h2>
            <span className="nb">{sicht.filter((a) => a.status !== "erledigt").length} offen</span>
            <span className="platz" />
            <label className="nur-screenreader" htmlFor="aufg-suche">Aufgaben durchsuchen</label>
            <input id="aufg-suche" type="search" className="eing" style={{ width: 200, height: 30 }} value={suche} onChange={(e) => setSuche(e.target.value)} placeholder="Suchen …" />
            <div role="group" aria-label="Ansicht" style={{ display: "flex", gap: 4 }}>
              <button type="button" className="kn" aria-pressed={ansicht === "board"} style={ansicht === "board" ? { borderColor: "var(--tx)", fontWeight: 700 } : undefined} onClick={() => setAnsicht("board")}>Board</button>
              <button type="button" className="kn" aria-pressed={ansicht === "liste"} style={ansicht === "liste" ? { borderColor: "var(--tx)", fontWeight: 700 } : undefined} onClick={() => setAnsicht("liste")}>Liste</button>
            </div>
          </div>

          {darfAendern ? <SchnellEingabe projektId={projektId} beiAngelegt={(id) => { void laden(); setOffen(id); }} /> : null}
          {meldung ? <div role="alert" className="meldung fehler-meldung">{meldung}</div> : null}
          {extern ? null : <NeuFuerDich aufgaben={neue} beiOeffnen={setOffen} beiAlleGelesen={() => void alleGesehenAktion().then(laden)} />}

          {sicht.length === 0 ? (
            <div className="flaeche">
              <Leerzustand
                satz={aufgaben.length === 0 ? (extern ? "Dir ist noch nichts zugewiesen." : "Noch keine Aufgaben. Schreib oben eine hin.") : "Hier gibt es nichts, was zu deiner Auswahl passt."}
                aktion={aufgaben.length > 0 && bereich.art !== "alle" && !extern ? <button type="button" className="kn" onClick={() => { setBereich({ art: "alle" }); setSuche(""); }}>Alle anzeigen</button> : undefined}
              />
            </div>
          ) : ansicht === "board" ? (
            <Board aufgaben={sicht} heute={heute} gewaehlt={offen} darfSchreiben={darfSchreiben} beiOeffnen={setOffen} beiVerschieben={(id, nach) => void verschieben(id, nach)} />
          ) : (
            <AufgabenListe aufgaben={sicht} heute={heute} gewaehlt={offen} darfSchreiben={darfSchreiben} beiOeffnen={setOffen} beiWeiter={(a) => void verschieben(a.id, naechsterStatus(a.status))} />
          )}
        </div>
      </div>

      <Seitenpanel offen={offen !== null} beiSchliessen={() => setOffen(null)} titel="Aufgabe">
        {offen ? (
          <DetailPanel
            key={offen}
            id={offen}
            personen={personen}
            projekte={projekte}
            beiGeaendert={() => void laden()}
            beiStatus={(id, nach) => verschieben(id, nach)}
            beiGeloescht={() => { setOffen(null); void laden(); }}
            beiOeffnen={setOffen}
          />
        ) : null}
      </Seitenpanel>

      <Dialog offen={projektDialog} beiSchliessen={() => setProjektDialog(false)} titel="Neues Projekt" fuss={<>
        <button type="button" className="kn" onClick={() => setProjektDialog(false)}>Abbrechen</button>
        <button type="submit" form="projekt-form" className="kn voll">Projekt anlegen</button>
      </>}>
        <form id="projekt-form" onSubmit={projektAnlegen} noValidate className="feld">
          {projektFehler ? <div role="alert" className="meldung fehler-meldung">{projektFehler}</div> : null}
          <label htmlFor="projekt-name">Name</label>
          <input id="projekt-name" className="eing" value={projektName} onChange={(e) => setProjektName(e.target.value)} maxLength={60} placeholder="z. B. Matura 2027" data-autofokus />
        </form>
      </Dialog>

      {rueck ? (
        <div className="rueckgaengig" role="status">
          <span>{preNummer(rueck.nummer)} → {STATUS_NAME[rueck.nach]}</span>
          <button type="button" className="kn" onClick={() => void rueckgaengig()}>Rückgängig</button>
          <button type="button" className="kn" aria-label="Meldung schließen" onClick={() => setRueck(null)}>×</button>
        </div>
      ) : null}
    </>
  );
}


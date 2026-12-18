"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Seitenpanel } from "@/components/dialog";
import { useEchtzeitLaden } from "@/components/echtzeit-client";
import { useKopfplatz } from "@/components/kopfplatz";
import { createPortal } from "react-dom";
import { vornameVon } from "@/lib/chat-regeln";
import type { KanalDetails, KanalZeile, NachrichtDaten } from "@/lib/chat-typen";
import {
  anheftenAktion, bearbeitenAktion, detailsLadenAktion, kanaeleLadenAktion, loeschenAktion, loesenAktion, reagierenAktion, speichernAktion,
} from "./aktionen";
import { ausNachrichtAktion } from "../aufgaben/aktionen";
import { DetailsPanel } from "./details-panel";
import { KanalAufgaben } from "./kanal-aufgaben";
import { Eingabe } from "./eingabe";
import { AlleKanaeleDialog, DirektDialog } from "./kanal-browser";
import { KanalAnlegenDialog } from "./kanal-dialoge";
import { KanalListe } from "./kanal-liste";
import type { ZeilenAktionen } from "./nachricht-zeile";
import { SuchePanel } from "./suche-panel";
import { ThreadPanel } from "./thread-panel";
import { VerlaufAnsicht } from "./verlauf-ansicht";

type Panel = "thread" | "details" | "suche" | "aufgaben" | null;
type Ich = { id: string; name: string; farbe: string };

/**
 * Die Chat-Seite (docs/SEITEN.md): Kanalliste, Verlauf, Eingabe, und im Seitenpanel Thread, Details oder Suche.
 * Die EINE Haupt-Aktion der Seite ist „+ Kanal“ (in der Kopfzeile). Neue Nachrichten, Änderungen und Mitgliedschaften
 * kommen über die Echtzeit-Verbindung; die Kanalliste (mit Ungelesen-Zahlen) wird bei jedem Ereignis „chat“ neu geholt.
 */
export function ChatSeite({
  ich, moderator, extern, darfSchreiben, darfAufgaben, darfAufgabeAnlegen, kanaeleStart, anfang,
}: {
  ich: Ich; moderator: boolean; extern: boolean; darfSchreiben: boolean; darfAufgaben: boolean; darfAufgabeAnlegen: boolean; kanaeleStart: KanalZeile[];
  anfang: { kanal: string | null; thread: string | null; nachricht: string | null };
}) {
  const kopfplatz = useKopfplatz();
  const [kanaele, setKanaele] = useState(kanaeleStart);
  const [aktiv, setAktiv] = useState(anfang.kanal);
  const [panel, setPanel] = useState<Panel>(anfang.thread ? "thread" : null);
  const [threadId, setThreadId] = useState<string | null>(anfang.thread);
  const [markiert, setMarkiert] = useState<string | null>(anfang.nachricht);
  const [version, setVersion] = useState(0);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [hinweis, setHinweis] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"neu" | "alle" | "direkt" | null>(null);
  const [mitglieder, setMitglieder] = useState<KanalDetails["mitglieder"]>([]);

  const kanal = kanaele.find((k) => k.id === aktiv) ?? null;
  const vornamen = useMemo(() => mitglieder.map((m) => vornameVon(m.name)), [mitglieder]);

  const listeLaden = useCallback(async () => {
    const a = await kanaeleLadenAktion();
    // Nur ersetzen, wenn sich wirklich etwas geändert hat: Ein gleicher Stand soll keine neue Zeichnung auslösen
    if (a.ok) setKanaele((alt) => (JSON.stringify(alt) === JSON.stringify(a.kanaele) ? alt : a.kanaele));
  }, []);
  // Bei jedem Chat-Ereignis und nach jeder (Neu-)Verbindung die Liste mit den Ungelesen-Zahlen neu holen
  useEchtzeitLaden("chat", () => void listeLaden());

  // Mitglieder des offenen Kanals (für @-Auswahl und das Hervorheben von Erwähnungen)
  useEffect(() => {
    if (!aktiv) return;
    let aktuell = true;
    void detailsLadenAktion({ kanalId: aktiv }).then((a) => {
      if (aktuell && a.ok) setMitglieder(a.details.mitglieder);
    });
    return () => {
      aktuell = false;
    };
  }, [aktiv, version]);

  function waehlen(id: string) {
    setAktiv(id);
    setPanel(null);
    setThreadId(null);
    setMarkiert(null);
    window.history.replaceState(null, "", `/chat?kanal=${id}`);
  }
  const neuLaden = useCallback(() => void listeLaden(), [listeLaden]);
  const nachAktion = (a: { ok: boolean; fehler?: string }) => {
    if (!a.ok) setMeldung(a.fehler ?? "Das hat nicht geklappt.");
    else setMeldung(null);
    setVersion((v) => v + 1);
  };

  const aktionen: ZeilenAktionen = {
    reagieren: (n, zeichen) => void reagierenAktion({ id: n.id, zeichen }).then(nachAktion),
    thread: (n) => {
      setThreadId(n.id);
      setPanel("thread");
    },
    speichern: (n) => void speichernAktion({ id: n.id, an: !n.gespeichert }).then(nachAktion),
    anheften: (n) => void anheftenAktion({ id: n.id, an: !n.angeheftet }).then(nachAktion),
    loesen: (n) => void loesenAktion({ id: n.id, geloest: !n.geloest }).then(nachAktion),
    bearbeiten: async (n: NachrichtDaten, text: string) => {
      const a = await bearbeitenAktion({ id: n.id, text });
      if (a.ok) setVersion((v) => v + 1);
      return a.ok ? null : a.fehler;
    },
    loeschen: (n) => void loeschenAktion({ id: n.id }).then(nachAktion),
    // „Als Aufgabe“: ein Klick, dann steht „PRE-xxx“ an der Nachricht (Link zur Aufgabe, Herkunft führt zurück)
    alsAufgabe: darfAufgabeAnlegen
      ? (n) => void ausNachrichtAktion({ id: n.id }).then((a) => {
          if (!a.ok) return setMeldung(a.fehler);
          setMeldung(null);
          setHinweis(a.schonDa ? `Dazu gibt es schon PRE-${a.nummer}.` : `PRE-${a.nummer} angelegt (Aufgaben › Eingang).`);
          setVersion((v) => v + 1);
        })
      : undefined,
  };

  // Sucht in der Palette oder im Panel nach einem Treffer: Kanal öffnen, zur Nachricht springen oder den Thread zeigen
  function treffer(t: { kanalId: string; nachrichtId: string; elternId: string | null }) {
    setAktiv(t.kanalId);
    setMarkiert(t.elternId ?? t.nachrichtId);
    if (t.elternId) {
      setThreadId(t.elternId);
      setPanel("thread");
    } else setPanel(null);
    window.history.replaceState(null, "", `/chat?kanal=${t.kanalId}`);
  }

  const gesperrtGrund = !kanal ? null : kanal.archiviert ? "Dieser Kanal ist archiviert. Hier kann nichts mehr geschrieben werden." : !darfSchreiben ? "Du darfst im Chat nur lesen." : null;
  const titel = kanal ? (kanal.art === "dm" ? kanal.name : `#${kanal.name}`) : "Chat";

  return (
    <>
      {kopfplatz && darfSchreiben && !extern
        ? createPortal(<button type="button" className="kn voll" onClick={() => setDialog("neu")} aria-haspopup="dialog">+ Kanal</button>, kopfplatz)
        : null}

      <div className="chat">
        <KanalListe kanaele={kanaele} aktiv={aktiv} darfSchreiben={darfSchreiben} extern={extern} beiWahl={waehlen} beiAlle={() => setDialog("alle")} beiNeueDirekt={() => setDialog("direkt")} />

        <section className="chat-haupt" aria-label={kanal ? `Kanal ${titel}` : "Kein Kanal gewählt"}>
          {kanal ? (
            <>
              <div className="chat-kopf">
                <h2>{titel}</h2>
                {kanal.beschreibung ? <span className="nb">{kanal.beschreibung}</span> : null}
                <span className="platz" />
                {darfAufgaben ? <button type="button" className="kn" onClick={() => setPanel("aufgaben")}>Aufgaben</button> : null}
                <button type="button" className="kn" onClick={() => setPanel("suche")}>Suche</button>
                <button type="button" className="kn" onClick={() => setPanel("details")}>Details</button>
              </div>
              {meldung ? <div role="alert" className="meldung fehler-meldung" style={{ margin: "8px 14px 0" }}>{meldung}</div> : null}
              {hinweis ? (
                <div role="status" className="zeile" style={{ margin: "8px 14px 0", border: "1px solid var(--ln)", borderRadius: "var(--radius-klein)", background: "var(--so)" }}>
                  <span style={{ flex: 1 }}>{hinweis}</span>
                  <Link className="kn" href="/aufgaben">Zu den Aufgaben</Link>
                  <button type="button" className="kn" aria-label="Meldung schließen" onClick={() => setHinweis(null)}>×</button>
                </div>
              ) : null}
              <VerlaufAnsicht
                key={`verlauf-${kanal.id}`}
                kanalId={kanal.id}
                ich={ich.id}
                ichName={ich.name}
                moderator={moderator}
                darfSchreiben={kanal.schreiben}
                vornamen={vornamen}
                aktionen={aktionen}
                markiert={markiert}
                beiAktualisiert={neuLaden}
                version={version}
              />
              <Eingabe key={`eingabe-${kanal.id}`} kanalId={kanal.id} mitglieder={mitglieder} platzhalter={`Nachricht an ${titel}`} gesperrtGrund={gesperrtGrund} beiGesendet={() => setVersion((v) => v + 1)} />
            </>
          ) : (
            <div className="leer" style={{ margin: "auto" }}>
              <p>{extern ? "Du bist noch in keinem Kanal. Wer dich einlädt, macht dich zum Mitglied." : "Du bist noch in keinem Kanal."}</p>
              {extern ? null : <button type="button" className="kn voll" onClick={() => setDialog("alle")}>Alle Kanäle ansehen</button>}
            </div>
          )}
        </section>
      </div>

      <Seitenpanel offen={panel === "thread" && threadId !== null} beiSchliessen={() => setPanel(null)} titel="Thread">
        {kanal && threadId ? (
          <ThreadPanel
            key={threadId}
            nachrichtId={threadId}
            kanalId={kanal.id}
            ich={ich.id}
            ichName={ich.name}
            moderator={moderator}
            darfSchreiben={kanal.schreiben}
            vornamen={vornamen}
            mitglieder={mitglieder}
            aktionen={{ ...aktionen, thread: undefined }}
            version={version}
            beiGesendet={() => setVersion((v) => v + 1)}
            gesperrtGrund={gesperrtGrund}
          />
        ) : null}
      </Seitenpanel>
      <Seitenpanel offen={panel === "details" && kanal !== null} beiSchliessen={() => setPanel(null)} titel={`Details: ${titel}`}>
        {kanal ? (
          <DetailsPanel
            kanal={kanal}
            ich={ich.id}
            beiGeaendert={() => { void listeLaden(); setVersion((v) => v + 1); }}
            beiOeffnen={(id) => { setMarkiert(id); setPanel(null); }}
          />
        ) : null}
      </Seitenpanel>
      <Seitenpanel offen={panel === "aufgaben" && kanal !== null} beiSchliessen={() => setPanel(null)} titel={`Aufgaben: ${titel}`}>
        {panel === "aufgaben" && kanal ? <KanalAufgaben kanalId={kanal.id} /> : null}
      </Seitenpanel>
      <Seitenpanel offen={panel === "suche"} beiSchliessen={() => setPanel(null)} titel="Suche und Gespeichertes">
        {panel === "suche" ? <SuchePanel beiOeffnen={treffer} /> : null}
      </Seitenpanel>

      <KanalAnlegenDialog offen={dialog === "neu"} beiSchliessen={() => setDialog(null)} beiAngelegt={(id) => { void listeLaden().then(() => waehlen(id)); }} />
      <AlleKanaeleDialog offen={dialog === "alle"} beiSchliessen={() => setDialog(null)} beiOeffnen={(id) => { void listeLaden().then(() => waehlen(id)); }} />
      <DirektDialog offen={dialog === "direkt"} beiSchliessen={() => setDialog(null)} beiOeffnen={(id) => { void listeLaden().then(() => waehlen(id)); }} />
    </>
  );
}


"use client";

import { useId, useRef, useState } from "react";
import { groesseText, MAX_ANHAENGE, MAX_DATEI_BYTES, vornameVon } from "@/lib/chat-regeln";
import { sendenAktion } from "./aktionen";

type Hochgeladen = { id: string; name: string; groesse: number };

/**
 * Eingabezeile: Text, @-Erwähnung (Knopf „@“ zeigt die Mitglieder), Dateien anhängen, Senden (Enter sendet,
 * Umschalt+Enter macht eine neue Zeile). Dateien gehen sofort über /api/dateien hoch und hängen erst mit dem Senden an
 * der Nachricht. Ist das Schreiben nicht erlaubt (nur lesen, archiviert), steht hier der Grund statt eines Feldes.
 */
export function Eingabe({
  kanalId, elternId, mitglieder, platzhalter, gesperrtGrund, beiGesendet,
}: {
  kanalId: string; elternId?: string; mitglieder: { id: string; name: string }[]; platzhalter: string;
  gesperrtGrund: string | null; beiGesendet: () => void;
}) {
  const id = useId();
  const feld = useRef<HTMLTextAreaElement>(null);
  const datei = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [dateien, setDateien] = useState<Hochgeladen[]>([]);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [mentionOffen, setMentionOffen] = useState(false);

  if (gesperrtGrund) return <div className="chat-eingabe"><p className="nb" style={{ margin: 0 }} role="status">{gesperrtGrund}</p></div>;

  async function hochladen(liste: FileList | null) {
    if (!liste || liste.length === 0) return;
    setFehler(null);
    for (const f of Array.from(liste)) {
      if (dateien.length >= MAX_ANHAENGE) return setFehler(`Höchstens ${MAX_ANHAENGE} Dateien je Nachricht.`);
      if (f.size > MAX_DATEI_BYTES) {
        setFehler(`„${f.name}“ ist größer als 50 MB.`);
        continue;
      }
      setLaeuft(true);
      const form = new FormData();
      form.set("kanalId", kanalId);
      form.set("datei", f);
      try {
        const antwort = await fetch("/api/dateien", { method: "POST", body: form });
        const daten = (await antwort.json()) as { ok?: boolean; fehler?: string } & Hochgeladen;
        if (!antwort.ok || !daten.ok) setFehler(daten.fehler ?? "Das Hochladen hat nicht geklappt.");
        else setDateien((alt) => [...alt, { id: daten.id, name: daten.name, groesse: daten.groesse }]);
      } catch {
        setFehler("Das Hochladen hat nicht geklappt. Bitte versuche es noch einmal.");
      } finally {
        setLaeuft(false);
      }
    }
    if (datei.current) datei.current.value = "";
  }

  async function senden() {
    if (laeuft || (!text.trim() && dateien.length === 0)) return;
    setLaeuft(true);
    setFehler(null);
    const a = await sendenAktion({ kanalId, text, elternId: elternId ?? null, anhangIds: dateien.map((d) => d.id) });
    setLaeuft(false);
    if (!a.ok) return setFehler(a.fehler);
    setText("");
    setDateien([]);
    beiGesendet();
    feld.current?.focus();
  }

  function erwaehnen(name: string) {
    const el = feld.current;
    const vor = el ? text.slice(0, el.selectionStart) : text;
    const nach = el ? text.slice(el.selectionEnd) : "";
    const einfuegen = `@${vornameVon(name)} `;
    setText(`${vor}${vor && !/\s$/.test(vor) ? " " : ""}${einfuegen}${nach}`);
    setMentionOffen(false);
    el?.focus();
  }

  return (
    <div className="chat-eingabe">
      {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
      {dateien.length > 0 ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {dateien.map((d) => (
            <span key={d.id} className="anhang">
              {d.name} <span className="nb">{groesseText(d.groesse)}</span>
              <button type="button" className="kn" style={{ height: 22, padding: "0 6px" }} aria-label={`${d.name} entfernen`} onClick={() => setDateien(dateien.filter((x) => x.id !== d.id))}>×</button>
            </span>
          ))}
        </div>
      ) : null}
      <label className="nur-screenreader" htmlFor={`${id}-text`}>{platzhalter}</label>
      <textarea
        id={`${id}-text`}
        ref={feld}
        value={text}
        placeholder={platzhalter}
        maxLength={4000}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            void senden();
          }
        }}
      />
      {mentionOffen ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }} role="group" aria-label="Person erwähnen">
          {mitglieder.map((m) => <button key={m.id} type="button" className="kn" onClick={() => erwaehnen(m.name)}>@{vornameVon(m.name)}</button>)}
        </div>
      ) : null}
      <div className="chat-eingabe-zeile">
        <button type="button" className="kn" aria-expanded={mentionOffen} onClick={() => setMentionOffen(!mentionOffen)} aria-label="Person erwähnen">@</button>
        <input ref={datei} type="file" multiple className="nur-screenreader" id={`${id}-datei`} aria-label="Datei anhängen" tabIndex={-1} onChange={(e) => void hochladen(e.target.files)} />
        <button type="button" className="kn" onClick={() => datei.current?.click()} disabled={laeuft}>Datei anhängen</button>
        <span className="nb chat-eingabe-hinweis" style={{ flex: 1 }}>{laeuft ? "Einen Moment …" : "Enter sendet, Umschalt+Enter macht eine neue Zeile"}</span>
        <span style={{ flex: 1 }} />
        {laeuft ? <span className="nb" role="status">Einen Moment …</span> : null}
        <button type="button" className="kn voll" onClick={() => void senden()} disabled={laeuft || (!text.trim() && dateien.length === 0)}>Senden</button>
      </div>
    </div>
  );
}

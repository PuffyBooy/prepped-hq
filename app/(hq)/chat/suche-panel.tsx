"use client";

import { useEffect, useState } from "react";
import { Ladezustand } from "@/components/leerzustand";
import type { ChatSuchTreffer, NachrichtDaten } from "@/lib/chat-typen";
import { datumZeit } from "@/lib/datum";
import { chatSucheAktion, gespeichertLadenAktion } from "./aktionen";

/**
 * Inhalt des Seitenpanels „Suche“: Nachrichten durchsuchen (nur in Kanälen, in denen man Mitglied ist; der Server filtert)
 * und „Gespeichert“ (nur meine). Ein Treffer öffnet den Kanal und springt zur Nachricht (bzw. zum Thread).
 */
export function SuchePanel({ beiOeffnen }: { beiOeffnen: (t: { kanalId: string; nachrichtId: string; elternId: string | null }) => void }) {
  const [q, setQ] = useState("");
  const [treffer, setTreffer] = useState<ChatSuchTreffer[] | null>(null);
  const [gemerkt, setGemerkt] = useState<(NachrichtDaten & { kanalName: string })[] | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);

  // Suchen beim Tippen (kurz warten, alte Antworten verwerfen)
  useEffect(() => {
    if (!q.trim()) return;
    let aktuell = true;
    const timer = setTimeout(async () => {
      const a = await chatSucheAktion({ q });
      if (!aktuell) return;
      if (a.ok) {
        setTreffer(a.treffer);
        setFehler(null);
      } else setFehler(a.fehler);
    }, 200);
    return () => {
      aktuell = false;
      clearTimeout(timer);
    };
  }, [q]);
  useEffect(() => {
    void gespeichertLadenAktion().then((a) => (a.ok ? setGemerkt(a.nachrichten) : setFehler(a.fehler)));
  }, []);

  const leer = !q.trim();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div className="feld">
        <label htmlFor="chat-suche">Nachrichten durchsuchen</label>
        <input id="chat-suche" type="search" className="eing" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Wort oder Wortanfang" autoComplete="off" data-autofokus />
      </div>
      {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}

      {leer ? null : treffer === null ? <Ladezustand /> : treffer.length === 0 ? (
        <p className="nb" role="status">Nichts gefunden. Gesucht wird nur in Kanälen, in denen du Mitglied bist.</p>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }} aria-label="Treffer">
          {treffer.map((t) => (
            <li key={t.nachrichtId}>
              <button type="button" className="kn" style={{ height: "auto", width: "100%", flexDirection: "column", alignItems: "flex-start", whiteSpace: "normal", textAlign: "left", padding: "8px 10px", marginBottom: 4 }} onClick={() => beiOeffnen(t)}>
                <span className="nb">{t.kanalName} · {t.autor} · {datumZeit(t.am)}</span>
                <span>{t.text}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <section aria-labelledby="chat-gemerkt">
        <h3 className="zt" id="chat-gemerkt">Gespeichert</h3>
        {gemerkt === null ? <Ladezustand /> : gemerkt.length === 0 ? (
          <p className="nb">Noch nichts gespeichert. „…“ an einer Nachricht, dann Speichern. Das siehst nur du.</p>
        ) : (
          gemerkt.map((n) => (
            <button key={n.id} type="button" className="kn" style={{ height: "auto", width: "100%", flexDirection: "column", alignItems: "flex-start", whiteSpace: "normal", textAlign: "left", padding: "8px 10px", marginBottom: 4 }} onClick={() => beiOeffnen({ kanalId: n.kanalId, nachrichtId: n.id, elternId: n.elternId })}>
              <span className="nb">{n.kanalName === "Direktnachricht" ? n.kanalName : `#${n.kanalName}`} · {n.autorName} · {datumZeit(n.erstelltAm)}</span>
              <span>{n.text.length > 120 ? `${n.text.slice(0, 119)}…` : n.text}</span>
            </button>
          ))
        )}
      </section>
    </div>
  );
}

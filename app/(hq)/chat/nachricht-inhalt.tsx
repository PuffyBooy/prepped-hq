import { groesseText, textTeile, vornameVon } from "@/lib/chat-regeln";
import type { NachrichtDaten } from "@/lib/chat-typen";

/**
 * Text und Dateien einer Nachricht. Alles wird als normale React-Elemente ausgegeben, nie als HTML: Ein „<script>“ im
 * Text erscheint als Text. Links öffnen in neuem Tab mit `noopener`; es gibt nur http(s) (lib/chat-regeln.ts, textTeile).
 */
export function NachrichtInhalt({ n, ichName, vornamen }: { n: NachrichtDaten; ichName: string; vornamen: readonly string[] }) {
  if (n.geloescht) {
    return <div className="nachricht-text" data-geloescht="true">Diese Nachricht wurde gelöscht.</div>;
  }
  return (
    <>
      {n.text ? (
        <div className="nachricht-text">
          {textTeile(n.text, vornameVon(ichName), vornamen).map((t, i) =>
            t.art === "link" ? (
              <a key={i} href={t.href} target="_blank" rel="noopener noreferrer">{t.text}</a>
            ) : t.art === "erwaehnung" ? (
              <span key={i} className="erwaehnung" data-ich={t.ich}>{t.text}</span>
            ) : (
              <span key={i}>{t.text}</span>
            ),
          )}
        </div>
      ) : null}
      {n.anhaenge.map((a) =>
        a.bild ? (
          <a key={a.id} href={`/api/dateien/${a.id}`} target="_blank" rel="noopener noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element -- Auslieferung mit Rechte-Prüfung, kein Next-Bildserver */}
            <img className="anhang-bild" src={`/api/dateien/${a.id}`} alt={a.name} />
          </a>
        ) : (
          <div key={a.id} style={{ marginTop: 4 }}>
            <a className="anhang" href={`/api/dateien/${a.id}`} download={a.name}>
              <span>{a.name}</span>
              <span className="nb">{groesseText(a.groesse)}</span>
            </a>
          </div>
        ),
      )}
    </>
  );
}

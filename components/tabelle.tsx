import type { ReactNode } from "react";
import { Fehlerzustand, Ladezustand, Leerzustand } from "@/components/leerzustand";

export type Spalte<T> = {
  id: string;
  titel: string;
  zelle: (zeile: T) => ReactNode;
};

/**
 * Datentabelle: echte <table>, bei schmalem Bildschirm waagrecht scrollbar nur in der Tabelle (nie die Seite).
 * Jede Liste hat Lade-, Fehler- und Leerzustand (docs/PLAN.md, „Für jede Etappe“).
 */
export function Tabelle<T>({
  titel,
  spalten,
  zeilen,
  zeilenId,
  laedt = false,
  fehler = false,
  leerSatz,
  leerAktion,
}: {
  titel: string;
  spalten: Spalte<T>[];
  zeilen: T[];
  zeilenId: (zeile: T) => string;
  laedt?: boolean;
  fehler?: boolean;
  leerSatz: string;
  leerAktion?: ReactNode;
}) {
  if (laedt) return <Ladezustand />;
  if (fehler) return <Fehlerzustand />;
  if (zeilen.length === 0) return <Leerzustand satz={leerSatz} aktion={leerAktion} />;

  return (
    <div className="tabelle-huelle">
      <table className="tabelle">
        <caption className="nur-screenreader">{titel}</caption>
        <thead>
          <tr>
            {spalten.map((s) => (
              <th key={s.id} scope="col">
                {s.titel}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {zeilen.map((zeile) => (
            <tr key={zeilenId(zeile)}>
              {spalten.map((s) => (
                <td key={s.id}>{s.zelle(zeile)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

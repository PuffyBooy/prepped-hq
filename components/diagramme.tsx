"use client";

import { useId, useState, type KeyboardEvent, type PointerEvent } from "react";
import { euro, zahlText } from "@/lib/zahlen-regeln";

/**
 * Diagramme ohne Bibliothek (SVG/HTML, nur Variablen aus basis.css). Jedes Diagramm hat einen Text für Screenreader, zeigt den Wert
 * beim Darüberfahren oder Fokussieren (Tastatur: Pfeiltasten) und nutzt nie Farbe allein: Werte stehen immer auch als Zahl da.
 */
export type Punkt = { name: string; wert: number };
/** Funktionen dürfen nicht von Server- an Client-Komponenten gehen, darum wählt man das Zahlenformat per Name */
export type Format = "zahl" | "euro";
const FORMATE: Record<Format, (n: number) => string> = { zahl: zahlText, euro };

const HOEHE = 100;

/** Fläche mit Linie; beim Darüberfahren erscheint der Wert des Tages. */
export function Flaeche({ punkte, format: art, label, hoehe = 120 }: { punkte: Punkt[]; format: Format; label: string; hoehe?: number }) {
  const format = FORMATE[art];
  const [aktiv, setAktiv] = useState<number | null>(null);
  const id = useId();
  if (punkte.length < 2) return <p className="nb dg-leer">Noch zu wenige Werte für ein Diagramm.</p>;
  const max = Math.max(...punkte.map((p) => p.wert), 1);
  const x = (i: number) => (i / (punkte.length - 1)) * 100;
  const y = (w: number) => HOEHE - 4 - (w / max) * (HOEHE - 10);
  const linie = punkte.map((p, i) => `${x(i).toFixed(2)},${y(p.wert).toFixed(2)}`).join(" ");
  const flaeche = `0,${HOEHE} ${linie} 100,${HOEHE}`;
  const bewegt = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (e.clientX - r.left) / Math.max(r.width, 1)));
    setAktiv(Math.round(f * (punkte.length - 1)));
  };
  const taste = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight") setAktiv((a) => Math.min(punkte.length - 1, (a ?? -1) + 1));
    else if (e.key === "ArrowLeft") setAktiv((a) => Math.max(0, (a ?? punkte.length) - 1));
    else if (e.key === "Escape") setAktiv(null);
    else return;
    e.preventDefault();
  };
  const p = aktiv === null ? null : punkte[aktiv]!;
  const summe = punkte.reduce((s, q) => s + q.wert, 0);
  return (
    <div className="dg-flaeche">
      <div className="dg-lese" aria-live="polite">{p ? <><strong>{format(p.wert)}</strong> <span className="nb">{p.name}</span></> : <span className="nb">Fahre über das Diagramm für einzelne Tage. Summe {format(summe)}, Höchstwert {format(max)}.</span>}</div>
      <div className="dg-feld" style={{ height: hoehe }} tabIndex={0} role="img" aria-label={`${label}. ${punkte.length} Werte, Summe ${format(summe)}, Höchstwert ${format(max)}. Mit den Pfeiltasten einzelne Werte lesen.`}
        aria-describedby={id} onPointerMove={bewegt} onPointerLeave={() => setAktiv(null)} onKeyDown={taste} onBlur={() => setAktiv(null)}>
        <svg viewBox={`0 0 100 ${HOEHE}`} preserveAspectRatio="none" width="100%" height="100%" aria-hidden="true">
          <line x1="0" x2="100" y1={HOEHE - 0.5} y2={HOEHE - 0.5} className="dg-achse" vectorEffect="non-scaling-stroke" />
          <polygon points={flaeche} className="dg-fuell" />
          <polyline points={linie} className="dg-linie" fill="none" vectorEffect="non-scaling-stroke" />
        </svg>
        {aktiv !== null ? <>
          <span className="dg-senkrecht" style={{ left: `${x(aktiv)}%` }} />
          <span className="dg-punkt" style={{ left: `${x(aktiv)}%`, top: `${(y(p!.wert) / HOEHE) * 100}%` }} />
        </> : null}
      </div>
      <div className="dg-fuss nb" id={id}><span>{punkte[0]!.name}</span><span>{punkte[punkte.length - 1]!.name}</span></div>
    </div>
  );
}

/** Säulen; jede Säule ist fokussierbar und zeigt Name und Wert. */
export function Saeulen({ punkte, format: art, label, hoehe = 120 }: { punkte: Punkt[]; format: Format; label: string; hoehe?: number }) {
  const format = FORMATE[art];
  const [aktiv, setAktiv] = useState<number | null>(null);
  if (punkte.length === 0) return <p className="nb dg-leer">Noch keine Werte.</p>;
  const max = Math.max(...punkte.map((p) => p.wert), 1);
  const p = aktiv === null ? null : punkte[aktiv]!;
  return (
    <div className="dg-flaeche">
      <div className="dg-lese" aria-live="polite">{p ? <><strong>{format(p.wert)}</strong> <span className="nb">{p.name}</span></> : <span className="nb">Höchstwert {format(max)}. Fahre über eine Säule.</span>}</div>
      <ul className="dg-saeulen" style={{ height: hoehe }} aria-label={label}>
        {punkte.map((q, i) => (
          <li key={`${q.name}-${i}`} className="dg-saeule" data-aktiv={aktiv === i ? "ja" : undefined} tabIndex={0} aria-label={`${q.name}: ${format(q.wert)}`}
            onPointerEnter={() => setAktiv(i)} onPointerLeave={() => setAktiv(null)} onFocus={() => setAktiv(i)} onBlur={() => setAktiv(null)}>
            <span className="dg-balken" style={{ height: `${Math.max(q.wert > 0 ? 3 : 0, (q.wert / max) * 100)}%` }} />
          </li>
        ))}
      </ul>
      <div className="dg-fuss nb"><span>{punkte[0]!.name}</span><span>{punkte[punkte.length - 1]!.name}</span></div>
    </div>
  );
}

const RING_FARBEN = ["var(--tx)", "var(--limette)", "var(--mu)", "var(--ln)"];

/** Ring mit Legende: Anteil steht als Zahl daneben, die Farbe allein sagt nichts. */
export function Ring({ teile, format: art, label, mitte }: { teile: Punkt[]; format: Format; label: string; mitte?: string }) {
  const format = FORMATE[art];
  const summe = teile.reduce((s, t) => s + t.wert, 0);
  if (summe <= 0) return <p className="nb dg-leer">Noch keine Werte.</p>;
  const r = 15.9155; // Umfang 100
  const starts = teile.map((_, i) => teile.slice(0, i).reduce((a, t) => a + (t.wert / summe) * 100, 0));
  return (
    <div className="dg-ring">
      <svg viewBox="0 0 42 42" width="132" height="132" role="img" aria-label={`${label}: ${teile.map((t) => `${t.name} ${Math.round((t.wert / summe) * 100)} %`).join(", ")}`}>
        <circle cx="21" cy="21" r={r} fill="none" stroke="var(--so)" strokeWidth="5" />
        {teile.map((t, i) => {
          const anteil = (t.wert / summe) * 100;
          return <circle key={t.name} cx="21" cy="21" r={r} fill="none" stroke={RING_FARBEN[i % RING_FARBEN.length]} strokeWidth="5" strokeDasharray={`${Math.max(anteil - 0.6, 0)} ${100 - Math.max(anteil - 0.6, 0)}`} strokeDashoffset={25 - starts[i]!} />;
        })}
        {mitte ? <text x="21" y="22.5" textAnchor="middle" className="dg-mitte">{mitte}</text> : null}
      </svg>
      <ul className="dg-legende">
        {teile.map((t, i) => (
          <li key={t.name}><span className="dg-marke" style={{ background: RING_FARBEN[i % RING_FARBEN.length] }} aria-hidden="true" /><span>{t.name}</span><strong>{format(t.wert)}</strong><span className="nb">{Math.round((t.wert / summe) * 100)} %</span></li>
        ))}
      </ul>
    </div>
  );
}

/** Trichter: Balken in Schritten, jeweils mit Zahl und Anteil vom ersten Schritt. */
export function Trichter({ schritte, format: art }: { schritte: Punkt[]; format: Format }) {
  const format = FORMATE[art];
  const erster = Math.max(schritte[0]?.wert ?? 0, 1);
  return (
    <ol className="dg-trichter">
      {schritte.map((s, i) => {
        const vorher = i > 0 ? schritte[i - 1]!.wert : null;
        return (
          <li key={s.name}>
            <span className="dg-trichter-name">{s.name}</span>
            <span className="dg-trichter-bahn" role="img" aria-label={`${s.name}: ${format(s.wert)}, ${Math.round((s.wert / erster) * 100)} % vom ersten Schritt`}><span style={{ width: `${Math.round((s.wert / erster) * 100)}%` }} /></span>
            <strong>{format(s.wert)}</strong>
            <span className="nb">{Math.round((s.wert / erster) * 100)} %{vorher ? ` · ${vorher > 0 ? Math.round((s.wert / vorher) * 100) : 0} % vom Schritt davor` : ""}</span>
          </li>
        );
      })}
    </ol>
  );
}

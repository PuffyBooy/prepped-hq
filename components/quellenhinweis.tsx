import type { Quelle } from "@/lib/zahlen/speicher";
import { datumZeit } from "@/lib/datum";
import { Status } from "@/components/status";

/**
 * Ein ruhiger Hinweis über den Daten einer Quelle (Prepped, Sentry, PostHog), wenn sie nicht „einfach da“ ist:
 * nicht verbunden, nicht erreichbar, veralteter Stand oder Beispieldaten. Bei normalen, frischen Daten kommt nichts.
 * Nie ein Fehlerbild, nie erfundene Zahlen.
 */
export function Quellenhinweis({ name, quelle }: { name: string; quelle: Quelle<unknown> }) {
  if (quelle.zustand === "nicht_verbunden") {
    return (
      <div className="quelle-hinweis" role="status">
        <Status art="neutral">{`${name} nicht verbunden`}</Status>
        <span className="nb">{quelle.grund}</span>
      </div>
    );
  }
  if (quelle.zustand === "fehler") {
    return (
      <div className="quelle-hinweis" role="status">
        <Status art="warnung">{`${name} nicht erreichbar`}</Status>
        <span className="nb">{quelle.grund} Es gibt noch keinen gespeicherten Stand.</span>
      </div>
    );
  }
  if (quelle.zustand === "veraltet") {
    return (
      <div className="quelle-hinweis" role="status">
        <Status art="warnung">{`${name} nicht erreichbar, letzter Stand ${datumZeit(quelle.stand)}`}</Status>
        <span className="nb">{quelle.grund}</span>
      </div>
    );
  }
  if (quelle.beispiel) {
    return (
      <div className="quelle-hinweis" role="status">
        <Status art="neutral">Beispieldaten</Status>
        <span className="nb">Erfundene Zahlen zum Ausprobieren, keine echten. Sie verschwinden, sobald {name} verbunden ist.</span>
      </div>
    );
  }
  return null;
}

/** Sind für diese Quelle Daten da (ok oder veraltet)? */
export const hatDaten = <T,>(q: Quelle<T>): q is Extract<Quelle<T>, { daten: T }> => q.zustand === "ok" || q.zustand === "veraltet";

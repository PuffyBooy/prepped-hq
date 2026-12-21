"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

/**
 * Eine SSE-Verbindung je Browser-Tab zu /api/echtzeit (docs/ARCHITEKTUR.md, „Echtzeit“).
 * - Nach einem Abbruch verbindet der Browser selbst neu (EventSource) und holt den Stand frisch: Jeder, der
 *   `beiNeuverbindung` nutzt, lädt seine Daten dann neu. So geht nichts verloren, auch wenn Ereignisse fehlten.
 * - Ereignisse tragen nur IDs; Inhalte holt jede Stelle selbst, mit den Rechten der Person.
 */

type Zuhoerer = (daten: unknown) => void;

type Echtzeit = {
  /** IDs der Personen, die gerade online sind (leer, wenn man das nicht sehen darf) */
  online: ReadonlySet<string>;
  verbunden: boolean;
  /** Auf einen Ereignis-Typ hören; gibt die Abmeldung zurück */
  hoeren: (typ: string, zuhoerer: Zuhoerer) => () => void;
};

const Kontext = createContext<Echtzeit>({ online: new Set(), verbunden: false, hoeren: () => () => {} });

export function useEchtzeit(): Echtzeit {
  return useContext(Kontext);
}

/** Ruft `lade` auf, wenn ein Ereignis dieses Typs kommt UND nach jeder (Neu-)Verbindung */
export function useEchtzeitLaden(typ: string, lade: () => void) {
  const { hoeren, verbunden } = useEchtzeit();
  const aktuell = useRef(lade);
  useEffect(() => {
    aktuell.current = lade;
  });
  useEffect(() => hoeren(typ, () => aktuell.current()), [hoeren, typ]);
  useEffect(() => {
    if (verbunden) aktuell.current();
  }, [verbunden]);
}

export function EchtzeitAnbieter({ children }: { children: ReactNode }) {
  const [online, setOnline] = useState<ReadonlySet<string>>(new Set());
  const [verbunden, setVerbunden] = useState(false);
  const zuhoerer = useRef(new Map<string, Set<Zuhoerer>>());

  useEffect(() => {
    const quelle = new EventSource("/api/echtzeit");
    const weiter = (typ: string, daten: unknown) => zuhoerer.current.get(typ)?.forEach((z) => z(daten));
    const lesen = (e: MessageEvent) => {
      try {
        return JSON.parse(e.data as string) as unknown;
      } catch {
        return null;
      }
    };

    quelle.addEventListener("bereit", (e) => {
      const d = lesen(e as MessageEvent) as { online?: string[] } | null;
      setOnline(new Set(d?.online ?? []));
      setVerbunden(true);
    });
    quelle.addEventListener("online", (e) => {
      const d = lesen(e as MessageEvent) as { konto: string; an: boolean } | null;
      if (!d) return;
      setOnline((alt) => {
        const neu = new Set(alt);
        if (d.an) neu.add(d.konto);
        else neu.delete(d.konto);
        return neu;
      });
    });
    quelle.addEventListener("benachrichtigung", (e) => weiter("benachrichtigung", lesen(e as MessageEvent)));
    // Etappe 3: Der Chat meldet nur „in diesem Kanal hat sich etwas geändert“ (Kanal-ID), Inhalte holt die Seite selbst
    quelle.addEventListener("chat", (e) => weiter("chat", lesen(e as MessageEvent)));
    // Etappe 4: Eine Aufgabe hat sich geändert (nur die ID); jede Stelle holt sich den Stand mit ihren eigenen Rechten
    quelle.addEventListener("aufgabe", (e) => weiter("aufgabe", lesen(e as MessageEvent)));
    // Etappe 16: Die KI hat etwas getan oder einen Entwurf angelegt (Signal ohne Inhalt, die Seite „KI verbinden“ lädt neu)
    quelle.addEventListener("ki", (e) => weiter("ki", lesen(e as MessageEvent)));
    quelle.onerror = () => setVerbunden(false);
    return () => quelle.close();
  }, []);

  const wert = useMemo<Echtzeit>(
    () => ({
      online,
      verbunden,
      hoeren: (typ, z) => {
        const menge = zuhoerer.current.get(typ) ?? new Set<Zuhoerer>();
        menge.add(z);
        zuhoerer.current.set(typ, menge);
        return () => {
          menge.delete(z);
        };
      },
    }),
    [online, verbunden],
  );

  return <Kontext.Provider value={wert}>{children}</Kontext.Provider>;
}

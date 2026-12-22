"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { useMeldung } from "@/components/meldungen";

type Ergebnis = { ok: boolean; fehler?: string };
type Optionen = {
  /** Text der Erfolgsmeldung (ohne Text bleibt es still, z. B. bei Auswahlfeldern, die sich selbst zeigen) */
  ok?: string;
  /** Macht die Aktion in der Meldung rückgängig. Das Recht prüft weiter der Server in der jeweiligen Aktion. */
  rueckgaengig?: () => Promise<Ergebnis>;
  /** Seite danach neu laden (Standard: ja) */
  neuLaden?: boolean;
};

/**
 * Ein Baustein für alle Aktionen (Regel 2 „Jede Aktion antwortet“): Ladezustand, Erfolgsmeldung mit optionalem
 * „Rückgängig“, konkreter Fehlertext, Netzfehler abgefangen, danach Seite neu laden. Ersetzt die vielen einzelnen
 * `los()`/`tun()`-Helfer. Gibt `true` zurück, wenn die Aktion geklappt hat.
 */
export function useAktion() {
  const router = useRouter();
  const meldung = useMeldung();
  const [laeuft, setLaeuft] = useState(false);

  const tun = useCallback(
    async (arbeit: () => Promise<Ergebnis>, opt: Optionen = {}): Promise<boolean> => {
      setLaeuft(true);
      try {
        const r = await arbeit();
        if (r.ok) {
          if (opt.ok) meldung({ text: opt.ok, rueckgaengig: opt.rueckgaengig ? async () => {
            const z = await opt.rueckgaengig!();
            router.refresh();
            return z;
          } : undefined });
        } else {
          meldung({ text: r.fehler ?? "Das hat nicht geklappt. Bitte versuche es gleich noch einmal.", art: "fehler" });
        }
        if (opt.neuLaden !== false) router.refresh();
        return r.ok;
      } catch {
        meldung({ text: "Keine Verbindung. Deine Änderung wurde nicht gespeichert. Bitte versuche es noch einmal.", art: "fehler" });
        return false;
      } finally {
        setLaeuft(false);
      }
    },
    [meldung, router],
  );

  return { tun, laeuft };
}

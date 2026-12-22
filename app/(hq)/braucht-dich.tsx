"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useEchtzeitLaden } from "@/components/echtzeit-client";
import { Ladeknopf } from "@/components/ladeknopf";
import { useMeldung } from "@/components/meldungen";
import { Leerzustand } from "@/components/leerzustand";
import { alarmGesehenAktion, hinweisErledigtAktion } from "./heute-aktionen";
import type { BrauchtItem } from "@/lib/heute";

/**
 * „Braucht dich“: Hinweise und Alarme, jede Zeile mit Direkt-Aktion. Neue Hinweise erscheinen ohne Neuladen
 * (Echtzeit lädt die Seitendaten neu). Leer: „Alles erledigt. Nichts wartet auf dich.“ + ein Knopf (Regel 8).
 */
export function BrauchtDich({ items, darfTeam }: { items: BrauchtItem[]; darfTeam: boolean }) {
  const router = useRouter();
  const meldung = useMeldung();
  const [, uebergang] = useTransition();
  const [weg, setWeg] = useState<ReadonlySet<string>>(new Set());
  const [laeuft, setLaeuft] = useState<string | null>(null);
  // Mehrere Ereignisse kurz hintereinander laden die Seitendaten nur einmal neu (kein Flackern)
  const wartet = useRef<ReturnType<typeof setTimeout> | null>(null);
  const aktualisieren = useCallback(() => {
    if (wartet.current) return;
    wartet.current = setTimeout(() => {
      wartet.current = null;
      uebergang(() => router.refresh());
    }, 400);
  }, [router]);
  useEffect(() => () => { if (wartet.current) clearTimeout(wartet.current); }, []);
  useEchtzeitLaden("benachrichtigung", aktualisieren);

  async function tun(item: BrauchtItem) {
    const id = item.id.slice(2);
    setLaeuft(item.id);
    setWeg((alt) => new Set(alt).add(item.id));
    const a = item.id.startsWith("j:") ? await alarmGesehenAktion({ id }) : await hinweisErledigtAktion({ id });
    setLaeuft(null);
    if (!a.ok) {
      setWeg((alt) => { const neu = new Set(alt); neu.delete(item.id); return neu; });
      meldung({ text: a.fehler, art: "fehler" });
      return;
    }
    meldung({ text: item.id.startsWith("j:") ? "Alarm als gesehen markiert" : `${item.titel}: erledigt` });
    uebergang(() => router.refresh());
  }
  const sichtbar = items.filter((b) => !weg.has(b.id));

  return (
    <section className="flaeche" aria-labelledby="h-braucht">
      <div className="abschnitt-kopf">
        <h2 id="h-braucht">Braucht dich ({sichtbar.length})</h2>
        <span className="nb">Hinweise, Freigaben und Entwürfe an einer Stelle</span>
      </div>
      {sichtbar.length === 0 ? (
        // Der eine Knopf führt nur dorthin, wo die Person hin darf (sonst käme „Kein Zugriff“)
        <Leerzustand
          satz="Alles erledigt. Nichts wartet auf dich."
          aktion={darfTeam ? <Link href="/team" className="kn">Zu Team &amp; Zugänge</Link> : <Link href="/konto" className="kn">Zu Mein Konto</Link>}
        />
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {sichtbar.map((b) => (
            <li key={b.id} className="zeile" style={{ minHeight: 52 }}>
              <span className="tag" data-art={b.tag}>{b.tag}</span>
              <span style={{ flex: "1 1 240px", minWidth: 0 }}>
                <span style={{ fontWeight: 500, display: "block" }}>{b.titel}</span>
                <span className="nb">{b.info}</span>
              </span>
              {b.href ? (
                <Link href={b.href} className={b.aktion ? "kn" : "kn voll"}>
                  {b.aktion ? "Öffnen" : b.tag === "Freigabe" ? "Prüfen" : "Ansehen"}
                </Link>
              ) : null}
              {b.aktion ? (
                <Ladeknopf className="kn voll" laedt={laeuft === b.id} ladetext="Speichert …" onClick={() => void tun(b)}>
                  {b.aktion}
                </Ladeknopf>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

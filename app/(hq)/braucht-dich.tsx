"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { useEchtzeitLaden } from "@/components/echtzeit-client";
import { Leerzustand } from "@/components/leerzustand";
import { alarmGesehenAktion, hinweisErledigtAktion } from "./heute-aktionen";
import type { BrauchtItem } from "@/lib/heute";

/**
 * „Braucht dich“: Hinweise und Alarme, jede Zeile mit Direkt-Aktion. Neue Hinweise erscheinen ohne Neuladen
 * (Echtzeit lädt die Seitendaten neu). Leer: „Alles erledigt. Nichts wartet auf dich.“ + ein Knopf (Regel 8).
 */
export function BrauchtDich({ items, darfTeam }: { items: BrauchtItem[]; darfTeam: boolean }) {
  const router = useRouter();
  const [fehler, setFehler] = useState<string | null>(null);
  const aktualisieren = useCallback(() => router.refresh(), [router]);
  useEchtzeitLaden("benachrichtigung", aktualisieren);

  async function tun(item: BrauchtItem) {
    setFehler(null);
    const id = item.id.slice(2);
    const a = item.id.startsWith("j:") ? await alarmGesehenAktion({ id }) : await hinweisErledigtAktion({ id });
    if (!a.ok) setFehler(a.fehler);
    router.refresh();
  }

  return (
    <section className="flaeche" aria-labelledby="h-braucht">
      <div className="abschnitt-kopf">
        <h2 id="h-braucht">Braucht dich ({items.length})</h2>
        <span className="nb">Hinweise und Alarme</span>
      </div>
      {fehler ? (
        <div role="alert" className="meldung fehler-meldung" style={{ margin: 14 }}>
          {fehler}
        </div>
      ) : null}
      {items.length === 0 ? (
        // Der eine Knopf führt nur dorthin, wo die Person hin darf (sonst käme „Kein Zugriff“)
        <Leerzustand
          satz="Alles erledigt. Nichts wartet auf dich."
          aktion={darfTeam ? <Link href="/team" className="kn">Zu Team &amp; Zugänge</Link> : <Link href="/konto" className="kn">Zu Mein Konto</Link>}
        />
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {items.map((b) => (
            <li key={b.id} className="zeile" style={{ minHeight: 52 }}>
              <span className="tag" data-art={b.tag}>{b.tag}</span>
              <span style={{ flex: "1 1 240px", minWidth: 0 }}>
                <span style={{ fontWeight: 500, display: "block" }}>{b.titel}</span>
                <span className="nb">{b.info}</span>
              </span>
              {b.href ? (
                <Link href={b.href} className="kn">
                  Öffnen
                </Link>
              ) : null}
              <button type="button" className="kn voll" onClick={() => tun(b)}>
                {b.aktion}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

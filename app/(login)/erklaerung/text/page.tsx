import Link from "next/link";
import { LoginRahmen } from "@/components/login-rahmen";
import { ERKLAERUNG_ABSCHNITTE, ERKLAERUNG_FASSUNG, ERKLAERUNG_STAND } from "@/lib/erklaerung";

export const metadata = { title: "Mitarbeitererklärung: voller Text" };

/** Voller Text der Mitarbeitererklärung (Link vom Zustimmen-Häkchen). Enthält nichts Geheimes, darum ohne Anmeldung lesbar. */
export default function ErklaerungText() {
  return (
    <LoginRahmen>
      <div className="feld" style={{ gap: 4 }}>
        <h1>Mitarbeitererklärung</h1>
        <p className="untertitel">
          Fassung {ERKLAERUNG_FASSUNG} · gültig ab {ERKLAERUNG_STAND}
        </p>
      </div>
      {ERKLAERUNG_ABSCHNITTE.map((a) => (
        <section key={a.titel} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <h2 style={{ font: "700 14px var(--schrift-titel), 'Inter Tight', sans-serif", margin: 0 }}>{a.titel}</h2>
          <p style={{ margin: 0 }}>{a.text}</p>
        </section>
      ))}
      <p className="untertitel">Gespeichert werden dein Name, Datum und Uhrzeit der Zustimmung und die Fassung des Textes.</p>
      <Link href="/erklaerung" className="linkknopf">
        Zurück
      </Link>
    </LoginRahmen>
  );
}

import Link from "next/link";
import { Flaeche } from "@/components/diagramme";
import { Linie } from "@/components/linie";
import { Quellenhinweis, hatDaten } from "@/components/quellenhinweis";
import { HEUTE_ZEITRAEUME, type HeuteKennzahlen } from "@/lib/heute-kennzahlen";
import { euro, zahlText } from "@/lib/zahlen-regeln";

/** „Prepped gerade“ auf Heute: Kennzahlen mit Zeitraum 7/30/90 Tage (docs/SEITEN.md). Ohne Verbindung steht ein ruhiger Hinweis statt Zahlen. */
export function KennzahlenHeute({ daten, darfZahlen }: { daten: HeuteKennzahlen; darfZahlen: boolean }) {
  const { kennzahlen: k, ki, sentry } = daten;
  const kachel = (titel: string, wert: string, info: string, linie?: number[]) => (
    <div className="zh-kachel" key={titel}>
      <span className="titel">{titel}</span>
      <span className="zh-wert">{wert}</span>
      <span className="nb">{info}</span>
      {linie ? <Linie werte={linie} label={`Verlauf: ${titel}`} /> : null}
    </div>
  );
  return (
    <section className="flaeche zh-heute-leiste" aria-labelledby="h-zahlen">
      <div className="abschnitt-kopf">
        <h2 id="h-zahlen">Prepped gerade</h2>
        <span className="zh-zeitraum" role="group" aria-label="Zeitraum">
          {HEUTE_ZEITRAEUME.map((t) => (
            <Link key={t} href={`/?zeitraum=${t}`} className="kn" style={{ height: 26, border: 0, background: daten.zeitraum === t ? "var(--limette)" : "transparent", color: daten.zeitraum === t ? "#111" : undefined }} aria-current={daten.zeitraum === t ? "true" : undefined}>{t} Tage</Link>
          ))}
        </span>
        {darfZahlen ? <Link href="/zahlen" className="kn" style={{ height: 26 }}>Alle Zahlen</Link> : null}
      </div>
      <div style={{ padding: "0 14px" }}><Quellenhinweis name="Prepped" quelle={k} /></div>
      <div className="zh-raster">
        {hatDaten(k) ? kachel("Neue Registrierungen", zahlText(k.daten.konten.neu), `in ${daten.zeitraum} Tagen`, k.daten.konten.verlauf.map((p) => p.n)) : null}
        {hatDaten(k) ? kachel("Aktiv heute", zahlText(k.daten.aktiv.dau), `${zahlText(k.daten.aktiv.wau)} in 7 Tagen`, k.daten.aktiv.verlauf.map((p) => p.n)) : null}
        {hatDaten(k) ? kachel("Lernseiten gebaut", zahlText(k.daten.lernseiten.summe), `in ${daten.zeitraum} Tagen`, k.daten.lernseiten.verlauf.map((p) => p.n)) : null}
        {hatDaten(k) ? kachel("KI-Kosten", euro(k.daten.kiKosten.summe), hatDaten(ki) ? `Diese Woche ${euro(ki.daten.woche.summe)}` : `in ${daten.zeitraum} Tagen`) : null}
        {daten.offeneMails !== null ? kachel("Offene Mails", zahlText(daten.offeneMails), "im Postfach") : null}
        {hatDaten(sentry) ? kachel("Fehler (Sentry)", zahlText(sentry.daten.reduce((s, p) => s + p.anzahl, 0)), `${sentry.daten.length} häufigste in 7 Tagen`) : null}
      </div>
      {hatDaten(k) && k.daten.aktiv.verlauf.length > 1 ? (
        <>
          <h3 className="dg-titel">Aktive Konten pro Tag</h3>
          <Flaeche punkte={k.daten.aktiv.verlauf.map((p) => ({ name: p.tag.split("-").reverse().slice(0, 2).join(".") + ".", wert: p.n }))} format={zahlText} label="Aktive Konten pro Tag" />
        </>
      ) : null}
    </section>
  );
}

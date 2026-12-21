"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Leerzustand } from "@/components/leerzustand";
import { Flaeche, Ring, Saeulen, Trichter } from "@/components/diagramme";
import { Linie } from "@/components/linie";
import { useKopfplatz } from "@/components/kopfplatz";
import { Quellenhinweis, hatDaten } from "@/components/quellenhinweis";
import { Seitenkopf } from "@/components/seitenkopf";
import { Status, type StatusArt } from "@/components/status";
import { Tabs } from "@/components/tabs";
import { Tabelle } from "@/components/tabelle";
import { datumZeit } from "@/lib/datum";
import type { ZahlenDaten } from "@/lib/zahlen/lesen";
import { ZEITRAEUME } from "@/lib/prepped-vertrag";
import { budgetStand, euro, prozentText, tageslimitAlarme, trendText, zahlText } from "@/lib/zahlen-regeln";
import { budgetAktion, sentryAufgabeAktion, tageslimitAktion, zahlenLadenAktion } from "./aktionen";

const TABS = [
  { id: "ueberblick", name: "Überblick" },
  { id: "wachstum", name: "Wachstum & Nutzung" },
  { id: "ki", name: "KI-Kosten" },
  { id: "technik", name: "Technik" },
  { id: "finanzen", name: "Finanzen" },
];

const tagName = (t: string) => t.split("-").reverse().slice(0, 2).join(".") + ".";

const kachel = (titel: string, wert: ReactNode, info?: ReactNode, linie?: ReactNode) => (
  <div className="zh-kachel" key={titel}>
    <span className="titel">{titel}</span>
    <span className="zh-wert">{wert}</span>
    {info ? <span className="nb">{info}</span> : null}
    {linie}
  </div>
);

const BUDGET_STATUS: Record<string, { art: StatusArt; text: string }> = { ok: { art: "ok", text: "im Rahmen" }, warnung: { art: "warnung", text: "Warnschwelle erreicht" }, ueberschritten: { art: "kritisch", text: "überschritten" } };

/**
 * Zahlen: fünf Tabs, nur Summen. Jede Quelle (Prepped, PostHog, Sentry) steht für sich: Ist eine nicht verbunden, zeigt ihr Tab einen
 * ruhigen Hinweis, nie erfundene Zahlen. Grenzen ändern darf nur, wer „Zahlen“ voll hat (der Server prüft das bei jeder Aktion).
 */
export function ZahlenSeite({ start, anfangTab }: { start: ZahlenDaten; anfangTab: string }) {
  const router = useRouter();
  const kopfplatz = useKopfplatz();
  const [daten, setDaten] = useState(start);
  const [tab, setTab] = useState(anfangTab);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [laedt, setLaedt] = useState(false);
  const { kennzahlen, ki, sentry, darfSchreiben, darfAufgabe } = daten;

  async function aktualisieren() {
    setLaedt(true);
    const a = await zahlenLadenAktion({ tage: daten.zeitraum, erzwingen: true });
    setLaedt(false);
    if (a.ok) setDaten(a.daten);
    else setMeldung(a.fehler);
  }

  async function los(f: () => Promise<{ ok: boolean; fehler?: string }>, okText?: string) {
    const a = await f();
    setMeldung(a.ok ? (okText ?? null) : (a.fehler ?? "Das hat nicht geklappt."));
    if (a.ok) {
      const neu = await zahlenLadenAktion({ tage: daten.zeitraum });
      if (neu.ok) setDaten(neu.daten);
    }
  }

  const satz = !hatDaten(ki) && !hatDaten(kennzahlen)
    ? "Prepped ist noch nicht verbunden, darum gibt es hier noch keine Zahlen."
    : hatDaten(kennzahlen)
      ? `${zahlText(kennzahlen.daten.aktiv.dau)} aktiv heute, ${zahlText(kennzahlen.daten.konten.neu)} neue Konten in ${daten.zeitraum} Tagen.`
      : "Die Kennzahlen kommen gleich.";

  return (
    <>
      {kopfplatz ? createPortal(<button type="button" className="kn voll" onClick={() => void aktualisieren()} disabled={laedt}>{laedt ? "Aktualisiert …" : "Aktualisieren"}</button>, kopfplatz) : null}
      <Seitenkopf titel="Zahlen" satz={satz} />
      <Tabs tabs={TABS} aktiv={tab} beiWechsel={setTab} label="Bereiche" />
      <div className="zh-inhalt" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {meldung ? <div role="alert" className="meldung fehler-meldung">{meldung}</div> : null}
        {tab === "ueberblick" || tab === "wachstum" ? (
          <div className="zh-leiste">
            <div className="zh-zeitraum" role="group" aria-label="Zeitraum">
              {ZEITRAEUME.map((t) => (
                <button key={t} type="button" aria-pressed={daten.zeitraum === t} onClick={() => router.push(`/zahlen?tage=${t}&tab=${tab}`)}>{t} Tage</button>
              ))}
            </div>
          </div>
        ) : null}

        {tab === "ueberblick" ? <Ueberblick daten={daten} /> : null}
        {tab === "wachstum" ? <Wachstum daten={daten} /> : null}
        {tab === "ki" ? (
          <KiKosten daten={daten} darfSchreiben={darfSchreiben}
            beiBudget={(wochenbudget, warnschwelle) => los(() => budgetAktion({ wochenbudget, warnschwelle }), "Gespeichert.")}
            beiLimit={(funktion, limit) => los(() => tageslimitAktion({ funktion, limit }), "Gespeichert.")} />
        ) : null}
        {tab === "technik" ? (
          <section className="flaeche" aria-labelledby="z-sentry">
            <div className="abschnitt-kopf"><h2 id="z-sentry">Häufigste Fehler (Sentry, 7 Tage)</h2></div>
            <div style={{ padding: "0 14px" }}><Quellenhinweis name="Sentry" quelle={sentry} /></div>
            {hatDaten(sentry) ? (
              <Tabelle titel="Sentry Top 5" zeilen={sentry.daten} zeilenId={(p) => p.id} leerSatz="Keine offenen Fehler. Das ist gut."
                spalten={[
                  { id: "t", titel: "Fehler", zelle: (p) => <><strong>{p.titel}</strong><br /><span className="nb">{p.ort}{p.projekt ? ` · ${p.projekt}` : ""}</span></> },
                  { id: "n", titel: "Vorkommen", zelle: (p) => zahlText(p.anzahl) },
                  { id: "z", titel: "Zuletzt", zelle: (p) => datumZeit(p.zuletzt) },
                  { id: "a", titel: "Aktion", zelle: (p) => (
                    <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
                      {p.link ? <a className="kn" href={p.link} target="_blank" rel="noreferrer noopener">In Sentry öffnen</a> : null}
                      {darfAufgabe ? <button type="button" className="kn" onClick={() => void los(async () => { const r = await sentryAufgabeAktion({ id: p.id }); return r.ok ? { ok: true } : r; }, "Aufgabe angelegt (siehe Aufgaben).")}>Aufgabe anlegen</button> : null}
                    </span>
                  ) },
                ]} />
            ) : null}
            <p className="nb" style={{ margin: 0, padding: "10px 14px" }}>Uptime und Auslastung stehen unter „Server & Status“.</p>
          </section>
        ) : null}
        {tab === "finanzen" ? <Finanzen daten={daten} /> : null}
        <p className="nb" style={{ margin: 0 }}>
          Quelle: Prepped (Schnittstelle), Sentry, PostHog. Nur Summen, nie Personen.
          {hatDaten(kennzahlen) ? ` Stand Kennzahlen: ${datumZeit(kennzahlen.stand)}.` : ""}
        </p>
      </div>
    </>
  );
}

function Ueberblick({ daten }: { daten: ZahlenDaten }) {
  const { kennzahlen: q } = daten;
  return (
    <>
      <Quellenhinweis name="Prepped" quelle={q} />
      {hatDaten(q) ? (
        <section className="flaeche" aria-labelledby="z-ns">
          <div className="abschnitt-kopf"><h2 id="z-ns">North Star: Wöchentlich Lernende mit Übung aus eigenem Stoff</h2></div>
          <div className="zh-kachel" style={{ borderRight: 0 }}>
            <span style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
              <span className="zh-gross">{zahlText(q.daten.northStar.wert)}</span>
              {q.daten.northStar.vorwoche !== null ? <span className="nb">Vorwoche {zahlText(q.daten.northStar.vorwoche)}</span> : null}
            </span>
            <Flaeche punkte={q.daten.northStar.verlauf.map((p) => ({ name: `Woche ab ${tagName(p.woche)}`, wert: p.n }))} format="zahl" label="Verlauf der North Star Metric nach Woche" hoehe={90} />
            <p style={{ margin: 0, maxWidth: 640 }}>Zählt Personen, die in einer Woche mindestens eine Übung aus ihrem eigenen hochgeladenen Stoff beantwortet haben. Registrierungen allein sagen das nicht.</p>
          </div>
          <div className="zh-raster">
            {kachel("Konten gesamt", zahlText(q.daten.konten.gesamt), `${zahlText(q.daten.konten.neu)} neu in ${daten.zeitraum} Tagen`, <Linie werte={q.daten.konten.verlauf.map((p) => p.n)} label="Neue Konten pro Tag" />)}
            {kachel("Aktiv heute / 7 Tage / 30 Tage", `${zahlText(q.daten.aktiv.dau)} / ${zahlText(q.daten.aktiv.wau)} / ${zahlText(q.daten.aktiv.mau)}`, "DAU / WAU / MAU", <Linie werte={q.daten.aktiv.verlauf.map((p) => p.n)} label="Aktive Konten pro Tag" />)}
            {kachel("Retention W4", q.daten.retentionW4 === null ? "–" : prozentText(q.daten.retentionW4), "Anteil, der nach 4 Wochen noch lernt")}
            {kachel("Lernseiten", zahlText(q.daten.lernseiten.summe), "im Zeitraum gebaut", <Linie werte={q.daten.lernseiten.verlauf.map((p) => p.n)} label="Lernseiten pro Tag" />)}
            {kachel("Übungen", zahlText(q.daten.uebungen.summe), "im Zeitraum beantwortet")}
            {kachel("Upload → erste Übung", q.daten.uploadZuUebung === null ? "–" : prozentText(q.daten.uploadZuUebung), "innerhalb von 24 Stunden")}
            {kachel("KI-Kosten je aktivem Konto", q.daten.kiKosten.jeAktiv === null ? "–" : euro(q.daten.kiKosten.jeAktiv), `${euro(q.daten.kiKosten.summe)} im Zeitraum`)}
            {kachel("Fehlerrate", q.daten.fehlerrate === null ? "–" : prozentText(q.daten.fehlerrate, 1), `${zahlText(q.daten.offeneSchulAnfragen)} offene Schul-Anfragen`)}
          </div>
        </section>
      ) : null}
    </>
  );
}

function Wachstum({ daten }: { daten: ZahlenDaten }) {
  const { posthog: p, kennzahlen: q } = daten;
  return (
    <>
      <Quellenhinweis name="PostHog" quelle={p} />
      {daten.einbettungen.map((e) => (
        <section className="flaeche" key={e.url} aria-label={`PostHog: ${e.titel}`}>
          <div className="abschnitt-kopf"><h2>{e.titel}</h2><a className="kn" href={e.url} target="_blank" rel="noreferrer noopener">In PostHog öffnen</a></div>
          <iframe className="zh-einbettung" src={e.url} title={`PostHog: ${e.titel}`} loading="lazy" referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-popups" />
        </section>
      ))}
      {hatDaten(p) ? (
        <>
          <section className="flaeche" aria-labelledby="z-trichter">
            <div className="abschnitt-kopf"><h2 id="z-trichter">Onboarding-Trichter</h2><span className="nb">{daten.zeitraum} Tage, nur mit Zustimmung, nie unter 14</span></div>
            <Trichter schritte={p.daten.trichter.map((t) => ({ name: t.name, wert: t.personen }))} format="zahl" />
          </section>
          <section className="flaeche" aria-labelledby="z-kohorten">
            <div className="abschnitt-kopf"><h2 id="z-kohorten">Kohorten nach Anmeldewoche</h2></div>
            <Tabelle titel="Kohorten" zeilen={p.daten.kohorten} zeilenId={(k) => k.woche} leerSatz="Noch keine Kohorten."
              spalten={[
                { id: "w", titel: "Woche ab", zelle: (k) => k.woche.split("-").reverse().join(".") },
                { id: "n", titel: "Neu", zelle: (k) => zahlText(k.n) },
                { id: "w1", titel: "Woche 1 aktiv", zelle: (k) => (k.n ? prozentText(k.w1 / k.n) : "–") },
                { id: "w4", titel: "Woche 4 aktiv", zelle: (k) => (k.n ? prozentText(k.w4 / k.n) : "–") },
              ]} />
          </section>
        </>
      ) : null}
      {hatDaten(q) ? (
        <section className="flaeche" aria-labelledby="z-reg">
          <div className="abschnitt-kopf"><h2 id="z-reg">Neue Konten pro Tag</h2><strong>{zahlText(q.daten.konten.neu)}</strong></div>
          <Flaeche punkte={q.daten.konten.verlauf.map((x) => ({ name: tagName(x.tag), wert: x.n }))} format="zahl" label="Neue Konten pro Tag" />
        </section>
      ) : <Quellenhinweis name="Prepped" quelle={q} />}
    </>
  );
}

function KiKosten({ daten, darfSchreiben, beiBudget, beiLimit }: { daten: ZahlenDaten; darfSchreiben: boolean; beiBudget: (b: number, w: number) => void; beiLimit: (f: string, l: number | null) => void }) {
  const { ki, grenzen } = daten;
  const [budget, setBudget] = useState(String(grenzen.wochenbudget));
  const [warn, setWarn] = useState(String(grenzen.warnschwelle));
  if (!hatDaten(ki)) return <Quellenhinweis name="Prepped" quelle={ki} />;
  const k = ki.daten;
  const st = budgetStand(k.woche.summe, grenzen.wochenbudget, grenzen.warnschwelle);
  const stufe = BUDGET_STATUS[st.stufe]!;
  const alarme = tageslimitAlarme(k.heute, grenzen.tageslimits);
  const name = (f: string) => k.funktionen.find((x) => x.schluessel === f)?.name ?? f;
  return (
    <>
      <Quellenhinweis name="Prepped" quelle={ki} />
      <section className="flaeche" aria-labelledby="z-budget">
        <div className="abschnitt-kopf"><h2 id="z-budget">Wochenbudget KI</h2><span className="nb">rollierende 7 Tage</span></div>
        <div style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
          <span style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
            <strong className="zh-wert">{euro(k.woche.summe)}</strong>
            <span className="nb">von {euro(grenzen.wochenbudget)} ({Math.round(st.anteil * 100)} %)</span>
            <Status art={stufe.art}>{stufe.text}</Status>
          </span>
          <div className="zh-balken" data-stufe={st.stufe} role="progressbar" aria-label="Budget verbraucht" aria-valuenow={Math.min(100, Math.round(st.anteil * 100))} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${Math.min(100, st.anteil * 100)}%` }} />
            <span className="marke" style={{ left: `${grenzen.warnschwelle}%` }} />
          </div>
          {k.woche.vorwoche !== null ? <span className="nb">Vorwoche {euro(k.woche.vorwoche)}</span> : null}
          {alarme.map((a) => <div key={a.funktion} role="alert" className="meldung fehler-meldung">Tageslimit erreicht: {name(a.funktion)} {euro(a.kosten)} von {euro(a.limit)}.</div>)}
          {darfSchreiben ? (
            <form className="zh-felder" onSubmit={(e) => { e.preventDefault(); beiBudget(Number(budget.replace(",", ".")), Number(warn.replace(",", "."))); }}>
              <label>Budget pro Woche (€)<input className="eing" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} /></label>
              <label>Warnschwelle (%)<input className="eing" inputMode="numeric" value={warn} onChange={(e) => setWarn(e.target.value)} /></label>
              <button type="submit" className="kn">Speichern</button>
            </form>
          ) : <span className="nb">Grenzen ändern dürfen Owner und Admin.</span>}
          <span className="nb">Bei Überschreitung benachrichtigt das HQ Owner und Admin. Prepped selbst wird nicht gedrosselt; „drosseln“ ist nur ein Vorschlag, den man im Prepped-Admin umsetzt.</span>
        </div>
      </section>
      <section className="flaeche" aria-labelledby="z-tage">
        <div className="abschnitt-kopf"><h2 id="z-tage">Kosten pro Tag</h2><span className="nb">{k.tage.length} Tage</span></div>
        <Saeulen punkte={k.tage.map((t) => ({ name: tagName(t.tag), wert: t.summe }))} format="euro" label="KI-Kosten pro Tag" />
      </section>
      <section className="flaeche" aria-labelledby="z-ring">
        <div className="abschnitt-kopf"><h2 id="z-ring">Wofür das Geld geht</h2><span className="nb">Anteil je Funktion im Zeitraum</span></div>
        <Ring teile={ringTeile(k.funktionen)} format="euro" label="Kosten je Funktion" mitte={euro(k.funktionen.reduce((a, f) => a + f.summe, 0))} />
      </section>
      <section className="flaeche" aria-labelledby="z-funktionen">
        <div className="abschnitt-kopf"><h2 id="z-funktionen">Kosten je Funktion</h2></div>
        <Tabelle titel="Kosten je Funktion" zeilen={k.funktionen} zeilenId={(f) => f.schluessel} leerSatz="Noch keine KI-Aufrufe."
          spalten={[
            { id: "f", titel: "Funktion", zelle: (f) => f.name },
            { id: "a", titel: "Aufrufe", zelle: (f) => zahlText(f.aufrufe) },
            { id: "d", titel: "Ø", zelle: (f) => euro(f.durchschnitt) },
            { id: "s", titel: "Summe", zelle: (f) => euro(f.summe) },
            { id: "t", titel: "Trend", zelle: (f) => trendText(f.trend) },
            { id: "p", titel: "p50 / p95", zelle: (f) => (f.p50Ms === null || f.p95Ms === null ? "–" : `${f.p50Ms} / ${f.p95Ms} ms`) },
            { id: "e", titel: "Fehler", zelle: (f) => prozentText(f.fehlerrate, 1) },
            { id: "h", titel: "Heute", zelle: (f) => euro(k.heute[f.schluessel] ?? 0) },
            { id: "l", titel: "Tageslimit", zelle: (f) => (darfSchreiben ? <LimitFeld funktion={f} aktuell={grenzen.tageslimits[f.schluessel]} beiSpeichern={beiLimit} /> : grenzen.tageslimits[f.schluessel] ? euro(grenzen.tageslimits[f.schluessel]!) : "keins") },
          ]} />
      </section>
      <section className="flaeche" aria-labelledby="z-fehl">
        <div className="abschnitt-kopf"><h2 id="z-fehl">Fehlgeschlagene Generierungen</h2><strong>{zahlText(k.fehlgeschlagen.anzahl7Tage)} in 7 Tagen</strong></div>
        {k.fehlgeschlagen.letzte.length === 0 ? <Leerzustand satz="Keine fehlgeschlagenen Generierungen." /> : k.fehlgeschlagen.letzte.map((f, i) => (
          <div className="zeile" key={i}><span style={{ flex: 1 }}>{f.funktion}: {f.grund}</span><span className="nb">{datumZeit(f.zeit)}</span></div>
        ))}
      </section>
    </>
  );
}

/** Die drei teuersten Funktionen, der Rest als „Weitere“ (Ring bleibt lesbar) */
function ringTeile(f: { name: string; summe: number }[]) {
  const sortiert = [...f].filter((x) => x.summe > 0).sort((a, b) => b.summe - a.summe);
  const oben = sortiert.slice(0, 3).map((x) => ({ name: x.name, wert: x.summe }));
  const rest = sortiert.slice(3).reduce((a, x) => a + x.summe, 0);
  return rest > 0 ? [...oben, { name: "Weitere", wert: rest }] : oben;
}

function LimitFeld({ funktion, aktuell, beiSpeichern }: { funktion: { schluessel: string; name: string }; aktuell?: number; beiSpeichern: (f: string, l: number | null) => void }) {
  const [wert, setWert] = useState(aktuell ? String(aktuell) : "");
  return (
    <form style={{ display: "inline-flex", gap: 6 }} onSubmit={(e) => { e.preventDefault(); beiSpeichern(funktion.schluessel, wert.trim() === "" ? null : Number(wert.replace(",", "."))); }}>
      <label className="nur-screenreader" htmlFor={`limit-${funktion.schluessel}`}>Tageslimit {funktion.name} in Euro</label>
      <input id={`limit-${funktion.schluessel}`} className="eing" style={{ width: 80, height: 28 }} inputMode="decimal" placeholder="keins" value={wert} onChange={(e) => setWert(e.target.value)} />
      <button type="submit" className="kn" style={{ height: 28 }}>Setzen</button>
    </form>
  );
}

function Finanzen({ daten }: { daten: ZahlenDaten }) {
  const { ki } = daten;
  return (
    <>
      <div className="zh-banner" role="note">
        <Status art="neutral">Bezahlen ist aus</Status>
        <span>Gratis bis 31.8.2027. Stripe ist nicht angebunden; Abo-Zahlen und die Forecast-Simulation kommen erst, wenn Bezahlen startet.</span>
      </div>
      <Quellenhinweis name="Prepped" quelle={ki} />
      {hatDaten(ki) ? (
        <section className="flaeche" aria-labelledby="z-ausgaben">
          <div className="abschnitt-kopf"><h2 id="z-ausgaben">Ausgaben pro Monat</h2><span className="nb">bisher nur KI-Kosten</span></div>
          <Tabelle titel="Ausgaben pro Monat" zeilen={[...ki.daten.monate].reverse()} zeilenId={(m) => m.monat} leerSatz="Noch keine Ausgaben erfasst."
            spalten={[{ id: "m", titel: "Monat", zelle: (m) => m.monat.split("-").reverse().join(".") }, { id: "k", titel: "KI-Kosten", zelle: (m) => euro(m.summe) }]} />
          <p className="nb" style={{ margin: 0, padding: "10px 14px" }}>Server, Abos und andere Ausgaben sind noch nicht erfasst (steht in „Ideen für später“).</p>
        </section>
      ) : null}
    </>
  );
}

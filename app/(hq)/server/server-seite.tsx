"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Linie } from "@/components/linie";
import { useKopfplatz } from "@/components/kopfplatz";
import { Quellenhinweis, hatDaten } from "@/components/quellenhinweis";
import { Seitenkopf } from "@/components/seitenkopf";
import { Status, type StatusArt } from "@/components/status";
import { Tabelle } from "@/components/tabelle";
import { datumZeit } from "@/lib/datum";
import type { Ampel } from "@/lib/prepped-vertrag";
import type { ServerDaten } from "@/lib/serverstatus/lesen";
import { STOERUNG_ARTEN, STOERUNG_ZIELE } from "@/lib/serverstatus-regeln";
import { AUSLASTUNG_WARNUNG, prozentText, zahlText } from "@/lib/zahlen-regeln";
import { entwurfAktion, serverPruefenAktion } from "./aktionen";

const AMPEL: Record<Ampel, { art: StatusArt; text: string }> = {
  ok: { art: "ok", text: "in Ordnung" }, warnung: { art: "warnung", text: "Warnung" }, kritisch: { art: "kritisch", text: "gestört" }, unbekannt: { art: "neutral", text: "unbekannt" },
};

/** Der eine Satz oben: Gesamtzustand, nur aus echten Quellen */
export function serverSatz(d: ServerDaten): string {
  const probleme: string[] = [];
  if (!d.hq.datenbank.ok) probleme.push("Die HQ-Datenbank antwortet nicht");
  if (d.hq.jobsGescheitert > 0) probleme.push(`${d.hq.jobsGescheitert} Hintergrund-Job(s) gescheitert`);
  if (d.hq.update && !d.hq.update.ok) probleme.push("das letzte Update ist fehlgeschlagen");
  if (hatDaten(d.prepped)) {
    const s = d.prepped.daten;
    const schlecht = s.installationen.filter((i) => i.status === "kritisch" || i.status === "warnung").length;
    if (schlecht > 0) probleme.push(`${schlecht} Installation(en) mit Problem`);
    if (s.auslastung && Object.values(s.auslastung).some((m) => m.prozent >= AUSLASTUNG_WARNUNG)) probleme.push("Auslastung hoch");
  }
  if (probleme.length > 0) return `${probleme.join(", ")}.`;
  return hatDaten(d.prepped) ? "Alles läuft." : "Das HQ läuft. Prepped ist nicht verbunden, darum fehlen dessen Angaben.";
}

export function ServerSeite({ start }: { start: ServerDaten }) {
  const kopfplatz = useKopfplatz();
  const [d, setD] = useState(start);
  const [laedt, setLaedt] = useState(false);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [text, setText] = useState(start.entwurf?.text ?? "");
  const [art, setArt] = useState(start.entwurf?.art ?? "wartung");
  const [ziel, setZiel] = useState(start.entwurf?.ziel ?? "app");

  async function pruefen() {
    setLaedt(true);
    const a = await serverPruefenAktion();
    setLaedt(false);
    if (a.ok) { setD(a.daten); setMeldung(null); } else setMeldung(a.fehler);
  }
  async function speichern() {
    const a = await entwurfAktion({ art, ziel, text });
    setMeldung(a.ok ? "Entwurf gespeichert." : a.fehler);
  }

  const p = d.prepped;
  const hqUpdate = d.hq.update;
  return (
    <>
      {kopfplatz ? createPortal(<button type="button" className="kn voll" onClick={() => void pruefen()} disabled={laedt}>{laedt ? "Prüft …" : "Jetzt prüfen"}</button>, kopfplatz) : null}
      <Seitenkopf titel="Server & Status" satz={serverSatz(d)} />
      <div className="zh-inhalt">
        {meldung ? <div role="status" className="meldung">{meldung}</div> : null}
        <Quellenhinweis name="Prepped" quelle={p} />

        <section className="flaeche" aria-labelledby="s-inst">
          <div className="abschnitt-kopf"><h2 id="s-inst">Installationen</h2>{hatDaten(p) ? <span className="nb">{p.daten.server.name}</span> : null}</div>
          <div className="zh-raster">
            <div className="zh-kachel">
              <strong>Prepped HQ</strong><span className="nb">team.prepped.at · dieses HQ</span>
              <Status art={d.hq.datenbank.ok ? "ok" : "kritisch"}>{d.hq.datenbank.ok ? "Datenbank antwortet" : "Datenbank antwortet nicht"}</Status>
              <span className="nb">{d.hq.datenbank.antwortMs !== null ? `Antwort ${d.hq.datenbank.antwortMs} ms` : "–"}{hqUpdate?.commit ? ` · Stand ${hqUpdate.commit}` : ""}</span>
              <span className="nb">Letztes Update: {hqUpdate?.zeit ? datumZeit(hqUpdate.zeit) : "keine Angabe"}</span>
            </div>
            {hatDaten(p) ? p.daten.installationen.map((i) => (
              <div className="zh-kachel" key={i.schluessel}>
                <strong>{i.name}</strong><span className="nb">{i.rolle}</span>
                <Status art={AMPEL[i.status].art}>{AMPEL[i.status].text}</Status>
                <span className="nb">{i.version ?? "Version unbekannt"}</span>
                <span className="nb">Uptime 30 Tage: {i.uptime30Tage === null ? "–" : prozentText(i.uptime30Tage, 2)} · Antwort {i.antwortMs === null ? "–" : `${i.antwortMs} ms`}</span>
                <span className="nb">Update: {i.letztesUpdate ? datumZeit(i.letztesUpdate) : "–"}</span>
              </div>
            )) : null}
          </div>
        </section>

        {hatDaten(p) && p.daten.auslastung ? (
          <section className="flaeche" aria-labelledby="s-last">
            <div className="abschnitt-kopf"><h2 id="s-last">Auslastung</h2><span className="nb">letzte 24 Std, Warnung ab {AUSLASTUNG_WARNUNG} %</span></div>
            {(["cpu", "ram", "platte"] as const).map((k) => {
              const m = p.daten.auslastung![k];
              return (
                <div className="zeile" key={k}>
                  <strong style={{ width: 64 }}>{k === "cpu" ? "CPU" : k === "ram" ? "RAM" : "Platte"}</strong>
                  <span style={{ width: 56 }}>{Math.round(m.prozent)} %</span>
                  <Status art={m.prozent >= AUSLASTUNG_WARNUNG ? "warnung" : "ok"}>{m.prozent >= AUSLASTUNG_WARNUNG ? "hoch" : "in Ordnung"}</Status>
                  <span style={{ flex: 1, minWidth: 100 }}><Linie werte={m.verlauf24h} label={`${k} der letzten 24 Stunden`} /></span>
                </div>
              );
            })}
          </section>
        ) : null}

        {hatDaten(p) ? (
          <section className="flaeche" aria-labelledby="s-container">
            <div className="abschnitt-kopf"><h2 id="s-container">Docker-Container</h2><span className="nb">{p.daten.container.length} Container</span></div>
            <Tabelle titel="Docker-Container" zeilen={p.daten.container} zeilenId={(c) => c.name} leerSatz="Keine Container gemeldet."
              spalten={[
                { id: "n", titel: "Name", zelle: (c) => <><span className="nb" style={{ color: "var(--tx)" }}>{c.name}</span><br /><span className="nb">{c.bild}</span></> },
                { id: "s", titel: "Status", zelle: (c) => <Status art={AMPEL[c.status].art}>{c.statusText}</Status> },
                { id: "r", titel: "RAM", zelle: (c) => (c.ramMb === null ? "–" : `${zahlText(c.ramMb)} MB`) },
                { id: "x", titel: "Neustarts", zelle: (c) => zahlText(c.neustarts) },
              ]} />
          </section>
        ) : null}

        <section className="flaeche" aria-labelledby="s-update">
          <div className="abschnitt-kopf"><h2 id="s-update">Auto-Update</h2><span className="nb">Server prüft alle 2 Minuten, zieht erst nach grünen Tests, sichert vorher, prüft danach /api/gesund und geht sonst zurück.</span></div>
          {hqUpdate ? (
            <div className="zeile">
              <Status art={hqUpdate.ok ? "ok" : "kritisch"}>{hqUpdate.ok ? "Letztes HQ-Update erfolgreich" : "Letztes HQ-Update fehlgeschlagen"}</Status>
              <span className="nb">{hqUpdate.zeit ? datumZeit(hqUpdate.zeit) : "Zeit unbekannt"} · Stand {hqUpdate.commit || "?"}{hqUpdate.dauerSek !== null ? ` · ${hqUpdate.dauerSek} Sek.` : ""}</span>
              <span style={{ flex: 1, minWidth: 200 }}>{hqUpdate.text}</span>
            </div>
          ) : <p className="nb" style={{ margin: 0, padding: "10px 14px" }}>Für das HQ liegt noch keine Update-Angabe vor (backups/.update-status fehlt oder ist nicht eingebunden).</p>}
          {hatDaten(p) ? (
            <Tabelle titel="Auto-Update-Läufe von Prepped" zeilen={p.daten.updates} zeilenId={(u) => u.zeit + u.stand} leerSatz="Keine Läufe gemeldet."
              spalten={[
                { id: "z", titel: "Zeit", zelle: (u) => datumZeit(u.zeit) },
                { id: "s", titel: "Stand", zelle: (u) => u.stand },
                { id: "a", titel: "Änderung", zelle: (u) => u.aenderung },
                { id: "p", titel: "Prüfungen", zelle: (u) => u.pruefungen },
                { id: "d", titel: "Dauer", zelle: (u) => (u.dauerSek === null ? "–" : `${u.dauerSek} Sek.`) },
                { id: "e", titel: "Ergebnis", zelle: (u) => <Status art={u.ergebnis === "ok" ? "ok" : u.ergebnis === "zurueck" ? "warnung" : "kritisch"}>{u.ergebnis === "ok" ? "ok" : u.ergebnis === "zurueck" ? "zurückgerollt" : "Fehler"}</Status> },
              ]} />
          ) : null}
        </section>

        <section className="flaeche" aria-labelledby="s-backup">
          <div className="abschnitt-kopf"><h2 id="s-backup">Backups</h2></div>
          <div className="zeile"><strong style={{ width: 80 }}>HQ</strong>{d.hq.backup ? <span>Letztes {datumZeit(d.hq.backup.zeit)} · {d.hq.backup.groesseMb} MB · {d.hq.backup.anzahl} Stände im Ordner</span> : <span className="nb">Keine Sicherung gefunden (Ordner backups/ nicht eingebunden oder leer).</span>}</div>
          {hatDaten(p) ? (
            <div className="zeile"><strong style={{ width: 80 }}>Prepped</strong>{p.daten.backups.letztes ? <span>Letztes {datumZeit(p.daten.backups.letztes.zeit)} · {p.daten.backups.letztes.groesseMb} MB · Kopie außerhalb: {p.daten.backups.letztes.offsite ? "ja" : "nein"}</span> : <span className="nb">Prepped meldet keine Sicherung.</span>}</div>
          ) : null}
        </section>

        {hatDaten(p) && p.daten.dienste.length > 0 ? (
          <section className="flaeche" aria-labelledby="s-dienste">
            <div className="abschnitt-kopf"><h2 id="s-dienste">Dienste in Prepped</h2></div>
            {p.daten.dienste.map((x) => <div className="zeile" key={x.name}><strong style={{ width: 120 }}>{x.name}</strong><Status art={AMPEL[x.status].art}>{AMPEL[x.status].text}</Status><span className="nb">{x.text}</span></div>)}
          </section>
        ) : null}

        <section className="flaeche" aria-labelledby="s-banner">
          <div className="abschnitt-kopf"><h2 id="s-banner">Störungsmeldung vorbereiten</h2></div>
          <div style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
            <p className="nb" style={{ margin: 0 }}>Der Text wird hier nur vorbereitet. Veröffentlichen geht noch nicht von hier aus (braucht deine Freigabe in der Schnittstelle); den Banner setzt man im Prepped-Admin.</p>
            {d.darfSchreiben ? (
              <form className="zh-felder" onSubmit={(e) => { e.preventDefault(); void speichern(); }}>
                <label>Art<select className="eing" value={art} onChange={(e) => setArt(e.target.value as typeof art)}>{Object.entries(STOERUNG_ARTEN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                <label>Wo<select className="eing" value={ziel} onChange={(e) => setZiel(e.target.value as typeof ziel)}>{Object.entries(STOERUNG_ZIELE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                <label style={{ flex: "3 1 280px" }}>Text<input className="eing" maxLength={300} value={text} onChange={(e) => setText(e.target.value)} /></label>
                <button type="submit" className="kn">Entwurf speichern</button>
              </form>
            ) : null}
            {text ? <div className="zh-banner" data-art={art === "stoerung" ? "kritisch" : "warnung"} aria-label="Vorschau"><Status art={art === "stoerung" ? "kritisch" : "warnung"}>{STOERUNG_ARTEN[art]}</Status><span>{text}</span></div> : null}
          </div>
        </section>

        <section className="flaeche" aria-labelledby="s-notfall">
          <div className="abschnitt-kopf"><h2 id="s-notfall">Notfall</h2></div>
          <div style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
            <p style={{ margin: 0 }}>Gefährliche Knöpfe (Auto-Update anhalten, Funktion abschalten, Backup wiederherstellen) gibt es hier bewusst nicht. Sie bleiben im Prepped-Admin.</p>
            <span><a className="kn" href={d.adminUrl} target="_blank" rel="noreferrer noopener">Im Prepped-Admin öffnen ↗</a></span>
          </div>
        </section>
      </div>
    </>
  );
}

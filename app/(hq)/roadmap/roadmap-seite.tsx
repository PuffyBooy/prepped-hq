"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createPortal } from "react-dom";
import { Dialog, Seitenpanel } from "@/components/dialog";
import { Leerzustand } from "@/components/leerzustand";
import { useKopfplatz } from "@/components/kopfplatz";
import { Seitenkopf } from "@/components/seitenkopf";
import { Status } from "@/components/status";
import { Tabelle } from "@/components/tabelle";
import { Tabs } from "@/components/tabs";
import { datumKurz } from "@/lib/datum";
import type { RoadmapSeite as Daten, ThemaZeile, WunschZeile } from "@/lib/roadmap/lesen";
import {
  OFFENE_WUNSCH_STATUS, THEMA_STATUS, THEMA_STATUS_NAME, WUNSCH_QUELLE_NAME, WUNSCH_QUELLEN, WUNSCH_ROLLE_NAME, WUNSCH_STATUS, WUNSCH_STATUS_NAME, zeitraumName, type WunschStatus,
} from "@/lib/roadmap-regeln";
import {
  themaAnlegenAktion, themaAufgabeAktion, themaLoeschenAktion, themaStatusAktion, wunschAufgabeAktion, wunschBenachrichtigenAktion, wunschErfassenAktion, wunschStatusAktion, wunschThemaAktion,
} from "./aktionen";

export function RoadmapSeite({ daten, anfangTab }: { daten: Daten; anfangTab: string }) {
  const router = useRouter();
  const kopfplatz = useKopfplatz();
  const [tab, setTab] = useState(anfangTab);
  const [meldung, setMeldung] = useState<{ art: "ok" | "fehler"; text: string } | null>(null);
  const [neuWunsch, setNeuWunsch] = useState(false);
  const [neuThema, setNeuThema] = useState(false);
  const [offenW, setOffenW] = useState<string | null>(null);
  const [offenT, setOffenT] = useState<string | null>(null);
  const [suche, setSuche] = useState("");
  const [status, setStatus] = useState("offen");
  const [quelle, setQuelle] = useState("");
  const [filterOffen, setFilterOffen] = useState(false);

  async function los<T extends { ok: boolean }>(f: () => Promise<T & ({ ok: true; hinweis?: string } | { ok: false; fehler: string })>, ok?: string): Promise<boolean> {
    const r = await f();
    setMeldung(r.ok ? (ok || ("hinweis" in r && r.hinweis) ? { art: "ok", text: ok ?? (r as { hinweis: string }).hinweis } : null) : { art: "fehler", text: r.fehler });
    if (r.ok) router.refresh();
    return r.ok;
  }

  const wuensche = daten.wuensche.filter((w) =>
    (status === "" || (status === "offen" ? (OFFENE_WUNSCH_STATUS as string[]).includes(w.status) : w.status === status)) && (!quelle || w.quelle === quelle) &&
    (!suche || w.text.toLowerCase().includes(suche.toLowerCase())));
  const nachZeitraum = [...new Set(daten.themen.map((t) => t.zeitraum))].sort();
  const wunsch = daten.wuensche.find((w) => w.id === offenW) ?? null;
  const thema = daten.themen.find((t) => t.id === offenT) ?? null;

  return (
    <>
      {kopfplatz && daten.darfSchreiben ? createPortal(<button type="button" className="kn voll" onClick={() => setNeuWunsch(true)} aria-haspopup="dialog">Wunsch erfassen</button>, kopfplatz) : null}
      <Seitenkopf titel="Roadmap & Wünsche" satz={daten.satz} />
      <Tabs tabs={[{ id: "roadmap", name: "Roadmap" }, { id: "wuensche", name: daten.offen ? `Nutzerwünsche (${daten.offen})` : "Nutzerwünsche" }]} aktiv={tab} beiWechsel={setTab} label="Ansicht" />
      <div className="zh-inhalt" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {meldung ? <div role={meldung.art === "ok" ? "status" : "alert"} className={meldung.art === "ok" ? "meldung" : "meldung fehler-meldung"}>{meldung.text}</div> : null}
        {tab === "roadmap" ? (
          <>
            <div className="zh-leiste"><span className="grow" />{daten.darfSchreiben ? <button type="button" className="kn" onClick={() => setNeuThema(true)} aria-haspopup="dialog">+ Thema</button> : null}</div>
            {daten.themen.length === 0 ? <section className="flaeche"><Leerzustand satz="Noch kein Thema auf der Roadmap." aktion={daten.darfSchreiben ? <button type="button" className="kn voll" onClick={() => setNeuThema(true)}>Thema anlegen</button> : undefined} /></section> : null}
            {nachZeitraum.map((z) => (
              <section key={z} className="flaeche" aria-labelledby={`rm-${z}`}>
                <div className="abschnitt-kopf"><h2 id={`rm-${z}`}>{zeitraumName(z)}</h2></div>
                <Tabelle titel={zeitraumName(z)} zeilen={daten.themen.filter((t) => t.zeitraum === z)} zeilenId={(t) => t.id} leerSatz="Keine Themen."
                  spalten={[
                    { id: "t", titel: "Thema", zelle: (t) => <button type="button" className="kn" style={{ border: 0, background: "transparent", padding: 0, height: "auto", fontWeight: 600 }} onClick={() => setOffenT(t.id)}>{t.titel}</button> },
                    { id: "o", titel: "Verantwortlich", zelle: (t) => t.zustName ?? "–" },
                    { id: "s", titel: "Status", zelle: (t) => <Status art={t.status === "fertig" ? "ok" : t.status === "laufend" ? "aktiv" : "neutral"}>{THEMA_STATUS_NAME[t.status as keyof typeof THEMA_STATUS_NAME] ?? t.status}</Status> },
                    { id: "f", titel: "Fortschritt", zelle: (t) => t.fortschritt ? <><progress value={t.fortschritt.prozent} max={100} aria-label={`Fortschritt ${t.titel}`} /> <span className="nb">{t.fortschritt.prozent} % ({t.fortschritt.erledigt} von {t.fortschritt.gesamt} Aufgaben)</span></> : <span className="nb">noch keine Aufgaben verknüpft</span> },
                  ]} />
              </section>
            ))}
            <section className="flaeche" aria-labelledby="rm-live">
              <div className="abschnitt-kopf"><h2 id="rm-live">Zuletzt live</h2><span className="nb">die letzten 5 Wünsche, die live gegangen sind (Releases aus GitHub kommen in Etappe 10)</span></div>
              {daten.zuletztLive.length === 0 ? <p className="nb" style={{ padding: "0 14px 10px", margin: 0 }}>Noch nichts live gemeldet.</p> : (
                <ul style={{ margin: 0, padding: "0 14px 10px 32px" }}>{daten.zuletztLive.map((w) => <li key={w.id}>{w.text} <span className="nb">{w.liveAm ? datumKurz(w.liveAm) : ""}</span></li>)}</ul>
              )}
            </section>
          </>
        ) : (
          <>
            {daten.hatBeispiele ? <div className="quelle-hinweis" role="status"><Status art="neutral">Beispieldaten</Status><span className="nb">Erfundene Wünsche zum Ausprobieren. Sie verschwinden, sobald Prepped verbunden ist.</span></div> : null}
            {!daten.preppedVerbunden ? <div className="quelle-hinweis" role="status"><Status art="neutral">Prepped nicht verbunden</Status><span className="nb">Wünsche aus dem Feedback in Prepped kommen erst mit der Verbindung. Eigene Wünsche gehen schon.</span></div> : null}
            <form className="zh-leiste" role="search" onSubmit={(e) => e.preventDefault()}>
              <label className="nur-screenreader" htmlFor="wu-suche">Wünsche durchsuchen</label>
              <input id="wu-suche" type="search" className="eing" style={{ flex: "1 1 260px", maxWidth: 420 }} placeholder="Wünsche durchsuchen" value={suche} onChange={(e) => setSuche(e.target.value)} />
              <button type="button" className="kn" aria-expanded={filterOffen} aria-controls="wu-filter" onClick={() => setFilterOffen(!filterOffen)}>Filter</button>
              <span className="grow" /><span className="nb">{wuensche.length} Wünsche</span>
              {filterOffen ? (
                <div id="wu-filter" className="filter-felder" style={{ flexBasis: "100%" }}>
                  <label>Status<select className="eing" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Alle</option><option value="offen">Offen (Neu, Geprüft, Geplant)</option>{WUNSCH_STATUS.map((s) => <option key={s} value={s}>{WUNSCH_STATUS_NAME[s]}</option>)}</select></label>
                  <label>Quelle<select className="eing" value={quelle} onChange={(e) => setQuelle(e.target.value)}><option value="">Alle</option>{WUNSCH_QUELLEN.map((q) => <option key={q} value={q}>{WUNSCH_QUELLE_NAME[q]}</option>)}</select></label>
                </div>
              ) : null}
            </form>
            <section className="flaeche" aria-label="Nutzerwünsche">
              <Tabelle titel="Nutzerwünsche" zeilen={wuensche} zeilenId={(w) => w.id} leerSatz="Keine Wünsche zu Suche und Filter."
                spalten={[
                  { id: "w", titel: "Wunsch", zelle: (w) => <button type="button" className="kn" style={{ border: 0, background: "transparent", padding: 0, height: "auto", textAlign: "left", fontWeight: 600 }} onClick={() => setOffenW(w.id)}>{w.text}{w.beispiel ? " (Beispiel)" : ""}</button> },
                  { id: "q", titel: "Quelle", zelle: (w) => WUNSCH_QUELLE_NAME[w.quelle as keyof typeof WUNSCH_QUELLE_NAME] ?? w.quelle },
                  { id: "s", titel: "Stimmen", zelle: (w) => w.stimmen },
                  { id: "r", titel: "Rolle", zelle: (w) => WUNSCH_ROLLE_NAME[w.rolle] ?? w.rolle },
                  { id: "t", titel: "Status", zelle: (w) => <Status art={w.status === "live" ? "ok" : w.status === "abgelehnt" ? "neutral" : "aktiv"}>{WUNSCH_STATUS_NAME[w.status as WunschStatus] ?? w.status}</Status> },
                  { id: "v", titel: "Verknüpft mit", zelle: (w) => [w.themaTitel, w.aufgabeNummer ? `PRE-${w.aufgabeNummer}` : ""].filter(Boolean).join(", ") || "–" },
                ]} />
              <p className="nb" style={{ padding: "8px 14px", margin: 0 }}>Wünsche aus Prepped kommen anonym: nur Text, Rolle und Anzahl der Stimmen. Keine Lerninhalte, keine Tutor-Chats, keine Uploads, keine Konten.</p>
            </section>
          </>
        )}
      </div>

      <Dialog offen={neuWunsch} beiSchliessen={() => setNeuWunsch(false)} titel="Wunsch erfassen" fuss={<button type="submit" form="wu-neu" className="kn voll">Erfassen</button>}>
        <form id="wu-neu" style={{ display: "flex", flexDirection: "column", gap: 10 }} onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void los(() => wunschErfassenAktion({ text: String(f.get("text")), quelle: String(f.get("quelle")) }), "Der Wunsch ist erfasst.").then((ok) => { if (ok) setNeuWunsch(false); });
        }}>
          <label className="zh-felder"><span>Was wünschen sich Nutzer:innen?</span><textarea name="text" className="eing" rows={3} required maxLength={600} data-autofokus /></label>
          <label className="zh-felder"><span>Woher kommt er?</span><select name="quelle" className="eing" defaultValue="team"><option value="team">Team</option><option value="mail">Mail</option><option value="schule">Schule</option></select></label>
          <p className="nb" style={{ margin: 0 }}>Bitte keine Namen oder Konten eintragen, Wünsche sind anonym.</p>
        </form>
      </Dialog>
      <Dialog offen={neuThema} beiSchliessen={() => setNeuThema(false)} titel="Neues Thema" fuss={<button type="submit" form="rm-neu" className="kn voll">Anlegen</button>}>
        <form id="rm-neu" style={{ display: "flex", flexDirection: "column", gap: 10 }} onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void los(() => themaAnlegenAktion({ titel: String(f.get("titel")), beschreibung: String(f.get("beschreibung") ?? ""), zeitraum: String(f.get("zeitraum")), zustId: String(f.get("zustId") ?? "") }), "Das Thema ist angelegt.").then((ok) => { if (ok) setNeuThema(false); });
        }}>
          <label className="zh-felder"><span>Titel</span><input name="titel" className="eing" required maxLength={120} data-autofokus /></label>
          <label className="zh-felder"><span>Beschreibung</span><textarea name="beschreibung" className="eing" rows={2} maxLength={500} /></label>
          <label className="zh-felder"><span>Zeitraum</span><select name="zeitraum" className="eing">{daten.zeitraeume.map((z) => <option key={z} value={z}>{zeitraumName(z)}</option>)}</select></label>
          <label className="zh-felder"><span>Verantwortlich</span><select name="zustId" className="eing" defaultValue=""><option value="">Niemand</option>{daten.personen.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        </form>
      </Dialog>
      <Seitenpanel offen={wunsch !== null} beiSchliessen={() => setOffenW(null)} titel="Wunsch">
        {wunsch ? <WunschPanel key={wunsch.id} w={wunsch} daten={daten} los={los} /> : null}
      </Seitenpanel>
      <Seitenpanel offen={thema !== null} beiSchliessen={() => setOffenT(null)} titel="Thema">
        {thema ? <ThemaPanel key={thema.id} t={thema} daten={daten} los={los} beiLoeschen={() => setOffenT(null)} /> : null}
      </Seitenpanel>
    </>
  );
}

type Los = <T extends { ok: boolean }>(f: () => Promise<T & ({ ok: true; hinweis?: string } | { ok: false; fehler: string })>, ok?: string) => Promise<boolean>;

function WunschPanel({ w, daten, los }: { w: WunschZeile; daten: Daten; los: Los }) {
  const [ablehnen, setAblehnen] = useState(false);
  const [grund, setGrund] = useState("");
  const setzen = (s: WunschStatus) => los(() => wunschStatusAktion({ wunschId: w.id, status: s }));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <p style={{ margin: 0, fontWeight: 600 }}>{w.text}</p>
      <dl className="nu-feldliste">
        <dt>Quelle</dt><dd>{WUNSCH_QUELLE_NAME[w.quelle as keyof typeof WUNSCH_QUELLE_NAME] ?? w.quelle}</dd>
        <dt>Rolle</dt><dd>{WUNSCH_ROLLE_NAME[w.rolle] ?? w.rolle}</dd>
        <dt>Stimmen</dt><dd>{w.stimmen} (zusammengezählt, ohne Namen oder Konten)</dd>
        <dt>Status</dt><dd>{WUNSCH_STATUS_NAME[w.status as WunschStatus] ?? w.status}{w.begruendung ? `, Begründung: ${w.begruendung}` : ""}</dd>
        <dt>Thema</dt><dd>{w.themaTitel ?? "–"}</dd>
        <dt>Aufgabe</dt><dd>{w.aufgabeNummer ? `PRE-${w.aufgabeNummer}` : "–"}</dd>
      </dl>
      {daten.darfSchreiben ? (
        <>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {w.status === "neu" ? <button type="button" className="kn" onClick={() => void setzen("geprueft")}>Als geprüft markieren</button> : null}
            {w.status !== "geplant" && w.status !== "live" && w.status !== "abgelehnt" ? <button type="button" className="kn" onClick={() => void setzen("geplant")}>Als geplant markieren</button> : null}
            {w.status !== "live" && w.status !== "abgelehnt" ? <button type="button" className="kn" onClick={() => void setzen("live")}>Als live markieren</button> : null}
            {w.status === "abgelehnt" ? <button type="button" className="kn" onClick={() => void setzen("neu")}>Zurück auf Neu</button> : <button type="button" className="kn" onClick={() => setAblehnen(true)}>Ablehnen mit Begründung</button>}
            {daten.darfAufgaben && !w.aufgabeId ? <button type="button" className="kn" onClick={() => void los(() => wunschAufgabeAktion({ wunschId: w.id }), "Die Aufgabe ist angelegt.")}>Aufgabe anlegen</button> : null}
          </div>
          <label className="zh-felder"><span>Zu Thema hinzufügen</span>
            <select className="eing" value={w.themaId ?? ""} onChange={(e) => void los(() => wunschThemaAktion({ wunschId: w.id, themaId: e.target.value }))}><option value="">Kein Thema</option>{daten.themen.map((t) => <option key={t.id} value={t.id}>{t.titel} ({zeitraumName(t.zeitraum)})</option>)}</select>
          </label>
          {ablehnen ? (
            <form style={{ display: "flex", flexDirection: "column", gap: 8 }} onSubmit={(e) => { e.preventDefault(); void los(() => wunschStatusAktion({ wunschId: w.id, status: "abgelehnt", begruendung: grund }), "Der Wunsch ist abgelehnt.").then((ok) => { if (ok) setAblehnen(false); }); }}>
              <label className="zh-felder"><span>Begründung (Pflicht, mindestens 10 Zeichen)</span><textarea className="eing" rows={2} value={grund} onChange={(e) => setGrund(e.target.value)} maxLength={500} /></label>
              <span style={{ display: "flex", gap: 8 }}><button type="submit" className="kn voll" disabled={grund.trim().length < 10}>Ablehnen</button><button type="button" className="kn" onClick={() => setAblehnen(false)}>Abbrechen</button></span>
            </form>
          ) : null}
          {w.status === "live" ? (
            <div>
              <h3 style={{ margin: "0 0 6px" }}>Nutzer:innen benachrichtigen</h3>
              {w.liveGemeldetAm ? <p className="nb" style={{ margin: 0 }}>Schon benachrichtigt am {datumKurz(w.liveGemeldetAm)}.</p> : w.kannBenachrichtigen ? (
                <><p className="nb" style={{ margin: "0 0 8px" }}>Prepped zeigt den Konten, die gestimmt haben, einen Hinweis in der App. Keine Mail, keine Namen.</p>
                  <button type="button" className="kn" onClick={() => void los(() => wunschBenachrichtigenAktion({ wunschId: w.id }))}>Nutzer:innen benachrichtigen</button></>
              ) : <p className="nb" style={{ margin: 0 }}>Benachrichtigen geht nur bei Wünschen aus Prepped mit Stimmen.</p>}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function ThemaPanel({ t, daten, los, beiLoeschen }: { t: ThemaZeile; daten: Daten; los: Los; beiLoeschen: () => void }) {
  const [nummer, setNummer] = useState("");
  const [sicher, setSicher] = useState(false);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <p style={{ margin: 0, fontWeight: 600 }}>{t.titel}</p>
      {t.beschreibung ? <p style={{ margin: 0 }}>{t.beschreibung}</p> : null}
      <dl className="nu-feldliste">
        <dt>Zeitraum</dt><dd>{zeitraumName(t.zeitraum)}</dd>
        <dt>Verantwortlich</dt><dd>{t.zustName ?? "–"}</dd>
        <dt>Fortschritt</dt><dd>{t.fortschritt ? `${t.fortschritt.prozent} % (${t.fortschritt.erledigt} von ${t.fortschritt.gesamt} Aufgaben erledigt)` : "noch keine Aufgaben verknüpft"}</dd>
        <dt>Status</dt><dd>
          <select className="eing" style={{ width: "auto" }} aria-label="Status" value={t.status} disabled={!daten.darfSchreiben} onChange={(e) => void los(() => themaStatusAktion({ themaId: t.id, status: e.target.value }))}>{THEMA_STATUS.map((s) => <option key={s} value={s}>{THEMA_STATUS_NAME[s]}</option>)}</select>
        </dd>
      </dl>
      {t.aufgaben.length > 0 ? <ul style={{ margin: 0, paddingLeft: 18 }}>{t.aufgaben.map((a) => <li key={a.id}>PRE-{a.nummer} {a.titel} <span className="nb">({a.status})</span></li>)}</ul> : null}
      {daten.darfSchreiben && daten.darfAufgaben ? (
        <form style={{ display: "flex", gap: 8, alignItems: "flex-end" }} onSubmit={(e) => { e.preventDefault(); void los(() => themaAufgabeAktion({ themaId: t.id, nummer }), "Die Aufgabe ist verknüpft.").then((ok) => { if (ok) setNummer(""); }); }}>
          <label className="zh-felder"><span>Aufgabe verknüpfen (z. B. PRE-104)</span><input className="eing" value={nummer} onChange={(e) => setNummer(e.target.value)} /></label>
          <button type="submit" className="kn" disabled={!nummer.trim()}>Verknüpfen</button>
        </form>
      ) : null}
      {daten.darfSchreiben ? (sicher
        ? <button type="button" className="kn voll" onClick={() => void los(() => themaLoeschenAktion({ themaId: t.id }), "Das Thema ist gelöscht.").then((ok) => { if (ok) beiLoeschen(); })}>Wirklich löschen</button>
        : <button type="button" className="kn" onClick={() => setSicher(true)}>Thema löschen</button>) : null}
    </div>
  );
}

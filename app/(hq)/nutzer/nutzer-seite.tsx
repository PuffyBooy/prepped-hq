"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Quellenhinweis } from "@/components/quellenhinweis";
import { Seitenkopf } from "@/components/seitenkopf";
import { Status, type StatusArt } from "@/components/status";
import { Tabelle } from "@/components/tabelle";
import { Tabs } from "@/components/tabs";
import { Seitenpanel } from "@/components/dialog";
import { datumKurz, datumZeit } from "@/lib/datum";
import type { DatenschutzSeite, KontenSeite } from "@/lib/nutzer/lesen";
import type { KontoZeile } from "@/lib/prepped-vertrag";
import { ALTERSGRUPPEN, KONTO_ROLLEN, KONTO_STATUS, SCHULFORMEN, SORTIERUNGEN } from "@/lib/prepped-vertrag";
import { ALTER_NAME, DS_ART_NAME, DS_STATUS_NAME, KONTO_STATUS_NAME, kontenSatz, ROLLE_NAME, SORTIERUNG_NAME } from "@/lib/nutzer-regeln";
import { dsFristText } from "@/lib/zahlen-regeln";
import { KontoPanelInhalt } from "./konto-panel";

type Filter = Record<string, string | undefined>;
const STATUS_ART: Record<KontoZeile["status"], StatusArt> = { aktiv: "ok", gesperrt: "kritisch", loeschung_angefragt: "warnung", geloescht: "neutral" };

export function NutzerSeite({ konten, datenschutz, filter, anfangTab }: { konten: KontenSeite; datenschutz: DatenschutzSeite; filter: Filter; anfangTab: string }) {
  const router = useRouter();
  const pfad = usePathname();
  const [tab, setTab] = useState(anfangTab);
  const [filterOffen, setFilterOffen] = useState(false);
  const [offen, setOffen] = useState<{ id: string; nummer: string } | null>(null);
  const [f, setF] = useState<Filter>(filter);

  const k = konten.antwort;
  const offeneDs = datenschutz.zeilen.filter((z) => z.stufe !== "erledigt").length;
  const gesamt = k.zustand === "ok" ? k.daten.gesamt : null;
  const aktiveFilter = ["rolle", "alter", "status", "schulform"].filter((n) => f[n]).length;

  function anwenden(neu: Filter) {
    const q = new URLSearchParams();
    for (const [n, w] of Object.entries(neu)) if (w) q.set(n, w);
    router.replace(`${pfad}${q.size ? `?${q.toString()}` : ""}`);
  }
  const setze = (n: string, w: string) => setF((alt) => ({ ...alt, [n]: w || undefined, seite: undefined }));
  const seite = Number(filter.seite ?? 1) || 1;

  return (
    <>
      <div className="zh-notfall" role="note">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" strokeWidth="2" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
        <span><strong>Lernseiten, Tutor-Chats und Uploads sind hier nie sichtbar.</strong> Viele Nutzer:innen sind minderjährig. Jede Aktion steht im Protokoll.</span>
      </div>
      <Seitenkopf titel="Prepped-Nutzer" satz={kontenSatz(datenschutz.antwort.zustand === "ok" ? offeneDs : null, gesamt)} />
      <Tabs tabs={[{ id: "konten", name: "Konten" }, { id: "datenschutz", name: offeneDs ? `Datenschutz-Anfragen (${offeneDs})` : "Datenschutz-Anfragen" }]} aktiv={tab} beiWechsel={setTab} label="Bereiche" />
      <div className="zh-inhalt" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === "konten" ? (
          <>
            <Quellenhinweis name="Prepped" quelle={k.zustand === "ok" ? { zustand: "ok", daten: null, stand: k.stand, beispiel: false, aus: "live" } : k} />
            <form className="zh-leiste" role="search" onSubmit={(e) => { e.preventDefault(); anwenden(f); }}>
              <label className="nur-screenreader" htmlFor="nu-suche">Suchen</label>
              <input id="nu-suche" type="search" className="eing" style={{ flex: "1 1 260px", maxWidth: 420 }} placeholder="Suchen: Benutzername, #Nummer oder Schule" value={f.suche ?? ""} onChange={(e) => setF({ ...f, suche: e.target.value || undefined })} />
              <button type="button" className="kn" aria-expanded={filterOffen} aria-controls="nu-filter" onClick={() => setFilterOffen(!filterOffen)}>Filter{aktiveFilter ? ` (${aktiveFilter})` : ""}</button>
              <button type="submit" className="kn">Suchen</button>
              <span className="grow" />
              {k.zustand === "ok" ? <span className="nb">{k.daten.gesamt.toLocaleString("de-AT")} Treffer</span> : null}
              {filterOffen ? (
                <div id="nu-filter" className="filter-felder" style={{ flexBasis: "100%" }}>
                  <label>Rolle<select className="eing" value={f.rolle ?? ""} onChange={(e) => setze("rolle", e.target.value)}><option value="">Alle</option>{KONTO_ROLLEN.map((r) => <option key={r} value={r}>{ROLLE_NAME[r]}</option>)}</select></label>
                  <label>Alter<select className="eing" value={f.alter ?? ""} onChange={(e) => setze("alter", e.target.value)}><option value="">Alle</option>{ALTERSGRUPPEN.map((r) => <option key={r} value={r}>{ALTER_NAME[r]}</option>)}</select></label>
                  <label>Status<select className="eing" value={f.status ?? ""} onChange={(e) => setze("status", e.target.value)}><option value="">Alle</option>{KONTO_STATUS.map((r) => <option key={r} value={r}>{KONTO_STATUS_NAME[r]}</option>)}</select></label>
                  <label>Schulform<select className="eing" value={f.schulform ?? ""} onChange={(e) => setze("schulform", e.target.value)}><option value="">Alle</option>{SCHULFORMEN.map((r) => <option key={r} value={r}>{r === "ohne" ? "ohne Schule" : r}</option>)}</select></label>
                  <label>Sortierung<select className="eing" value={f.sortierung ?? ""} onChange={(e) => setze("sortierung", e.target.value)}><option value="">Standard</option>{SORTIERUNGEN.map((r) => <option key={r} value={r}>{SORTIERUNG_NAME[r]}</option>)}</select></label>
                </div>
              ) : null}
            </form>
            {k.zustand === "ok" ? (
              <section className="flaeche" aria-label="Konten">
                <Tabelle titel="Konten" zeilen={k.daten.konten} zeilenId={(x) => x.id} leerSatz="Keine Konten gefunden. Versuche eine andere Suche."
                  spalten={[
                    { id: "n", titel: "Konto", zelle: (x) => <button type="button" className="kn" style={{ border: 0, background: "transparent", padding: 0, height: "auto", fontWeight: 600 }} onClick={() => setOffen({ id: x.id, nummer: x.nummer })}>{x.benutzername} <span className="nb">{x.nummer}</span></button> },
                    { id: "r", titel: "Rolle", zelle: (x) => ROLLE_NAME[x.rolle] },
                    { id: "a", titel: "Alter", zelle: (x) => ALTER_NAME[x.altersgruppe] },
                    { id: "s", titel: "Schule", zelle: (x) => (x.schule ? `${x.schule.name} (${x.schule.form})` : "–") },
                    { id: "p", titel: "Plan", zelle: (x) => x.plan },
                    { id: "t", titel: "Status", zelle: (x) => <Status art={STATUS_ART[x.status]}>{KONTO_STATUS_NAME[x.status]}</Status> },
                    { id: "z", titel: "Zuletzt aktiv", zelle: (x) => (x.zuletztAktiv ? datumKurz(x.zuletztAktiv) : "–") },
                  ]} />
                {k.daten.gesamt > k.daten.proSeite ? (
                  <div className="zeile">
                    <button type="button" className="kn" disabled={seite <= 1} onClick={() => anwenden({ ...filter, seite: String(seite - 1) })}>Zurück</button>
                    <span className="nb">Seite {k.daten.seite} von {Math.ceil(k.daten.gesamt / k.daten.proSeite)}</span>
                    <button type="button" className="kn" disabled={seite * k.daten.proSeite >= k.daten.gesamt} onClick={() => anwenden({ ...filter, seite: String(seite + 1) })}>Weiter</button>
                  </div>
                ) : null}
              </section>
            ) : null}
          </>
        ) : (
          <>
            <Quellenhinweis name="Prepped" quelle={datenschutz.antwort.zustand === "ok" ? { zustand: "ok", daten: null, stand: datenschutz.antwort.stand, beispiel: false, aus: "live" } : datenschutz.antwort} />
            {datenschutz.antwort.zustand === "ok" ? (
              <section className="flaeche" aria-labelledby="nu-ds">
                <div className="abschnitt-kopf"><h2 id="nu-ds">Datenschutz-Anfragen</h2><span className="nb">Frist: 30 Tage ab Eingang</span></div>
                <Tabelle titel="Datenschutz-Anfragen" zeilen={datenschutz.zeilen} zeilenId={(x) => x.id} leerSatz="Keine Datenschutz-Anfragen. Alles erledigt."
                  spalten={[
                    { id: "a", titel: "Art", zelle: (x) => DS_ART_NAME[x.art] ?? x.art },
                    { id: "k", titel: "Konto", zelle: (x) => x.kontoNummer ?? "–" },
                    { id: "e", titel: "Eingang", zelle: (x) => datumKurz(x.eingang) },
                    { id: "f", titel: "Frist", zelle: (x) => <Status art={x.stufe === "ueberfaellig" ? "kritisch" : x.stufe === "bald" ? "warnung" : x.stufe === "erledigt" ? "ok" : "neutral"}>{`${datumKurz(x.fristAm)}, ${dsFristText(x.stufe, x.tage)}`}</Status> },
                    { id: "s", titel: "Status", zelle: (x) => DS_STATUS_NAME[x.status] ?? x.status },
                    { id: "i", titel: "Identität", zelle: (x) => `${x.unter14 ? "über Eltern-Mail (unter 14)" : "über Konto-Mail"}${x.identitaetGeprueft ? ", geprüft" : ", offen"}` },
                  ]} />
                <p className="nb" style={{ margin: 0, padding: "10px 14px" }}>Export und Löschung von Konten laufen im Prepped-Admin; das HQ erinnert nur an die Frist.</p>
              </section>
            ) : null}
          </>
        )}
        {k.zustand === "ok" || datenschutz.antwort.zustand === "ok" ? <p className="nb" style={{ margin: 0 }}>Stand {datumZeit(k.zustand === "ok" ? k.stand : datenschutz.antwort.zustand === "ok" ? datenschutz.antwort.stand : null)}. Schulen, Klassen und Inhalte bleiben im Prepped-Admin.</p> : null}
      </div>

      <Seitenpanel offen={offen !== null} beiSchliessen={() => setOffen(null)} titel={offen ? `Konto ${offen.nummer}` : "Konto"}>
        {offen ? <KontoPanelInhalt key={offen.id} kontoId={offen.id} /> : null}
      </Seitenpanel>
    </>
  );
}

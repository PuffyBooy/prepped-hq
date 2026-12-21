"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Dialog } from "@/components/dialog";
import { useKopfplatz } from "@/components/kopfplatz";
import { Ladeknopf } from "@/components/ladeknopf";
import { useMeldung } from "@/components/meldungen";
import { Leerzustand } from "@/components/leerzustand";
import { Seitenkopf } from "@/components/seitenkopf";
import { Status } from "@/components/status";
import { datumZeit } from "@/lib/datum";
import {
  bereichName, SICHTBARKEITEN, SICHTBAR_NAME, WISSEN_BEREICHE, WISSEN_VORLAGEN, type Block, type Sichtbarkeit, type Teil,
} from "@/lib/wissen-regeln";
import type { SeitenDetail, SeitenEintrag, WissenDaten } from "@/lib/wissen-typen";
import { favoritAktion, kommentarAktion, loeschenAktion, seiteAnlegenAktion, sichtbarkeitAktion, speichernAktion, versionAktion, wiederherstellenAktion } from "./aktionen";

type Antwort = { ok: boolean; fehler?: string };
/** Erfolgstext, optional mit „Rückgängig“ (nur über bestehende Server-Actions) */
type Erfolg = string | { text: string; rueckgaengig?: () => Promise<Antwort> };
type Los = (f: () => Promise<Antwort>, ok?: Erfolg, key?: string) => Promise<boolean>;
const href = (pfad: string) => `/wissen?seite=${encodeURIComponent(pfad)}`;

export function WissenSeite({ daten, nichtGefunden }: { daten: WissenDaten; nichtGefunden: boolean }) {
  const router = useRouter();
  const kopfplatz = useKopfplatz();
  const [neu, setNeu] = useState(false);
  const meldung = useMeldung();
  const [laeuft, setLaeuft] = useState<string | null>(null);
  const [neuLaedt, setNeuLaedt] = useState(false);
  const [zu, setZu] = useState<Record<string, boolean>>({});
  const aktiv = daten.aktiv;

  // „Seite nicht gefunden“ einmal in der Meldungsleiste sagen
  const hinweisGezeigt = useRef(false);
  useEffect(() => {
    if (!nichtGefunden || hinweisGezeigt.current) return;
    hinweisGezeigt.current = true;
    meldung({ text: "Diese Seite gibt es nicht, oder du hast keinen Zugriff darauf.", art: "fehler" });
  }, [nichtGefunden, meldung]);

  const los: Los = async (f, ok, key) => {
    setLaeuft(key ?? "…");
    let r: Antwort;
    try {
      r = await f();
    } finally {
      setLaeuft(null);
    }
    if (!r.ok) {
      meldung({ text: r.fehler ?? "Das hat nicht geklappt.", art: "fehler" });
      return false;
    }
    if (ok) {
      const rueck = typeof ok === "string" ? undefined : ok.rueckgaengig;
      meldung({
        text: typeof ok === "string" ? ok : ok.text,
        rueckgaengig: rueck ? async () => { const z = await rueck(); if (z.ok) router.refresh(); return z; } : undefined,
      });
    }
    router.refresh();
    return true;
  };

  const favoriten = daten.seiten.filter((s) => s.favorit);
  return (
    <>
      {kopfplatz && daten.darfSchreiben ? createPortal(<button type="button" className="kn voll" onClick={() => setNeu(true)} aria-haspopup="dialog">+ Seite</button>, kopfplatz) : null}
      <Seitenkopf titel="Wissen" satz={daten.satz} />
      <div className="ss-inhalt">
        <div className="ws-aufbau">
          <nav className="flaeche ws-baum" aria-label="Wissen: Bereiche und Seiten">
            <form method="get" action="/wissen" role="search" style={{ padding: 10 }}>
              <label className="nur-screenreader" htmlFor="ws-suche">In Wissen suchen</label>
              <input id="ws-suche" name="q" className="eing" defaultValue={daten.suche} placeholder="Suche in Titel und Inhalt …" maxLength={80} />
            </form>
            {daten.suche ? (
              <>
                <p className="nb" style={{ margin: 0, padding: "0 14px 6px" }}>{daten.treffer.length} {daten.treffer.length === 1 ? "Treffer" : "Treffer"} für „{daten.suche}“ · <Link href="/wissen">zurücksetzen</Link></p>
                <ul>{daten.treffer.map((s) => <SeitenLink key={s.id} s={s} aktivId={aktiv?.id} mitBereich />)}</ul>
                {daten.treffer.length === 0 ? <p className="nb" style={{ padding: "0 14px 12px", margin: 0 }}>Nichts gefunden.</p> : null}
              </>
            ) : (
              <>
                {favoriten.length > 0 ? (
                  <>
                    <p className="ws-bereich" style={{ margin: 0, padding: "6px 14px 0", font: "600 11px Inter, sans-serif", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--mu)" }}>★ Favoriten</p>
                    <ul>{favoriten.map((s) => <SeitenLink key={s.id} s={s} aktivId={aktiv?.id} />)}</ul>
                  </>
                ) : null}
                {WISSEN_BEREICHE.map((b) => {
                  const seiten = daten.seiten.filter((s) => s.bereich === b.id);
                  if (seiten.length === 0) return null;
                  const eingeklappt = zu[b.id] ?? false;
                  return (
                    <div key={b.id}>
                      <button type="button" className="ws-bereich" aria-expanded={!eingeklappt} onClick={() => setZu({ ...zu, [b.id]: !eingeklappt })}>{eingeklappt ? "▸" : "▾"} {b.name} <span className="nb">{seiten.length}</span></button>
                      {eingeklappt ? null : <ul>{seiten.map((s) => <SeitenLink key={s.id} s={s} aktivId={aktiv?.id} />)}</ul>}
                    </div>
                  );
                })}
                {daten.seiten.length === 0 ? <p className="nb" style={{ padding: "0 14px 12px", margin: 0 }}>Noch keine Seite.</p> : null}
              </>
            )}
          </nav>

          <div className="ws-seitenflaeche">
            {aktiv ? <SeitenAnsicht key={aktiv.id} s={aktiv} los={los} laeuft={laeuft} beiGeloescht={() => { meldung({ text: "Seite gelöscht." }); router.push("/wissen"); }} /> : (
              <section className="flaeche"><Leerzustand satz={daten.seiten.length === 0 ? "Noch keine Seite. Lege die erste an." : "Wähle links eine Seite."} aktion={daten.darfSchreiben ? <button type="button" className="kn" onClick={() => setNeu(true)}>Seite anlegen</button> : undefined} /></section>
            )}
          </div>
        </div>
      </div>

      <Dialog offen={neu} beiSchliessen={() => setNeu(false)} titel="Neue Seite" fuss={<Ladeknopf type="submit" form="ws-neu" className="kn voll" laedt={neuLaedt} ladetext="Legt an …">Seite anlegen und bearbeiten</Ladeknopf>}>
        <NeuForm beiLaedt={setNeuLaedt} beiFertig={(pfad) => { setNeu(false); router.push(href(pfad)); }} />
      </Dialog>
    </>
  );
}

function SeitenLink({ s, aktivId, mitBereich }: { s: SeitenEintrag; aktivId?: string; mitBereich?: boolean }) {
  return (
    <li>
      <Link className="ws-seite" href={href(s.pfad)} aria-current={s.id === aktivId ? "page" : undefined}>
        <span>{s.favorit ? "★ " : ""}{s.titel}</span>
        {mitBereich ? <span className="nb">{bereichName(s.bereich)}</span> : null}
        {s.sicht !== "alle" ? <span className="nb">· {SICHTBAR_NAME[s.sicht]}</span> : null}
      </Link>
    </li>
  );
}

function Teile({ teile, s }: { teile: Teil[]; s: SeitenDetail }) {
  return (
    <>
      {teile.map((t, i) => {
        if (t.art === "text") return <span key={i}>{t.text}</span>;
        if (t.art === "fett") return <strong key={i}>{t.text}</strong>;
        const ziel = s.aufloesung[t.titel.toLowerCase()];
        return ziel ? <Link key={i} href={href(ziel.pfad)}>{ziel.titel}</Link> : <span key={i} className="fehlt" title="Diese Seite gibt es nicht">{t.titel} (fehlt)</span>;
      })}
    </>
  );
}

function Bloecke({ bloecke, s }: { bloecke: Block[]; s: SeitenDetail }) {
  return (
    <div className="ws-text">
      {bloecke.map((b, i) => {
        if (b.art === "h2") return <h2 key={i}><Teile teile={b.teile} s={s} /></h2>;
        if (b.art === "h3") return <h3 key={i}><Teile teile={b.teile} s={s} /></h3>;
        if (b.art === "hinweis") return <blockquote key={i}><Teile teile={b.teile} s={s} /></blockquote>;
        if (b.art === "absatz") return <p key={i}><Teile teile={b.teile} s={s} /></p>;
        if (b.art === "liste") return <ul key={i}>{b.punkte.map((p, j) => <li key={j}><Teile teile={p} s={s} /></li>)}</ul>;
        if (b.art === "checkliste") return <ul key={i} className="ws-checkliste">{b.punkte.map((p, j) => <li key={j}><input type="checkbox" checked={p.erledigt} readOnly disabled aria-label={p.erledigt ? "erledigt" : "offen"} /> <Teile teile={p.teile} s={s} /></li>)}</ul>;
        if (b.art !== "tabelle") return null;
        return (
          <div key={i} style={{ overflowX: "auto" }}>
            <table><thead><tr>{b.kopf.map((c, j) => <th key={j} scope="col">{c}</th>)}</tr></thead><tbody>{b.zeilen.map((z, j) => <tr key={j}>{z.map((c, k) => <td key={k}>{c}</td>)}</tr>)}</tbody></table>
          </div>
        );
      })}
    </div>
  );
}

function SeitenAnsicht({ s, los, laeuft, beiGeloescht }: { s: SeitenDetail; los: Los; laeuft: string | null; beiGeloescht: () => void }) {
  const meldung = useMeldung();
  const [bearbeiten, setBearbeiten] = useState(false);
  const [titel, setTitel] = useState(s.titel);
  const [bereich, setBereich] = useState(s.bereich);
  const [inhalt, setInhalt] = useState(s.inhaltMd);
  const [verlauf, setVerlauf] = useState(false);
  const [alt, setAlt] = useState<{ nr: number; titel: string; bloecke: Block[] } | null>(null);
  const [kommentar, setKommentar] = useState("");
  const [loeschen, setLoeschen] = useState(false);
  const fehler = (r: { ok: false; fehler: string }) => meldung({ text: r.fehler, art: "fehler" });

  async function altAnsehen(nr: number) {
    const r = await versionAktion({ id: s.id, nr });
    if (r.ok) setAlt({ nr, titel: r.titel, bloecke: r.bloecke }); else fehler(r);
  }

  return (
    <article className="flaeche" aria-labelledby="ws-titel">
      <div className="abschnitt-kopf">
        <h2 id="ws-titel">{s.titel}</h2>
        <span className="nb">{bereichName(s.bereich)} · zuletzt {datumZeit(s.geaendertAm)}{s.geaendertVon ? ` von ${s.geaendertVon}` : ""}</span>
      </div>
      <div className="zeile" style={{ gap: 8 }}>
        <button type="button" className="kn" aria-pressed={undefined} onClick={() => void los(() => favoritAktion({ id: s.id }))} aria-label="Favorit ein- oder ausschalten">★ Favorit</button>
        {s.darfBearbeiten && !bearbeiten ? <button type="button" className="kn" onClick={() => { setTitel(s.titel); setBereich(s.bereich); setInhalt(s.inhaltMd); setBearbeiten(true); setAlt(null); }}>Bearbeiten</button> : null}
        <button type="button" className="kn" aria-expanded={verlauf} onClick={() => setVerlauf(!verlauf)}>Verlauf ({s.versionen.length})</button>
        {s.darfSichtbarkeit ? (
          <label className="nb" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>Sichtbar für
            <select className="eing" style={{ width: "auto", height: 30 }} value={s.sicht} onChange={(e) => void los(() => sichtbarkeitAktion({ id: s.id, sicht: e.target.value }), { text: "Sichtbarkeit geändert.", rueckgaengig: () => sichtbarkeitAktion({ id: s.id, sicht: s.sicht }) })}>
              {SICHTBARKEITEN.map((x) => <option key={x} value={x}>{SICHTBAR_NAME[x as Sichtbarkeit]}</option>)}
            </select>
          </label>
        ) : <Status art={s.sicht === "alle" ? "neutral" : "aktiv"}>{SICHTBAR_NAME[s.sicht]}</Status>}
        {s.darfSichtbarkeit ? (loeschen
          ? <><Ladeknopf className="kn voll" laedt={laeuft === "loeschen"} disabled={laeuft !== null} ladetext="Löscht …" onClick={() => void los(() => loeschenAktion({ id: s.id }), undefined, "loeschen").then((ok) => { if (ok) beiGeloescht(); })}>Wirklich löschen</Ladeknopf><button type="button" className="kn" onClick={() => setLoeschen(false)}>Abbrechen</button></>
          : <button type="button" className="kn" onClick={() => setLoeschen(true)}>Löschen</button>) : null}
      </div>

      {verlauf ? (
        <section aria-labelledby="ws-verlauf" style={{ padding: "0 14px 10px" }}>
          <h3 id="ws-verlauf" style={{ margin: "8px 0" }}>Verlauf</h3>
          <ul className="ss-liste">
            {s.versionen.map((v, i) => (
              <li key={v.nr} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <span><strong>Fassung {v.nr}</strong>{i === 0 ? " (aktuell)" : ""} <span className="nb">{datumZeit(v.zeit)}{v.autor ? ` · ${v.autor}` : ""}{v.hinweis ? ` · ${v.hinweis}` : ""}</span></span>
                {i > 0 ? <button type="button" className="kn" onClick={() => void altAnsehen(v.nr)}>Ansehen</button> : null}
                {i > 0 && s.darfBearbeiten ? <Ladeknopf laedt={laeuft === `wieder-${v.nr}`} disabled={laeuft !== null} onClick={() => void los(() => wiederherstellenAktion({ id: s.id, nr: v.nr }), `Auf Fassung ${v.nr} zurückgesetzt.`, `wieder-${v.nr}`)}>Wiederherstellen</Ladeknopf> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {bearbeiten ? (
        <form style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }} onSubmit={(e) => { e.preventDefault(); void los(() => speichernAktion({ id: s.id, titel, bereich, inhalt }), "Gespeichert.", "speichern").then((ok) => { if (ok) setBearbeiten(false); }); }}>
          <div className="ss-feldraster">
            <label>Titel<input className="eing" value={titel} maxLength={120} required onChange={(e) => setTitel(e.target.value)} /></label>
            <label>Bereich<select className="eing" value={bereich} onChange={(e) => setBereich(e.target.value)}>{WISSEN_BEREICHE.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          </div>
          <label className="ss-feld">Inhalt (Markdown: ## Überschrift, - Liste, - [ ] Checkliste, &gt; Hinweis, | Tabelle |, [[Seitentitel]])
            <textarea className="eing ws-editor" value={inhalt} maxLength={100000} onChange={(e) => setInhalt(e.target.value)} />
          </label>
          <span className="ss-knoepfe"><Ladeknopf type="submit" className="kn voll" laedt={laeuft === "speichern"} disabled={laeuft !== null} ladetext="Speichert …">Speichern</Ladeknopf><button type="button" className="kn" onClick={() => setBearbeiten(false)}>Abbrechen</button></span>
        </form>
      ) : alt ? (
        <>
          <div className="meldung" style={{ margin: 12 }}>Du siehst Fassung {alt.nr} („{alt.titel}“). <button type="button" className="kn" onClick={() => setAlt(null)}>Zurück zur aktuellen Fassung</button>{s.darfBearbeiten ? <> <Ladeknopf laedt={laeuft === "wieder-alt"} disabled={laeuft !== null} onClick={() => void los(() => wiederherstellenAktion({ id: s.id, nr: alt.nr }), `Auf Fassung ${alt.nr} zurückgesetzt.`, "wieder-alt").then((ok) => { if (ok) setAlt(null); })}>Auf diese Fassung zurücksetzen</Ladeknopf></> : null}</div>
          <Bloecke bloecke={alt.bloecke} s={s} />
        </>
      ) : s.bloecke.length === 0 ? <Leerzustand satz="Diese Seite ist noch leer." aktion={s.darfBearbeiten ? <button type="button" className="kn" onClick={() => setBearbeiten(true)}>Bearbeiten</button> : undefined} /> : <Bloecke bloecke={s.bloecke} s={s} />}

      {s.rueckverweise.length > 0 ? <p className="nb" style={{ padding: "0 18px 12px", margin: 0 }}>Verlinkt von: {s.rueckverweise.map((r, i) => <span key={r.id}>{i > 0 ? ", " : ""}<Link href={href(r.pfad)}>{r.titel}</Link></span>)}</p> : null}

      <section aria-labelledby="ws-kom" style={{ borderTop: "1px solid var(--ln)", padding: "10px 14px 14px" }}>
        <h3 id="ws-kom" style={{ margin: "0 0 8px" }}>Kommentare ({s.kommentare.length})</h3>
        {s.kommentare.length === 0 ? <p className="nb" style={{ margin: 0 }}>Noch kein Kommentar.</p> : <ul className="ss-liste">{s.kommentare.map((k) => <li key={k.id}><strong>{k.autor ?? "Jemand"}</strong> <span className="nb">{datumZeit(k.zeit)}</span><br />{k.text}</li>)}</ul>}
        {s.darfKommentieren ? (
          <form style={{ display: "flex", gap: 8, marginTop: 8 }} onSubmit={(e) => { e.preventDefault(); void los(() => kommentarAktion({ id: s.id, text: kommentar }), undefined, "kommentar").then((ok) => { if (ok) setKommentar(""); }); }}>
            <label className="nur-screenreader" htmlFor="ws-kom-neu">Neuer Kommentar</label>
            <input id="ws-kom-neu" className="eing" value={kommentar} maxLength={2000} onChange={(e) => setKommentar(e.target.value)} placeholder="Neuer Kommentar …" />
            <Ladeknopf type="submit" laedt={laeuft === "kommentar"} disabled={laeuft !== null} ladetext="Sendet …">Kommentieren</Ladeknopf>
          </form>
        ) : null}
      </section>
    </article>
  );
}

function NeuForm({ beiFertig, beiLaedt }: { beiFertig: (pfad: string) => void; beiLaedt: (laedt: boolean) => void }) {
  const [fehler, setFehler] = useState<string | null>(null);
  const [vorlage, setVorlage] = useState("leer");
  const [titel, setTitel] = useState("");
  const [bereich, setBereich] = useState("firma");
  function waehlen(id: string) {
    const v = WISSEN_VORLAGEN.find((x) => x.id === id);
    setVorlage(id);
    if (v && id !== "leer") { setBereich(v.bereich); if (!titel.trim()) setTitel(v.titel); }
  }
  async function senden(e: React.FormEvent) {
    e.preventDefault();
    beiLaedt(true);
    const r = await seiteAnlegenAktion({ titel, bereich, vorlage }).finally(() => beiLaedt(false));
    if (r.ok) beiFertig(r.pfad); else setFehler(r.fehler);
  }
  return (
    <form id="ws-neu" onSubmit={(e) => void senden(e)} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
      <label className="ss-feld">Vorlage<select className="eing" value={vorlage} onChange={(e) => waehlen(e.target.value)}>{WISSEN_VORLAGEN.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
      <label className="ss-feld">Titel<input className="eing" value={titel} required maxLength={120} onChange={(e) => setTitel(e.target.value)} data-autofokus /></label>
      <label className="ss-feld">Bereich<select className="eing" value={bereich} onChange={(e) => setBereich(e.target.value)}>{WISSEN_BEREICHE.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
    </form>
  );
}

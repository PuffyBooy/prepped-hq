"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createPortal } from "react-dom";
import { Dialog, Seitenpanel } from "@/components/dialog";
import { useKopfplatz } from "@/components/kopfplatz";
import { Leerzustand } from "@/components/leerzustand";
import { Seitenkopf } from "@/components/seitenkopf";
import { Status } from "@/components/status";
import { Tabs } from "@/components/tabs";
import { datumKurz, datumZeit } from "@/lib/datum";
import { MAX_RELEASE_TEXT, neuBeiPreppedText, REL_BEREICH_NAME, REL_BEREICHE, releaseChatText, releaseFiltern, type RelBereich } from "@/lib/releases-regeln";
import type { ReleaseDaten, ReleaseZeile } from "@/lib/releases-typen";
import { KANAELE, KANAL_NAME, type Kanal } from "@/lib/social-regeln";
import { aendernAktion, imSocialPostenAktion, inReleasesPostenAktion, pruefenAktion } from "./aktionen";

const VORSCHAU_TAGE = 30;

/** In die Zwischenablage kopieren; klappt es nicht (kein Zugriff), bekommt die Person das gesagt */
async function kopieren(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function ReleasesSeite({ daten }: { daten: ReleaseDaten }) {
  const router = useRouter();
  const kopfplatz = useKopfplatz();
  const [tab, setTab] = useState("liste");
  const [offen, setOffen] = useState<string | null>(null);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [fehlerText, setFehlerText] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [bereich, setBereich] = useState<RelBereich | "">("");
  const [nurSichtbar, setNurSichtbar] = useState(false);
  const [suche, setSuche] = useState("");
  const [gewaehlt, setGewaehlt] = useState<Set<string> | null>(null);

  const gefiltert = releaseFiltern(daten.eintraege, { bereich: bereich || null, nurSichtbar, suche });
  const filterZahl = (bereich ? 1 : 0) + (nurSichtbar ? 1 : 0) + (suche.trim() ? 1 : 0);
  const eintrag = daten.eintraege.find((e) => e.id === offen) ?? null;

  const vorschauListe = daten.eintraege.filter((e) => e.oeffentlich && new Date(e.gemergtAm).getTime() >= new Date(`${daten.heute}T00:00:00Z`).getTime() - VORSCHAU_TAGE * 86_400_000);
  const gewaehltIds = gewaehlt ?? new Set(vorschauListe.slice(0, 5).map((e) => e.id));
  const vorschauText = neuBeiPreppedText(vorschauListe.filter((e) => gewaehltIds.has(e.id)));

  async function pruefen() {
    setLaeuft(true);
    setFehlerText(null);
    const r = await pruefenAktion();
    setLaeuft(false);
    if (r.ok) {
      setMeldung(r.neu > 0 ? `${r.neu} neue Änderung${r.neu === 1 ? "" : "en"} übernommen.` : "Es gibt nichts Neues.");
      router.refresh();
    } else {
      setFehlerText(r.fehler);
    }
  }

  return (
    <>
      {kopfplatz && daten.darfSchreiben ? createPortal(<button type="button" className="kn voll" disabled={laeuft} onClick={() => void pruefen()}>{laeuft ? "Prüft …" : "Jetzt bei GitHub prüfen"}</button>, kopfplatz) : null}
      <Seitenkopf titel="Releases" satz={daten.satz} />
      <Tabs tabs={[{ id: "liste", name: "Änderungen" }, { id: "vorschau", name: "Neu bei Prepped" }]} aktiv={tab} beiWechsel={setTab} label="Ansicht" />
      <div className="ss-inhalt" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {meldung ? <div role="status" className="meldung">{meldung}</div> : null}
        {fehlerText ? <div role="alert" className="meldung fehler-meldung">{fehlerText}</div> : null}
        {daten.wartend.length > 0 || daten.wartendFehler ? (
          <section className="flaeche" aria-label="Wartet auf Freigabe">
            <div className="abschnitt-kopf"><h2>Wartet auf deine Freigabe ({daten.wartend.length})</h2></div>
            {daten.wartendFehler ? <p className="nb" style={{ margin: 0, color: "var(--warnung-text)" }}>{daten.wartendFehler}</p> : null}
            {daten.wartend.map((p) => (
              <div key={`${p.repo}#${p.nummer}`} className="zeile">
                <span style={{ flex: "1 1 260px" }}>
                  <a href={p.url} target="_blank" rel="noreferrer noopener" style={{ fontWeight: 600 }}>{p.titel}</a>
                  <span className="nb" style={{ display: "block" }}>{p.repo.split("/")[1]} #{p.nummer} · von {p.autor} · seit {datumZeit(p.seit)}</span>
                </span>
              </div>
            ))}
          </section>
        ) : null}
        {!daten.githubVerbunden ? (
          <p className="nb" style={{ margin: 0 }}>GitHub ist noch nicht verbunden. Trage <code>GITHUB_TOKEN</code> (nur Lesen) am Server ein, dann erscheinen hier die gemergten Änderungen aus PuffyBooy/Prepped.</p>
        ) : (
          <p className="nb" style={{ margin: 0 }}>
            Quelle: GitHub PuffyBooy/Prepped, gemergte PRs und Tags · automatisch alle 5 Minuten · {daten.geprueftAm ? `zuletzt geprüft ${datumZeit(daten.geprueftAm)}` : "noch nicht geprüft"}
            {daten.pruefFehler ? <> · <strong style={{ color: "var(--warnung-text)" }}>{daten.pruefFehler}</strong></> : null}
          </p>
        )}

        {tab === "liste" ? (
          <>
            <details className="rb-filter">
              <summary>Filter{filterZahl > 0 ? ` (${filterZahl})` : ""}</summary>
              <div className="filter-felder">
                <label>Suche<input className="eing" type="search" value={suche} onChange={(e) => setSuche(e.target.value)} placeholder="Titel oder Text" /></label>
                <label>Bereich
                  <select className="eing" value={bereich} onChange={(e) => setBereich(e.target.value as RelBereich | "")}>
                    <option value="">Alle Bereiche</option>
                    {REL_BEREICHE.map((b) => <option key={b} value={b}>{REL_BEREICH_NAME[b]}</option>)}
                  </select>
                </label>
                <label className="rb-haken"><input type="checkbox" checked={nurSichtbar} onChange={(e) => setNurSichtbar(e.target.checked)} />Nur für Nutzer sichtbare</label>
                <button type="button" className="kn" onClick={() => { setBereich(""); setNurSichtbar(false); setSuche(""); }}>Zurücksetzen</button>
              </div>
            </details>
            <section className="flaeche" aria-label="Änderungen aus GitHub">
              {gefiltert.length === 0 ? (
                <Leerzustand satz={daten.eintraege.length === 0 ? (daten.githubVerbunden ? "Noch keine Änderung übernommen." : "Noch keine Änderungen, GitHub ist nicht verbunden.") : "Keine Änderung passt zu Suche und Filter."}
                  aktion={daten.eintraege.length > 0 ? <button type="button" className="kn" onClick={() => { setBereich(""); setNurSichtbar(false); setSuche(""); }}>Filter zurücksetzen</button> : undefined} />
              ) : (
                <ul className="rb-liste">
                  {gefiltert.map((e) => (
                    <li key={e.id} className="zeile rb-zeile">
                      <span className="nb rb-datum">{datumKurz(e.gemergtAm)}</span>
                      <button type="button" className="rb-titel" onClick={() => setOffen(e.id)}>{e.text}</button>
                      <span className="rb-marken">
                        <Status art={e.oeffentlich ? "ok" : "neutral"}>{REL_BEREICH_NAME[e.bereich]}</Status>
                        {e.nummer ? <span className="nb">#{e.nummer}</span> : <span className="nb">{e.art === "tag" ? "Tag" : "Beispiel"}</span>}
                        {e.textBearbeitet && !e.beispiel ? <span className="nb">Text bearbeitet</span> : null}
                        {e.gepostetChatAm ? <span className="nb">in #releases gepostet</span> : null}
                        {e.socialPost ? <span className="nb">Social-Entwurf SM-{e.socialPost.nummer}</span> : null}
                        {e.beispiel ? <span className="nb">Beispieldaten</span> : null}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        ) : (
          <section className="flaeche" aria-labelledby="rb-vorschau" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10, maxWidth: 880 }}>
            <h2 id="rb-vorschau" style={{ font: "700 14px 'Inter Tight', sans-serif", margin: 0 }}>Was öffentlich erscheint</h2>
            <p className="nb" style={{ margin: 0 }}>Eine Seite „prepped.at/neu“ bietet Prepped noch nicht an. Wähle die Einträge aus und kopiere den Text dorthin, wo du ihn brauchst.</p>
            {vorschauListe.length === 0 ? <Leerzustand satz="In den letzten 30 Tagen gibt es nichts für Nutzer:innen." /> : (
              <>
                <fieldset className="rb-auswahl">
                  <legend className="nb">{gewaehltIds.size} von {vorschauListe.length} ausgewählt</legend>
                  {vorschauListe.map((e) => (
                    <label key={e.id}>
                      <input type="checkbox" checked={gewaehltIds.has(e.id)} onChange={(ev) => { const n = new Set(gewaehltIds); if (ev.target.checked) n.add(e.id); else n.delete(e.id); setGewaehlt(n); }} />
                      <span>{e.text} <span className="nb">· {datumKurz(e.gemergtAm)} · {REL_BEREICH_NAME[e.bereich]}</span></span>
                    </label>
                  ))}
                  <span className="ss-knoepfe">
                    <button type="button" className="kn" onClick={() => setGewaehlt(new Set(vorschauListe.map((e) => e.id)))}>Alle auswählen</button>
                    <button type="button" className="kn" onClick={() => setGewaehlt(new Set())}>Keine</button>
                  </span>
                </fieldset>
                <h3 className="zt" style={{ margin: 0 }}>Vorschau</h3>
                <pre className="rb-vorschau" aria-label="Vorschau Neu bei Prepped">{gewaehltIds.size === 0 ? "Noch nichts ausgewählt." : vorschauText}</pre>
                <span className="ss-knoepfe">
                  <button type="button" className="kn" disabled={gewaehltIds.size === 0} onClick={() => void kopieren(vorschauText).then((ok) => setMeldung(ok ? "Text kopiert." : "Kopieren ging nicht. Markiere den Text und kopiere ihn von Hand."))}>Text kopieren</button>
                </span>
              </>
            )}
          </section>
        )}
      </div>

      <Seitenpanel offen={eintrag !== null} beiSchliessen={() => setOffen(null)} titel="Änderung">
        {eintrag ? <Panel key={`${eintrag.id}-${eintrag.text}-${eintrag.bereich}-${eintrag.oeffentlich}`} e={eintrag} daten={daten} beiMeldung={(m) => { setMeldung(m); router.refresh(); }} /> : null}
      </Seitenpanel>
    </>
  );
}

function Panel({ e, daten, beiMeldung }: { e: ReleaseZeile; daten: ReleaseDaten; beiMeldung: (m: string) => void }) {
  const [text, setText] = useState(e.text);
  const [bereich, setBereich] = useState<RelBereich>(e.bereich);
  const [oeffentlich, setOeffentlich] = useState(e.oeffentlich);
  const [fehler, setFehler] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"chat" | "social" | null>(null);
  const [kanaele, setKanaele] = useState<Kanal[]>(["instagram"]);
  const [laeuft, setLaeuft] = useState(false);
  const geaendert = text !== e.text || bereich !== e.bereich || oeffentlich !== e.oeffentlich;

  async function speichern(ev: React.FormEvent) {
    ev.preventDefault();
    setLaeuft(true);
    const r = await aendernAktion({ id: e.id, text, bereich, oeffentlich });
    setLaeuft(false);
    if (r.ok) { setFehler(null); beiMeldung("Gespeichert."); } else setFehler(r.fehler);
  }

  async function posten(art: "chat" | "social") {
    setLaeuft(true);
    const r = art === "chat" ? await inReleasesPostenAktion({ id: e.id, bestaetigt: true }) : await imSocialPostenAktion({ id: e.id, kanaele });
    setLaeuft(false);
    setDialog(null);
    if (r.ok) beiMeldung(art === "chat" ? "In #releases gepostet." : `Entwurf SM-${(r as { nummer: number }).nummer} im Social-Planer angelegt. Gepostet wird erst nach Freigabe.`);
    else setFehler(r.fehler);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
      {info ? <div role="status" className="meldung">{info}</div> : null}
      <div>
        <p className="zt" style={{ margin: 0 }}>Bei GitHub</p>
        <p style={{ margin: "2px 0" }}>{e.url ? <a href={e.url} target="_blank" rel="noreferrer">{e.nummer ? `#${e.nummer} ` : ""}{e.titel}</a> : e.titel}</p>
        <p className="nb" style={{ margin: 0 }}>{datumZeit(e.gemergtAm)}{e.beispiel ? " · Beispieldaten" : ""}</p>
        {e.githubText ? <p className="nb" style={{ margin: "6px 0 0" }}>{e.githubText}</p> : null}
      </div>
      <form onSubmit={(ev) => void speichern(ev)} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <label className="ss-feld">Changelog-Text (erscheint so in #releases und auf prepped.at/neu)
          <textarea className="eing" rows={5} style={{ height: "auto", padding: 8, resize: "vertical" }} maxLength={MAX_RELEASE_TEXT} value={text} onChange={(ev) => setText(ev.target.value)} readOnly={!daten.darfSchreiben} />
        </label>
        <div className="ss-feldraster">
          <label>Bereich
            <select className="eing" value={bereich} onChange={(ev) => setBereich(ev.target.value as RelBereich)} disabled={!daten.darfSchreiben}>
              {REL_BEREICHE.map((b) => <option key={b} value={b}>{REL_BEREICH_NAME[b]}</option>)}
            </select>
          </label>
          <label className="rb-haken" style={{ alignSelf: "end", color: "var(--tx)" }}><input type="checkbox" checked={oeffentlich} onChange={(ev) => setOeffentlich(ev.target.checked)} disabled={!daten.darfSchreiben} />Für Nutzer:innen sichtbar</label>
        </div>
        <span className="ss-knoepfe">
          {daten.darfSchreiben ? <button type="submit" className="kn voll" disabled={!geaendert || laeuft}>Speichern</button> : null}
          <button type="button" className="kn" onClick={() => void kopieren(text).then((ok) => setInfo(ok ? "Text kopiert." : "Kopieren ging nicht. Markiere den Text und kopiere ihn von Hand."))}>Text kopieren</button>
        </span>
      </form>
      {daten.darfSchreiben ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <p className="zt" style={{ margin: 0 }}>Weitergeben</p>
          <span className="ss-knoepfe">
            <button type="button" className="kn" disabled={!daten.darfChat || !!e.gepostetChatAm || geaendert} onClick={() => setDialog("chat")}>{e.gepostetChatAm ? "In #releases gepostet" : "In #releases posten"}</button>
            <button type="button" className="kn" disabled={!daten.darfSocial || !!e.socialPost || geaendert} onClick={() => setDialog("social")}>{e.socialPost ? `Social-Entwurf SM-${e.socialPost.nummer}` : "Im Social posten"}</button>
          </span>
          {geaendert ? <p className="nb" style={{ margin: 0 }}>Speichere zuerst den geänderten Text.</p> : null}
          {!daten.darfChat && !e.gepostetChatAm ? <p className="nb" style={{ margin: 0 }}>#releases gibt es nicht, oder du darfst im Chat nicht schreiben.</p> : null}
          {!daten.darfSocial && !e.socialPost ? <p className="nb" style={{ margin: 0 }}>Für einen Social-Entwurf brauchst du das Recht „Social Media“ (voll).</p> : null}
        </div>
      ) : null}

      <Dialog offen={dialog === "chat"} beiSchliessen={() => setDialog(null)} titel="In #releases posten?"
        fuss={<><button type="button" className="kn" onClick={() => setDialog(null)}>Abbrechen</button><button type="button" className="kn voll" disabled={laeuft} onClick={() => void posten("chat")}>Posten</button></>}>
        <p style={{ marginTop: 0 }}>Diese Nachricht geht in den Kanal #releases:</p>
        <pre className="rb-vorschau">{releaseChatText(e.text, e.nummer)}</pre>
      </Dialog>
      <Dialog offen={dialog === "social"} beiSchliessen={() => setDialog(null)} titel="Im Social-Planer vorbereiten?"
        fuss={<><button type="button" className="kn" onClick={() => setDialog(null)}>Abbrechen</button><button type="button" className="kn voll" disabled={laeuft || kanaele.length === 0} onClick={() => void posten("social")}>Entwurf anlegen</button></>}>
        <p style={{ marginTop: 0 }}>Es wird nur ein <strong>Entwurf</strong> im Social-Planer angelegt. Gepostet wird erst, wenn Alex ihn freigibt.</p>
        <pre className="rb-vorschau">{e.text}</pre>
        <fieldset className="ss-kanaele">
          <legend className="nb">Kanäle</legend>
          {KANAELE.map((k) => <label key={k}><input type="checkbox" checked={kanaele.includes(k)} onChange={(ev) => setKanaele(ev.target.checked ? [...kanaele, k] : kanaele.filter((x) => x !== k))} />{KANAL_NAME[k]}</label>)}
        </fieldset>
      </Dialog>
    </div>
  );
}

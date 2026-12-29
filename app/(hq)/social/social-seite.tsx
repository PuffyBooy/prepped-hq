/* eslint-disable @next/next/no-img-element -- Vorschau eigener Dateien und eingebettete SVG-Logos, next/image bringt hier nichts */
"use client";

import { ZweistufigKnopf } from "@/components/zweistufig";
import { useRouter, usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Dialog, Seitenpanel } from "@/components/dialog";
import { useKopfplatz } from "@/components/kopfplatz";
import { Ladeknopf } from "@/components/ladeknopf";
import { useMeldung } from "@/components/meldungen";
import { Fehlerzustand, Ladezustand, Leerzustand } from "@/components/leerzustand";
import { Seitenkopf } from "@/components/seitenkopf";
import { Status, type StatusArt } from "@/components/status";
import { Tabelle } from "@/components/tabelle";
import { Tabs } from "@/components/tabs";
import { datumZeit } from "@/lib/datum";
import { groesseText } from "@/lib/chat-regeln";
import { addTage } from "@/lib/social-woche";
import {
  FORMAT_NAME, FORMATE, KANAELE, KANAL_NAME, kalenderwoche, montagVon, POST_STATUS_NAME, wochenTage, type Kanal, type PostFormat, type PostStatus,
} from "@/lib/social-regeln";
import type { PostDetail, PostZeile, SocialDaten } from "@/lib/social-typen";
import {
  aenderungAktion, anBufferAktion, aufgabeAktion, dateiLoeschenAktion, detailAktion, freigebenAktion, grafikAuftragAktion, ideeAnlegenAktion, ideeStimmeAktion,
  ideeUmwandelnAktion, ideeVerwerfenAktion, kennzahlenAktion, kommentarAktion, postAendernAktion, postAnlegenAktion, postLoeschenAktion, postVerschiebenAktion, youtubeTrennenAktion, zurFreigabeAktion, zurueckziehenAktion,
} from "./aktionen";

const WOCHENTAG = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const STATUS_ART: Record<PostStatus, StatusArt> = { entwurf: "neutral", zur_freigabe: "warnung", freigegeben: "aktiv", geplant: "ok", veroeffentlicht: "ok" };
const zahl = (n: number) => n.toLocaleString("de-AT");
const kurzTag = (t: string) => { const [, m, d] = t.split("-").map(Number); return `${d}.${m}.`; };

type Antwort = { ok: boolean; fehler?: string };

const YOUTUBE_MELDUNG: Record<string, { text: string; art?: "fehler" }> = {
  verbunden: { text: "YouTube ist verbunden. Freigegebene YouTube-Posts gehen jetzt direkt dorthin." },
  abgelehnt: { text: "Die Verbindung mit YouTube wurde abgebrochen.", art: "fehler" },
  "kein-recht": { text: "Nur Alex (Owner) kann YouTube verbinden.", art: "fehler" },
  "nicht-eingerichtet": { text: "Google ist am Server noch nicht eingerichtet (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET).", art: "fehler" },
  "kein-kanal": { text: "Zu diesem Google-Konto gibt es keinen YouTube-Kanal. Melde dich mit dem Konto des Prepped-Kanals an.", art: "fehler" },
  "state-falsch": { text: "Die Anmeldung bei Google war nicht mehr gültig. Bitte noch einmal versuchen.", art: "fehler" },
  fehler: { text: "Die Verbindung mit YouTube hat nicht geklappt. Bitte noch einmal versuchen.", art: "fehler" },
};

export function SocialSeite({ daten, anfangPost, anfangFormat, youtubeHinweis }: { daten: SocialDaten; anfangPost: string | null; anfangFormat: string | null; youtubeHinweis?: string | null }) {
  const router = useRouter();
  const pfad = usePathname();
  const kopfplatz = useKopfplatz();
  const extern = daten.sicht === "extern";
  const [tab, setTab] = useState("planer");
  const [woche, setWoche] = useState(montagVon(daten.heute));
  const [offen, setOffen] = useState<string | null>(anfangPost);
  const [neu, setNeu] = useState(!!anfangFormat && daten.darfSchreiben);
  const meldung = useMeldung();
  const [laeuft, setLaeuft] = useState<string | null>(null);
  const [neuLaedt, setNeuLaedt] = useState(false);
  const [ansage, setAnsage] = useState("");
  const [idee, setIdee] = useState("");
  const [zeitraum, setZeitraum] = useState<"7" | "30">("30");
  const hinweisGezeigt = useRef(false);

  // Rückmeldung nach der Verbindung mit YouTube (?youtube=…) einmal in der Meldungsleiste zeigen
  useEffect(() => {
    if (hinweisGezeigt.current || !youtubeHinweis) return;
    hinweisGezeigt.current = true;
    const h = YOUTUBE_MELDUNG[youtubeHinweis];
    if (h) meldung(h);
  }, [youtubeHinweis, meldung]);

  /** Führt eine Aktion aus; `ok` ist der Erfolgstext (oder eine Funktion daraus), `key` markiert den laufenden Knopf */
  const los = async <T extends Antwort>(f: () => Promise<T>, ok?: string | ((r: T) => string), key?: string): Promise<boolean> => {
    setLaeuft(key ?? "…");
    let r: T;
    try {
      r = await f();
    } finally {
      setLaeuft(null);
    }
    if (r.ok) {
      const text = typeof ok === "function" ? ok(r) : ok;
      if (text) meldung({ text });
      router.refresh();
    } else meldung({ text: r.fehler ?? "Das hat nicht geklappt.", art: "fehler" });
    return r.ok;
  };

  const verschieben = async (id: string, von: Kanal, nach: Kanal, datum: string) => {
    const alt = daten.posts.find((p) => p.id === id)?.tag ?? null;
    const r = await postVerschiebenAktion({ id, von, nach, datum });
    if (!r.ok) return meldung({ text: r.fehler ?? "Das hat nicht geklappt.", art: "fehler" });
    // Rückgängig nur, wenn dabei keine Freigabe verloren ging (die käme beim Zurückschieben nicht wieder)
    meldung({
      text: r.zurueckAnEntwurf ? "Verschoben. Die Freigabe gilt nicht mehr, der Post ist wieder im Entwurf." : "Verschoben.",
      rueckgaengig: !r.zurueckAnEntwurf && alt
        ? async () => { const z = await postVerschiebenAktion({ id, von: nach, nach: von, datum: alt }); if (z.ok) router.refresh(); return z; }
        : undefined,
    });
    router.refresh();
  };

  const tabs = extern ? [{ id: "planer", name: "Wochenplan" }, { id: "pipeline", name: "Pipeline" }] : [{ id: "planer", name: "Wochenplan" }, { id: "pipeline", name: "Pipeline" }, { id: "ideen", name: "Ideen" }, { id: "auswertung", name: "Auswertung" }];
  const tage = wochenTage(woche);
  const sichtbar = daten.posts;

  return (
    <>
      {kopfplatz && daten.darfSchreiben ? createPortal(<button type="button" className="kn voll" onClick={() => setNeu(true)} aria-haspopup="dialog">+ Post</button>, kopfplatz) : null}
      <Seitenkopf titel="Social Media" satz={daten.satz} />
      {daten.darfSichtWechseln || extern ? (
        <div className="ss-inhalt" style={{ paddingBottom: 0, paddingTop: 8 }}>
          {daten.darfSichtWechseln ? (
            <label className="nb" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              Ansehen als
              <select className="eing" style={{ width: "auto", height: 30 }} value={daten.sicht} onChange={(e) => router.push(e.target.value === "owner" ? pfad : `${pfad}?als=${e.target.value}`)}>
                <option value="owner">Alex (Owner)</option><option value="social">Social Media</option><option value="extern">Extern (Sarah)</option>
              </select>
              <span>nur zum Prüfen: ändert die Anzeige, nicht die Rechte</span>
            </label>
          ) : null}
          {extern ? <p role="note" className="nb" style={{ margin: 0 }}><strong>Ansicht für externe Grafik:</strong> nur Posts mit deinem Auftrag. Du kannst Grafiken hochladen und kommentieren, freigeben kannst du nichts.</p> : null}
        </div>
      ) : null}
      <Tabs tabs={tabs} aktiv={tab} beiWechsel={setTab} label="Ansicht" />
      <div className="ss-inhalt" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {!daten.bufferVerbunden && !extern ? <p className="nb" style={{ margin: 0 }}>Buffer ist noch nicht verbunden. Freigegebene Posts bleiben „Freigegeben“, bis <code>BUFFER_TOKEN</code> gesetzt ist.</p> : null}
        {!extern ? <YoutubeLeiste daten={daten} /> : null}

        {tab === "planer" ? (
          <>
            <div className="ss-woche">
              <button type="button" className="kn" onClick={() => setWoche(addTage(woche, -7))} aria-label="Vorige Woche">‹</button>
              <button type="button" className="kn" onClick={() => setWoche(montagVon(daten.heute))}>Diese Woche</button>
              <button type="button" className="kn" onClick={() => setWoche(addTage(woche, 7))} aria-label="Nächste Woche">›</button>
              <strong>KW {kalenderwoche(woche)} · {kurzTag(tage[0] as string)}–{kurzTag(tage[6] as string)}</strong>
            </div>
            <div className="nur-screenreader" role="status" aria-live="polite">{ansage}</div>
            <section className="flaeche ss-planer" aria-label="Wochenplan je Kanal">
              <div className="ss-raster" role="table" aria-label="Wochenplan">
                <div role="row">
                  <div className="ss-kopfzelle" role="columnheader">Kanal</div>
                  {tage.map((t, i) => <div key={t} className="ss-kopfzelle" role="columnheader">{WOCHENTAG[i]} <span className={t === daten.heute ? "ss-heute" : undefined}>{Number(t.slice(8))}</span></div>)}
                </div>
                <Planer tage={tage} posts={sichtbar} darfVerschieben={daten.darfSchreiben && !extern} beiOeffnen={setOffen} beiVerschieben={verschieben} beiAnsage={setAnsage} />
              </div>
            </section>
            {sichtbar.filter((p) => !p.tag).length > 0 ? (
              <section className="flaeche" aria-labelledby="ss-ohne">
                <div className="abschnitt-kopf"><h2 id="ss-ohne">Ohne Termin</h2></div>
                <ul className="ss-liste" style={{ padding: 12 }}>{sichtbar.filter((p) => !p.tag).map((p) => <li key={p.id}><button type="button" className="kn" onClick={() => setOffen(p.id)}>{p.titel}</button></li>)}</ul>
              </section>
            ) : null}
            {sichtbar.length === 0 ? <Leerzustand satz={extern ? "Dir ist gerade kein Post zugewiesen." : "Noch kein Post geplant."} aktion={daten.darfSchreiben ? <button type="button" className="kn" onClick={() => setNeu(true)}>Post anlegen</button> : undefined} /> : null}
          </>
        ) : null}

        {tab === "pipeline" ? (
          <div className="ss-spalten">
            {([["entwurf", ["entwurf"]], ["zur_freigabe", ["zur_freigabe"]], ["freigegeben", ["freigegeben", "geplant"]], ["veroeffentlicht", ["veroeffentlicht"]]] as [PostStatus, PostStatus[]][]).map(([st, liste]) => {
              const posts = sichtbar.filter((p) => liste.includes(p.status));
              return (
                <section key={st} className="flaeche" aria-label={st === "freigegeben" ? "Freigegeben und geplant" : POST_STATUS_NAME[st]}>
                  <div className="abschnitt-kopf"><h2>{st === "freigegeben" ? "Freigegeben / geplant" : POST_STATUS_NAME[st]} <span className="nb">{posts.length}</span></h2></div>
                  {posts.length === 0 ? <p className="nb" style={{ padding: "10px 12px", margin: 0 }}>Nichts hier.</p> : posts.map((p) => (
                    <div key={p.id} className="ss-karte">
                      <button type="button" className="ss-titel" onClick={() => setOffen(p.id)}>{p.titel}</button>
                      <span className="nb">{FORMAT_NAME[p.format]} · {p.kanaele.map((k) => KANAL_NAME[k.kanal]).join(", ") || "kein Kanal"}{p.tag ? ` · ${kurzTag(p.tag)} ${p.uhr}` : ""}{p.zustName ? ` · ${p.zustName}` : ""}</span>
                      {p.status === "zur_freigabe" && daten.darfFreigeben ? (
                        <span className="ss-knoepfe">
                          <Ladeknopf laedt={laeuft === `freigeben-${p.id}`} disabled={laeuft !== null} onClick={() => void los(() => freigebenAktion({ id: p.id }), (r) => (r.ok && r.uebergeben ? "Freigegeben und übergeben." : `Freigegeben. ${r.ok ? (r.hinweis ?? "") : ""}`.trim()), `freigeben-${p.id}`)}>Freigeben</Ladeknopf>
                          <button type="button" className="kn" onClick={() => setOffen(p.id)}>Änderung anfordern</button>
                        </span>
                      ) : null}
                      {p.status === "zur_freigabe" && !daten.darfFreigeben && !extern ? <span className="nb" style={{ color: "var(--warnung-text)" }}>Wartet auf Freigabe durch Alex</span> : null}
                      {p.status === "entwurf" && daten.darfSchreiben ? <span className="ss-knoepfe">daten.freigabeDirekt ? <ZweistufigKnopf text="Freigeben und planen" frage="Jetzt freigeben?" laedt={laeuft === `freigabe-${p.id}`} ausfuehren={() => void los(() => zurFreigabeAktion({ id: p.id }), (r) => (r.ok ? freigabeText(r) : ""), `freigabe-${p.id}`)} /> : <Ladeknopf laedt={laeuft === `freigabe-${p.id}`} disabled={laeuft !== null} onClick={() => void los(() => zurFreigabeAktion({ id: p.id }), (r) => (r.ok ? freigabeText(r) : ""), `freigabe-${p.id}`)}>Zur Freigabe schicken</Ladeknopf></span> : null}
                      {p.aenderungText ? <span className="nb">Änderung gewünscht: {p.aenderungText}</span> : null}
                    </div>
                  ))}
                </section>
              );
            })}
          </div>
        ) : null}

        {tab === "ideen" && !extern ? (
          <section className="flaeche" aria-labelledby="ss-ideen" style={{ maxWidth: 880 }}>
            <div className="abschnitt-kopf"><h2 id="ss-ideen">Ideen ({daten.ideen.length})</h2><span className="nb">sortiert nach Stimmen</span></div>
            {daten.ideen.length === 0 ? <Leerzustand satz="Noch keine Idee. Was sollen wir posten?" /> : daten.ideen.map((i) => (
              <div key={i.id} className="zeile" style={{ minHeight: 60 }}>
                <button type="button" className="ss-stimme" aria-pressed={i.gestimmt} disabled={!daten.darfSchreiben} aria-label={`${i.gestimmt ? "Stimme zurücknehmen" : "Dafür stimmen"}: ${i.titel}`} onClick={() => void los(() => ideeStimmeAktion({ id: i.id }))}><span aria-hidden="true">▲</span>{i.stimmen}</button>
                <span style={{ flex: "1 1 260px", display: "flex", flexDirection: "column", gap: 2 }}><span style={{ fontWeight: 500 }}>{i.titel}</span><span className="nb">{[i.quelle, i.autor ? `von ${i.autor}` : ""].filter(Boolean).join(" · ")}</span></span>
                {daten.darfSchreiben ? (
                  <span className="ss-knoepfe">
                    <Ladeknopf laedt={laeuft === `umwandeln-${i.id}`} disabled={laeuft !== null} onClick={() => void los(async () => { const r = await ideeUmwandelnAktion({ id: i.id }); if (r.ok) setOffen(r.postId); return r; }, "Als Entwurf angelegt.", `umwandeln-${i.id}`)}>In Entwurf umwandeln</Ladeknopf>
                    <Ladeknopf laedt={laeuft === `verwerfen-${i.id}`} disabled={laeuft !== null} onClick={() => void los(() => ideeVerwerfenAktion({ id: i.id }), "Idee verworfen.", `verwerfen-${i.id}`)} aria-label={`Idee verwerfen: ${i.titel}`}>Verwerfen</Ladeknopf>
                  </span>
                ) : null}
              </div>
            ))}
            {daten.darfSchreiben ? (
              <form className="zeile" onSubmit={(e) => { e.preventDefault(); void los(() => ideeAnlegenAktion({ titel: idee }), "Idee hinzugefügt.", "idee").then((ok) => { if (ok) setIdee(""); }); }}>
                <label className="nur-screenreader" htmlFor="ss-idee-neu">Neue Idee</label>
                <input id="ss-idee-neu" className="eing" style={{ flex: "1 1 260px" }} value={idee} maxLength={300} onChange={(e) => setIdee(e.target.value)} placeholder="Neue Idee in einem Satz …" />
                <Ladeknopf type="submit" laedt={laeuft === "idee"} disabled={laeuft !== null} ladetext="Fügt hinzu …">+ Idee</Ladeknopf>
              </form>
            ) : null}
          </section>
        ) : null}

        {tab === "auswertung" && !extern ? <Auswertung posts={sichtbar} daten={daten} zeitraum={zeitraum} setZeitraum={setZeitraum} heute={daten.heute} beiOeffnen={setOffen} /> : null}
      </div>

      <Dialog offen={neu} beiSchliessen={() => setNeu(false)} titel="Neuer Post" fuss={<Ladeknopf type="submit" form="ss-neu" className="kn voll" laedt={neuLaedt} ladetext="Legt an …">Entwurf anlegen</Ladeknopf>}>
        <NeuForm format={anfangFormat} personen={daten.personen} beiLaedt={setNeuLaedt} beiFertig={(id) => { setNeu(false); setOffen(id); meldung({ text: "Entwurf angelegt." }); router.refresh(); }} />
      </Dialog>
      <Seitenpanel offen={offen !== null} beiSchliessen={() => setOffen(null)} titel="Post">
        {offen ? <PostPanel key={offen} postId={offen} zeile={daten.posts.find((p) => p.id === offen) ?? null} daten={daten} beiAenderung={() => router.refresh()} /> : null}
      </Seitenpanel>
    </>
  );
}

type Gegriffen = { id: string; von: Kanal; kanal: Kanal; tag: string };

/**
 * Wochenplan mit Verschieben. Drei Wege mit gleicher Wirkung: Ziehen mit der Maus auf eine andere Zelle (Tag und Kanal),
 * Tastatur (Leertaste „greift“ den Post, Pfeiltasten wählen Tag und Kanal, Leertaste setzt ab, Escape bricht ab) und das Panel
 * (Datum und Kanäle). Nur wer Social Media ändern darf; „Geplant“ und „Veröffentlicht“ sind fest. Der Server prüft alles nochmal.
 */
function Planer({ tage, posts, darfVerschieben, beiOeffnen, beiVerschieben, beiAnsage }: { beiAnsage: (t: string) => void; tage: string[]; posts: PostZeile[]; darfVerschieben: boolean; beiOeffnen: (id: string) => void; beiVerschieben: (id: string, von: Kanal, nach: Kanal, datum: string) => void }) {
  const [gegriffen, setGegriffen] = useState<Gegriffen | null>(null);
  const [zieht, setZieht] = useState<string | null>(null);
  const [ueber, setUeber] = useState<string | null>(null);
  const setAnsage = beiAnsage;
  const beweglich = (p: PostZeile) => darfVerschieben && !!p.tag && p.status !== "geplant" && p.status !== "veroeffentlicht";
  const zielText = (g: Gegriffen) => `${KANAL_NAME[g.kanal]}, ${WOCHENTAG[tage.indexOf(g.tag)] ?? ""} ${kurzTag(g.tag)}`;

  function taste(p: PostZeile, kanal: Kanal, e: React.KeyboardEvent) {
    if (!beweglich(p)) return;
    if (e.key === " " || e.key === "Spacebar") {
      e.preventDefault();
      if (!gegriffen) {
        setGegriffen({ id: p.id, von: kanal, kanal, tag: p.tag as string });
        setAnsage(`${p.titel} gegriffen. Mit den Pfeiltasten Tag und Kanal wählen, Leertaste zum Absetzen, Escape zum Abbrechen.`);
      } else if (gegriffen.id === p.id && gegriffen.von === kanal) {
        if (gegriffen.kanal !== kanal || gegriffen.tag !== p.tag) {
          beiVerschieben(p.id, gegriffen.von, gegriffen.kanal, gegriffen.tag);
          setAnsage(`${p.titel} nach ${zielText(gegriffen)} verschoben.`);
        }
        setGegriffen(null);
      }
    } else if (gegriffen && gegriffen.id === p.id && gegriffen.von === kanal && e.key.startsWith("Arrow")) {
      e.preventDefault();
      const tagIdx = tage.indexOf(gegriffen.tag);
      const kanalIdx = KANAELE.indexOf(gegriffen.kanal);
      const dx = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      const dy = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
      const ziel: Gegriffen = {
        ...gegriffen,
        tag: tage[Math.min(tage.length - 1, Math.max(0, tagIdx + dx))] as string,
        kanal: KANAELE[Math.min(KANAELE.length - 1, Math.max(0, kanalIdx + dy))] as Kanal,
      };
      setGegriffen(ziel);
      setAnsage(`Ziel: ${zielText(ziel)}`);
    } else if (gegriffen && gegriffen.id === p.id && e.key === "Escape") {
      e.preventDefault();
      setGegriffen(null);
      setAnsage("Abgebrochen.");
    }
  }

  function ablegen(e: React.DragEvent, kanal: Kanal, tag: string) {
    e.preventDefault();
    setUeber(null);
    setZieht(null);
    const [id, von] = e.dataTransfer.getData("text/plain").split("|");
    const p = posts.find((x) => x.id === id);
    if (!p || !beweglich(p) || !von || !(KANAELE as readonly string[]).includes(von)) return;
    if (von === kanal && p.tag === tag) return;
    beiVerschieben(p.id, von as Kanal, kanal, tag);
  }

  return (
    <>
      {KANAELE.map((k) => {
        const eigene = posts.filter((p) => p.kanaele.some((x) => x.kanal === k));
        return (
          <div key={k} role="row">
            <div role="rowheader"><strong>{KANAL_NAME[k]}</strong></div>
            {tage.map((t) => {
              const zelle = `${k}|${t}`;
              // Beim Greifen per Tastatur bleibt der Post an seinem Platz (der Fokus soll nicht springen); die Zielzelle wird hervorgehoben
              const hier = eigene.filter((p) => p.tag === t);
              return (
                <div
                  key={t}
                  className="ss-zelle"
                  role="cell"
                  data-ziel={ueber === zelle || (gegriffen?.kanal === k && gegriffen?.tag === t)}
                  onDragOver={darfVerschieben ? (e) => { e.preventDefault(); setUeber(zelle); } : undefined}
                  onDragLeave={darfVerschieben ? () => setUeber((u) => (u === zelle ? null : u)) : undefined}
                  onDrop={darfVerschieben ? (e) => ablegen(e, k, t) : undefined}
                >
                  {hier.map((p) => {
                    const ist = gegriffen?.id === p.id && gegriffen.von === k;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        className="ss-post"
                        draggable={beweglich(p)}
                        data-gegriffen={ist}
                        data-zieht={zieht === `${p.id}|${k}`}
                        aria-pressed={beweglich(p) ? ist : undefined}
                        aria-description={beweglich(p) ? (ist ? "gegriffen. Pfeiltasten wählen Tag und Kanal, Leertaste setzt ab, Escape bricht ab." : "Leertaste greift den Post zum Verschieben.") : undefined}
                        onClick={() => beiOeffnen(p.id)}
                        onKeyDown={(e) => taste(p, k, e)}
                        onDragStart={(e) => {
                          if (!beweglich(p)) return e.preventDefault();
                          e.dataTransfer.setData("text/plain", `${p.id}|${k}`);
                          e.dataTransfer.effectAllowed = "move";
                          setZieht(`${p.id}|${k}`);
                        }}
                        onDragEnd={() => { setZieht(null); setUeber(null); }}
                      >
                        <span className="nb"><Status art={STATUS_ART[p.status]}>{POST_STATUS_NAME[p.status]}</Status><span>{p.uhr}</span></span>
                        <span>{p.titel}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        );
      })}
    </>
  );
}

function Auswertung({ posts, daten, zeitraum, setZeitraum, heute, beiOeffnen }: { posts: PostZeile[]; daten: SocialDaten; zeitraum: "7" | "30"; setZeitraum: (z: "7" | "30") => void; heute: string; beiOeffnen: (id: string) => void }) {
  const grenze = addTage(heute, -Number(zeitraum));
  const veroeffentlicht = posts.filter((p) => p.status === "veroeffentlicht" && p.tag && p.tag >= grenze).sort((a, b) => (b.tag ?? "").localeCompare(a.tag ?? ""));
  const zeilen = veroeffentlicht.flatMap((p) => p.kanalKennzahlen.map((k) => ({ p, kanal: k.kanal, k: k.kennzahlen })));
  const nachKanal = KANAELE.map((kanal) => {
    const z = zeilen.filter((x) => x.kanal === kanal);
    return { kanal, reich: z.reduce((s, x) => s + x.k.reichweite, 0), reg: z.reduce((s, x) => s + x.k.registrierungen, 0) };
  });
  const maxReich = Math.max(1, ...nachKanal.map((k) => k.reich));
  const maxReg = Math.max(1, ...nachKanal.map((k) => k.reg));
  return (
    <>
      <div className="zh-leiste">
        <span className="zh-zeitraum" role="group" aria-label="Zeitraum">
          {(["7", "30"] as const).map((z) => <button key={z} type="button" aria-pressed={zeitraum === z} onClick={() => setZeitraum(z)}>{z} Tage</button>)}
        </span>
        <span className="nb">{veroeffentlicht.length} veröffentlichte Posts</span>
      </div>
      <ZahlenAusBuffer daten={daten} grenze={grenze} beiOeffnen={beiOeffnen} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-start" }}>
        <section className="flaeche" aria-labelledby="ss-letzte" style={{ flex: "3 1 560px", minWidth: 0 }}>
          <div className="abschnitt-kopf"><h2 id="ss-letzte">Letzte veröffentlichte Posts</h2></div>
          <Tabelle titel="Veröffentlichte Posts" zeilen={zeilen} zeilenId={(x) => `${x.p.id}-${x.kanal}`} leerSatz="In diesem Zeitraum wurde noch nichts veröffentlicht."
            spalten={[
              { id: "p", titel: "Post", zelle: (x) => <button type="button" className="kn" style={{ border: 0, background: "transparent", padding: 0, height: "auto", fontWeight: 600, textAlign: "left" }} onClick={() => beiOeffnen(x.p.id)}>{x.p.titel}</button> },
              { id: "k", titel: "Kanal", zelle: (x) => KANAL_NAME[x.kanal] },
              { id: "d", titel: "Datum", zelle: (x) => kurzTag(x.p.tag ?? "") },
              { id: "r", titel: "Reichweite", zelle: (x) => <span className="ss-zahl">{zahl(x.k.reichweite)}</span> },
              { id: "s", titel: "Saves", zelle: (x) => <span className="ss-zahl">{zahl(x.k.saves)}</span> },
              { id: "sh", titel: "Shares", zelle: (x) => <span className="ss-zahl">{zahl(x.k.shares)}</span> },
              { id: "kl", titel: "Klicks", zelle: (x) => <span className="ss-zahl">{zahl(x.k.klicks)}</span> },
              { id: "rg", titel: "Registr.", zelle: (x) => <strong className="ss-zahl">{zahl(x.k.registrierungen)}</strong> },
            ]} />
          <p className="nb" style={{ margin: 0, padding: "8px 14px" }}>Klicks und Registrierungen kommen über UTM-Links (utm_source = Kanal). Es gibt nur Summen, keine Daten über einzelne Nutzer:innen.</p>
        </section>
        <section className="flaeche" aria-labelledby="ss-kanal" style={{ flex: "1 1 260px", minWidth: 0, padding: 12, display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 id="ss-kanal" style={{ font: "700 14px 'Inter Tight', sans-serif", margin: 0 }}>Pro Kanal</h2>
          {nachKanal.map((k) => (
            <div key={k.kanal} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ display: "flex", fontSize: 12 }}><strong style={{ flex: 1 }}>{KANAL_NAME[k.kanal]}</strong><span className="nb">{zahl(k.reich)} · {zahl(k.reg)} Reg.</span></span>
              <span className="ss-balken" aria-hidden="true"><span style={{ width: `${(k.reich / maxReich) * 100}%` }} /></span>
              <span className="ss-balken reg" aria-hidden="true"><span style={{ width: `${(k.reg / maxReg) * 100}%` }} /></span>
            </div>
          ))}
          <p className="nb" style={{ margin: 0 }}>Dunkler Balken: Reichweite · Limette: Registrierungen</p>
        </section>
      </div>
    </>
  );
}

/** Aufrufe, Likes und Kommentare je veröffentlichtem Post, wie Buffer sie meldet (auch Posts, die direkt in Buffer geplant wurden) */
/** Text nach „Zur Freigabe schicken“: bei erlaubter Selbst-Freigabe ist der Post schon freigegeben und übergeben */
function freigabeText(r: { freigegeben: boolean; uebergeben: boolean; hinweis: string | null }): string {
  if (!r.freigegeben) return "An Alex zur Freigabe geschickt.";
  return r.uebergeben ? "Freigegeben und übergeben. Der Post erscheint zum geplanten Termin." : `Freigegeben. ${r.hinweis ?? ""}`.trim();
}

/** YouTube direkt (ohne Buffer): Zustand, und für den Owner Verbinden und Trennen */
function YoutubeLeiste({ daten }: { daten: SocialDaten }) {
  const yt = daten.youtube;
  const router = useRouter();
  const meldung = useMeldung();
  const [lauf, setLauf] = useState(false);
  if (!yt.verbunden && !daten.darfYoutubeVerbinden) return null;
  async function trennen() {
    setLauf(true);
    const r = await youtubeTrennenAktion();
    setLauf(false);
    if (r.ok) { meldung({ text: "YouTube ist getrennt. YouTube-Posts gehen wieder über Buffer." }); router.refresh(); } else meldung({ text: r.fehler ?? "Das hat nicht geklappt.", art: "fehler" });
  }
  return (
    <p className="nb" style={{ margin: 0, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      {yt.verbunden ? <>YouTube direkt verbunden{yt.kanalName ? `: ${yt.kanalName}` : ""}. Freigegebene YouTube-Posts brauchen genau ein Video und gehen ohne Buffer dorthin.{yt.fehler ? ` ${yt.fehler}` : ""}</> : yt.eingerichtet ? <>YouTube ist nicht direkt verbunden. YouTube-Posts gehen über Buffer.</> : <>YouTube direkt braucht GOOGLE_CLIENT_ID und GOOGLE_CLIENT_SECRET am Server.</>}
      {daten.darfYoutubeVerbinden && yt.eingerichtet ? (
        <>
          <button type="button" className="kn" onClick={() => { window.location.href = new URL("/api/youtube/start", window.location.origin).href; }}>{yt.verbunden ? "Neu verbinden" : "YouTube verbinden"}</button>
          {yt.verbunden ? <Ladeknopf laedt={lauf} disabled={lauf} onClick={() => void trennen()}>Trennen</Ladeknopf> : null}
        </>
      ) : null}
    </p>
  );
}

function ZahlenAusBuffer({ daten, grenze, beiOeffnen }: { daten: SocialDaten; grenze: string; beiOeffnen: (id: string) => void }) {
  const [reihenfolge, setReihenfolge] = useState<"datum" | "aufrufe">("datum");
  const zeilen = daten.bufferPosts.filter((b) => b.tag >= grenze).sort((a, b) => (reihenfolge === "aufrufe" ? (b.zahlen?.aufrufe ?? 0) - (a.zahlen?.aufrufe ?? 0) : b.tag.localeCompare(a.tag)));
  const maxAufrufe = Math.max(1, ...zeilen.map((b) => b.zahlen?.aufrufe ?? 0));
  const stand = daten.zahlenStand ? new Date(daten.zahlenStand).toLocaleString("de-AT", { timeZone: "Europe/Vienna", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : null;
  const leer = !daten.bufferVerbunden && !daten.youtube.verbunden
    ? "Buffer und YouTube sind noch nicht verbunden. Sobald BUFFER_TOKEN und BUFFER_ORGANISATION am Server stehen oder YouTube verbunden ist, erscheinen hier die Zahlen."
    : daten.zahlenStand ? "In diesem Zeitraum wurde nichts veröffentlicht." : "Die Zahlen werden gleich geholt. Das dauert höchstens eine Stunde.";
  return (
    <section className="flaeche" aria-labelledby="ss-buffer" style={{ minWidth: 0 }}>
      <div className="abschnitt-kopf">
        <h2 id="ss-buffer">Zahlen je Post</h2>
        <span className="zh-zeitraum" role="group" aria-label="Reihenfolge">
          <button type="button" aria-pressed={reihenfolge === "datum"} onClick={() => setReihenfolge("datum")}>Nach Datum</button>
          <button type="button" aria-pressed={reihenfolge === "aufrufe"} onClick={() => setReihenfolge("aufrufe")}>Nach Aufrufen</button>
        </span>
      </div>
      {daten.bufferZahlen?.fehler ? (
        <p role="alert" style={{ margin: 0, padding: "8px 14px", color: "var(--warnung, #b45309)" }}>
          Instagram, TikTok und LinkedIn: Die Zahlen aus Buffer kommen nicht an. {daten.bufferZahlen.fehler}
        </p>
      ) : null}
      <Tabelle titel="Zahlen je Post" zeilen={zeilen} zeilenId={(b) => b.bufferId} leerSatz={leer}
        spalten={[
          { id: "p", titel: "Post", zelle: (b) => (b.hqPostId ? <button type="button" className="kn" style={{ border: 0, background: "transparent", padding: 0, height: "auto", fontWeight: 600, textAlign: "left" }} onClick={() => beiOeffnen(b.hqPostId as string)}>{b.titel}</button> : <span style={{ fontWeight: 600 }}>{b.titel}</span>) },
          { id: "k", titel: "Kanal", zelle: (b) => KANAL_NAME[b.kanal] },
          { id: "d", titel: "Datum", zelle: (b) => kurzTag(b.tag) },
          { id: "a", titel: "Aufrufe", zelle: (b) => (b.zahlen ? <span className="ss-zahl"><strong>{zahl(b.zahlen.aufrufe)}</strong><span className="ss-balken" aria-hidden="true" style={{ display: "block", marginTop: 3 }}><span style={{ width: `${(b.zahlen.aufrufe / maxAufrufe) * 100}%` }} /></span></span> : <span className="nb">noch offen</span>) },
          { id: "l", titel: "Likes", zelle: (b) => <span className="ss-zahl">{b.zahlen ? zahl(b.zahlen.likes) : "–"}</span> },
          { id: "c", titel: "Kommentare", zelle: (b) => <span className="ss-zahl">{b.zahlen ? zahl(b.zahlen.kommentare) : "–"}</span> },
          { id: "r", titel: "Reichweite", zelle: (b) => <span className="ss-zahl">{b.zahlen ? zahl(b.zahlen.reichweite) : "–"}</span> },
        ]} />
      <p className="nb" style={{ margin: 0, padding: "8px 14px" }}>Aufrufe: bei LinkedIn die Einblendungen, bei YouTube die Wiedergaben (nur öffentliche Videos, auch solche, die nicht über das HQ kamen). Buffer aktualisiert die Zahlen etwa einmal am Tag, YouTube stündlich{stand ? `, zuletzt abgeholt am ${stand}` : ""}. Es gibt nur Summen je Post.</p>
    </section>
  );
}

function KanalWahl({ wert, setzen, gesperrt }: { wert: Kanal[]; setzen: (k: Kanal[]) => void; gesperrt?: boolean }) {
  return (
    <fieldset className="ss-kanaele" disabled={gesperrt}>
      <legend className="nb">Kanäle</legend>
      {KANAELE.map((k) => (
        <label key={k}><input type="checkbox" checked={wert.includes(k)} onChange={(e) => setzen(e.target.checked ? [...wert, k] : wert.filter((x) => x !== k))} />{KANAL_NAME[k]}</label>
      ))}
    </fieldset>
  );
}

function NeuForm({ format, personen, beiFertig, beiLaedt }: { format: string | null; personen: { id: string; name: string }[]; beiFertig: (id: string) => void; beiLaedt: (laedt: boolean) => void }) {
  const [fehler, setFehler] = useState<string | null>(null);
  const [kanaele, setKanaele] = useState<Kanal[]>([]);
  async function senden(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    beiLaedt(true);
    const r = await postAnlegenAktion({ titel: String(f.get("titel") ?? ""), format: String(f.get("format") ?? "reel"), datum: String(f.get("datum") ?? "") || null, uhr: String(f.get("uhr") ?? "") || null, kanaele, zustId: String(f.get("zust") ?? "") || null }).finally(() => beiLaedt(false));
    if (r.ok) beiFertig(r.id); else setFehler(r.fehler);
  }
  return (
    <form id="ss-neu" onSubmit={(e) => void senden(e)} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
      <label className="ss-feld">Titel<input name="titel" className="eing" required maxLength={160} data-autofokus /></label>
      <div className="ss-feldraster">
        <label>Format<select name="format" className="eing" defaultValue={FORMATE.find((x) => x === format) ?? "reel"}>{FORMATE.map((f) => <option key={f} value={f}>{FORMAT_NAME[f]}</option>)}</select></label>
        <label>Datum<input name="datum" type="date" className="eing" /></label>
        <label>Uhrzeit<input name="uhr" type="time" className="eing" defaultValue="18:00" /></label>
      </div>
      <KanalWahl wert={kanaele} setzen={setKanaele} />
      <label className="ss-feld">Zuständig<select name="zust" className="eing" defaultValue=""><option value="">Ich</option>{personen.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    </form>
  );
}

function PostPanel({ postId, zeile, daten, beiAenderung }: { postId: string; zeile: PostZeile | null; daten: SocialDaten; beiAenderung: () => void }) {
  const [d, setD] = useState<PostDetail | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [meldung, setMeldung] = useState<string | null>(null);
  const laden = useCallback(async () => { const r = await detailAktion({ id: postId }); if (r.ok) setD(r.detail); else setFehler(r.fehler); }, [postId]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- Daten laden beim Öffnen des Panels (wie in Schulen)
  useEffect(() => { void laden(); }, [laden]);
  if (!zeile) return <Fehlerzustand text="Diesen Post gibt es nicht mehr." />;
  if (fehler) return <Fehlerzustand text={fehler} />;
  if (!d) return <Ladezustand />;
  return <PanelInhalt key={`${zeile.status}-${d.kommentare.length}-${d.dateien.length}`} z={zeile} d={d} daten={daten} neuLaden={async () => { await laden(); beiAenderung(); }} meldung={meldung} setMeldung={setMeldung} />;
}

function PanelInhalt({ z, d, daten, neuLaden, meldung, setMeldung }: { z: PostZeile; d: PostDetail; daten: SocialDaten; neuLaden: () => Promise<void>; meldung: string | null; setMeldung: (m: string | null) => void }) {
  const extern = daten.sicht === "extern";
  const kannBearbeiten = daten.darfSchreiben && z.status !== "veroeffentlicht" && z.status !== "geplant";
  const [titel, setTitel] = useState(z.titel);
  const [format, setFormat] = useState<PostFormat>(z.format);
  const [datum, setDatum] = useState(z.tag ?? "");
  const [uhr, setUhr] = useState(z.uhr ?? "18:00");
  const [kanaele, setKanaele] = useState<Kanal[]>(z.kanaele.map((k) => k.kanal));
  const [text, setText] = useState(d.text);
  const [hashtags, setHashtags] = useState(d.hashtags);
  const [zust, setZust] = useState(z.zustId ?? "");
  const [kommentar, setKommentar] = useState("");
  const [aenderung, setAenderung] = useState<string | null>(null);
  const [laed, setLaed] = useState(false);
  const [sicher, setSicher] = useState(false);
  const [lauf, setLauf] = useState<string | null>(null);
  const limit = Math.min(...kanaele.map((k) => ({ instagram: 2200, tiktok: 4000, linkedin: 3000, youtube: 5000 })[k]), 5000);

  async function los(f: () => Promise<Antwort>, ok?: string, key?: string): Promise<boolean> {
    setLauf(key ?? "…");
    let r: Antwort;
    try {
      r = await f();
    } finally {
      setLauf(null);
    }
    setMeldung(r.ok ? (ok ?? null) : (r.fehler ?? "Das hat nicht geklappt."));
    if (r.ok) await neuLaden();
    return r.ok;
  }

  async function hochladen(e: React.ChangeEvent<HTMLInputElement>) {
    const datei = e.target.files?.[0];
    e.target.value = "";
    if (!datei) return;
    setLaed(true);
    const f = new FormData();
    f.set("art", "social"); f.set("postId", z.id); f.set("datei", datei);
    try {
      const res = await fetch("/api/medien", { method: "POST", body: f });
      const r = (await res.json()) as Antwort;
      setMeldung(r.ok ? "Hochgeladen." : (r.fehler ?? "Das Hochladen hat nicht geklappt."));
      if (r.ok) await neuLaden();
    } catch {
      setMeldung("Das Hochladen hat nicht geklappt.");
    } finally {
      setLaed(false);
    }
  }

  const speichern = () => los(async () => {
    const r = await postAendernAktion({ id: z.id, titel, format, datum: datum || null, uhr: datum ? uhr : null, kanaele, text, hashtags, zustId: zust || null });
    if (r.ok && r.zurueckAnEntwurf) setMeldung("Gespeichert. Die Freigabe gilt nicht mehr, der Post ist wieder im Entwurf.");
    return r;
  }, "Gespeichert.", "speichern");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {meldung ? <div role="status" className="meldung">{meldung}</div> : null}
      <p style={{ margin: 0, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <Status art={STATUS_ART[z.status]}>{POST_STATUS_NAME[z.status]}</Status><span className="nb">SM-{z.nummer}</span>
        {z.status === "zur_freigabe" && !daten.darfFreigeben ? <span className="nb">Wartet auf Freigabe durch Alex.</span> : null}
        {d.freigabeVon ? <span className="nb">Freigegeben von {d.freigabeVon}{d.freigabeAm ? `, ${datumZeit(d.freigabeAm)}` : ""}</span> : null}
      </p>
      {z.aenderungText ? <div role="note" className="meldung">Änderung gewünscht: {z.aenderungText}</div> : null}

      {extern || !kannBearbeiten ? (
        <dl className="nu-feldliste">
          <dt>Titel</dt><dd>{z.titel}</dd>
          <dt>Format</dt><dd>{FORMAT_NAME[z.format]}</dd>
          <dt>Termin</dt><dd>{z.tag ? `${kurzTag(z.tag)} ${z.uhr}` : "ohne Termin"}</dd>
          <dt>Kanäle</dt><dd>{z.kanaele.map((k) => KANAL_NAME[k.kanal]).join(", ") || "–"}</dd>
          <dt>Caption</dt><dd style={{ whiteSpace: "pre-wrap" }}>{d.text || "–"}</dd>
          <dt>Hashtags</dt><dd>{d.hashtags || "–"}</dd>
        </dl>
      ) : (
        <form style={{ display: "flex", flexDirection: "column", gap: 10 }} onSubmit={(e) => { e.preventDefault(); void speichern(); }}>
          {z.status === "zur_freigabe" || z.status === "freigegeben" ? <p className="nb" style={{ margin: 0 }}>Wenn du etwas änderst, gilt die Freigabe nicht mehr. Der Post geht zurück in den Entwurf.</p> : null}
          <label className="ss-feld">Titel<input className="eing" value={titel} maxLength={160} required onChange={(e) => setTitel(e.target.value)} /></label>
          <div className="ss-feldraster">
            <label>Format<select className="eing" value={format} onChange={(e) => setFormat(e.target.value as PostFormat)}>{FORMATE.map((f) => <option key={f} value={f}>{FORMAT_NAME[f]}</option>)}</select></label>
            <label>Datum<input type="date" className="eing" value={datum} onChange={(e) => setDatum(e.target.value)} /></label>
            <label>Uhrzeit<input type="time" className="eing" value={uhr} onChange={(e) => setUhr(e.target.value)} /></label>
          </div>
          <KanalWahl wert={kanaele} setzen={setKanaele} />
          <label className="ss-feld">Text / Caption <span>{text.length} / {limit}</span><textarea className="eing" rows={5} style={{ height: "auto", padding: 8 }} value={text} maxLength={5000} onChange={(e) => setText(e.target.value)} /></label>
          <label className="ss-feld">Hashtags<input className="eing" value={hashtags} maxLength={300} onChange={(e) => setHashtags(e.target.value)} placeholder="#prepped #lernen" /></label>
          <label className="ss-feld">Zuständig<select className="eing" value={zust} onChange={(e) => setZust(e.target.value)}><option value="">Niemand</option>{daten.personen.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <span className="ss-knoepfe"><Ladeknopf type="submit" laedt={lauf === "speichern"} disabled={lauf !== null} ladetext="Speichert …">Speichern</Ladeknopf></span>
        </form>
      )}

      {!extern && daten.darfSchreiben && z.status !== "veroeffentlicht" ? (
        <label className="ss-feld">Grafik an (extern)
          <select className="eing" value={z.grafikVon ?? ""} onChange={(e) => void los(() => grafikAuftragAktion({ id: z.id, kontoId: e.target.value || null }), "Grafik-Auftrag gespeichert.")}>
            <option value="">Niemand</option>{daten.grafikPersonen.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      ) : z.grafikName && !extern ? <p className="nb" style={{ margin: 0 }}>Grafik an {z.grafikName}</p> : null}

      <section aria-labelledby="ss-p-medien">
        <h3 id="ss-p-medien">Grafiken und Videos ({d.dateien.length})</h3>
        {d.dateien.length === 0 ? <p className="nb">Noch nichts hochgeladen.</p> : (
          <ul className="ss-liste">
            {d.dateien.map((f) => (
              <li key={f.id} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                {f.bild ? <img className="ss-vorschau" style={{ maxHeight: 64 }} src={`/api/medien/social/${f.id}`} alt={f.name} /> : null}
                <span><a href={`/api/medien/social/${f.id}?laden=1`}>{f.name}</a><br /><span className="nb">{groesseText(f.groesse)}{f.von ? ` · ${f.von}` : ""}</span></span>
                {daten.darfSchreiben ? <ZweistufigKnopf text="Entfernen" frage="Wirklich entfernen?" ariaLabel={`${f.name} entfernen`} ausfuehren={() => void los(() => dateiLoeschenAktion({ id: f.id }))} /> : null}
              </li>
            ))}
          </ul>
        )}
        {z.status !== "veroeffentlicht" ? (
          <label className="kn" style={{ marginTop: 8, cursor: "pointer" }}>
            {laed ? "Lädt hoch …" : "Grafik hochladen"}
            <input type="file" accept="image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm" onChange={(e) => void hochladen(e)} style={{ position: "absolute", width: 1, height: 1, opacity: 0 }} disabled={laed} data-testid="social-datei" />
          </label>
        ) : null}
        {!extern ? <p className="nb" style={{ marginTop: 6 }}>Bilder und Videos gehen mit an den Kanal. Für YouTube direkt braucht der Post genau ein Video.</p> : null}
      </section>

      {!extern ? (
        <section aria-labelledby="ss-p-kanaele">
          <h3 id="ss-p-kanaele">Kanäle und Links</h3>
          {d.kanalDetails.length === 0 ? <p className="nb">Noch kein Kanal gewählt.</p> : (
            <ul className="ss-liste">
              {d.kanalDetails.map((k) => (
                <li key={k.kanal}><strong>{KANAL_NAME[k.kanal]}</strong> <span className="nb">{k.status === "geplant" ? "geplant" : k.status === "veroeffentlicht" ? "veröffentlicht" : k.status === "fehler" ? `Fehler: ${k.fehler ?? ""}` : "noch nicht übergeben"}</span><br /><code style={{ fontSize: 11, overflowWrap: "anywhere" }}>{k.utm}</code></li>
              ))}
            </ul>
          )}
          {z.status === "veroeffentlicht" && daten.darfSchreiben ? <KennzahlenForm z={z} d={d} los={los} /> : null}
        </section>
      ) : null}

      {!extern && daten.darfSchreiben ? (
        <section aria-labelledby="ss-p-aufgabe">
          <h3 id="ss-p-aufgabe">Verknüpfte Aufgabe</h3>
          {d.aufgabe ? <p style={{ margin: 0 }}><a href={`/aufgaben?aufgabe=${d.aufgabe.id}`}>PRE-{d.aufgabe.nummer}</a></p> : <Ladeknopf laedt={lauf === "aufgabe"} disabled={lauf !== null} ladetext="Legt an …" onClick={() => void los(async () => { const r = await aufgabeAktion({ id: z.id }); return r; }, "Aufgabe angelegt.", "aufgabe")}>Aufgabe anlegen</Ladeknopf>}
        </section>
      ) : null}

      <section aria-labelledby="ss-p-kom">
        <h3 id="ss-p-kom">Kommentare ({d.kommentare.filter((k) => !k.system).length})</h3>
        <ul className="ss-liste">
          {d.kommentare.map((k) => <li key={k.id} className="nb" style={k.system ? undefined : { color: "var(--tx)" }}><strong>{k.system ? "Verlauf" : (k.autor ?? "Jemand")}</strong> · {datumZeit(k.zeit)}<br />{k.text}</li>)}
        </ul>
        {daten.sicht !== "extern" && !daten.darfSchreiben ? null : (
          <form style={{ display: "flex", gap: 8, marginTop: 8 }} onSubmit={(e) => { e.preventDefault(); void los(() => kommentarAktion({ id: z.id, text: kommentar }), undefined, "kommentar").then((ok) => { if (ok) setKommentar(""); }); }}>
            <label className="nur-screenreader" htmlFor="ss-kom">Kommentar schreiben</label>
            <input id="ss-kom" className="eing" value={kommentar} maxLength={2000} onChange={(e) => setKommentar(e.target.value)} placeholder="Kommentar schreiben …" />
            <Ladeknopf type="submit" laedt={lauf === "kommentar"} disabled={lauf !== null} ladetext="Sendet …">Kommentieren</Ladeknopf>
          </form>
        )}
      </section>

      {!extern ? (
        <section aria-labelledby="ss-p-akt" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <h3 id="ss-p-akt">Aktionen</h3>
          {z.status === "entwurf" && daten.darfSchreiben ? (
            <>
              {d.luecken.length > 0 ? <p className="nb" style={{ margin: 0 }}>Zur Freigabe fehlt noch: {d.luecken.join(" ")}</p> : null}
              <span className="ss-knoepfe">daten.freigabeDirekt ? <ZweistufigKnopf text="Freigeben und planen" frage="Jetzt freigeben?" laedt={lauf === "freigabe"} ausfuehren={() => void los(async () => { const r = await zurFreigabeAktion({ id: z.id }); if (r.ok) setMeldung(freigabeText(r)); return r.ok ? { ok: true } : r; }, undefined, "freigabe")} /> : <Ladeknopf laedt={lauf === "freigabe"} disabled={lauf !== null} onClick={() => void los(async () => { const r = await zurFreigabeAktion({ id: z.id }); if (r.ok) setMeldung(freigabeText(r)); return r.ok ? { ok: true } : r; }, undefined, "freigabe")}>Zur Freigabe schicken</Ladeknopf></span>
            </>
          ) : null}
          {z.status === "zur_freigabe" && daten.darfFreigeben ? (
            <>
              <span className="ss-knoepfe">
                <Ladeknopf className="kn voll" laedt={lauf === "freigeben"} disabled={lauf !== null} onClick={() => void los(async () => { const r = await freigebenAktion({ id: z.id }); if (r.ok) setMeldung(r.uebergeben ? "Freigegeben und übergeben." : `Freigegeben. ${r.hinweis ?? ""}`); return r.ok ? { ok: true } : r; }, undefined, "freigeben")}>Freigeben</Ladeknopf>
                <button type="button" className="kn" onClick={() => setAenderung(aenderung === null ? "" : null)} aria-expanded={aenderung !== null}>Änderung anfordern</button>
              </span>
              {aenderung !== null ? (
                <form style={{ display: "flex", flexDirection: "column", gap: 8 }} onSubmit={(e) => { e.preventDefault(); void los(() => aenderungAktion({ id: z.id, text: aenderung }), "Zurück an den Entwurf, die zuständige Person ist informiert.", "aenderung").then((ok) => { if (ok) setAenderung(null); }); }}>
                  <label className="ss-feld">Was soll {z.zustName ?? "die zuständige Person"} ändern?<textarea className="eing" rows={3} style={{ height: "auto", padding: 8 }} value={aenderung} onChange={(e) => setAenderung(e.target.value)} maxLength={2000} required /></label>
                  <span className="ss-knoepfe"><Ladeknopf type="submit" laedt={lauf === "aenderung"} disabled={lauf !== null} ladetext="Sendet …">Zurück an Entwurf</Ladeknopf><button type="button" className="kn" onClick={() => setAenderung(null)}>Abbrechen</button></span>
                </form>
              ) : null}
            </>
          ) : null}
          {z.status === "freigegeben" && daten.darfSchreiben ? (
            <span className="ss-knoepfe">
              <Ladeknopf laedt={lauf === "buffer"} disabled={lauf !== null} onClick={() => void los(async () => { const r = await anBufferAktion({ id: z.id }); if (r.ok) setMeldung(r.uebergeben ? "Übergeben." : (r.hinweis ?? "")); return r.ok ? { ok: true } : r; }, undefined, "buffer")}>An Buffer übergeben</Ladeknopf>
              <Ladeknopf laedt={lauf === "zurueck"} disabled={lauf !== null} onClick={() => void los(() => zurueckziehenAktion({ id: z.id }), "Planung zurückgezogen.", "zurueck")}>Planung zurückziehen</Ladeknopf>
            </span>
          ) : null}
          {z.status === "geplant" && daten.darfSchreiben ? <span className="ss-knoepfe"><Ladeknopf laedt={lauf === "zurueck"} disabled={lauf !== null} onClick={() => void los(() => zurueckziehenAktion({ id: z.id }), "Planung zurückgezogen.", "zurueck")}>Planung zurückziehen</Ladeknopf></span> : null}
          {daten.darfSchreiben && z.status !== "geplant" && z.status !== "freigegeben" ? (
            sicher
              ? <span className="ss-knoepfe"><Ladeknopf className="kn voll" laedt={lauf === "loeschen"} disabled={lauf !== null} ladetext="Löscht …" onClick={() => void los(() => postLoeschenAktion({ id: z.id }), "Post gelöscht.", "loeschen")}>Wirklich löschen</Ladeknopf><button type="button" className="kn" onClick={() => setSicher(false)}>Abbrechen</button></span>
              : <span className="ss-knoepfe"><button type="button" className="kn" onClick={() => setSicher(true)}>Post löschen</button></span>
          ) : null}
        </section>
      ) : <p className="nb">Extern: Du kannst Grafiken hochladen und kommentieren. Freigeben kann nur Alex.</p>}
    </div>
  );
}

function KennzahlenForm({ z, d, los }: { z: PostZeile; d: PostDetail; los: (f: () => Promise<Antwort>, ok?: string) => Promise<boolean> }) {
  const [kanal, setKanal] = useState<Kanal>(d.kanalDetails[0]?.kanal ?? "instagram");
  const aktuell = d.kanalDetails.find((k) => k.kanal === kanal)?.kennzahlen;
  const [w, setW] = useState({ reichweite: aktuell?.reichweite ?? 0, saves: aktuell?.saves ?? 0, shares: aktuell?.shares ?? 0, klicks: aktuell?.klicks ?? 0, registrierungen: aktuell?.registrierungen ?? 0 });
  const feld = (name: keyof typeof w, titel: string) => (
    <label key={name}>{titel}<input className="eing" type="number" min={0} step={1} value={w[name]} onChange={(e) => setW({ ...w, [name]: Math.max(0, Math.round(Number(e.target.value) || 0)) })} /></label>
  );
  return (
    <form style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); void los(() => kennzahlenAktion({ id: z.id, kanal, ...w }), "Kennzahlen gespeichert."); }}>
      <h4 style={{ margin: 0 }}>Kennzahlen eintragen (nur Summen)</h4>
      <label className="ss-feld">Kanal<select className="eing" value={kanal} onChange={(e) => { const k = e.target.value as Kanal; const a = d.kanalDetails.find((x) => x.kanal === k)?.kennzahlen; setKanal(k); setW({ reichweite: a?.reichweite ?? 0, saves: a?.saves ?? 0, shares: a?.shares ?? 0, klicks: a?.klicks ?? 0, registrierungen: a?.registrierungen ?? 0 }); }}>{d.kanalDetails.map((k) => <option key={k.kanal} value={k.kanal}>{KANAL_NAME[k.kanal]}</option>)}</select></label>
      <div className="ss-feldraster">{feld("reichweite", "Reichweite")}{feld("saves", "Saves")}{feld("shares", "Shares")}{feld("klicks", "Klicks")}{feld("registrierungen", "Registrierungen")}</div>
      <span className="ss-knoepfe"><button type="submit" className="kn">Speichern</button></span>
    </form>
  );
}

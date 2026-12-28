/* eslint-disable @next/next/no-img-element -- Vorschau eigener Dateien und eingebettete SVG-Logos, next/image bringt hier nichts */
"use client";

import { ZweistufigKnopf } from "@/components/zweistufig";
import { useMeldung } from "@/components/meldungen";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import { createPortal } from "react-dom";
import { Dialog } from "@/components/dialog";
import { useKopfplatz } from "@/components/kopfplatz";
import { Leerzustand } from "@/components/leerzustand";
import { Seitenkopf } from "@/components/seitenkopf";
import { Status } from "@/components/status";
import { Tabs } from "@/components/tabs";
import { groesseText } from "@/lib/chat-regeln";
import { datumKurz } from "@/lib/datum";
import type { MarkeDaten, MarkeDateiZeile } from "@/lib/marke-typen";
import {
  EINWILLIGUNG_HINWEIS, FARBEN, VIDEO_STATUS, videoVorrat, videoVorratZaehlen, VIDEO_STATUS_NAME, VIDEO_STILE, videoUnbeschrieben, FORMAT_NAME, HASHTAG_REGELN, LIZENZEN, LIZENZ_NAME, LOGO_REGELN, MARKE_ARTEN, MARKE_KANAELE, MARKE_KANAL_NAME, NICHT_SCHREIBEN, SCHRIFT_REGEL, SCHRIFTEN, TON,
} from "@/lib/social-regeln";
import { freigebenAktion, hashtagsAktion, loeschenAktion, videoBeschreibenAktion, vorlageAnlegenAktion, vorlageLoeschenAktion } from "./aktionen";

export type LogoDatei = { name: string; info: string; datei: string; url: string; breite: number };
type Antwort = { ok: boolean; fehler?: string };

export function MarkeSeite({ daten, logos, startTab }: { daten: MarkeDaten; logos: LogoDatei[]; startTab?: string }) {
  const router = useRouter();
  const kopfplatz = useKopfplatz();
  const [tab, setTab] = useState(startTab ?? "logo");
  const toast = useMeldung();
  const [hoch, setHoch] = useState(false);
  const [kopiert, setKopiert] = useState("");
  const [suche, setSuche] = useState("");
  const [filterOffen, setFilterOffen] = useState(false);
  const [fArt, setFArt] = useState("");
  const [fKanal, setFKanal] = useState("");
  const [fFrei, setFFrei] = useState("");
  const [hashtags, setHashtags] = useState(daten.hashtags);
  const [vorlageNeu, setVorlageNeu] = useState(false);
  const [videoBearb, setVideoBearb] = useState<MarkeDateiZeile | null>(null);
  const [vSuche, setVSuche] = useState("");
  const [vStand, setVStand] = useState("");

  const los = async (f: () => Promise<Antwort>, ok?: string): Promise<boolean> => {
    const r = await f();
    if (r.ok) toast({ text: ok ?? "Gespeichert." }); else toast({ text: r.fehler ?? "Das hat nicht geklappt. Bitte versuche es gleich noch einmal.", art: "fehler" });
    if (r.ok) router.refresh();
    return r.ok;
  };
  const kopieren = (text: string) => { try { void navigator.clipboard?.writeText(text); } catch { /* Zwischenablage nicht erlaubt */ } setKopiert(text); setTimeout(() => setKopiert(""), 2000); };

  const q = suche.trim().toLowerCase();
  const dateien = daten.dateien.filter((d) => d.art === "foto" && (!fArt || d.art === fArt) && (!fKanal || d.kanal === fKanal) && (!fFrei || d.freigabe === fFrei) && (!q || `${d.motiv} ${d.kanal} ${d.von ?? ""} ${LIZENZ_NAME[d.lizenz]}`.toLowerCase().includes(q)));
  const aktiv = [fArt, fKanal, fFrei].filter(Boolean).length;
  const tabs = [{ id: "logo", name: "Logo & Farben" }, ...(daten.extern ? [] : [{ id: "vorlagen", name: "Vorlagen" }]), { id: "fotos", name: "Fotos" }, { id: "videos", name: "Videos" }, { id: "ton", name: "Schrift & Ton" }];

  return (
    <>
      {kopfplatz ? createPortal(<button type="button" className="kn voll" onClick={() => setHoch(true)} aria-haspopup="dialog">+ Hochladen</button>, kopfplatz) : null}
      <Seitenkopf titel="Marken-Ordner" satz={daten.satz} />
      <Tabs tabs={tabs} aktiv={tab} beiWechsel={setTab} label="Marken-Ordner" />
      <div className="ss-inhalt" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {daten.darfWissen ? <p className="nb" style={{ margin: 0 }}>Der ganze Markenleitfaden steht in <Link href="/wissen?seite=markenleitfaden">Wissen › Markenleitfaden</Link>, alles zu Posten, Videos und Vorlagen im <Link href="/wissen?seite=social-handbuch">Social-Handbuch</Link>.</p> : null}

        {tab === "logo" ? (
          <>
            <section className="flaeche" aria-labelledby="mk-logo">
              <div className="abschnitt-kopf"><h2 id="mk-logo">Logo</h2><span className="nb">Immer die Originaldatei nehmen, nie nachbauen</span></div>
              <div className="mk-raster" style={{ padding: 14 }}>
                {logos.map((l) => (
                  <div key={l.name} className="mk-karte">
                    <div className="mk-logo hell"><img src={l.url} width={l.breite} alt={`Logo-Vorschau: ${l.name}`} style={{ maxWidth: "100%", height: "auto" }} /></div>
                    <div className="mk-text"><strong>{l.name}</strong><span className="nb">{l.info}</span><a className="kn" href={l.url} download={l.datei} aria-label={`${l.name} als SVG herunterladen`}>SVG herunterladen</a></div>
                  </div>
                ))}
              </div>
              <ul className="ss-liste" style={{ padding: "0 14px 14px" }}>
                {LOGO_REGELN.map((r) => <li key={r.text} className="nb"><Status art={r.ja ? "ok" : "kritisch"}>{r.ja ? "Ja" : "Nein"}</Status> {r.text}</li>)}
              </ul>
            </section>
            <section className="flaeche" aria-labelledby="mk-farben">
              <div className="abschnitt-kopf"><h2 id="mk-farben">Farben</h2><span className="nb">Limette höchstens ein Zehntel der Fläche</span></div>
              {FARBEN.map((f) => (
                <div key={f.hex} className="zeile">
                  <span className="mk-farbe" style={{ background: f.hex }} role="img" aria-label={`${f.name} ${f.hex}`} />
                  <span style={{ flex: "1 1 220px" }}><strong>{f.name}</strong> <code>{f.hex}</code><br /><span className="nb">{f.info}</span></span>
                  <button type="button" className="kn" onClick={() => kopieren(f.hex)} aria-label={`${f.name} ${f.hex} kopieren`}>{kopiert === f.hex ? "Kopiert" : "Kopieren"}</button>
                </div>
              ))}
            </section>
          </>
        ) : null}

        {tab === "vorlagen" && !daten.extern ? (
          <section className="flaeche" aria-labelledby="mk-vorlagen">
            <div className="abschnitt-kopf"><h2 id="mk-vorlagen">Vorlagen ({daten.vorlagen.length})</h2>{daten.darfSchreiben ? <button type="button" className="kn" onClick={() => setVorlageNeu(true)}>Vorlage hinzufügen</button> : null}</div>
            {daten.vorlagen.length === 0 ? <Leerzustand satz="Noch keine Vorlage. Lege Links zu Canva oder Figma an." aktion={daten.darfSchreiben ? <button type="button" className="kn" onClick={() => setVorlageNeu(true)}>Vorlage hinzufügen</button> : undefined} /> : daten.vorlagen.map((v) => (
              <div key={v.id} className="zeile" style={{ minHeight: 56 }}>
                <span style={{ flex: "1 1 260px" }}><strong>{v.name}</strong><br /><span className="nb">{[v.format, v.hinweis].filter(Boolean).join(" · ")}</span></span>
                <span className="ss-knoepfe">
                  <a className="kn" href={v.link} target="_blank" rel="noopener noreferrer" aria-label={`Vorlage öffnen: ${v.name}`}>Vorlage öffnen</a>
                  {daten.darfSocial ? <Link className="kn" href={`/social?neu=${v.postFormat}`}>Als Post starten ({FORMAT_NAME[v.postFormat]})</Link> : null}
                  {daten.darfSchreiben ? <ZweistufigKnopf text="Entfernen" frage="Wirklich entfernen?" ariaLabel={`Vorlage entfernen: ${v.name}`} ausfuehren={() => void los(() => vorlageLoeschenAktion({ id: v.id }), "Vorlage entfernt.")} /> : null}
                </span>
              </div>
            ))}
          </section>
        ) : null}

        {tab === "fotos" ? (
          <>
            <div className="zh-leiste">
              <label className="nur-screenreader" htmlFor="mk-suche">Suche in Fotos</label>
              <input id="mk-suche" className="eing" style={{ maxWidth: 280 }} value={suche} onChange={(e) => setSuche(e.target.value)} placeholder="Suche nach Motiv, Kanal, Person …" />
              <button type="button" className="kn" aria-expanded={filterOffen} aria-controls="mk-filter" onClick={() => setFilterOffen(!filterOffen)}>Filter{aktiv ? ` (${aktiv})` : ""}</button>
              <span className="grow" /><span className="nb">{dateien.length} von {daten.dateien.filter((d) => d.art === "foto").length} Fotos</span>
              {filterOffen ? (
                <div id="mk-filter" className="filter-felder" style={{ flexBasis: "100%" }}>
                  <label>Art<select className="eing" value={fArt} onChange={(e) => setFArt(e.target.value)}><option value="">Alle</option>{MARKE_ARTEN.map((a) => <option key={a} value={a}>{a === "foto" ? "Foto" : "Video"}</option>)}</select></label>
                  <label>Kanal<select className="eing" value={fKanal} onChange={(e) => setFKanal(e.target.value)}><option value="">Alle</option>{MARKE_KANAELE.map((k) => <option key={k} value={k}>{MARKE_KANAL_NAME[k]}</option>)}</select></label>
                  <label>Freigabe<select className="eing" value={fFrei} onChange={(e) => setFFrei(e.target.value)}><option value="">Alle</option><option value="freigegeben">Freigegeben</option><option value="wartet">Wartet</option></select></label>
                  <button type="button" className="kn" onClick={() => { setFArt(""); setFKanal(""); setFFrei(""); setSuche(""); }}>Zurücksetzen</button>
                </div>
              ) : null}
            </div>
            <p className="nb" style={{ margin: 0 }}>{daten.extern ? "Du siehst freigegebene Dateien und deine eigenen Uploads. Neue Dateien wartet Alex' Freigabe ab." : EINWILLIGUNG_HINWEIS}</p>
            {daten.dateien.length === 0 ? <section className="flaeche"><Leerzustand satz="Noch keine Datei im Marken-Ordner." aktion={<button type="button" className="kn" onClick={() => setHoch(true)}>Hochladen</button>} /></section> : dateien.length === 0 ? (
              <section className="flaeche"><Leerzustand satz="Keine Datei passt zu Suche und Filter." aktion={<button type="button" className="kn" onClick={() => { setFArt(""); setFKanal(""); setFFrei(""); setSuche(""); }}>Suche und Filter zurücksetzen</button>} /></section>
            ) : (
              <div className="mk-raster">{dateien.map((d) => <DateiKarte key={d.id} d={d} daten={daten} los={los} />)}</div>
            )}
          </>
        ) : null}

        {tab === "videos" ? (
          <VideosTab daten={daten} suche={vSuche} setSuche={setVSuche} stand={vStand} setStand={setVStand} bearbeiten={setVideoBearb} los={los} hochladen={() => setHoch(true)} />
        ) : null}

        {tab === "ton" ? (
          <>
            <section className="flaeche" aria-labelledby="mk-schrift">
              <div className="abschnitt-kopf"><h2 id="mk-schrift">Schrift</h2><span className="nb">Beide kostenlos, in Canva und Figma vorhanden</span></div>
              {SCHRIFTEN.map((s, i) => <div key={s.name} className="zeile" style={{ minHeight: 56 }}><span style={{ flex: "1 1 200px" }}><strong>{s.name}</strong><br /><span className="nb">{s.wofuer}</span></span><span style={{ flex: "2 1 280px", font: i === 0 ? "800 20px 'Inter Tight', sans-serif" : "400 14px Inter, sans-serif" }}>{s.probe}</span></div>)}
              <p className="nb" style={{ margin: 0, padding: "8px 14px" }}>{SCHRIFT_REGEL}</p>
            </section>
            <section className="flaeche" aria-labelledby="mk-ton">
              <div className="abschnitt-kopf"><h2 id="mk-ton">Tonalität</h2></div>
              {TON.map((t) => <div key={t.wer} className="zeile"><span style={{ flex: "1 1 160px" }}><strong>{t.wer}</strong><br /><span className="nb">{t.anrede}</span></span><span style={{ flex: "3 1 300px" }}>{t.regel}<br /><span className="nb">Beispiel: „{t.beispiel}“</span></span></div>)}
            </section>
            <section className="flaeche" aria-labelledby="mk-nicht">
              <div className="abschnitt-kopf"><h2 id="mk-nicht">Nicht schreiben</h2></div>
              {NICHT_SCHREIBEN.map((v) => <div key={v.regel} className="zeile"><span style={{ flex: "1 1 240px", fontWeight: 600 }}>{v.regel}</span><span className="nb" style={{ flex: "2 1 300px" }}>Nicht: {v.nicht} · Besser: {v.besser}</span></div>)}
            </section>
            <section className="flaeche" aria-labelledby="mk-hash">
              <div className="abschnitt-kopf"><h2 id="mk-hash">Hashtags</h2></div>
              {HASHTAG_REGELN.map((h) => <div key={h.kanal} className="zeile"><strong style={{ flex: "0 0 90px" }}>{h.kanal}</strong><span style={{ flex: "1 1 300px" }}>{h.regel}</span></div>)}
              <form className="zeile" onSubmit={(e) => { e.preventDefault(); void los(async () => { const r = await hashtagsAktion({ hashtags }); if (r.ok) setHashtags(r.hashtags); return r; }, "Standard-Set gespeichert."); }}>
                <label htmlFor="mk-set" style={{ flex: "0 0 90px", fontWeight: 600 }}>Standard-Set</label>
                <input id="mk-set" className="eing" style={{ flex: "1 1 240px", maxWidth: 400 }} value={hashtags} maxLength={300} readOnly={!daten.darfSchreiben} onChange={(e) => setHashtags(e.target.value)} />
                <button type="button" className="kn" onClick={() => kopieren(hashtags)}>{kopiert === hashtags ? "Kopiert" : "Kopieren"}</button>
                {daten.darfSchreiben ? <button type="submit" className="kn">Speichern</button> : null}
              </form>
            </section>
          </>
        ) : null}
      </div>

      <Dialog offen={hoch} beiSchliessen={() => setHoch(false)} titel="Datei hochladen" fuss={<button type="submit" form="mk-hoch" className="kn voll">Hochladen</button>}>
        <HochladenForm startArt={tab === "videos" ? "video" : "foto"} beiFertig={() => { setHoch(false); setTab(tab === "videos" ? "videos" : "fotos"); toast({ text: "Hochgeladen. Die Datei wartet auf die Freigabe durch Alex." }); router.refresh(); }} />
      </Dialog>
      <datalist id="mk-stile">{VIDEO_STILE.map((x) => <option key={x} value={x} />)}</datalist>
      <Dialog offen={videoBearb !== null} beiSchliessen={() => setVideoBearb(null)} titel="Video beschreiben" fuss={<button type="submit" form="mk-video" className="kn voll">Speichern</button>}>
        {videoBearb ? <VideoForm key={videoBearb.id} v={videoBearb} darfStand={!daten.extern} beiFertig={() => { setVideoBearb(null); toast({ text: "Gespeichert." }); router.refresh(); }} /> : null}
      </Dialog>
      <Dialog offen={vorlageNeu} beiSchliessen={() => setVorlageNeu(false)} titel="Vorlage hinzufügen" fuss={<button type="submit" form="mk-vorlage" className="kn voll">Hinzufügen</button>}>
        <VorlageForm beiFertig={() => { setVorlageNeu(false); toast({ text: "Vorlage hinzugefügt." }); router.refresh(); }} />
      </Dialog>
    </>
  );
}

function DateiKarte({ d, daten, los }: { d: MarkeDateiZeile; daten: MarkeDaten; los: (f: () => Promise<Antwort>, ok?: string) => Promise<boolean> }) {
  return (
    <article className="mk-karte" aria-label={`${d.motiv}, ${LIZENZ_NAME[d.lizenz]}, ${d.freigabe === "freigegeben" ? "freigegeben" : "wartet auf Freigabe"}`}>
      <div className={d.art === "foto" ? "mk-bild" : "mk-bild mk-bild-video"}>
        {d.art === "foto" ? <img src={`/api/medien/marke/${d.id}`} alt={d.motiv} loading="lazy" /> : <video src={`/api/medien/marke/${d.id}`} controls preload="metadata" playsInline aria-label={d.motiv} />}
      </div>
      <div className="mk-text">
        <strong>{d.motiv}</strong>
        <span className="nb">{d.art === "foto" ? "Foto" : "Video"} · {MARKE_KANAL_NAME[d.kanal as keyof typeof MARKE_KANAL_NAME] ?? d.kanal} · {d.von ?? "?"} · {datumKurz(d.erstelltAm)} · {groesseText(d.groesse)}</span>
        <span style={{ display: "flex", gap: 10, flexWrap: "wrap" }}><Status art={d.lizenz === "nur_intern" ? "warnung" : "neutral"}>{LIZENZ_NAME[d.lizenz]}</Status><Status art={d.freigabe === "freigegeben" ? "ok" : "warnung"}>{d.freigabe === "freigegeben" ? "freigegeben" : "wartet auf Freigabe"}</Status></span>
        <span className="ss-knoepfe">
          <a className="kn" href={`/api/medien/marke/${d.id}?laden=1`} aria-label={`${d.motiv} herunterladen`}>Herunterladen</a>
          {daten.darfFreigeben && d.freigabe === "wartet" ? <button type="button" className="kn" onClick={() => void los(() => freigebenAktion({ id: d.id }), `„${d.motiv}“ ist freigegeben.`)}>Freigeben</button> : null}
          {daten.darfSchreiben ? <ZweistufigKnopf text="Löschen" frage="Wirklich löschen?" ariaLabel={`${d.motiv} löschen`} ausfuehren={() => void los(() => loeschenAktion({ id: d.id }), "Gelöscht.")} /> : null}
        </span>
      </div>
    </article>
  );
}

function HochladenForm({ beiFertig, startArt = "foto" }: { beiFertig: () => void; startArt?: string }) {
  const [fehler, setFehler] = useState<string | null>(null);
  const [art, setArt] = useState(startArt);
  const [laed, setLaed] = useState(false);
  async function senden(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (!(f.get("datei") instanceof File) || (f.get("datei") as File).size === 0) { setFehler("Bitte eine Datei wählen."); return; }
    f.set("art", "marke");
    setLaed(true);
    try {
      const res = await fetch("/api/medien", { method: "POST", body: f });
      const r = (await res.json()) as Antwort;
      if (r.ok) beiFertig(); else setFehler(r.fehler ?? "Das Hochladen hat nicht geklappt.");
    } catch {
      setFehler("Das Hochladen hat nicht geklappt.");
    } finally {
      setLaed(false);
    }
  }
  return (
    <form id="mk-hoch" onSubmit={(e) => void senden(e)} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
      <label className="ss-feld">Datei (Bilder bis 50 MB, Videos bis 300 MB)<input name="datei" type="file" className="eing" accept="image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm" required data-autofokus /></label>
      <label className="ss-feld">Motiv / Beschreibung<input name="motiv" className="eing" required minLength={3} maxLength={160} /></label>
      <div className="ss-feldraster">
        <label>Art<select name="bildart" className="eing" value={art} onChange={(e) => setArt(e.target.value)}>{MARKE_ARTEN.map((a) => <option key={a} value={a}>{a === "foto" ? "Foto" : "Video"}</option>)}</select></label>
        <label>Kanal<select name="kanal" className="eing" defaultValue="instagram">{MARKE_KANAELE.map((k) => <option key={k} value={k}>{MARKE_KANAL_NAME[k]}</option>)}</select></label>
        <label>Lizenz<select name="lizenz" className="eing" defaultValue="eigen">{LIZENZEN.map((l) => <option key={l} value={l}>{LIZENZ_NAME[l]}</option>)}</select></label>
      </div>
      {art === "video" ? (
        <fieldset className="ss-feld" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="nb">Videodatenbank (kann später ergänzt werden, auch von der KI)</legend>
          <div className="ss-feldraster">
            <label>Thema<input name="thema" className="eing" maxLength={120} placeholder="z. B. Mischen beim Üben" /></label>
            <label>Stil<input name="stil" className="eing" maxLength={120} list="mk-stile" placeholder="z. B. Retro-Arcade" /></label>
            <label>Stimme<input name="stimme" className="eing" maxLength={120} placeholder="z. B. Alex" /></label>
          </div>
          <label className="ss-feld">Skript oder Notiz<textarea name="skript" className="eing" rows={3} maxLength={4000} /></label>
        </fieldset>
      ) : null}
      <p className="nb" style={{ margin: 0 }}>{EINWILLIGUNG_HINWEIS}</p>
      {laed ? <p className="nb" role="status" style={{ margin: 0 }}>Lädt hoch …</p> : null}
    </form>
  );
}

function VorlageForm({ beiFertig }: { beiFertig: () => void }) {
  const [fehler, setFehler] = useState<string | null>(null);
  async function senden(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const r = await vorlageAnlegenAktion({ name: String(f.get("name") ?? ""), format: String(f.get("format") ?? ""), hinweis: String(f.get("hinweis") ?? ""), link: String(f.get("link") ?? ""), postFormat: String(f.get("postFormat") ?? "reel") });
    if (r.ok) beiFertig(); else setFehler(r.fehler);
  }
  return (
    <form id="mk-vorlage" onSubmit={(e) => void senden(e)} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
      <label className="ss-feld">Name<input name="name" className="eing" required maxLength={80} data-autofokus /></label>
      <label className="ss-feld">Link (Canva, Figma …)<input name="link" className="eing" required maxLength={400} placeholder="https://" inputMode="url" /></label>
      <label className="ss-feld">Format<input name="format" className="eing" maxLength={120} placeholder="1080 × 1920 px · 9:16" /></label>
      <label className="ss-feld">Hinweis<input name="hinweis" className="eing" maxLength={300} /></label>
      <label className="ss-feld">Post-Format<select name="postFormat" className="eing" defaultValue="reel">{Object.entries(FORMAT_NAME).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
    </form>
  );
}

function VideosTab({ daten, suche, setSuche, stand, setStand, bearbeiten, los, hochladen }: {
  daten: MarkeDaten; suche: string; setSuche: (s: string) => void; stand: string; setStand: (s: string) => void;
  bearbeiten: (v: MarkeDateiZeile) => void; los: (f: () => Promise<Antwort>, ok?: string) => Promise<boolean>; hochladen: () => void;
}) {
  const alle = daten.dateien.filter((d) => d.art === "video");
  const q = suche.trim().toLowerCase();
  const liste = alle.filter((v) => (!stand || v.videoStatus === stand) && (!q || `${v.motiv} ${v.thema} ${v.stil} ${v.stimme} ${v.skript}`.toLowerCase().includes(q)));
  const offen = alle.filter((v) => videoUnbeschrieben(v)).length;
  const zaehlung = videoVorratZaehlen(alle.map((v) => ({ art: v.art, videoStatus: v.videoStatus, freigabe: v.freigabe, dateiGeloeschtAm: v.dateiGeloescht ? new Date() : null })));
  const vorrat = videoVorrat(zaehlung.bereit, zaehlung.wartend);
  const darfBearb = (v: MarkeDateiZeile) => daten.darfSchreiben || v.vonMir;
  return (
    <>
      <p className="nb" style={{ margin: 0 }}>
        Videodatenbank: Hier liegen alle fertigen Videos (bis 300 MB). 14 Tage nach „Schon gepostet“ wird die Datei gelöscht, die Angaben bleiben. Lade ein Video hoch, trag Thema und Stil ein (oder sag deiner KI, dass es in der Videodatenbank ist), dann findet es die Tagesmappe.
        {offen > 0 ? ` ${offen} ${offen === 1 ? "Video hat" : "Videos haben"} noch kein Thema oder keinen Stil.` : ""}
      </p>
      {vorrat.stufe !== "ok" ? <p className="nb" role="status" style={{ margin: 0 }}><Status art={vorrat.stufe === "leer" ? "kritisch" : "warnung"}>{vorrat.stufe === "leer" ? "Vorrat leer" : "Vorrat knapp"}</Status> {vorrat.text}</p> : null}
      <div className="zh-leiste">
        <label className="nur-screenreader" htmlFor="mk-vsuche">Suche in Videos</label>
        <input id="mk-vsuche" className="eing" style={{ maxWidth: 280 }} value={suche} onChange={(e) => setSuche(e.target.value)} placeholder="Suche nach Thema, Stil, Stimme …" />
        <label className="nur-screenreader" htmlFor="mk-vstand">Stand</label>
        <select id="mk-vstand" className="eing" value={stand} onChange={(e) => setStand(e.target.value)}><option value="">Alle Stände</option>{VIDEO_STATUS.map((x) => <option key={x} value={x}>{VIDEO_STATUS_NAME[x]}</option>)}</select>
        <span className="grow" /><span className="nb">{liste.length} von {alle.length} Videos</span>
      </div>
      {alle.length === 0 ? <section className="flaeche"><Leerzustand satz="Noch kein Video in der Videodatenbank." aktion={<button type="button" className="kn" onClick={hochladen}>Video hochladen</button>} /></section>
        : liste.length === 0 ? <section className="flaeche"><Leerzustand satz="Kein Video passt zu Suche und Stand." aktion={<button type="button" className="kn" onClick={() => { setSuche(""); setStand(""); }}>Zurücksetzen</button>} /></section>
        : (
          <div className="mk-raster">
            {liste.map((v) => (
              <article key={v.id} className="mk-karte" aria-label={`${v.motiv}, ${VIDEO_STATUS_NAME[v.videoStatus]}`}>
                <div className={v.dateiGeloescht ? "mk-bild" : "mk-bild mk-bild-video"}>{v.dateiGeloescht ? <p className="nb" style={{ margin: 0, padding: 16 }}>Die Datei ist nach dem Posten gelöscht. Thema, Stil und Skript bleiben.</p> : <video src={`/api/medien/marke/${v.id}`} controls preload="metadata" playsInline aria-label={v.motiv} />}</div>
                <div className="mk-text">
                  <strong>{v.thema || v.motiv}</strong>
                  <span className="nb">{[v.stil || "Stil fehlt", v.stimme, v.von ?? "?", datumKurz(v.erstelltAm), groesseText(v.groesse)].filter(Boolean).join(" · ")}</span>
                  {v.skript ? <span className="nb">{v.skript.length > 140 ? `${v.skript.slice(0, 139)}…` : v.skript}</span> : null}
                  <span style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                    <Status art={v.videoStatus === "bereit" ? "ok" : "neutral"}>{VIDEO_STATUS_NAME[v.videoStatus]}</Status>
                    <Status art={v.freigabe === "freigegeben" ? "ok" : "warnung"}>{v.freigabe === "freigegeben" ? "Freigegeben" : "Wartet auf Freigabe"}</Status>
                    {videoUnbeschrieben(v) ? <Status art="warnung">Noch beschreiben</Status> : null}
                  </span>
                  <span className="ss-knoepfe">
                    {v.dateiGeloescht ? null : <a className="kn" href={`/api/medien/marke/${v.id}?laden=1`} aria-label={`${v.motiv} herunterladen`}>Herunterladen</a>}
                    {darfBearb(v) ? <button type="button" className="kn" onClick={() => bearbeiten(v)} aria-label={`${v.motiv} beschreiben`}>Beschreiben</button> : null}
                    {daten.darfSchreiben && v.videoStatus === "bereit" ? <button type="button" className="kn" onClick={() => void los(() => videoBeschreibenAktion({ id: v.id, status: "verwendet" }), "Als gepostet markiert.")} aria-label={`${v.motiv} als gepostet markieren`}>Als gepostet markieren</button> : null}
                    {daten.darfFreigeben && v.freigabe === "wartet" ? <button type="button" className="kn" onClick={() => void los(() => freigebenAktion({ id: v.id }), `„${v.motiv}“ ist freigegeben.`)}>Freigeben</button> : null}
                    {daten.darfSchreiben ? <button type="button" className="kn" onClick={() => void los(() => loeschenAktion({ id: v.id }), "Gelöscht.")} aria-label={`${v.motiv} löschen`}>Löschen</button> : null}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
    </>
  );
}

function VideoForm({ v, darfStand, beiFertig }: { v: MarkeDateiZeile; darfStand: boolean; beiFertig: () => void }) {
  const [fehler, setFehler] = useState<string | null>(null);
  async function senden(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const feld = (n: string) => String(f.get(n) ?? "");
    const r = await videoBeschreibenAktion({ id: v.id, motiv: feld("motiv"), thema: feld("thema"), stil: feld("stil"), stimme: feld("stimme"), skript: feld("skript"), ...(darfStand ? { status: feld("status") } : {}) });
    if (r.ok) beiFertig(); else setFehler(r.fehler ?? "Das hat nicht geklappt.");
  }
  return (
    <form id="mk-video" onSubmit={(e) => void senden(e)} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
      <label className="ss-feld">Motiv / Beschreibung<input name="motiv" className="eing" required minLength={3} maxLength={160} defaultValue={v.motiv} data-autofokus /></label>
      <div className="ss-feldraster">
        <label>Thema<input name="thema" className="eing" maxLength={120} defaultValue={v.thema} /></label>
        <label>Stil<input name="stil" className="eing" maxLength={120} list="mk-stile" defaultValue={v.stil} /></label>
        <label>Stimme<input name="stimme" className="eing" maxLength={120} defaultValue={v.stimme} /></label>
      </div>
      <label className="ss-feld">Skript oder Notiz<textarea name="skript" className="eing" rows={5} maxLength={4000} defaultValue={v.skript} /></label>
      {darfStand ? <label className="ss-feld">Stand<select name="status" className="eing" defaultValue={v.videoStatus}>{VIDEO_STATUS.map((x) => <option key={x} value={x}>{VIDEO_STATUS_NAME[x]}</option>)}</select></label> : null}
    </form>
  );
}

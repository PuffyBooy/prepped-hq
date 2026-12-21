"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createPortal } from "react-dom";
import { Dialog } from "@/components/dialog";
import { useKopfplatz } from "@/components/kopfplatz";
import { Leerzustand } from "@/components/leerzustand";
import { Seitenkopf } from "@/components/seitenkopf";
import { Status, type StatusArt } from "@/components/status";
import { ABSCHNITT_NAME, ABSCHNITTE, BERICHT_FUSS, berichtChatText, VERSAND, VERSAND_ARTEN, type AbschnittId, type VersandArt } from "@/lib/bericht-regeln";
import { MAX_BERICHT_KOMMENTAR } from "@/lib/bericht-schemas";
import type { BerichtDetail, BerichtSeitenDaten, BerichtStatus } from "@/lib/bericht-typen";
import { datumZeit } from "@/lib/datum";
import { abschnittAktion, einstellungenAktion, entwurfAktion, generalAktion, geprueftAktion, kommentarAktion, mailAktion, neuHolenAktion } from "./aktionen";

const STATUS_NAME: Record<BerichtStatus, string> = { entwurf: "Entwurf", geprueft: "Geprüft", gesendet: "Gesendet" };
const STATUS_ART: Record<BerichtStatus, StatusArt> = { entwurf: "warnung", geprueft: "aktiv", gesendet: "ok" };

type Antwort = { ok: boolean; fehler?: string };

export function BerichtSeite({ daten }: { daten: BerichtSeitenDaten }) {
  const router = useRouter();
  const kopfplatz = useKopfplatz();
  const b = daten.aktuell;
  const [meldung, setMeldung] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"mail" | "general" | "einstellungen" | null>(null);
  const [laeuft, setLaeuft] = useState(false);

  const los = async (f: () => Promise<Antwort>, ok: string): Promise<boolean> => {
    setLaeuft(true);
    const r = await f();
    setLaeuft(false);
    setMeldung(r.ok ? ok : null);
    setFehler(r.ok ? null : (r.fehler ?? "Das hat nicht geklappt."));
    if (r.ok) router.refresh();
    return r.ok;
  };

  const gesendet = b?.status === "gesendet";

  return (
    <>
      {kopfplatz && daten.darfSenden && b ? createPortal(<button type="button" className="kn voll" onClick={() => setDialog("mail")} aria-haspopup="dialog" disabled={!!b.mailAm}>{b.mailAm ? "Per Mail gesendet" : "Per Mail an Team"}</button>, kopfplatz) : null}
      <Seitenkopf titel="Wochenbericht" satz={daten.satz} />
      <div className="ss-inhalt rb-bericht-raster">
        <nav aria-label="Berichte" className="rb-berichte">
          <h2 className="zt" style={{ margin: "0 0 6px" }}>Berichte</h2>
          {daten.berichte.length === 0 ? <p className="nb" style={{ margin: 0 }}>Noch keiner.</p> : (
            <ul>
              {daten.berichte.map((x) => (
                <li key={x.id}>
                  <Link href={`/bericht?id=${x.id}`} aria-current={b?.id === x.id ? "page" : undefined} className="rb-bericht-link">
                    <span>KW {x.kw}</span><Status art={STATUS_ART[x.status]}>{STATUS_NAME[x.status]}</Status>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </nav>

        <div className="rb-hauptspalte">
          {meldung ? <div role="status" className="meldung">{meldung}</div> : null}
          {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
          {!b ? (
            <section className="flaeche">
              <Leerzustand satz="Noch kein Bericht. Der Entwurf entsteht automatisch zur eingestellten Zeit." aktion={daten.darfSchreiben ? <button type="button" className="kn" disabled={laeuft} onClick={() => void los(async () => { const r = await entwurfAktion(); if (r.ok) router.push(`/bericht?id=${r.id}`); return r; }, "Entwurf erstellt.")}>Entwurf jetzt erstellen</button> : undefined} />
            </section>
          ) : (
            <>
              <div className="rb-werkzeuge" role="group" aria-label="Bericht weitergeben">
                {daten.darfSenden ? <button type="button" className="kn" onClick={() => setDialog("general")} disabled={!!b.chatAm || !daten.generalDa}>{b.chatAm ? "In #general gepostet" : "In #general posten"}</button> : null}
                <button type="button" className="kn" onClick={() => window.print()}>Als PDF / Drucken</button>
                {daten.darfSenden && b.status === "entwurf" ? <button type="button" className="kn" disabled={laeuft} onClick={() => void los(() => geprueftAktion({ id: b.id }), "Als geprüft markiert.")}>Als geprüft markieren</button> : null}
                {daten.darfSchreiben && !gesendet ? <button type="button" className="kn" disabled={laeuft} onClick={() => void los(() => neuHolenAktion({ id: b.id }), "Zahlen neu geholt.")}>Zahlen neu holen</button> : null}
                {daten.darfSchreiben ? <button type="button" className="kn" onClick={() => setDialog("einstellungen")} aria-haspopup="dialog">Einstellungen</button> : null}
              </div>
              <Blatt b={b} darfSchreiben={daten.darfSchreiben} laeuft={laeuft} los={los} />
            </>
          )}
        </div>
      </div>

      {b ? (
        <>
          <Dialog offen={dialog === "mail"} beiSchliessen={() => setDialog(null)} titel="Per Mail an das Team senden?"
            fuss={<><button type="button" className="kn" onClick={() => setDialog(null)}>Abbrechen</button><button type="button" className="kn voll" disabled={laeuft || !daten.mailVerbunden || daten.empfaengerZahl === 0} onClick={() => void los(async () => { const r = await mailAktion({ id: b.id, bestaetigt: true }); setDialog(null); return r; }, "Per Mail an das Team gesendet.")}>Senden</button></>}>
            <p style={{ marginTop: 0 }}>Der Bericht {b.titel.split(" · ")[0]} geht als Mail an {daten.empfaengerZahl} {daten.empfaengerZahl === 1 ? "Person" : "Personen"} im Team (Empfänger in den Einstellungen). Er enthält nur Summen und keine Namen von Schüler:innen.</p>
            {!daten.mailVerbunden ? <p role="note" className="meldung">Mail ist noch nicht verbunden (Brevo). Solange das so ist, kannst du den Bericht nur in #general posten oder drucken.</p> : null}
            {daten.mailVerbunden && daten.empfaengerZahl === 0 ? <p role="note" className="meldung">Es ist niemand als Empfänger:in gewählt. Wähle sie unter Einstellungen.</p> : null}
          </Dialog>
          <Dialog offen={dialog === "general"} beiSchliessen={() => setDialog(null)} titel="In #general posten?"
            fuss={<><button type="button" className="kn" onClick={() => setDialog(null)}>Abbrechen</button><button type="button" className="kn voll" disabled={laeuft} onClick={() => void los(async () => { const r = await generalAktion({ id: b.id, bestaetigt: true }); setDialog(null); return r; }, "In #general gepostet.")}>Posten</button></>}>
            <p style={{ marginTop: 0 }}>Diese Nachricht geht von dir in den Kanal #general (mit Link zum ganzen Bericht):</p>
            <pre className="rb-vorschau">{berichtChatText(b.titel, b.daten, "(Link zum Bericht im HQ)", b.kommentar)}</pre>
          </Dialog>
          {daten.einstellungen ? (
            <Dialog offen={dialog === "einstellungen"} beiSchliessen={() => setDialog(null)} titel="Einstellungen Wochenbericht" fuss={<button type="submit" form="rb-einstellungen" className="kn voll" disabled={laeuft}>Speichern</button>}>
              <EinstellungenForm key={JSON.stringify(daten.einstellungen)} daten={daten} beiFertig={(ok, text) => { if (ok) { setDialog(null); setMeldung("Einstellungen gespeichert."); setFehler(null); router.refresh(); } else setFehler(text ?? "Das hat nicht geklappt."); }} />
            </Dialog>
          ) : null}
        </>
      ) : null}
    </>
  );
}

function Blatt({ b, darfSchreiben, laeuft, los }: { b: BerichtDetail; darfSchreiben: boolean; laeuft: boolean; los: (f: () => Promise<Antwort>, ok: string) => Promise<boolean> }) {
  const [kommentar, setKommentar] = useState(b.kommentar);
  const aenderbar = darfSchreiben && b.status !== "gesendet";
  const statusZeile = [
    `Zeitraum ${b.von.split("-").reverse().slice(0, 2).join(".")}. bis ${b.bis.split("-").reverse().join(".")}`,
    b.geprueftAm ? `geprüft ${datumZeit(b.geprueftAm)}` : null,
    b.mailAm ? `per Mail an ${b.mailAnzahl} gesendet ${datumZeit(b.mailAm)}` : null,
    b.chatAm ? `in #general gepostet ${datumZeit(b.chatAm)}` : null,
  ].filter(Boolean).join(" · ");
  // Das Häkchen ist kontrolliert: ohne sofortigen lokalen Zustand bliebe es bis zum Neu-Rendern nach der
  // Server-Action „an“ (Klick ohne sichtbare Wirkung). Daher gilt die Auswahl sofort und wird bei Fehler zurückgenommen.
  const [lokalAus, setLokalAus] = useState<Record<string, boolean>>({});
  const [serverStand, setServerStand] = useState(b.ausgeblendet.join());
  if (serverStand !== b.ausgeblendet.join()) { setServerStand(b.ausgeblendet.join()); setLokalAus({}); }
  const istAus = (id: string) => lokalAus[id] ?? (b.ausgeblendet as readonly string[]).includes(id);
  const umschalten = (id: AbschnittId, sichtbarJetzt: boolean) => {
    setLokalAus((l) => ({ ...l, [id]: !sichtbarJetzt }));
    void los(() => abschnittAktion({ id: b.id, abschnitt: id, sichtbar: sichtbarJetzt }), sichtbarJetzt ? "Abschnitt eingeblendet." : "Abschnitt ausgeblendet.")
      .then((ok) => { if (!ok) setLokalAus((l) => { const n = { ...l }; delete n[id]; return n; }); });
  };
  const sichtbar = b.abschnitte.filter((a) => !istAus(a.id));
  return (
    <article className="flaeche rb-blatt" aria-labelledby="rb-titel">
      <p className="zt" style={{ margin: 0 }}>Prepped · Wochenbericht</p>
      <h2 id="rb-titel" className="rb-h2">{b.titel}</h2>
      <p className="nb" style={{ margin: 0, display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <Status art={STATUS_ART[b.status]}>{STATUS_NAME[b.status]}</Status>{statusZeile}{b.beispiel ? " · Beispieldaten" : ""}
      </p>

      {aenderbar ? (
        <form className="rb-kommentar rb-nicht-drucken" onSubmit={(e) => { e.preventDefault(); void los(() => kommentarAktion({ id: b.id, kommentar }), "Kommentar gespeichert."); }}>
          <label className="ss-feld">Kommentar
            <textarea className="eing" rows={3} style={{ height: "auto", padding: 8, resize: "vertical" }} maxLength={MAX_BERICHT_KOMMENTAR} value={kommentar} onChange={(e) => setKommentar(e.target.value)} placeholder="Ein paar Worte ans Team (optional)" />
          </label>
          <button type="submit" className="kn" disabled={laeuft || kommentar.trim() === b.kommentar}>Kommentar speichern</button>
        </form>
      ) : null}
      {b.kommentar && (!aenderbar) ? <section className="rb-abschnitt"><h3 className="rb-h3">Kommentar</h3><p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{b.kommentar}</p></section> : null}
      {b.kommentar && aenderbar ? <section className="rb-nur-druck rb-abschnitt"><h3 className="rb-h3">Kommentar</h3><p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{b.kommentar}</p></section> : null}

      <section className="rb-abschnitt" aria-labelledby="rb-kurz">
        <h3 id="rb-kurz" className="rb-h3">Kurzfassung</h3>
        <ul>{b.kurz.map((k) => <li key={k}>{k}</li>)}</ul>
      </section>

      {b.abschnitte.map((a) => {
        const aus = istAus(a.id);
        return (
          <section key={a.id} className={`rb-abschnitt${aus ? " rb-aus" : ""}`} aria-labelledby={`rb-${a.id}`}>
            <div className="rb-abschnitt-kopf">
              <h3 id={`rb-${a.id}`} className="rb-h3">{a.titel}</h3>
              {aenderbar ? (
                <label className="rb-haken rb-nicht-drucken"><input type="checkbox" checked={!aus} disabled={laeuft} onChange={(e) => umschalten(a.id as AbschnittId, e.target.checked)} />im Bericht</label>
              ) : null}
            </div>
            {aus ? <p className="nb rb-nicht-drucken" style={{ margin: 0 }}>Ausgeblendet. Er steht nicht im Bericht, auch nicht in Mail und Druck.</p> : (
              <ul className="rb-zeilen">
                {a.zeilen.map((z, i) => z.art === "zahl" ? (
                  <li key={i} className="rb-zahl"><span>{z.name}</span><strong>{z.wert}</strong>{z.zusatz ? <span className="nb">{z.zusatz}</span> : null}</li>
                ) : z.art === "punkt" ? <li key={i} className="rb-punkt">{z.text}</li> : <li key={i} className="nb rb-hinweis">{z.text}</li>)}
              </ul>
            )}
          </section>
        );
      })}
      {sichtbar.length === 0 ? <p className="nb rb-nicht-drucken" style={{ margin: 0 }}>Alle Abschnitte sind ausgeblendet. Schalte oben einen wieder ein.</p> : null}
      <p className="nb rb-fuss" style={{ margin: 0 }}>{BERICHT_FUSS}</p>
    </article>
  );
}

function EinstellungenForm({ daten, beiFertig }: { daten: BerichtSeitenDaten; beiFertig: (ok: boolean, text?: string) => void }) {
  const einst = daten.einstellungen as NonNullable<BerichtSeitenDaten["einstellungen"]>;
  const [versand, setVersand] = useState<VersandArt>(einst.versand);
  const [empf, setEmpf] = useState<Set<string>>(new Set(einst.empfaengerIds ?? daten.personen.map((p) => p.id)));
  const [abschnitte, setAbschnitte] = useState<Set<AbschnittId>>(new Set(einst.abschnitte));
  async function speichern(e: React.FormEvent) {
    e.preventDefault();
    const r = await einstellungenAktion({ versand, empfaengerIds: [...empf], abschnitte: ABSCHNITTE.filter((a) => abschnitte.has(a)) });
    beiFertig(r.ok, r.ok ? undefined : r.fehler);
  }
  const umschalten = <T,>(menge: Set<T>, wert: T, an: boolean, setzen: (s: Set<T>) => void) => { const n = new Set(menge); if (an) n.add(wert); else n.delete(wert); setzen(n); };
  return (
    <form id="rb-einstellungen" onSubmit={(e) => void speichern(e)} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <label className="ss-feld">Wann entsteht der Entwurf?
        <select className="eing" value={versand} onChange={(e) => setVersand(e.target.value as VersandArt)}>
          {VERSAND_ARTEN.map((v) => <option key={v} value={v}>{VERSAND[v].name}</option>)}
        </select>
      </label>
      <fieldset className="ss-kanaele">
        <legend className="nb">Empfänger:innen der Mail</legend>
        {daten.personen.map((p) => <label key={p.id}><input type="checkbox" checked={empf.has(p.id)} onChange={(e) => umschalten(empf, p.id, e.target.checked, setEmpf)} />{p.name}</label>)}
      </fieldset>
      <fieldset className="ss-kanaele">
        <legend className="nb">Abschnitte im neuen Bericht</legend>
        {ABSCHNITTE.map((a) => <label key={a}><input type="checkbox" checked={abschnitte.has(a)} onChange={(e) => umschalten(abschnitte, a, e.target.checked, setAbschnitte)} />{ABSCHNITT_NAME[a]}</label>)}
      </fieldset>
      <p className="nb" style={{ margin: 0 }}>Der Bericht wird immer nur als Entwurf angelegt und geht erst nach deiner Bestätigung raus. Die Monatsbericht-Mail im Prepped-Admin bleibt unverändert; schalte sie dort selbst ab, wenn du sie nicht mehr brauchst.</p>
    </form>
  );
}

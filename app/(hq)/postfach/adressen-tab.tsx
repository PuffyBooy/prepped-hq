"use client";

import { useEffect, useState } from "react";
import { Dialog, Seitenpanel } from "@/components/dialog";
import { Ladeknopf } from "@/components/ladeknopf";
import { Leerzustand } from "@/components/leerzustand";
import { Status } from "@/components/status";
import { ADRESS_ART_NAME } from "@/lib/postfach-regeln";
import type { AdresseZeile, SeitenDaten } from "@/lib/postfach-typen";
import { ZweistufigKnopf } from "@/components/zweistufig";
import { adresseLoeschenAktion, einrichtungErneutAktion, geraeteHilfeAktion, signaturHolenAktion, signaturNeuAktion, zugriffSetzenAktion } from "./aktionen";
import { NeueAdresseAssistent } from "./neue-adresse";

const STATUS_NAME = { aktiv: "Aktiv", einladung: "Einrichtung offen", deaktiviert: "Deaktiviert", fehler: "Fehler" } as const;
const STATUS_ART = { aktiv: "ok", einladung: "warnung", deaktiviert: "neutral", fehler: "kritisch" } as const;

const zeitText = (iso: string | null) => (iso ? new Intl.DateTimeFormat("de-AT", { timeZone: "Europe/Vienna", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)) : "noch nie");

/** Adressen & Signaturen (nur Owner und Admin): Zustand der Mail-Anbindung, Tabelle der Adressen, Assistent „Neue Adresse“, Panel je Adresse. */
export function AdressenTab({ daten, neuLaden, neuAnzahl }: { daten: SeitenDaten; neuLaden: () => Promise<void>; neuAnzahl: number }) {
  const [offen, setOffen] = useState<string | null>(null);
  const [assistent, setAssistent] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Reaktion auf den Klick des Kopfzeilen-Knopfs
    if (neuAnzahl > 0) setAssistent(true);
  }, [neuAnzahl]);
  const s = daten.system;
  const adresse = daten.adressen.find((a) => a.id === offen);
  return (
    <div className="pf-inhalt">
      <section className="flaeche" aria-label="Mail-System">
        <div className="zeile">
          <Status art={s.stalwart ? "ok" : "warnung"}>{s.stalwart ? "Stalwart verbunden" : "Stalwart nicht verbunden"}</Status>
          <Status art={s.brevoSmtp ? "ok" : "warnung"}>{s.brevoSmtp ? "Versand über Brevo-SMTP" : "Brevo-SMTP nicht verbunden"}</Status>
          <Status art={s.brevoApi ? "ok" : "warnung"}>{s.brevoApi ? "Brevo-API verbunden" : "Brevo-API nicht verbunden"}</Status>
          <span className="nb" style={{ flex: 1 }}>Letzte Abholung: {zeitText(s.letzteAbholung)}</span>
        </div>
        {!s.stalwart ? <p className="nb" style={{ padding: "0 14px 10px" }}>{s.stalwartFehlt} Einrichtung Schritt für Schritt: mail/README.md. Ohne Mail-Server lassen sich keine Adressen anlegen.</p> : null}
      </section>

      <section className="flaeche" aria-label="Adressen">
        <div className="abschnitt-kopf">
          <h2>Adressen @prepped.at</h2>
          <span className="nb">{daten.adressen.filter((a) => a.status !== "deaktiviert").length} aktiv · Postfächer liegen auf mx.prepped.at, gesendet wird über Brevo.</span>
        </div>
        {daten.adressen.length === 0 ? (
          <Leerzustand satz="Noch keine Adresse angelegt." aktion={<button type="button" className="kn" onClick={() => setAssistent(true)}>Neue Adresse</button>} />
        ) : (
          <div className="tabelle-huelle">
            <table className="tabelle" style={{ minWidth: 820 }}>
              <caption className="nur-screenreader">Adressen</caption>
              <thead><tr><th scope="col">Adresse</th><th scope="col">Art</th><th scope="col">Wer hat Zugriff</th><th scope="col">Signatur</th><th scope="col">Speicher</th><th scope="col">Status</th></tr></thead>
              <tbody>
                {daten.adressen.map((a) => (
                  <tr key={a.id}>
                    <td><button type="button" className="fr-link" onClick={() => setOffen(a.id)}>{a.adresse}</button></td>
                    <td>{ADRESS_ART_NAME[a.art]}</td>
                    <td>{a.art === "alias" ? `→ ${a.weiterleitung ?? ""}` : a.zugriff.map((p) => p.name).join(", ") || "niemand"}</td>
                    <td>{a.signatur}</td>
                    <td>{a.speicherMb === null ? "–" : `${a.speicherMb} MB`}</td>
                    <td><Status art={STATUS_ART[a.status]}>{STATUS_NAME[a.status]}</Status></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="nb" style={{ padding: "10px 14px" }}>Neue Adresse: Postfach, Absender bei Brevo, Signatur, Einrichtungs-Mail und Geräte-Profil entstehen in einem Schritt. Klick auf eine Adresse öffnet Zugriff, Signatur und Einrichtung.</p>
      </section>

      <Seitenpanel offen={Boolean(adresse)} beiSchliessen={() => setOffen(null)} titel={adresse?.adresse ?? "Adresse"}>
        {adresse ? <AdressePanel key={adresse.id} a={adresse} daten={daten} neuLaden={neuLaden} beiGeloescht={() => setOffen(null)} /> : null}
      </Seitenpanel>
      <Dialog offen={assistent} beiSchliessen={() => setAssistent(false)} titel="Neue Adresse">
        {assistent ? <NeueAdresseAssistent daten={daten} beiFertig={neuLaden} beiSchliessen={() => setAssistent(false)} /> : null}
      </Dialog>
    </div>
  );
}

function AdressePanel({ a, daten, neuLaden, beiGeloescht }: { a: AdresseZeile; daten: SeitenDaten; neuLaden: () => Promise<void>; beiGeloescht: () => void }) {
  const [meldung, setMeldung] = useState<string | null>(null);
  const [lauf, setLauf] = useState<string | null>(null);
  const [vorschau, setVorschau] = useState<{ html: string; code: string } | null>(null);
  const [spark, setSpark] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [name, setName] = useState(a.signaturDaten?.name ?? "");
  const [rolle, setRolle] = useState(a.signaturDaten?.rolle ?? "");
  const [telefon, setTelefon] = useState(a.signaturDaten?.telefon ?? "");
  const [zugriff, setZugriff] = useState<Set<string>>(new Set(a.zugriff.map((p) => p.id)));
  const team = a.signaturDaten?.vorlage === "team";

  useEffect(() => {
    if (!a.mitSignatur) return;
    let weg = false;
    void signaturHolenAktion({ id: a.id, variante: "gross" }).then((r) => { if (!weg && r.ok) setVorschau({ html: r.html, code: r.code }); });
    return () => { weg = true; };
  }, [a.id, a.mitSignatur, a.signatur]);

  /** Merkt sich, welcher Knopf gerade läuft, damit er den Ladezustand zeigt und nichts doppelt ausgelöst wird */
  async function mit(name: string, f: () => Promise<void>) {
    setLauf(name);
    try {
      await f();
    } finally {
      setLauf(null);
    }
  }

  async function kopieren(variante: "gross" | "kompakt") {
    const r = await signaturHolenAktion({ id: a.id, variante });
    if (!r.ok) return setMeldung(r.fehler);
    try {
      // als HTML und als Text kopieren, damit man in Spark im HTML-Feld einfügen kann
      await navigator.clipboard.writeText(r.html);
      setMeldung(`Signatur ${r.code} kopiert. In Spark: Einstellungen → Signaturen → Signatur erstellen → HTML → einfügen.`);
    } catch {
      setMeldung("Kopieren nicht möglich (Browser-Recht fehlt). Bitte den Text unten von Hand markieren.");
    }
  }
  async function neuErzeugen() {
    const r = await signaturNeuAktion({ id: a.id, name, rolle, telefon });
    setMeldung(r.ok ? "Signatur neu erzeugt." : r.fehler);
    await neuLaden();
  }
  async function speichernZugriff() {
    const r = await zugriffSetzenAktion({ id: a.id, personIds: [...zugriff] });
    setMeldung(r.ok ? "Zugriff gespeichert." : r.fehler);
    await neuLaden();
  }
  async function erneut() {
    const r = await einrichtungErneutAktion({ id: a.id });
    if (!r.ok) return setMeldung(r.fehler);
    setLink(r.einrichtungsLink);
    setMeldung(r.mailGesendet ? "Einrichtungs-Mail gesendet." : "Die Mail konnte nicht verschickt werden. Gib den Link unten selbst weiter.");
  }
  async function loeschen() {
    const r = await adresseLoeschenAktion({ id: a.id });
    if (!r.ok) return setMeldung(r.fehler);
    await neuLaden();
    beiGeloescht();
  }
  async function anleitung() {
    const r = await geraeteHilfeAktion({ id: a.id });
    if (r.ok) setSpark(r.spark); else setMeldung(r.fehler);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <p className="nb">{ADRESS_ART_NAME[a.art]} · {STATUS_NAME[a.status]}{a.fehler ? ` · ${a.fehler}` : ""} · zuletzt abgeholt: {zeitText(a.zuletztAbgeholt)}</p>
      {meldung ? <div role="status" className="meldung">{meldung}</div> : null}
      {a.art === "alias" ? <p>Weiterleitung an {a.weiterleitung}. Eine Weiterleitung hat keine eigene Signatur und kein eigenes Postfach.</p> : (
        <>
          <fieldset className="pf-gruppe">
            <legend className="zt">Wer hat Zugriff</legend>
            {daten.verwaltungPersonen.map((p) => (
              <label key={p.id} className="pf-haken"><input type="checkbox" checked={zugriff.has(p.id)} onChange={(e) => setZugriff((alt) => { const n = new Set(alt); if (e.target.checked) n.add(p.id); else n.delete(p.id); return n; })} />{p.name}</label>
            ))}
            <Ladeknopf laedt={lauf === "zugriff"} disabled={lauf !== null} ladetext="Speichert …" onClick={() => void mit("zugriff", speichernZugriff)}>Zugriff speichern</Ladeknopf>
          </fieldset>

          <fieldset className="pf-gruppe">
            <legend className="zt">Signatur {team ? "H1 + H2" : "A1 + C2"}</legend>
            {vorschau ? <div className="pf-sig" role="img" aria-label={`Vorschau Signatur ${vorschau.code}`} dangerouslySetInnerHTML={{ __html: vorschau.html }} /> : <p className="nb">Keine Signatur.</p>}
            <label className="pf-lb">Name<input className="eing" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></label>
            <label className="pf-lb">{team ? "Zeile unter dem Namen" : "Rolle"}<input className="eing" value={rolle} maxLength={80} onChange={(e) => setRolle(e.target.value)} /></label>
            {team ? null : <label className="pf-lb">Telefon (optional)<input className="eing" value={telefon} maxLength={30} onChange={(e) => setTelefon(e.target.value)} /></label>}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Ladeknopf laedt={lauf === "neu"} disabled={lauf !== null} ladetext="Erzeugt …" onClick={() => void mit("neu", neuErzeugen)}>Signatur neu erzeugen</Ladeknopf>
              <Ladeknopf laedt={lauf === "gross"} disabled={lauf !== null} onClick={() => void mit("gross", () => kopieren("gross"))}>Signatur kopieren ({team ? "H1" : "A1"})</Ladeknopf>
              <Ladeknopf laedt={lauf === "kompakt"} disabled={lauf !== null} onClick={() => void mit("kompakt", () => kopieren("kompakt"))}>Kompakt kopieren ({team ? "H2" : "C2"})</Ladeknopf>
            </div>
            <p className="nb">Spark und Apple Mail speichern Signaturen selbst: einmal kopieren und dort einfügen. Beim Senden aus dem HQ kommt die Signatur automatisch.</p>
          </fieldset>

          <fieldset className="pf-gruppe">
            <legend className="zt">Einrichtung</legend>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <a className="kn" href={`/api/postfach/profil/${a.id}`} download>Apple-Mail-Profil laden</a>
              <Ladeknopf laedt={lauf === "spark"} disabled={lauf !== null} onClick={() => void mit("spark", anleitung)}>Spark-Anleitung zeigen</Ladeknopf>
              <Ladeknopf laedt={lauf === "mail"} disabled={lauf !== null} ladetext="Sendet …" onClick={() => void mit("mail", erneut)}>Einrichtungs-Mail erneut senden</Ladeknopf>
            </div>
            <p className="nb">Das Profil enthält kein Passwort; Apple Mail fragt beim Installieren danach.</p>
            {link ? <p className="nb">Link zum Weitergeben (gilt 7 Tage, einmal): <code className="pf-code">{link}</code></p> : null}
            {spark ? <pre className="pf-code pf-spark">{spark}</pre> : null}
          </fieldset>
        </>
      )}
      <fieldset className="pf-gruppe">
        <legend className="zt">Adresse löschen</legend>
        <p className="nb">{a.art === "alias" ? "Die Weiterleitung wird entfernt." : "Das Postfach und alle Mails darin werden unwiderruflich gelöscht."} Das Löschen steht im Protokoll.{a.art === "alias" ? "" : " Gespräche im HQ bleiben bestehen."}</p>
        <ZweistufigKnopf text="Adresse löschen" frage={`${a.adresse} wirklich löschen?`} laedt={lauf === "loeschen"} ausfuehren={() => void mit("loeschen", loeschen)} />
      </fieldset>
    </div>
  );
}

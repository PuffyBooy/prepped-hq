"use client";

import { useState } from "react";
import { ADRESS_ARTEN, ADRESS_ART_NAME, DOMAIN, lokalTeilFehler, type AdressArt } from "@/lib/postfach-regeln";
import type { SeitenDaten } from "@/lib/postfach-typen";
import type { AnlegenErgebnis } from "@/lib/postfach/adressen";
import { adresseAnlegenAktion } from "./aktionen";

const ART_HINWEIS: Record<AdressArt, string> = {
  persoenlich: "Eine Person, Signatur A1 + C2.",
  team: "Mehrere Personen teilen ein Postfach, Signatur H1 + H2 ohne Handynummer.",
  alias: "Kein eigenes Postfach: Mails an diese Adresse landen im Postfach des Ziels.",
};

/** Assistent „Neue Adresse“: 1 Adresse, 2 Signatur, 3 Anlegen (docs/MAIL.md). Ein Klick am Ende legt alles an. */
export function NeueAdresseAssistent({ daten, beiFertig, beiSchliessen }: { daten: SeitenDaten; beiFertig: () => Promise<void>; beiSchliessen: () => void }) {
  const [schritt, setSchritt] = useState(1);
  const [lokal, setLokal] = useState("");
  const [art, setArt] = useState<AdressArt>("persoenlich");
  const [personen, setPersonen] = useState<string[]>([]);
  const [ziel, setZiel] = useState("");
  const [name, setName] = useState("");
  const [rolle, setRolle] = useState("");
  const [telefon, setTelefon] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [ergebnis, setErgebnis] = useState<AnlegenErgebnis | null>(null);

  const postfaecher = daten.adressen.filter((a) => a.art !== "alias");
  const personenNamen = daten.verwaltungPersonen.filter((p) => personen.includes(p.id)).map((p) => p.name);

  function weiter() {
    setFehler(null);
    if (schritt === 1) {
      const f = lokalTeilFehler(lokal);
      if (f) return setFehler(f);
      if (daten.adressen.some((a) => a.adresse === `${lokal.trim().toLowerCase()}@${DOMAIN}`)) return setFehler(`${lokal.trim().toLowerCase()}@${DOMAIN} gibt es schon.`);
      if (art === "persoenlich" && personen.length !== 1) return setFehler("Bitte genau eine Person auswählen.");
      if (art === "team" && personen.length < 1) return setFehler("Bitte mindestens eine Person auswählen.");
      if (art === "alias" && !ziel) return setFehler("Bitte das Ziel der Weiterleitung auswählen.");
      if (art === "persoenlich" && !name) setName(personenNamen[0] ?? "");
      if (art === "team" && !name) setName("Prepped-Team");
      return setSchritt(art === "alias" ? 3 : 2);
    }
    if (schritt === 2) {
      if (!name.trim()) return setFehler("Bitte einen Namen für die Signatur angeben.");
      return setSchritt(3);
    }
  }

  async function anlegen() {
    setLaeuft(true);
    const a = await adresseAnlegenAktion({ lokal, art, personIds: art === "alias" ? [] : personen, ziel: art === "alias" ? ziel.replace(`@${DOMAIN}`, "") : undefined, signatur: art === "alias" ? undefined : { name, rolle, telefon } });
    setLaeuft(false);
    if (!a.ok) return setFehler(a.fehler);
    setErgebnis(a.ergebnis);
    await beiFertig();
  }

  if (ergebnis) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <p><strong>{ergebnis.adresse}</strong> ist angelegt.</p>
        {ergebnis.mailGesendet ? <p>Die Einrichtungs-Mail ist unterwegs. Das Passwort legt die Person selbst über den Link fest.</p> : null}
        {ergebnis.einrichtungsLink ? <p>Gib diesen Link selbst weiter (gilt 7 Tage, einmal): <code className="pf-code">{ergebnis.einrichtungsLink}</code></p> : null}
        {ergebnis.hinweise.map((h) => <div key={h} className="meldung">{h}</div>)}
        <p className="nb">Apple-Mail-Profil, Spark-Anleitung und „Signatur kopieren“ stehen unter der Adresse in der Tabelle.</p>
        <button type="button" className="kn voll" onClick={beiSchliessen}>Fertig</button>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <ol className="pf-schritte" aria-label="Schritte">
        {["1 Adresse", "2 Signatur", "3 Anlegen"].map((n, i) => <li key={n} aria-current={schritt === i + 1 ? "step" : undefined}>{n}</li>)}
      </ol>
      {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}
      {schritt === 1 ? (
        <>
          <label className="pf-lb">Adresse
            <span style={{ display: "flex", alignItems: "center", gap: 6 }}><input className="eing" style={{ maxWidth: 220 }} value={lokal} onChange={(e) => setLokal(e.target.value)} placeholder="vorname" data-autofokus /> @{DOMAIN}</span>
          </label>
          <fieldset className="pf-gruppe">
            <legend className="zt">Art</legend>
            {ADRESS_ARTEN.map((a) => (
              <label key={a} className="pf-haken pf-art"><input type="radio" name="art" checked={art === a} onChange={() => { setArt(a); setPersonen([]); }} /><span><strong>{ADRESS_ART_NAME[a]}</strong><br /><span className="nb">{ART_HINWEIS[a]}</span></span></label>
            ))}
          </fieldset>
          {art === "persoenlich" ? (
            <label className="pf-lb">Person (aus Team &amp; Zugänge)
              <select className="eing" value={personen[0] ?? ""} onChange={(e) => setPersonen(e.target.value ? [e.target.value] : [])}><option value="">wählen</option>{daten.verwaltungPersonen.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            </label>
          ) : null}
          {art === "team" ? (
            <fieldset className="pf-gruppe"><legend className="zt">Wer hat Zugriff (die erste Person legt das Passwort fest)</legend>
              {daten.verwaltungPersonen.map((p) => <label key={p.id} className="pf-haken"><input type="checkbox" checked={personen.includes(p.id)} onChange={(e) => setPersonen((alt) => (e.target.checked ? [...alt, p.id] : alt.filter((x) => x !== p.id)))} />{p.name}</label>)}
            </fieldset>
          ) : null}
          {art === "alias" ? (
            <label className="pf-lb">Weiterleiten an
              <select className="eing" value={ziel} onChange={(e) => setZiel(e.target.value)}><option value="">wählen</option>{postfaecher.map((a) => <option key={a.id} value={a.adresse}>{a.adresse}</option>)}</select>
            </label>
          ) : null}
        </>
      ) : null}
      {schritt === 2 ? (
        <>
          <p className="nb">Die Signatur entsteht aus der Vorlage {art === "team" ? "H1 (neue Mails) und H2 (Antworten)" : "A1 (neue Mails) und C2 (Antworten)"} des Prepped-Signatur-Pakets.</p>
          <label className="pf-lb">Name<input className="eing" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></label>
          <label className="pf-lb">{art === "team" ? "Zeile unter dem Namen (leer = Lernplattform für Schulen in Österreich)" : "Rolle, z. B. Gründer von Prepped"}<input className="eing" value={rolle} maxLength={80} onChange={(e) => setRolle(e.target.value)} /></label>
          {art === "team" ? null : <label className="pf-lb">Telefon (optional)<input className="eing" value={telefon} maxLength={30} onChange={(e) => setTelefon(e.target.value)} /></label>}
        </>
      ) : null}
      {schritt === 3 ? (
        <div className="pf-zusammen">
          <p><strong>{lokal.trim().toLowerCase()}@{DOMAIN}</strong> · {ADRESS_ART_NAME[art]}</p>
          <p className="nb">{art === "alias" ? `Weiterleitung an ${ziel}` : `Zugriff: ${personenNamen.join(", ")} · Signatur ${art === "team" ? "H1 + H2" : "A1 + C2"}`}</p>
          <p className="nb">Beim Anlegen passiert: {art === "alias" ? "Alias in Stalwart, Eintrag im Protokoll." : "Postfach in Stalwart, Absender bei Brevo, Signatur speichern, Zugriff und Eintrag in Team & Zugänge, Einrichtungs-Mail mit Link (ohne Passwort), Eintrag im Protokoll."}</p>
        </div>
      ) : null}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        {schritt > 1 ? <button type="button" className="kn" onClick={() => setSchritt(schritt === 3 && art === "alias" ? 1 : schritt - 1)}>Zurück</button> : <button type="button" className="kn" onClick={beiSchliessen}>Abbrechen</button>}
        {schritt < 3 ? <button type="button" className="kn voll" onClick={weiter}>Weiter</button> : <button type="button" className="kn voll" disabled={laeuft} onClick={() => void anlegen()}>Anlegen</button>}
      </div>
    </div>
  );
}

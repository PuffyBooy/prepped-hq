"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Ladeknopf } from "@/components/ladeknopf";
import { eigeneSignaturAktion, signaturHolenAktion } from "../postfach/aktionen";

export type SignaturAnzeige = { adresseId: string; adresse: string; name: string; rolle: string; telefon: string; gross: string };

/** „Meine Signatur“: Vorschau, Titel und Telefon selbst ergänzen, Code mit einem Klick kopieren (für Spark: Einstellungen → Signaturen → HTML). */
export function SignaturBereich({ signaturen }: { signaturen: SignaturAnzeige[] }) {
  return (
    <section className="flaeche" aria-labelledby="konto-signatur" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 14 }}>
      <div>
        <h2 id="konto-signatur" style={{ font: "700 14px var(--schrift-titel), 'Inter Tight', sans-serif", marginBottom: 4 }}>Meine Signatur</h2>
        <p className="nb" style={{ margin: 0 }}>
          So sieht deine Mail-Signatur aus. Ergänze Titel und Telefon, dann kopiere sie und füge sie in Spark ein: Einstellungen → Signaturen → Signatur erstellen → HTML.
        </p>
      </div>
      {signaturen.map((s) => <Eintrag key={s.adresseId} s={s} />)}
    </section>
  );
}

function Eintrag({ s }: { s: SignaturAnzeige }) {
  const router = useRouter();
  const [name, setName] = useState(s.name);
  const [rolle, setRolle] = useState(s.rolle);
  const [telefon, setTelefon] = useState(s.telefon);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [lauf, setLauf] = useState<string | null>(null);
  const geaendert = name !== s.name || rolle !== s.rolle || telefon !== s.telefon;

  async function mit(art: string, f: () => Promise<void>) {
    setLauf(art);
    try { await f(); } finally { setLauf(null); }
  }
  async function speichern() {
    const r = await eigeneSignaturAktion({ id: s.adresseId, name, rolle, telefon });
    setMeldung(r.ok ? "Gespeichert." : r.fehler);
    if (r.ok) router.refresh();
  }
  async function kopieren(variante: "gross" | "kompakt") {
    const r = await signaturHolenAktion({ id: s.adresseId, variante });
    if (!r.ok) return setMeldung(r.fehler);
    try {
      await navigator.clipboard.writeText(r.html);
      setMeldung(`Signatur ${r.code} kopiert. In Spark unter Einstellungen → Signaturen im HTML-Feld einfügen.`);
    } catch {
      setMeldung("Kopieren ging nicht (Browser-Recht fehlt).");
    }
  }

  return (
    <fieldset className="pf-gruppe">
      <legend className="zt">{s.adresse}</legend>
      {meldung ? <div role="status" className="meldung">{meldung}</div> : null}
      <div className="pf-sig" role="img" aria-label={`Vorschau Signatur ${s.adresse}`} dangerouslySetInnerHTML={{ __html: s.gross }} />
      <label className="pf-lb">Name<input className="eing" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></label>
      <label className="pf-lb">Titel, z. B. „Head of Design“<input className="eing" value={rolle} maxLength={80} onChange={(e) => setRolle(e.target.value)} /></label>
      <label className="pf-lb">Telefon (optional)<input className="eing" value={telefon} maxLength={30} onChange={(e) => setTelefon(e.target.value)} /></label>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <Ladeknopf laedt={lauf === "speichern"} disabled={lauf !== null || !geaendert} ladetext="Speichert …" onClick={() => void mit("speichern", speichern)}>Speichern</Ladeknopf>
        <Ladeknopf laedt={lauf === "gross"} disabled={lauf !== null || geaendert} onClick={() => void mit("gross", () => kopieren("gross"))}>Signatur kopieren (neue Mails)</Ladeknopf>
        <Ladeknopf laedt={lauf === "kompakt"} disabled={lauf !== null || geaendert} onClick={() => void mit("kompakt", () => kopieren("kompakt"))}>Kompakt kopieren (Antworten)</Ladeknopf>
      </div>
      {geaendert ? <p className="nb">Erst speichern, dann kopieren.</p> : null}
    </fieldset>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Seitenpanel } from "@/components/dialog";
import { Ladeknopf } from "@/components/ladeknopf";
import { Status } from "@/components/status";
import { ZweistufigKnopf } from "@/components/zweistufig";
import { datumFuerFeld, datumKurz, datumZeit } from "@/lib/datum";
import { passwortLinkAktion, personAbmeldenAktion, personBearbeitenAktion, socialSelbstFreigebenAktion, personSperrenAktion, personZfaAktion, zugangWiederherstellenAktion } from "./aktionen";
import type { TeamDaten } from "./daten";

type Mitglied = TeamDaten["mitglieder"][number];

/**
 * Eine Person verwalten: Name und Anmelde-Mail, Passwort zurücksetzen, vorübergehend sperren, Geräte abmelden, zweiten Faktor zurücksetzen.
 * Die Rolle und „Zugriff bis“ stehen weiter in der Tabelle. Der Owner und das eigene Konto sind hier nur zum Ansehen.
 */
export function PersonPanel({ m, daten, darfAendern, beiSchliessen }: { m: Mitglied | undefined; daten: TeamDaten; darfAendern: boolean; beiSchliessen: () => void }) {
  return (
    <Seitenpanel offen={Boolean(m)} beiSchliessen={beiSchliessen} titel={m?.name ?? "Person"}>
      {m ? <Inhalt key={m.id} m={m} daten={daten} darfAendern={darfAendern} /> : null}
    </Seitenpanel>
  );
}

function Inhalt({ m, daten, darfAendern }: { m: Mitglied; daten: TeamDaten; darfAendern: boolean }) {
  const router = useRouter();
  const id = useId();
  const [name, setName] = useState(m.name);
  const [email, setEmail] = useState(m.email);
  const [bis, setBis] = useState("");
  const [lauf, setLauf] = useState<string | null>(null);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);

  const fest = m.rolleSchluessel === "owner" || m.id === daten.ichId || (m.rolleSchluessel === "admin" && !daten.istOwner);
  const darf = darfAendern && !fest;
  const gesperrt = m.status !== "aktiv";

  async function mit(was: string, f: () => Promise<{ ok: true; text?: string } | { ok: false; fehler: string }>) {
    setLauf(was);
    setFehler(null);
    setMeldung(null);
    const a = await f();
    setLauf(null);
    if (a.ok) setMeldung(a.text ?? "Gespeichert.");
    else setFehler(a.fehler);
    router.refresh();
  }

  async function linkErzeugen(mailen: boolean) {
    await mit(mailen ? "link-mail" : "link", async () => {
      const a = await passwortLinkAktion({ kontoId: m.id, mailen });
      if (!a.ok) return a;
      setLink(a.link);
      return { ok: true as const, text: mailen ? (a.mailGesendet ? `Link ist per Mail an ${m.email} unterwegs. Er gilt ${a.minuten} Minuten und nur einmal.` : "Die Mail konnte nicht verschickt werden. Gib den Link unten selbst weiter.") : `Link erzeugt. Er gilt ${a.minuten} Minuten und nur einmal.` };
    });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <p className="nb" style={{ margin: 0 }}>
        {m.rolleName ?? "ohne Rolle"} · <Status art={gesperrt ? "kritisch" : "ok"}>{gesperrt ? (m.gesperrtBis ? `gesperrt bis ${datumKurz(m.gesperrtBis)}` : "gesperrt") : "aktiv"}</Status> · zuletzt aktiv: {m.zuletzt ? datumZeit(m.zuletzt) : "noch nie"} · {m.geraete} {m.geraete === 1 ? "Gerät" : "Geräte"} angemeldet
      </p>
      {fest ? <p className="nb" style={{ margin: 0 }}>{m.id === daten.ichId ? "Das ist dein Konto. Passwort und Sicherheit änderst du unter „Mein Konto“." : "Dieses Konto kann hier nicht geändert werden."}</p> : null}
      {meldung ? <div role="status" className="meldung">{meldung}</div> : null}
      {fehler ? <div role="alert" className="meldung fehler-meldung">{fehler}</div> : null}

      <form style={{ display: "flex", flexDirection: "column", gap: 8 }} onSubmit={(e) => { e.preventDefault(); void mit("bearbeiten", () => personBearbeitenAktion({ kontoId: m.id, name, email })); }}>
        <h3 style={{ margin: 0, fontSize: 13 }}>Name und Anmelde-Mail</h3>
        <label htmlFor={`${id}-name`}>Name</label>
        <input id={`${id}-name`} className="eing" value={name} maxLength={80} disabled={!darf} onChange={(e) => setName(e.target.value)} />
        <label htmlFor={`${id}-mail`}>E-Mail zum Anmelden</label>
        <input id={`${id}-mail`} className="eing" type="email" value={email} maxLength={200} disabled={!darf} onChange={(e) => setEmail(e.target.value)} />
        {darf ? <div><Ladeknopf type="submit" laedt={lauf === "bearbeiten"} disabled={lauf !== null || (name === m.name && email === m.email)}>Speichern</Ladeknopf></div> : null}
      </form>

      {darf && daten.istOwner && m.rolleSchluessel !== "extern" ? (
        <section style={{ display: "flex", flexDirection: "column", gap: 8 }} aria-label="Social Media">
          <h3 style={{ margin: 0, fontSize: 13 }}>Social Media: selbst freigeben und posten</h3>
          <p className="nb" style={{ margin: 0 }}>Erlaubt, kann {m.name} Posts ohne dich freigeben. Sie gehen dann gleich an Buffer oder YouTube und erscheinen zum geplanten Termin. Du bekommst jedes Mal eine Meldung, und alles steht im Protokoll. Die Person braucht dafür das Recht „Social Media“ (voll).</p>
          <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input type="checkbox" checked={m.socialSelbstFreigeben} disabled={lauf !== null} onChange={(e) => void mit("social", async () => { const a = await socialSelbstFreigebenAktion({ kontoId: m.id, an: e.target.checked }); return a.ok ? { ok: true as const, text: e.target.checked ? `${m.name} darf Social-Posts selbst freigeben.` : "Selbst-Freigabe entzogen." } : a; })} />
            Darf Social-Posts selbst freigeben
          </label>
        </section>
      ) : null}

      {darf ? (
        <>
          <section style={{ display: "flex", flexDirection: "column", gap: 8 }} aria-label="Passwort">
            <h3 style={{ margin: 0, fontSize: 13 }}>Passwort zurücksetzen</h3>
            <p className="nb" style={{ margin: 0 }}>Erzeugt einen Link zum Neu-Festlegen (30 Minuten, einmal). Du kannst ihn kopieren oder der Person per Mail schicken. Die Person behält ihr altes Passwort, bis sie ein neues festlegt.</p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Ladeknopf laedt={lauf === "link"} disabled={lauf !== null || gesperrt} onClick={() => void linkErzeugen(false)}>Link erzeugen</Ladeknopf>
              <Ladeknopf laedt={lauf === "link-mail"} disabled={lauf !== null || gesperrt} onClick={() => void linkErzeugen(true)}>Link per Mail senden</Ladeknopf>
            </div>
            {gesperrt ? <p className="nb" style={{ margin: 0 }}>Das Konto ist gesperrt. Gib es zuerst frei.</p> : null}
            {link ? (
              <>
                <label className="nur-screenreader" htmlFor={`${id}-link`}>Passwort-Link</label>
                <input id={`${id}-link`} className="eing" readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
                <div><button type="button" className="kn" onClick={() => void navigator.clipboard.writeText(link).then(() => setMeldung("Link kopiert."), () => setFehler("Kopieren hat nicht geklappt. Markiere den Link von Hand."))}>Link kopieren</button></div>
              </>
            ) : null}
          </section>

          <section style={{ display: "flex", flexDirection: "column", gap: 8 }} aria-label="Sperre">
            <h3 style={{ margin: 0, fontSize: 13 }}>Zugang sperren</h3>
            {gesperrt ? (
              <div><Ladeknopf laedt={lauf === "frei"} disabled={lauf !== null} onClick={() => void mit("frei", async () => { const a = await zugangWiederherstellenAktion({ kontoId: m.id }); return a.ok ? { ok: true as const, text: "Das Konto ist wieder frei." } : a; })}>Wieder freigeben</Ladeknopf></div>
            ) : (
              <>
                <p className="nb" style={{ margin: 0 }}>Alle Geräte werden sofort abgemeldet. Ohne Datum gilt die Sperre, bis du sie aufhebst. Mit Datum hebt sie sich nach diesem Tag selbst auf.</p>
                <label htmlFor={`${id}-bis`}>Gesperrt bis (optional)</label>
                <input id={`${id}-bis`} className="eing" type="date" value={bis} min={datumFuerFeld(new Date().toISOString())} onChange={(e) => setBis(e.target.value)} style={{ maxWidth: 180 }} />
                <div><ZweistufigKnopf text={bis ? "Vorübergehend sperren" : "Sperren"} frage="Wirklich sperren?" laedt={lauf === "sperren"} ausfuehren={() => void mit("sperren", async () => { const a = await personSperrenAktion({ kontoId: m.id, bis: bis || null }); return a.ok ? { ok: true as const, text: bis ? `Gesperrt bis ${datumKurz(new Date(`${bis}T12:00:00`).toISOString())}.` : "Gesperrt." } : a; })} /></div>
              </>
            )}
          </section>

          <section style={{ display: "flex", flexDirection: "column", gap: 8 }} aria-label="Sicherheit">
            <h3 style={{ margin: 0, fontSize: 13 }}>Sicherheit</h3>
            <p className="nb" style={{ margin: 0 }}>2FA: {m.zfa ? "an" : "aus"}. Zurücksetzen löscht Authenticator-App, Ersatzcodes und Passkeys; die Person richtet sie danach neu ein.</p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <ZweistufigKnopf text="Auf allen Geräten abmelden" frage="Wirklich abmelden?" laedt={lauf === "abmelden"} ausfuehren={() => void mit("abmelden", async () => { const a = await personAbmeldenAktion({ kontoId: m.id }); return a.ok ? { ok: true as const, text: `${a.geraete} ${a.geraete === 1 ? "Gerät" : "Geräte"} abgemeldet.` } : a; })} />
              <ZweistufigKnopf text="2FA zurücksetzen" frage="Wirklich zurücksetzen?" laedt={lauf === "zfa"} ausfuehren={() => void mit("zfa", async () => { const a = await personZfaAktion({ kontoId: m.id }); return a.ok ? { ok: true as const, text: "Zweiter Faktor und Passkeys wurden zurückgesetzt." } : a; })} />
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}

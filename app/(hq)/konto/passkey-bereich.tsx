"use client";

import { ZweistufigKnopf } from "@/components/zweistufig";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { authClient } from "@/lib/auth-client";

/** Passkeys (Fingerabdruck, Gesicht, Geräte-PIN): anlegen, auflisten, entfernen. Ein Passkey zählt als zweiter Faktor. */
export function PasskeyBereich() {
  const router = useRouter();
  const id = useId();
  const liste = authClient.useListPasskeys();
  const [name, setName] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  const [laedt, setLaedt] = useState(false);

  async function anlegen(e: React.FormEvent) {
    e.preventDefault();
    setFehler(null);
    setLaedt(true);
    const antwort = await authClient.passkey.addPasskey({ name: name.trim() || undefined });
    setLaedt(false);
    if (antwort?.error) {
      setFehler("Der Passkey konnte nicht angelegt werden. Bitte versuche es noch einmal.");
      return;
    }
    setName("");
    router.refresh();
  }

  async function entfernen(passkeyId: string) {
    setFehler(null);
    const antwort = await authClient.passkey.deletePasskey({ id: passkeyId });
    if (antwort.error) {
      setFehler("Der Passkey konnte nicht entfernt werden.");
      return;
    }
    router.refresh();
  }

  const passkeys = liste.data ?? [];
  return (
    <section className="flaeche" aria-labelledby={`${id}-t`} style={{ padding: 14, display: "flex", flexDirection: "column", gap: 12 }}>
      <div>
        <h2 id={`${id}-t`} style={{ font: "700 14px var(--schrift-titel), 'Inter Tight', sans-serif" }}>
          Passkeys
        </h2>
        <p className="nb" style={{ margin: "4px 0 0" }}>
          Anmelden ohne Passwort, mit Fingerabdruck, Gesicht oder Geräte-PIN. Ein Passkey zählt als zweiter Faktor.
        </p>
      </div>
      {fehler ? (
        <div role="alert" className="meldung fehler-meldung">
          {fehler}
        </div>
      ) : null}
      {liste.isPending ? <p className="nb" style={{ margin: 0 }}>Lädt …</p> : null}
      {!liste.isPending && passkeys.length === 0 ? <p className="nb" style={{ margin: 0 }}>Noch kein Passkey angelegt. Lege unten einen an, dann brauchst du am Gerät kein Passwort mehr.</p> : null}
      {passkeys.length > 0 ? (
        <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column" }}>
          {passkeys.map((p) => (
            <li key={p.id} style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 40, borderBottom: "1px solid var(--ln)" }}>
              <span style={{ flex: 1 }}>{p.name || "Passkey"}</span>
              <span className="nb">{p.createdAt ? new Intl.DateTimeFormat("de-AT", { timeZone: "Europe/Vienna", dateStyle: "medium" }).format(new Date(p.createdAt)) : ""}</span>
              <ZweistufigKnopf text="Entfernen" frage="Wirklich entfernen?" laedt={laedt} ariaLabel={`Passkey ${p.name || ""} entfernen`} ausfuehren={() => void entfernen(p.id)} />
            </li>
          ))}
        </ul>
      ) : null}
      <form onSubmit={anlegen} style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "flex-end" }}>
        <div className="feld" style={{ flex: "1 1 220px", maxWidth: 320 }}>
          <label htmlFor={`${id}-name`}>Name des Geräts (optional)</label>
          <input id={`${id}-name`} className="eing" placeholder="z. B. MacBook" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <button type="submit" className="kn" disabled={laedt}>
          Passkey anlegen
        </button>
      </form>
    </section>
  );
}

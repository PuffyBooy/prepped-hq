"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { authClient } from "@/lib/auth-client";

/**
 * Passwort vergessen: gibt immer dieselbe Antwort („falls es ein Konto gibt …“), egal ob es die Adresse gibt
 * (so lässt sich nicht herausfinden, wer im Team ist). Die Mail geht über das Brevo-Relay (lib/mail.ts).
 */
export function VergessenFormular() {
  const id = useId();
  const [mail, setMail] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  const [gesendet, setGesendet] = useState(false);
  const [laedt, setLaedt] = useState(false);

  async function senden(e: React.FormEvent) {
    e.preventDefault();
    setFehler(null);
    const eingabe = mail.trim().toLowerCase();
    if (!eingabe) {
      setFehler("Bitte gib deine E-Mail-Adresse ein.");
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(eingabe)) {
      setFehler("Das sieht nicht wie eine E-Mail-Adresse aus.");
      return;
    }
    setLaedt(true);
    const antwort = await authClient.requestPasswordReset({ email: eingabe, redirectTo: "/passwort-neu" });
    setLaedt(false);
    if (antwort.error?.status === 429) {
      setFehler("Zu viele Versuche. Bitte warte ein paar Minuten.");
      return;
    }
    setMail(eingabe);
    setGesendet(true);
  }

  if (gesendet) {
    return (
      <>
        <div className="feld" style={{ gap: 8 }}>
          <h1>Wir haben dir einen Link geschickt</h1>
          <p className="untertitel">
            Falls es für {mail} ein Team-Konto gibt, kommt in den nächsten Minuten eine Mail. Der Link gilt 30 Minuten. Nichts angekommen? Schau im Spam-Ordner oder frag Alex.
          </p>
        </div>
        <Link href="/anmelden" className="kn gross">
          Zurück zur Anmeldung
        </Link>
      </>
    );
  }

  return (
    <form onSubmit={senden} noValidate style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="feld" style={{ gap: 4 }}>
        <h1>Passwort vergessen</h1>
        <p className="untertitel">Gib deine Team-Adresse ein. Wir schicken dir einen Link zum Zurücksetzen.</p>
      </div>
      {fehler ? (
        <div role="alert" className="meldung fehler-meldung">
          {fehler}
        </div>
      ) : null}
      <div className="feld">
        <label htmlFor={`${id}-mail`}>E-Mail</label>
        <input id={`${id}-mail`} className="eing gross" type="email" autoComplete="username" placeholder="name@prepped.at" value={mail} onChange={(e) => setMail(e.target.value)} />
      </div>
      <button type="submit" className="kn voll gross" disabled={laedt}>
        Link schicken
      </button>
      <Link href="/anmelden" className="linkknopf">
        Zurück zur Anmeldung
      </Link>
    </form>
  );
}

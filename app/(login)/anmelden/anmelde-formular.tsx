"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { deutsch } from "./anmelde-text";
import { CodeSchritt } from "./code-schritt";

/** Anmelden mit E-Mail + Passwort oder Passkey. Hat das Konto 2FA, folgt Schritt 2 (CodeSchritt). */
export function AnmeldeFormular({ weiter = null }: { weiter?: string | null }) {
  const router = useRouter();
  const id = useId();
  const [codeSchritt, setCodeSchritt] = useState(false);
  const [mail, setMail] = useState("");
  const [passwort, setPasswort] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  const [laedt, setLaedt] = useState(false);

  /** Nach der Anmeldung: neu laden, damit der Server die Sitzung sieht, dann zur Startseite */
  function fertig() {
    router.push(weiter ?? "/");
    router.refresh();
  }

  async function anmelden(e: React.FormEvent) {
    e.preventDefault();
    setFehler(null);
    if (!mail.trim() || !passwort) {
      setFehler("Bitte gib E-Mail und Passwort ein.");
      return;
    }
    setLaedt(true);
    const email = mail.trim().toLowerCase();
    let antwort = await authClient.signIn.email({ email, password: passwort });
    // Aus Passwortmanagern (und eingebetteten Browsern, z. B. in ChatGPT) kommen manchmal Leerzeichen oder ein Zeilenende
    // mit. Wenn das Passwort nur deswegen abgelehnt wurde, versuchen wir es einmal ohne. Ein Treffer zählt nur bei genau diesem Passwort.
    if (antwort.error?.code === "INVALID_EMAIL_OR_PASSWORD" && passwort !== passwort.trim() && passwort.trim()) {
      antwort = await authClient.signIn.email({ email, password: passwort.trim() });
    }
    setLaedt(false);
    if (antwort.error) {
      setPasswort("");
      setFehler(deutsch(antwort.error, "Die Anmeldung hat nicht geklappt. Bitte versuche es noch einmal."));
      return;
    }
    // Mit 2FA fragt better-auth zuerst nach dem Code (Antwort „twoFactorRedirect“)
    if ((antwort.data as { twoFactorRedirect?: boolean } | null)?.twoFactorRedirect) {
      setCodeSchritt(true);
      return;
    }
    fertig();
  }

  async function perPasskey() {
    setFehler(null);
    setLaedt(true);
    const antwort = await authClient.signIn.passkey();
    setLaedt(false);
    if (antwort?.error) {
      setFehler("Die Anmeldung mit Passkey hat nicht geklappt. Du kannst es mit dem Passwort versuchen.");
      return;
    }
    if (antwort) fertig();
  }

  if (codeSchritt) {
    return <CodeSchritt beiFertig={fertig} beiZurueck={() => { setCodeSchritt(false); setPasswort(""); }} />;
  }

  return (
    <form onSubmit={anmelden} noValidate style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="feld" style={{ gap: 4 }}>
        <h1>Anmelden</h1>
        <p className="untertitel">Mit deinem Prepped-Team-Konto.</p>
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
      <div className="feld">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <label htmlFor={`${id}-pw`}>Passwort</label>
          <Link href="/passwort-vergessen" className="linkknopf" style={{ fontSize: 12 }}>
            Passwort vergessen?
          </Link>
        </div>
        <input id={`${id}-pw`} className="eing gross" type="password" autoComplete="current-password" value={passwort} onChange={(e) => setPasswort(e.target.value)} />
      </div>
      <button type="submit" className="kn voll gross" disabled={laedt}>
        Anmelden
      </button>
      <div className="zeile-getrennt">oder</div>
      <button type="button" className="kn gross" disabled={laedt} onClick={perPasskey}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="8" cy="9" r="4" />
          <path d="M2 21v-1a6 6 0 0 1 9-5.2" />
          <circle cx="17" cy="15" r="2.5" />
          <path d="M17 17.5V22m0-2h2" />
        </svg>
        Mit Passkey anmelden
      </button>
    </form>
  );
}

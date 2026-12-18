import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { ThemeUmschalter } from "@/components/theme-umschalter";

/** Gemeinsamer Rahmen für Anmelden, Einladung, Passwort vergessen: Logo, Karte, Fußzeile (docs/SEITEN.md, „Anmelden“) */
export function LoginRahmen({ children }: { children: ReactNode }) {
  return (
    <div className="login">
      <a href="#inhalt" className="sprunglink">
        Zum Inhalt springen
      </a>
      <div className="login-theme">
        <ThemeUmschalter />
      </div>
      <main id="inhalt" className="login-haupt" tabIndex={-1}>
        <div className="login-logo">
          <Logo hoehe={36} schlicht />
          <span className="nur-screenreader">Prepped HQ</span>
        </div>
        <section className="login-karte">{children}</section>
      </main>
      <footer className="login-fuss">team.prepped.at · nur für das Prepped-Team · getrennt von Prepped-Konten</footer>
    </div>
  );
}

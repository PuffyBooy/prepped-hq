import { LoginRahmen } from "@/components/login-rahmen";
import { einrichtungPruefen } from "@/lib/postfach/adressen";
import { EinrichtenFormular } from "./einrichten-formular";

export const metadata = { title: "Mail-Passwort festlegen" };
export const dynamic = "force-dynamic";

/** Einmal-Link aus der Einrichtungs-Mail (ohne HQ-Anmeldung): Die Person legt das Passwort ihres neuen Postfachs selbst fest. */
export default async function MailEinrichten({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const info = await einrichtungPruefen(token);
  return (
    <LoginRahmen>
      {info ? (
        <EinrichtenFormular token={token} adresse={info.adresse} />
      ) : (
        <div className="feld" style={{ gap: 8 }}>
          <h1>Link nicht gültig</h1>
          <p className="untertitel">Dieser Link ist abgelaufen oder wurde schon benutzt. Bitte lass dir im HQ eine neue Einrichtungs-Mail schicken.</p>
        </div>
      )}
    </LoginRahmen>
  );
}

import Link from "next/link";
import { LoginRahmen } from "@/components/login-rahmen";
import { einladungPruefen } from "@/lib/team/einladungen";
import { EinladungFormular } from "./einladung-formular";

export const metadata = { title: "Einladung" };
export const dynamic = "force-dynamic";

export default async function Einladung({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const info = await einladungPruefen(token);

  if (!info) {
    // Abgelaufen, benutzt oder falsch: immer dieselbe Meldung (kein Verraten, warum)
    return (
      <LoginRahmen>
        <div className="feld" style={{ gap: 8 }}>
          <h1>Diese Einladung gilt nicht mehr</h1>
          <p className="untertitel">Der Link ist abgelaufen oder wurde schon benutzt. Frag Alex nach einer neuen Einladung.</p>
        </div>
        <Link href="/anmelden" className="kn gross">
          Zur Anmeldung
        </Link>
      </LoginRahmen>
    );
  }

  const tage = info.resttage;
  return (
    <LoginRahmen>
      <EinladungFormular
        token={token}
        mail={info.mail}
        rolle={info.rolleName}
        einlader={info.einladerName}
        tage={tage}
        bis={info.bis ? new Intl.DateTimeFormat("de-AT", { timeZone: "Europe/Vienna", dateStyle: "medium" }).format(info.bis) : null}
      />
    </LoginRahmen>
  );
}

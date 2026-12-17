import Link from "next/link";
import { redirect } from "next/navigation";
import { Seitenkopf } from "@/components/seitenkopf";
import { Seitenrahmen } from "@/components/seitenrahmen";
import { darf, hatZweitenFaktor } from "@/lib/rechte";
import { ersteErlaubteSeite, seitenZugriff, zugriffOderAnmelden } from "@/lib/sitzung";

export const metadata = { title: "Heute" };
export const dynamic = "force-dynamic";

// Der Inhalt von „Heute“ kommt in Etappe 2. Bis dahin: Begrüßung und der Hinweis „Richte 2FA ein (freiwillig)“
// (docs/SEITEN.md, „Anmelden“: nach dem Login ohne 2FA).
export default async function Heute() {
  // Wer „Heute“ nicht sehen darf (z. B. Externe), landet auf der ersten Seite, die er sehen darf – nicht auf „Kein Zugriff“
  const ich = await zugriffOderAnmelden();
  if (!darf(ich, "heute", "lesen")) redirect(ersteErlaubteSeite(ich));
  const z = await seitenZugriff("heute");
  const vorname = z.konto.name.split(" ")[0];
  return (
    <Seitenrahmen seite="Heute">
      <Seitenkopf titel="Heute" satz={`Hallo ${vorname}. Die Seiten kommen Etappe für Etappe dazu.`} />
      {hatZweitenFaktor(z) ? null : (
        <div className="inhalt">
          <div className="tipp" role="status">
            <strong>Tipp: Richte 2FA ein (freiwillig)</strong>
            <p>Mit einer Authenticator-App oder einem Passkey ist dein Konto besser geschützt. Dauert etwa eine Minute.</p>
            <div className="tipp-aktionen">
              <Link href="/konto" className="linkknopf">
                Jetzt einrichten
              </Link>
            </div>
          </div>
        </div>
      )}
    </Seitenrahmen>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { Seitenrahmen } from "@/components/seitenrahmen";
import { meineAufgabenHeute } from "@/lib/aufgaben/heute";
import { wienerTag } from "@/lib/datum";
import { meineFristenHeute } from "@/lib/fristen/heute";
import { brauchtDich, teamFuerHeute, verlauf } from "@/lib/heute";
import { begruessung, heuteSatz, vorname } from "@/lib/heute-regeln";
import { darf, hatZweitenFaktor } from "@/lib/rechte";
import { ersteErlaubteSeite, seitenZugriff, zugriffOderAnmelden } from "@/lib/sitzung";
import { BrauchtDich } from "./braucht-dich";
import { FristenHeute } from "./fristen-heute";
import { MeineAufgabenHeute } from "./meine-aufgaben-heute";
import { NeuDialog } from "./neu-dialog";
import { TeamOnline } from "./team-online";

export const metadata = { title: "Heute" };
export const dynamic = "force-dynamic";

/**
 * Heute (docs/SEITEN.md): Begrüßung mit Satz, „Braucht dich“, Team online, Verlauf, „+ Neu“, dazu der Hinweis
 * „Richte 2FA ein (freiwillig)“. Aufgaben, Termine und die Kennzahlen-Leiste gibt es erst mit Etappe 4, 5 und 6;
 * die Seite sagt das ehrlich (Platzhalter), statt Beispielzahlen zu erfinden.
 */
export default async function Heute() {
  // Wer „Heute“ nicht sehen darf (z. B. Externe), landet auf der ersten Seite, die er sehen darf – nicht auf „Kein Zugriff“
  const ich = await zugriffOderAnmelden();
  if (!darf(ich, "heute", "lesen")) redirect(ersteErlaubteSeite(ich));
  const z = await seitenZugriff("heute");

  const jetzt = new Date();
  const [braucht, team, ereignisse, aufgabenHeute, fristenHeute] = await Promise.all([brauchtDich(z, jetzt), teamFuerHeute(z, jetzt), verlauf(z), meineAufgabenHeute(z, jetzt), meineFristenHeute(z, jetzt)]);

  return (
    <Seitenrahmen seite="Heute">
      <div className="seitenkopf">
        <h1>
          {begruessung(jetzt)}, {vorname(z.konto.name)}.
        </h1>
        <p>{heuteSatz(braucht.length)}</p>
      </div>
      <NeuDialog darfEinladen={darf(z, "team", "schreiben")} darfChat={darf(z, "chat", "lesen")} darfAufgabe={darf(z, "aufgaben", "schreiben")} />

      {hatZweitenFaktor(z) ? null : (
        <div className="inhalt" style={{ paddingBottom: 0 }}>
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

      <div className="inhalt">
        <section className="flaeche" aria-labelledby="h-zahlen">
          <div className="abschnitt-kopf">
            <h2 id="h-zahlen">Prepped gerade</h2>
          </div>
          <p className="bald" style={{ margin: 0 }}>
            Die Kennzahlen (Registrierungen, aktive Nutzer:innen, KI-Kosten) kommen mit Etappe 6, wenn das HQ an Prepped angebunden ist.
          </p>
        </section>

        <div className="heute-spalten">
          <div className="heute-links">
            <BrauchtDich items={braucht} darfTeam={darf(z, "team", "lesen")} />
            <MeineAufgabenHeute daten={aufgabenHeute} heute={wienerTag(jetzt)} darfAufgaben={darf(z, "aufgaben", "lesen")} />
            <FristenHeute daten={fristenHeute} heute={wienerTag(jetzt)} />
          </div>
          <div className="heute-rechts">
            <section className="flaeche" aria-labelledby="h-termine">
              <div className="abschnitt-kopf">
                <h2 id="h-termine">Kalender</h2>
              </div>
              <p className="bald" style={{ margin: 0 }}>Termine gibt es ab Etappe 5.</p>
            </section>
            <TeamOnline team={team} verlauf={ereignisse} jetztIso={jetzt.toISOString()} />
          </div>
        </div>
      </div>
    </Seitenrahmen>
  );
}

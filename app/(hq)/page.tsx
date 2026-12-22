import Link from "next/link";
import { redirect } from "next/navigation";
import { ErsteSchritte } from "@/components/erste-schritte";
import { Seitenrahmen } from "@/components/seitenrahmen";
import { gesehenListe } from "@/lib/hinweise";
import { ersteSchritte } from "@/lib/hinweise-regeln";
import { sichtbareBereiche } from "@/lib/rechte-regeln";
import { berichtHeute } from "@/lib/bericht/heute";
import { meineAufgabenHeute } from "@/lib/aufgaben/heute";
import { wienerTag } from "@/lib/datum";
import { meineFristenHeute } from "@/lib/fristen/heute";
import { termineHeute } from "@/lib/kalender/lesen";
import { brauchtDich, teamFuerHeute, verlauf } from "@/lib/heute";
import { heuteKennzahlen, heuteZeitraumVon } from "@/lib/heute-kennzahlen";
import { begruessung, heuteSatz, vorname } from "@/lib/heute-regeln";
import { darf, hatZweitenFaktor } from "@/lib/rechte";
import { ersteErlaubteSeite, seitenZugriff, zugriffOderAnmelden } from "@/lib/sitzung";
import { BerichtHeute } from "./bericht-heute";
import { BrauchtDich } from "./braucht-dich";
import { FristenHeute } from "./fristen-heute";
import { KennzahlenHeute } from "./kennzahlen-heute";
import { MeineAufgabenHeute } from "./meine-aufgaben-heute";
import { NeuDialog } from "./neu-dialog";
import { TeamOnline } from "./team-online";
import { TermineHeute } from "./termine-heute";

export const metadata = { title: "Heute" };
export const dynamic = "force-dynamic";

/**
 * Heute (docs/SEITEN.md): Begrüßung mit Satz, „Braucht dich“, Team online, Verlauf, „+ Neu“, dazu der Hinweis
 * „Richte 2FA ein (freiwillig)“. Die Kennzahlen-Leiste „Prepped gerade“ (Etappe 6) zeigt
 * echte Summen aus Prepped oder einen ruhigen Hinweis „Prepped nicht verbunden“, nie erfundene Zahlen.
 */
export default async function Heute({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // Wer „Heute“ nicht sehen darf (z. B. Externe), landet auf der ersten Seite, die er sehen darf – nicht auf „Kein Zugriff“
  const ich = await zugriffOderAnmelden();
  if (!darf(ich, "heute", "lesen")) redirect(ersteErlaubteSeite(ich));
  const z = await seitenZugriff("heute");

  const jetzt = new Date();
  const gesehen = await gesehenListe(z.konto.id);
  const schritte = gesehen.has("erste-schritte") ? [] : ersteSchritte({ hatZweitenFaktor: hatZweitenFaktor(z), gesehen, bereiche: sichtbareBereiche(z.lage) });
  const sp = await searchParams;
  const [braucht, team, ereignisse, aufgabenHeute, fristenHeute, termine, kennzahlen, bericht] = await Promise.all([brauchtDich(z, jetzt), teamFuerHeute(z, jetzt), verlauf(z), meineAufgabenHeute(z, jetzt), meineFristenHeute(z, jetzt), termineHeute(z, jetzt), heuteKennzahlen(z, heuteZeitraumVon(Array.isArray(sp.zeitraum) ? sp.zeitraum[0] : sp.zeitraum)), berichtHeute(z)]);

  return (
    <Seitenrahmen seite="Heute">
      <div className="seitenkopf">
        <h1>
          {begruessung(jetzt)}, {vorname(z.konto.name)}.
        </h1>
        <p>{heuteSatz(braucht.length)}</p>
      </div>
      <NeuDialog darfEinladen={darf(z, "team", "schreiben")} darfChat={darf(z, "chat", "lesen")} darfAufgabe={darf(z, "aufgaben", "schreiben")} darfTermin={termine.darfSchreiben} />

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
        <ErsteSchritte schritte={schritte} />
        {kennzahlen ? <KennzahlenHeute daten={kennzahlen} darfZahlen={darf(z, "zahlen", "lesen")} /> : null}

        <div className="heute-spalten">
          <div className="heute-links">
            <BrauchtDich items={braucht} darfTeam={darf(z, "team", "lesen")} />
            <MeineAufgabenHeute daten={aufgabenHeute} heute={wienerTag(jetzt)} darfAufgaben={darf(z, "aufgaben", "lesen")} />
            <FristenHeute daten={fristenHeute} heute={wienerTag(jetzt)} />
            <BerichtHeute daten={bericht} />
          </div>
          <div className="heute-rechts">
            <TermineHeute daten={termine} heute={wienerTag(jetzt)} />
            <TeamOnline team={team} verlauf={ereignisse} jetztIso={jetzt.toISOString()} />
          </div>
        </div>
      </div>
    </Seitenrahmen>
  );
}

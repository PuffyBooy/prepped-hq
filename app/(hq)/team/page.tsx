import { Seitenkopf } from "@/components/seitenkopf";
import { Seitenrahmen } from "@/components/seitenrahmen";
import { seitenZugriff } from "@/lib/sitzung";
import { teamDaten } from "./daten";
import { TeamSeite } from "./team-seite";

export const metadata = { title: "Team & Zugänge" };
export const dynamic = "force-dynamic";

// Recht „team“ (lesen) am Server. Ändern darf nur, wer „voll“ hat; jede Aktion prüft das noch einmal selbst.
export default async function Team({ searchParams }: { searchParams: Promise<{ tab?: string; suche?: string; art?: string }> }) {
  const z = await seitenZugriff("team");
  const { tab, suche, art } = await searchParams;
  const daten = await teamDaten(z, suche ?? "", art ?? "");
  const offen = daten.einladungen.length;
  const aktiv = daten.mitglieder.filter((m) => m.status === "aktiv").length;
  return (
    <Seitenrahmen seite="Team & Zugänge">
      <Seitenkopf
        titel="Team & Zugänge"
        satz={`${aktiv} ${aktiv === 1 ? "Person" : "Personen"} aktiv${offen ? `, ${offen} ${offen === 1 ? "Einladung" : "Einladungen"} offen` : ""}.`}
      />
      <TeamSeite daten={daten} darfAendern={z.lage.rechte.team === "voll" || z.istOwner} startTab={tab} />
    </Seitenrahmen>
  );
}

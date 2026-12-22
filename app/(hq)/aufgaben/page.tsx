import { z } from "zod";
import { Seitenrahmen } from "@/components/seitenrahmen";
import { SeitenHinweisServer } from "@/components/seiten-hinweis-server";
import { listeLesen } from "@/lib/aufgaben/lesen";
import { istExtern } from "@/lib/chat/zugriff";
import { seitenZugriff } from "@/lib/sitzung";
import { AufgabenSeite } from "./aufgaben-seite";

export const metadata = { title: "Aufgaben" };
export const dynamic = "force-dynamic";

const uuid = z.string().uuid().optional().catch(undefined);

/**
 * Aufgaben (docs/SEITEN.md, Entwurf C). Die Seite lädt die Liste (nur, was die Person sehen darf); alles Weitere holt der
 * Browser per Server-Action. Aus einer Benachrichtigung kommt man mit ?aufgabe=… direkt zum Detail.
 */
export default async function Aufgaben({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const person = await seitenZugriff("aufgaben");
  const sp = await searchParams;
  const liste = await listeLesen(person);
  // Nur eine Aufgabe öffnen, die in der Liste steht (sonst würde ein fremder Link den Fehler nur verschieben)
  const gewuenscht = uuid.parse(sp.aufgabe);
  const anfang = gewuenscht && liste.aufgaben.some((a) => a.id === gewuenscht) ? gewuenscht : null;
  return (
    <Seitenrahmen seite="Aufgaben">
      <SeitenHinweisServer seite="aufgaben" kontoId={person.konto.id} />
      <h1 className="nur-screenreader">Aufgaben</h1>
      <AufgabenSeite key={anfang ?? "-"} start={liste} extern={istExtern(person)} anfangAufgabe={anfang} />
    </Seitenrahmen>
  );
}

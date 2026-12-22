import { z } from "zod";
import { Seitenrahmen } from "@/components/seitenrahmen";
import { SeitenHinweisServer } from "@/components/seiten-hinweis-server";
import { datenLesen } from "@/lib/postfach/lesen";
import { seitenZugriff } from "@/lib/sitzung";
import { PostfachSeite } from "./postfach-seite";

export const metadata = { title: "Postfach" };
export const dynamic = "force-dynamic";

const uuid = z.string().uuid().optional().catch(undefined);

/** Postfach (docs/SEITEN.md, docs/MAIL.md): Eingang, Adressen & Signaturen, FAQ, Protokoll. Aus einer Benachrichtigung kommt man mit ?gespraech=… direkt zum Gespräch. */
export default async function Postfach({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const person = await seitenZugriff("postfach");
  const sp = await searchParams;
  const daten = await datenLesen(person);
  const gewuenscht = uuid.parse(sp.gespraech);
  const anfang = gewuenscht && daten.gespraeche.some((g) => g.id === gewuenscht) ? gewuenscht : null;
  return (
    <Seitenrahmen seite="Postfach">
      <SeitenHinweisServer seite="postfach" kontoId={person.konto.id} />
      <PostfachSeite key={anfang ?? "-"} start={daten} anfangGespraech={anfang} />
    </Seitenrahmen>
  );
}

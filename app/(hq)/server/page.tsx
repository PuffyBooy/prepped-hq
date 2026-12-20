import { Seitenrahmen } from "@/components/seitenrahmen";
import { serverDaten } from "@/lib/serverstatus/lesen";
import { seitenZugriff } from "@/lib/sitzung";
import { ServerSeite } from "./server-seite";

export const metadata = { title: "Server & Status" };
export const dynamic = "force-dynamic";

/** Server & Status (docs/SEITEN.md, Entwurf Server.dc.html): Daten aus der Prepped-Schnittstelle und aus dem HQ selbst, nichts erfunden. */
export default async function Server() {
  const z = await seitenZugriff("server");
  return (
    <Seitenrahmen seite="Server & Status">
      <ServerSeite start={await serverDaten(z)} />
    </Seitenrahmen>
  );
}

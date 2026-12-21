import { Seitenrahmen } from "@/components/seitenrahmen";
import { kiSeite } from "@/lib/ki/lesen";
import { seitenZugriff } from "@/lib/sitzung";
import { KiSeite } from "./ki-seite";

export const metadata = { title: "KI verbinden" };
export const dynamic = "force-dynamic";

/**
 * KI verbinden (docs/SEITEN.md, Entwurf Claude.dc.html): Jede Person verbindet ihr eigenes Claude, ChatGPT oder eine andere KI per MCP
 * mit ihren Rollenrechten. Keine eingebaute KI. Die KI liest und legt Entwürfe an; was daraus wird, bestätigt ein Mensch hier.
 */
export default async function KiVerbinden() {
  const z = await seitenZugriff("ki");
  const daten = await kiSeite(z);
  return (
    <Seitenrahmen seite="KI verbinden">
      <KiSeite daten={daten} />
    </Seitenrahmen>
  );
}

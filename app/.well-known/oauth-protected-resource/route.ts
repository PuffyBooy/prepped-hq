import { basisUrl } from "@/lib/auth";
import { geschuetzteRessourceMetadaten } from "@/lib/ki/oauth-regeln";
import { json, OFFEN, optionen } from "@/lib/ki/http";

export const dynamic = "force-dynamic";

/** RFC 9728: Welcher Server schützt /mcp? (Für KIs, die die Metadaten ohne Pfad suchen) */
export const GET = () => json(geschuetzteRessourceMetadaten(basisUrl()), 200, { ...OFFEN });
export const OPTIONS = optionen;

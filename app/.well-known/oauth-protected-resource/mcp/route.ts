import { basisUrl } from "@/lib/auth";
import { geschuetzteRessourceMetadaten } from "@/lib/ki/oauth-regeln";
import { json, OFFEN, optionen } from "@/lib/ki/http";

export const dynamic = "force-dynamic";

/** RFC 9728: Metadaten der Ressource /mcp (so sucht sie die KI nach dem 401 mit dem Hinweis im Kopf WWW-Authenticate) */
export const GET = () => json(geschuetzteRessourceMetadaten(basisUrl()), 200, { ...OFFEN });
export const OPTIONS = optionen;

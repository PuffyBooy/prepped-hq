import { basisUrl } from "@/lib/auth";
import { serverMetadaten } from "@/lib/ki/oauth-regeln";
import { json, OFFEN, optionen } from "@/lib/ki/http";

export const dynamic = "force-dynamic";

/** RFC 8414: Metadaten des OAuth-Servers (Endpunkte, PKCE S256, öffentliche Clients) */
export const GET = () => json(serverMetadaten(basisUrl()), 200, { ...OFFEN });
export const OPTIONS = optionen;

import { basisUrl } from "@/lib/auth";
import { serverMetadaten } from "@/lib/ki/oauth-regeln";
import { json, OFFEN, optionen } from "@/lib/ki/http";

export const dynamic = "force-dynamic";

/** Manche KI-Dienste (ChatGPT) fragen zuerst diese Adresse: gleiche Metadaten wie unter oauth-authorization-server */
export const GET = () => json(serverMetadaten(basisUrl()), 200, { ...OFFEN });
export const OPTIONS = optionen;

import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { istAdminOderOwner, istExtern } from "@/lib/chat/zugriff";
import { wissenSeite } from "@/lib/db/schema";
import type { Zugriff } from "@/lib/rechte";
import type { Leser } from "@/lib/wissen-regeln";

/**
 * Wer sieht welche Wissen-Seite? Zentrale Stelle für Wissen.
 * - Der Bereich „Wissen“ muss gelesen werden dürfen (Standard: alle außer Extern). Gibt Alex der Rolle Extern das Recht, sehen Externe
 *   nur Seiten mit „Extern sichtbar“ und lesen sie nur.
 * - „Alle im Team“: jede Person mit Recht (nicht extern). „Nur Owner & Admin“: genau diese beiden Rollen. Wer eine Seite nicht sehen
 *   darf, bekommt dieselbe Antwort wie bei einer Seite, die es nicht gibt (kein Hinweis auf ihre Existenz, auch nicht über Verknüpfungen).
 */

export const KEINE_SEITE = "Diese Seite gibt es nicht, oder du hast keinen Zugriff darauf.";

export const leserVon = (z: Zugriff): Leser => ({ owner: z.istOwner, admin: istAdminOderOwner(z) && !z.istOwner, extern: istExtern(z) });

/** SQL-Bedingung „diese Person darf die Seite sehen“ */
export function sichtbarFuer(z: Zugriff): SQL {
  const l = leserVon(z);
  if (l.owner || l.admin) return sql`true`;
  if (l.extern) return sql`${wissenSeite.sichtbarFuer} = 'extern'`;
  return sql`${wissenSeite.sichtbarFuer} in ('alle', 'extern')`;
}

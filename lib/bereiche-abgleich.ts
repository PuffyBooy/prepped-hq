import "server-only";
import { meldungenAbgleichen } from "@/lib/meldungen/abgleich";
import { wuenscheAbgleichen } from "@/lib/roadmap/abgleich";
import { schulAnfragenAbgleichen } from "@/lib/schulen/abgleich";

/**
 * Worker-Job „bereiche-abgleich“ (Etappe 8, alle 5 Minuten): Meldungen (24-Stunden-Alarm), Schulanfragen (ins Postfach und als Benachrichtigung)
 * und Wünsche (Stimmen). Tut nichts ohne PREPPED_HQ_SCHLUESSEL. Ein Teil, der scheitert, hält die anderen nicht auf.
 */
export async function bereicheAbgleichen(jetzt: Date = new Date()): Promise<{ meldungen: number; alarme: number; schulAnfragenNeu: number; wuenscheNeu: number; fehler: number }> {
  const r = { meldungen: 0, alarme: 0, schulAnfragenNeu: 0, wuenscheNeu: 0, fehler: 0 };
  try { const m = await meldungenAbgleichen(jetzt); r.meldungen = m.meldungen; r.alarme = m.alarme; } catch (f) { r.fehler++; console.error("Abgleich Meldungen:", f instanceof Error ? f.message : f); }
  try { r.schulAnfragenNeu = (await schulAnfragenAbgleichen(jetzt)).neu; } catch (f) { r.fehler++; console.error("Abgleich Schulanfragen:", f instanceof Error ? f.message : f); }
  try { r.wuenscheNeu = (await wuenscheAbgleichen()).neu; } catch (f) { r.fehler++; console.error("Abgleich Wünsche:", f instanceof Error ? f.message : f); }
  return r;
}

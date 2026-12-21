import { InstallationsSchalter } from "@/components/installations-schalter";
import { umschalterDaten } from "@/lib/installation-wahl";

/** Umschalter „Installation“ auf den Seiten, die Daten aus Prepped zeigen. Erscheint erst, wenn mindestens 2 Installationen eingerichtet sind. */
export async function InstallationsWahl() {
  const d = await umschalterDaten();
  if (!d) return null;
  return <InstallationsSchalter liste={d.liste} aktiv={d.aktiv} />;
}

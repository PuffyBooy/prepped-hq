import { wortmarkeRahmen, wortmarkeTeile } from "@/lib/logo";

/**
 * Prepped-Wortmarke. Form und Farben kommen ausschließlich aus lib/logo.ts (1:1 aus dem Prepped-Repo).
 * Ähnlich wie dort: schlicht (ohne Funken) für die kleine Kopfzeile, sonst mit Funken.
 */
export function Logo({ hoehe = 28, schlicht = false }: { hoehe?: number; schlicht?: boolean }) {
  const rahmen = wortmarkeRahmen(schlicht);
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={rahmen.viewBox}
      height={hoehe}
      width={Math.round(hoehe * rahmen.verhaeltnis)}
      role="img"
      aria-label="Prepped"
      dangerouslySetInnerHTML={{ __html: wortmarkeTeile({ schlicht }) }}
    />
  );
}

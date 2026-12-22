import type { ReactNode } from "react";
import { EchtzeitAnbieter } from "@/components/echtzeit-client";
import { Kopfzeile } from "@/components/kopfzeile";
import { Menue } from "@/components/menue";
import { hatZweitenFaktor, zfaPflichtAn } from "@/lib/rechte";
import { sichtbareBereiche } from "@/lib/rechte-regeln";
import { aktuellerZugriff } from "@/lib/sitzung";

/**
 * Seitenrahmen: Menü links, rechts Kopfzeile + Inhalt. Höchstens zwei Spalten neben dem Menü (Regel 4),
 * dritte Spalten gehören ins Seitenpanel. `aktion` ist die EINE Haupt-Aktion der Seite (Limetten-Knopf).
 * Das Menü zeigt nur Punkte, für die die angemeldete Person das Recht hat (am Server berechnet).
 */
export async function Seitenrahmen({
  seite,
  aktion,
  children,
}: {
  seite: string;
  aktion?: ReactNode;
  children: ReactNode;
}) {
  const z = await aktuellerZugriff();
  // „2FA Pflicht für alle“ und noch kein zweiter Faktor: Es gibt nichts außer der Einrichtung unter „Mein Konto“.
  // Dann kein Menü, keine Suche, keine Glocke und keine Echtzeit-Verbindung (alle würden ohnehin abgelehnt).
  const eingeschraenkt = z ? (await zfaPflichtAn()) && !hatZweitenFaktor(z) : false;
  const sichtbar: string[] = z && !eingeschraenkt ? sichtbareBereiche(z.lage) : [];
  const person = z
    ? { id: z.konto.id, name: z.konto.name, rolle: z.konto.rolleName ?? "ohne Rolle", farbe: z.konto.farbe, rolleSchluessel: z.konto.rolleSchluessel }
    : { id: "", name: "Nicht angemeldet", rolle: "", farbe: "#e9e9e1" };
  // Die Echtzeit-Verbindung gibt es nur für Angemeldete (sonst 401 und ständiges Neuverbinden)
  const inhalt = (
    <div className="rahmen">
      <a href="#inhalt" className="sprunglink">
        Zum Inhalt springen
      </a>
      <Menue sichtbar={sichtbar} person={person} eingeschraenkt={eingeschraenkt} />
      <div className="rahmen-haupt">
        <Kopfzeile seite={seite} aktion={aktion} />
        <main id="inhalt" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
  return z && !eingeschraenkt ? <EchtzeitAnbieter>{inhalt}</EchtzeitAnbieter> : inhalt;
}

import { erklaerungStatus } from "@/lib/erklaerung";
import { githubTeamClient } from "@/lib/integrationen/github-team";
import { einrichtungText } from "@/lib/team/einrichtung";
import { vorlagenLesen } from "@/lib/team/vorlagen";
import "server-only";
import { allgemeinLesen } from "@/lib/team/einstellungen";
import { mitgliederLesen, protokollLesen, sitzungenLesen } from "@/lib/team/lesen";
import { offeneEinladungen } from "@/lib/team/einladungen";
import { menueVorschau, matrixLesen } from "@/lib/team/rollen";
import { zugaengeLesen } from "@/lib/team/zugaenge";
import { BEREICHE } from "@/lib/rechte-regeln";
import { aktuelleSitzungId } from "@/lib/sitzung";
import type { Zugriff } from "@/lib/rechte";
import { stalwartEingerichtet } from "@/lib/integrationen/stalwart";
import { darfVerwalten } from "@/lib/postfach/zugriff";

/**
 * Alle Daten für die Seite Team & Zugänge, am Server geladen und für den Browser auf einfache Werte gebracht
 * (Datum als ISO-Text). Jede Lese-Funktion prüft das Recht „Team“ selbst.
 */

const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : null);

export async function teamDaten(z: Zugriff, suche: string, art: string) {
  const [mitglieder, einladungen, matrix, zugaenge, sitzungen, protokoll, allgemein, aktuelleSitzung, vorlagen] = await Promise.all([
    mitgliederLesen(z),
    offeneEinladungen(),
    matrixLesen(),
    zugaengeLesen(),
    sitzungenLesen(z),
    protokollLesen(z, { suche: suche || undefined, art: art || undefined }),
    allgemeinLesen(),
    aktuelleSitzungId(),
    vorlagenLesen(),
  ]);
  const vorlagenNamen = Object.fromEntries(vorlagen.map((v) => [v.schluessel, v.name]));
  // Vorschau „So sieht das Menü für diese Rolle aus“: je Rolle die sichtbaren Bereiche
  const vorschau: Record<string, string[]> = {};
  for (const r of matrix.rollen) vorschau[r.id] = await menueVorschau(r.id);

  return {
    ichId: z.konto.id,
    /** darf beim Einladen gleich eine Adresse @prepped.at anlegen (Mail-Server verbunden, Owner oder Admin) */
    mailMoeglich: stalwartEingerichtet() && darfVerwalten(z),
    /** GitHub-Einladungen möglich (GITHUB_EINLADUNG_TOKEN gesetzt); ohne den Token steht im Dialog, was man von Hand tun muss */
    /** Start-Aufgaben zur Auswahl beim Hinzufügen (eingebaut oder im Connector angelegt) */
    vorlagen: vorlagen.map((v) => ({ schluessel: v.schluessel, name: v.name })),
    githubMoeglich: githubTeamClient().einladenEingerichtet(),
    istOwner: z.istOwner,
    /** darf Firmenname, Zeitzone und Arbeitszeit ändern (Recht „Team“ voll); die Action prüft es noch einmal */
    darfAllgemein: z.istOwner || z.lage.rechte.team === "voll",
    mitglieder: mitglieder.map((m) => ({
      id: m.id, name: m.name, email: m.email, farbe: m.farbe, status: m.status, rolleId: m.rolleId, rolleName: m.rolleName,
      rolleSchluessel: m.rolleSchluessel, gesperrtBis: iso(m.gesperrtBis), geraete: Number(m.geraete), zfa: m.zfa || Number(m.passkeys) > 0, bis: iso(m.bis), bereiche: m.bereiche ?? [], zuletzt: iso(m.zuletzt),
      erklaerung: erklaerungStatus(m.erklaerungFassung, m.erklaerungAm), erklaerungAm: iso(m.erklaerungAm), socialSelbstFreigeben: m.socialSelbstFreigeben,
    })),
    einladungen: einladungen.map((e) => ({
      id: e.id, mail: e.mail, rolleName: e.rolleName, bis: iso(e.bis), bereiche: e.bereiche ?? [], gueltigBis: iso(e.gueltigBis), gesendet: iso(e.gesendet), postfachLokal: e.postfachLokal, einrichtung: einrichtungText(e.einrichtung, vorlagenNamen),
    })),
    rollen: matrix.rollen,
    stufen: matrix.stufen,
    bereiche: [...BEREICHE],
    vorschau,
    zugaenge: zugaenge.map((g) => ({ ...g, seit: iso(g.seit), bis: iso(g.bis), geprueftAm: iso(g.geprueftAm) })),
    sitzungen: sitzungen.map((s) => ({ id: s.id, kontoId: s.kontoId, kontoName: s.kontoName, geraet: s.geraet, ort: s.ort, zuletzt: iso(s.zuletzt), diese: s.id === aktuelleSitzung })),
    protokoll: protokoll.map((p) => ({ ...p, zeit: iso(p.zeit) as string })),
    allgemein,
    filter: { suche, art },
  };
}

export type TeamDaten = Awaited<ReturnType<typeof teamDaten>>;

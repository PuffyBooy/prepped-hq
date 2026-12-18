/**
 * Verteiler für die Echtzeit-Ströme (docs/ARCHITEKTUR.md, „Echtzeit“). Reine Logik ohne Datenbank und ohne HTTP,
 * damit sie sich einzeln testen lässt. lib/echtzeit.ts verbindet sie mit Postgres (LISTEN/NOTIFY) und api/echtzeit.
 *
 * - Jede offene Browser-Verbindung ist ein „Abonnent“ einer Person.
 * - Ein Ereignis trägt nur IDs (nie Inhalte) und eine Empfängerliste. Es geht NUR an diese Personen: Wer nicht
 *   genannt ist, bekommt es nicht (Fertig-wenn Etappe 2: „bei der richtigen Person und nicht bei anderen“).
 * - Online-Punkte: Eine Person gilt als online, solange mindestens eine Verbindung offen ist. Das passiert nur im
 *   Speicher dieses Prozesses, ohne Datenbank. Beim Neuladen einer Seite reißt die Verbindung kurz ab; damit der Punkt
 *   nicht flackert, wird „offline“ erst nach einer kleinen Schonfrist gemeldet.
 */

export type Ereignis = {
  /** Bereich der Änderung, z. B. „benachrichtigung“ */
  bereich: string;
  id?: string;
  /** Konto-IDs der Empfänger:innen, oder „alle“ (alle verbundenen, die das Recht für den Bereich haben) */
  empfaenger: string[] | "alle";
};

export type Abonnent = {
  kontoId: string;
  /** darf sehen, wer online ist (Recht „heute“); Externe sehen die anderen nicht */
  darfOnline: boolean;
  senden: (typ: string, daten: unknown) => void;
  schliessen: () => void;
};

export class Verteiler {
  private abonnenten = new Set<Abonnent>();
  private offlineTimer = new Map<string, ReturnType<typeof setTimeout>>();
  private gemeldetOnline = new Set<string>();

  constructor(
    private readonly schonfristMs = 5000,
    /** höchstens so viele offene Ströme je Person; der älteste wird geschlossen */
    private readonly maxProPerson = 8,
  ) {}

  /** Anzahl offener Verbindungen (für Tests und Überwachung) */
  get verbindungen(): number {
    return this.abonnenten.size;
  }

  /** IDs aller Personen, die gerade als online gelten */
  onlineIds(): string[] {
    return [...this.gemeldetOnline];
  }

  private verbindungenVon(kontoId: string): Abonnent[] {
    return [...this.abonnenten].filter((a) => a.kontoId === kontoId);
  }

  abonnieren(abo: Abonnent): { beenden: () => void } {
    const eigene = this.verbindungenVon(abo.kontoId);
    if (eigene.length >= this.maxProPerson) eigene[0]?.schliessen();
    this.abonnenten.add(abo);

    const timer = this.offlineTimer.get(abo.kontoId);
    if (timer) {
      clearTimeout(timer);
      this.offlineTimer.delete(abo.kontoId);
    }
    if (!this.gemeldetOnline.has(abo.kontoId)) {
      this.gemeldetOnline.add(abo.kontoId);
      this.anOnlineSeher("online", { konto: abo.kontoId, an: true });
    }

    return {
      beenden: () => {
        if (!this.abonnenten.delete(abo)) return;
        if (this.verbindungenVon(abo.kontoId).length > 0) return;
        // letzte Verbindung weg: erst nach der Schonfrist „offline“ melden (Neuladen soll nicht flackern)
        const t = setTimeout(() => {
          this.offlineTimer.delete(abo.kontoId);
          if (this.verbindungenVon(abo.kontoId).length > 0) return;
          this.gemeldetOnline.delete(abo.kontoId);
          this.anOnlineSeher("online", { konto: abo.kontoId, an: false });
        }, this.schonfristMs);
        this.offlineTimer.set(abo.kontoId, t);
      },
    };
  }

  private anOnlineSeher(typ: string, daten: unknown) {
    for (const a of this.abonnenten) if (a.darfOnline) a.senden(typ, daten);
  }

  /** Ein Ereignis an genau die genannten Personen (oder an alle Verbundenen) */
  verteilen(e: Ereignis): number {
    let anzahl = 0;
    for (const a of this.abonnenten) {
      if (e.empfaenger !== "alle" && !e.empfaenger.includes(a.kontoId)) continue;
      a.senden(e.bereich, { id: e.id ?? null });
      anzahl++;
    }
    return anzahl;
  }

  /** Alle Verbindungen einer Person beenden (z. B. wenn das Konto gesperrt wurde) */
  trennen(kontoId: string): void {
    for (const a of this.verbindungenVon(kontoId)) a.schliessen();
  }

  /** Aufräumen (Tests, Beenden des Prozesses) */
  stoppen(): void {
    for (const t of this.offlineTimer.values()) clearTimeout(t);
    this.offlineTimer.clear();
    for (const a of [...this.abonnenten]) a.schliessen();
    this.abonnenten.clear();
    this.gemeldetOnline.clear();
  }
}

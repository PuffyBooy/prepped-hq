import { benachrichtige } from "@/lib/benachrichtigungen";
import { anlegen } from "@/lib/aufgaben/schreiben";
import { db } from "@/lib/db";
import { zugang } from "@/lib/db/schema";
import { GithubTeamFehler, githubTeamClient, istGithubRepo, GITHUB_NAME } from "@/lib/integrationen/github-team";
import { protokolliere } from "@/lib/protokoll";
import { zugriffFuerKonto } from "@/lib/rechte";
import { Eingabefehler } from "./fehler";
import { aufgabeAusVorlage } from "./vorlagen";

export type Einrichtung = { github?: string; repo?: string; vorlage?: string };

/** Prüft den Wunsch beim Einladen (damit die Einladung nicht halb fertig ist) und gibt die bereinigte Form zurück, oder `null`. */
export function einrichtungPruefen(roh: Einrichtung | undefined | null, bekannt: readonly string[] = ["texte", "design"]): Einrichtung | null {
  if (!roh) return null;
  const github = roh.github?.trim().replace(/^@/, "") || undefined;
  const repo = roh.repo?.trim() || undefined;
  const vorlage = roh.vorlage?.trim() || undefined;
  if (!github && !vorlage) return null;
  if (github && !GITHUB_NAME.test(github)) throw new Eingabefehler("Das ist kein gültiger GitHub-Benutzername (ohne @ und ohne Leerzeichen).");
  if (github && !repo) throw new Eingabefehler("Wähle das Repository, in das die Person eingeladen werden soll.");
  if (repo && !istGithubRepo(repo)) throw new Eingabefehler("Dieses Repository ist nicht erlaubt.");
  if (vorlage && !bekannt.includes(vorlage)) throw new Eingabefehler("Diese Einrichtungs-Vorlage gibt es nicht.");
  if (vorlage && !repo) throw new Eingabefehler("Für die Start-Aufgabe brauche ich das Repository.");
  return { ...(github ? { github } : {}), ...(repo ? { repo } : {}), ...(vorlage ? { vorlage } : {}) };
}

/** Kurzer Text für Protokoll und Anzeige */
export function einrichtungText(e: Einrichtung | null | undefined, namen: Record<string, string> = { texte: "Texte auf Prepped überarbeiten", design: "Design und Oberfläche von Prepped überarbeiten" }): string {
  if (!e) return "";
  return [e.github && e.repo ? `GitHub ${e.github} → ${e.repo}` : null, e.vorlage ? `Aufgabe „${namen[e.vorlage] ?? e.vorlage}“` : null].filter(Boolean).join(", ");
}

/**
 * Wird aufgerufen, wenn die Person ihr Konto angelegt hat. Jeder Schritt für sich: Klappt einer nicht, bleiben die anderen
 * und die einladende Person bekommt einen Hinweis, was sie von Hand nachholen muss.
 * Läuft mit den Rechten der einladenden Person (Aufgabe) und dem Einladungs-Token des Servers (GitHub).
 */
export async function einrichtungAusfuehren(p: { kontoId: string; name: string; einladerId: string | null; einrichtung: Einrichtung | null | undefined }): Promise<void> {
  const e = p.einrichtung;
  if (!e || !p.einladerId) return;
  const meldung = (text: string) => benachrichtige(p.einladerId as string, { art: "einladung", text, link: "/team" });
  const einlader = await zugriffFuerKonto(p.einladerId, new Date(), { ohneErklaerung: true });

  if (e.github && e.repo && istGithubRepo(e.repo)) {
    try {
      const r = await githubTeamClient().mitarbeiterEinladen(e.repo, e.github);
      await db().insert(zugang).values({
        dienst: `GitHub ${e.repo}`, beschreibung: `@${e.github}, darf schreiben (nicht mergen, wenn die Schutzregel es verlangt)`, kontoId: p.kontoId, besitzerId: p.einladerId,
        rolleDort: "Bearbeiten", verwaltetIn: `GitHub › ${e.repo} › Settings › Collaborators`, geprueftAm: new Date(),
      });
      await protokolliere(einlader?.akteur ?? { id: p.einladerId, name: "HQ" }, r === "eingeladen" ? "GitHub-Einladung geschickt" : "Schon im GitHub-Repository", `${p.name}: @${e.github} → ${e.repo}`, "einladung");
    } catch (f) {
      const grund = f instanceof GithubTeamFehler || f instanceof Error ? f.message : "unbekannter Fehler";
      await meldung(`Die GitHub-Einladung für ${p.name} (@${e.github}, ${e.repo}) hat nicht geklappt: ${grund} Bitte unter GitHub › ${e.repo} › Settings › Collaborators von Hand einladen.`);
    }
  }

  if (e.vorlage && e.repo) {
    const vorlage = e.vorlage;
    try {
      if (!einlader) throw new Error("Die einladende Person hat keinen Zugang mehr.");
      const a = await aufgabeAusVorlage(vorlage, p.name, e.repo);
      await anlegen(einlader, { titel: a.titel, beschreibung: a.beschreibung, zustaendigId: p.kontoId, prio: "mittel" });
    } catch (f) {
      await meldung(`Die Start-Aufgabe „${vorlage}“ für ${p.name} konnte nicht angelegt werden: ${f instanceof Error ? f.message : "unbekannter Fehler"}`);
    }
  }
}

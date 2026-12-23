/**
 * Reine Regeln für „Automatik“ (ohne Datenbank, gut testbar): Was darf die KI einer Person bei einer SCHREIBENDEN Aktion allein tun?
 * Drei Einstellungen je Aktion: automatisch (sofort, mit „Rückgängig“), fragen (Entwurf, ein Mensch bestätigt) oder aus.
 * Neu verbundene KIs starten überall mit „fragen“.
 * Aktionen mit `nurFragen` (Senden, Veröffentlichen, Löschen, Einladen, Zugänge, Rechte) gehen IMMER nur als Entwurf, den ein Mensch im
 * HQ bestätigt: „automatisch“ gibt es für sie nicht (der Server erzwingt das, auch bei einer gespeicherten Stufe „auto“).
 */
import type { TerminEingabe } from "@/lib/kalender-schemas";

export type AutoStufe = "auto" | "fragen" | "aus";
export const AUTO_STUFEN: readonly AutoStufe[] = ["auto", "fragen", "aus"];
export const istAutoStufe = (x: unknown): x is AutoStufe => typeof x === "string" && (AUTO_STUFEN as readonly string[]).includes(x);
export const STANDARD_AUTO: AutoStufe = "fragen";

/** Höchstens so viele automatische Änderungen je Person und Stunde; danach wird aus „automatisch“ ein Entwurf (Schutz vor Fehlschleifen) */
export const BREMSE_PRO_STUNDE = 30;

export type AutoAktion = { werkzeug: string; name: string; info: string; bereich: string; nurFragen?: boolean; /** Wirkt nach außen, ist aber Alex' Wahl: „automatisch“ gibt es nur, wenn die Person es ausdrücklich selbst einschaltet. Start und jede Voreinstellung = fragen. */ eigenwahl?: boolean; /** Harmlos und nur für die KI selbst nützlich (Ergebnis geht an die KI, nicht an die Person): Standard und jede Voreinstellung = automatisch */ immerAuto?: boolean };

const NF = "Wird erst nach deiner Bestätigung im HQ ausgeführt, nie automatisch.";

export const AUTO_AKTIONEN: readonly AutoAktion[] = [
  { werkzeug: "aufgabe_anlegen", name: "Aufgaben anlegen", info: "Neue Aufgabe mit Titel, Frist, Person. Rückgängig löscht sie wieder.", bereich: "aufgaben" },
  { werkzeug: "aufgabe_aendern", name: "Aufgaben ändern", info: "Titel, Beschreibung, Frist, Priorität, Person. Rückgängig stellt die alten Werte her.", bereich: "aufgaben" },
  { werkzeug: "aufgabe_erledigen", name: "Aufgaben abhaken und verschieben", info: "Status setzen, zum Beispiel erledigt. Rückgängig stellt den alten Status her.", bereich: "aufgaben" },
  { werkzeug: "aufgabe_kommentieren", name: "Aufgaben kommentieren", info: "Kommentar im Verlauf. Lässt sich nicht automatisch zurücknehmen.", bereich: "aufgaben" },
  { werkzeug: "wissen_schreiben", name: "Wissen-Seiten schreiben", info: "Seite anlegen oder ergänzen. Rückgängig löscht neue Seiten (Owner/Admin) oder stellt den alten Text her.", bereich: "wissen" },
  { werkzeug: "video_beschreiben", name: "Videos in der Videodatenbank beschreiben", info: "Thema, Stil, Stimme, Skript und Stand eines hochgeladenen Videos setzen. Rückgängig stellt die alten Angaben her.", bereich: "social" },
  { werkzeug: "video_hochladelink", name: "Video selbst hochladen (Hochlade-Link)", info: "Die KI bekommt einen einmaligen 30-Minuten-Link und lädt ein fertiges Video in die Videodatenbank. Es wartet auf deine Freigabe. Das Video wartet danach auf deine Freigabe. Der Link geht nur an die KI, deshalb ist das von Anfang an auf „Automatisch“ (bei „Fragen“ bekäme die KI ihn nie).", bereich: "social", immerAuto: true },
  { werkzeug: "social_datei_aus_video", name: "Video an einen Social-Post hängen", info: "Kopiert ein Video der Videodatenbank als Datei an einen Post, der noch nicht freigegeben ist. Gibt nichts frei und postet nichts. Lässt sich nicht automatisch zurücknehmen (im Post löschen).", bereich: "social" },
  { werkzeug: "social_bild_hochladelink", name: "Bilder selbst an einen Post hochladen (Hochlade-Link)", info: "Die KI bekommt einen 30-Minuten-Link und lädt fertige Bilder (Karussell, LinkedIn) an einen Post, der noch nicht freigegeben ist. Der Link geht nur an die KI, deshalb ist das von Anfang an auf „Automatisch“ (bei „Fragen“ bekäme die KI ihn nie).", bereich: "social", immerAuto: true },
  { werkzeug: "termin_anlegen", name: "Termine anlegen", info: "Neuer Termin im Kalender (Standard: nur für dich sichtbar). Rückgängig löscht ihn wieder.", bereich: "kalender" },
  { werkzeug: "termin_aendern", name: "Termine ändern", info: "Titel, Tag, Uhrzeit, Notiz eines HQ-Termins (Teilnehmer:innen bleiben, es gehen keine Einladungen raus). Rückgängig stellt den alten Termin her.", bereich: "kalender" },
  { werkzeug: "frist_anlegen", name: "Fristen anlegen", info: "Neue Frist mit Datum und Person. Rückgängig löscht sie wieder.", bereich: "foerderungen" },
  { werkzeug: "frist_aendern", name: "Fristen ändern", info: "Titel, Datum, Person, erledigt. Rückgängig stellt die alten Werte her.", bereich: "foerderungen" },
  { werkzeug: "antrag_anlegen", name: "Anträge und Ideen anlegen", info: "Neue Idee oder neuer Antrag (nicht eingereicht). Rückgängig löscht ihn wieder.", bereich: "foerderungen" },
  { werkzeug: "antrag_aendern", name: "Anträge ändern", info: "Name, Stelle, Betrag, Notizen, Person (nicht den Status). Rückgängig stellt die alten Werte her.", bereich: "foerderungen" },
  { werkzeug: "social_post_anlegen_aendern", name: "Social-Entwürfe anlegen und ändern", info: "Nur Posts im Zustand „Entwurf“. Freigeben und Planen bleibt bei Menschen. Rückgängig löscht neue Entwürfe oder stellt den alten Text her.", bereich: "social" },
  { werkzeug: "social_zur_freigabe", name: "Social-Posts zur Freigabe schicken", info: "Schickt einen fertigen Entwurf in die Freigabe (der Owner bekommt eine Meldung). Gibt nichts frei. Lässt sich nicht automatisch zurücknehmen.", bereich: "social" },
  { werkzeug: "chat_aufgabe_aus_nachricht", name: "Chat-Nachricht zur Aufgabe machen", info: "Macht aus einer Nachricht in deinem Kanal eine Aufgabe für dich. Rückgängig löscht die Aufgabe wieder.", bereich: "chat" },
  { werkzeug: "postfach_gespraech_aendern", name: "Postfach-Gespräche ordnen", info: "Status, Priorität, Kategorie, Person, interne Notiz. Sendet nichts. Rückgängig stellt die Felder her (eine Notiz bleibt).", bereich: "postfach" },
  { werkzeug: "wissen_kommentieren", name: "Wissen-Seiten kommentieren", info: "Kommentar unter einer Wissen-Seite. Lässt sich nicht automatisch zurücknehmen.", bereich: "wissen" },
  // Immer mit Bestätigung: nie „automatisch“
  { werkzeug: "postfach_gespraech_loeschen", name: "Postfach-Gespräch löschen", info: `Löscht ein Gespräch samt allen Mails, auch auf dem Mail-Server. ${NF}`, bereich: "postfach", nurFragen: true },
  { werkzeug: "postfach_antwort_senden", name: "Mail-Antwort senden", info: `Sendet die Antwort an die Person im Gespräch. ${NF}`, bereich: "postfach", nurFragen: true },
  { werkzeug: "postfach_mail_senden", name: "Neue Mail senden", info: `Sendet eine neue Mail an eine Adresse, von einem Postfach, das du sehen darfst. ${NF}`, bereich: "postfach", nurFragen: true },
  { werkzeug: "social_veroeffentlichen", name: "Social-Post veröffentlichen", info: "Gibt den Post frei und übergibt ihn an Buffer (nur der Owner). Standard: Entwurf, den du bestätigst. Auf „Automatisch“ stellst du es nur selbst, keine Voreinstellung tut das. Die KI darf dann Posts ohne deine Bestätigung auf den Weg bringen; zurückziehen geht im Social-Planer, solange Buffer noch nicht gepostet hat.", bereich: "social", eigenwahl: true },
  { werkzeug: "social_post_loeschen", name: "Social-Post löschen", info: `Löscht einen Post samt Dateien. ${NF}`, bereich: "social", nurFragen: true },
  { werkzeug: "chat_nachricht_senden", name: "Chat-Nachricht senden", info: `Schreibt in einen Kanal, in dem du Mitglied bist. ${NF}`, bereich: "chat", nurFragen: true },
  { werkzeug: "chat_nachricht_loeschen", name: "Chat-Nachricht löschen", info: `Löscht eine Nachricht im Kanal. ${NF}`, bereich: "chat", nurFragen: true },
  { werkzeug: "aufgabe_loeschen", name: "Aufgabe löschen", info: `Löscht eine Aufgabe samt Unteraufgaben und Verlauf. ${NF}`, bereich: "aufgaben", nurFragen: true },
  { werkzeug: "termin_loeschen", name: "Termin löschen", info: `Löscht einen HQ-Termin. ${NF}`, bereich: "kalender", nurFragen: true },
  { werkzeug: "wissen_seite_loeschen", name: "Wissen-Seite löschen", info: `Löscht eine Seite samt Verlauf (nur Owner und Admin). ${NF}`, bereich: "wissen", nurFragen: true },
  { werkzeug: "frist_loeschen", name: "Frist löschen", info: `Löscht eine Frist. ${NF}`, bereich: "foerderungen", nurFragen: true },
  { werkzeug: "antrag_loeschen", name: "Antrag löschen", info: `Löscht einen Antrag samt Frist. ${NF}`, bereich: "foerderungen", nurFragen: true },
  { werkzeug: "team_einladen", name: "Person einladen", info: `Legt eine Einladung an, auf Wunsch gleich mit Mail-Adresse, und verschickt die Einladungsmail (nur Owner). ${NF}`, bereich: "team", nurFragen: true },
  { werkzeug: "postfach_adresse_anlegen", name: "Mail-Adresse anlegen", info: `Legt ein Postfach @prepped.at für eine Person an (nur Owner und Admin). ${NF}`, bereich: "postfach", nurFragen: true },
  { werkzeug: "postfach_adresse_loeschen", name: "Mail-Adresse löschen", info: `Löscht ein Postfach samt Mails oder eine Weiterleitung (nur Owner und Admin). ${NF}`, bereich: "postfach", nurFragen: true },
  { werkzeug: "team_einladung_zurueckziehen", name: "Einladung zurückziehen", info: `Macht eine offene Einladung ungültig (nur Owner). ${NF}`, bereich: "team", nurFragen: true },
  { werkzeug: "team_zugang_geben", name: "Zugang in der Liste eintragen", info: `Trägt ein, dass jemand Zugang zu einem Dienst hat (keine Passwörter; nur Owner). ${NF}`, bereich: "team", nurFragen: true },
  { werkzeug: "team_zugang_entziehen", name: "Zugang aus der Liste entfernen", info: `Entfernt einen Eintrag der Zugänge-Liste (nur Owner). ${NF}`, bereich: "team", nurFragen: true },
  { werkzeug: "team_person_sperren", name: "Person sperren", info: `Sperrt das HQ-Konto einer Person, auf Wunsch nur bis zu einem Datum; alle Sitzungen enden sofort (nur Owner, nie der Owner selbst). ${NF}`, bereich: "team", nurFragen: true },
  { werkzeug: "team_person_bearbeiten", name: "Name oder Anmelde-Mail ändern", info: `Ändert Name oder Anmelde-Mail einer Person (nur Owner). ${NF}`, bereich: "team", nurFragen: true },
  { werkzeug: "team_person_abmelden", name: "Person abmelden", info: `Meldet eine Person auf allen Geräten ab (nur Owner). ${NF}`, bereich: "team", nurFragen: true },
  { werkzeug: "team_person_entsperren", name: "Person wieder freigeben", info: `Stellt ein gesperrtes HQ-Konto wieder her (nur Owner). ${NF}`, bereich: "team", nurFragen: true },
  { werkzeug: "team_person_rolle_aendern", name: "Rolle einer Person ändern", info: `Gibt einer Person eine andere Rolle, nie Owner (nur Owner). ${NF}`, bereich: "team", nurFragen: true },
  { werkzeug: "team_person_zugriff_bis", name: "„Zugriff bis“ einer Person ändern", info: `Setzt oder entfernt das Ablaufdatum des Zugangs (nur Owner). ${NF}`, bereich: "team", nurFragen: true },
  { werkzeug: "einrichtung_vorlage_speichern", name: "Start-Aufgabe für neue Personen speichern", info: `Legt den Auftrag fest, den neue Personen und ihre KI beim Hinzufügen bekommen (nur Owner). ${NF}`, bereich: "team", nurFragen: true },
  { werkzeug: "rolle_anlegen", name: "Neue Rolle anlegen", info: `Legt eine eigene Rolle mit Rechten an (nur Owner). ${NF}`, bereich: "team", nurFragen: true },
  { werkzeug: "rolle_recht_aendern", name: "Rechte einer Rolle ändern", info: `Ändert eine Zelle der Rechte-Matrix, nie die des Owners (nur Owner). ${NF}`, bereich: "team", nurFragen: true },
];
/** Voreinstellungen: Aus drei Stufen wird für alle Aktionen auf einmal gesetzt, was die Person versteht, ohne jede einzeln zu kennen */
export type Vorgabe = "vorsichtig" | "ausgewogen" | "viel";
export const VORGABEN: readonly { id: Vorgabe; name: string; info: string }[] = [
  { id: "vorsichtig", name: "Vorsichtig", info: "Deine KI fragt bei jeder Änderung vorher nach. Nichts passiert ohne dein Ja." },
  { id: "ausgewogen", name: "Ausgewogen", info: "Kleine, leicht rückgängig zu machende Dinge erledigt sie selbst (Aufgaben, Termine, Wissen-Seiten). Alles andere fragt sie vorher." },
  { id: "viel", name: "Viel selbst", info: "Sie erledigt alles Harmlose selbst. Senden, Veröffentlichen, Löschen und Rechte fragen immer nach." },
];
export const istVorgabe = (x: unknown): x is Vorgabe => x === "vorsichtig" || x === "ausgewogen" || x === "viel";
/** Was „Ausgewogen“ allein tun darf: Dinge mit Rückgängig oder ohne Folgen nach außen */
const AUSGEWOGEN_AUTO = new Set(["aufgabe_anlegen", "aufgabe_aendern", "aufgabe_erledigen", "aufgabe_kommentieren", "termin_anlegen", "wissen_schreiben", "wissen_kommentieren", "video_beschreiben", "social_datei_aus_video", "social_post_anlegen_aendern"]);
export function vorgabeStufe(v: Vorgabe, a: Pick<AutoAktion, "werkzeug" | "nurFragen" | "immerAuto" | "eigenwahl">): AutoStufe {
  if (a.immerAuto) return "auto";
  if (a.nurFragen || a.eigenwahl || v === "vorsichtig") return "fragen";
  return v === "viel" || AUSGEWOGEN_AUTO.has(a.werkzeug) ? "auto" : "fragen";
}
/** Welche Voreinstellung passt zu den gespeicherten Stufen? `null` = eigene Auswahl (oder Aus bei einzelnen Aktionen) */
export function vorgabeErkennen(stufen: Record<string, AutoStufe>): Vorgabe | null {
  for (const v of VORGABEN) if (AUTO_AKTIONEN.every((a) => (stufen[a.werkzeug] ?? (a.immerAuto ? "auto" : "fragen")) === vorgabeStufe(v.id, a))) return v.id;
  return null;
}

export const autoAktion = (werkzeug: string): AutoAktion | undefined => AUTO_AKTIONEN.find((a) => a.werkzeug === werkzeug);

/** Gespeicherte Einstellungen lesen; Unbekanntes und Kaputtes wird ignoriert (dann gilt „fragen“) */
export function autoAusWert(wert: unknown): Record<string, AutoStufe> {
  const r: Record<string, AutoStufe> = {};
  if (typeof wert !== "object" || wert === null || Array.isArray(wert)) return r;
  for (const [k, v] of Object.entries(wert as Record<string, unknown>)) {
    const a = autoAktion(k);
    // „automatisch“ gibt es für Aktionen mit Bestätigungspflicht nie, auch nicht, wenn es so gespeichert wäre
    if (a && istAutoStufe(v) && !(a.nurFragen && v === "auto")) r[k] = v;
  }
  return r;
}

export type Entscheidung = { was: "ausfuehren" | "entwurf" | "abweisen"; grund?: string };

export function entscheide(e: { stufe: AutoStufe; pausiert: boolean; anzahlLetzteStunde: number; nurFragen?: boolean }): Entscheidung {
  if (e.pausiert) return { was: "abweisen", grund: "Der Owner hat alle KI-Aktionen pausiert." };
  if (e.stufe === "aus") return { was: "abweisen", grund: "Diese Aktion ist für deine KI ausgeschaltet." };
  if (e.stufe === "fragen") return { was: "entwurf" };
  // Server-Regel: Senden, Veröffentlichen, Löschen, Einladen, Rechte nur mit Bestätigung, egal was gespeichert ist
  if (e.nurFragen) return { was: "entwurf", grund: "Diese Aktion geht immer nur nach Bestätigung durch einen Menschen." };
  if (e.anzahlLetzteStunde >= BREMSE_PRO_STUNDE) return { was: "entwurf", grund: `Bremse: mehr als ${BREMSE_PRO_STUNDE} automatische Änderungen in einer Stunde.` };
  return { was: "ausfuehren" };
}

/** Wie ein Rückgängig-Schritt gespeichert wird (in `ki_aktion.payload_json`) */
export type Rueckgaengig =
  | { art: "aufgabe_anlegen"; id: string }
  | { art: "aufgabe_felder"; id: string; vorher: { titel?: string; beschreibung?: string; zustaendigId?: string | null; frist?: string | null; prio?: "hoch" | "mittel" | "niedrig" } }
  | { art: "termin_angelegt"; id: string }
  | { art: "wissen_angelegt"; id: string }
  | { art: "wissen_inhalt"; id: string; titel: string; inhalt: string }
  | { art: "video_felder"; id: string; vorher: { motiv: string; stil: string; thema: string; stimme: string; skript: string; videoStatus: string; verwendetAm: string | null } }
  | { art: "termin_felder"; id: string; vorher: TerminEingabe }
  | { art: "frist_angelegt"; id: string }
  | { art: "frist_felder"; id: string; vorher: { titel: string; datum: string; zustId: string | null; erledigt: boolean; erinnernTage: number[] } }
  | { art: "antrag_angelegt"; id: string }
  | { art: "antrag_felder"; id: string; vorher: { programm: string; stelle: string; betrag: string; ergebnis: string; notizen: string; zustaendigId: string | null } }
  | { art: "post_angelegt"; id: string }
  | { art: "post_felder"; id: string; vorher: { titel: string; text: string; format: string; hashtags: string; datum: string | null; uhr: string | null; kanaele: string[] } }
  | { art: "gespraech_felder"; id: string; vorher: { status: string; prio: string; kategorie: string; zustId: string | null } }
  | { art: "aufgabe_status"; id: string; von: "eingang" | "geplant" | "in_arbeit" | "review" | "erledigt" };

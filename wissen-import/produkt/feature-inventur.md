---
titel: Feature-Inventur und Schalter-Bereinigung
bereich: produkt
---

# Feature-Inventur und Schalter-Bereinigung

Am 20.12.2026 wurde jedes Prepped-Feature bewertet, um Doppeltes und Unnötiges zu finden. Urteile pro Feature: Kern, Bleibt, Zusammen, Verstecken, Streichen. Grundlage war die dünne Nutzungslage (PostHog läuft nur mit Zustimmung, siehe [[Nutzungsmessung: PostHog und Sentry]]).

## Entscheidungen

- Gestrichen werden **Challenges, Mini-Profil und Avatar**.
- **Welle 1** wird umgesetzt, der **Podcast bleibt an**.

## Umgesetzt in PR #178 (gemergt 20.12.2026 abends)

- Schalter-Vorgabe "aus" für: challenges, mini_profil, avatar (Code noch nicht gelöscht), gemeinsam_lernen, wer_lernt_was, einladen_programm, ratgeber_karten, umfragen.
- "Üben" zeigt statt 11 nur noch **7 Kacheln**. Ohne eigene Kachel: Probe-Matura, Notenrechner, Dranbleiben, Wissenslandkarte.
- Auftrag "Stoff" in `lib/ki-bau.ts` tiefer: Warum, Achtung, Mini-Check, Vermutungsfrage; höchstens ein interaktives Element pro Abschnitt; Seite höchstens das Dreifache des Materials.
- Stoff-Bau (`lib/stoff-bau.ts`) plant bis zu 8 Seiten pro Thema, mehrere Stoff-Seiten nach Unterthema, Liste der Schwesterseiten im Auftrag; Lernkarten, Übungen und Probetest je einmal pro Thema.

**Wichtig:** Die neuen Vorgaben gelten nur dort, wo in `funktion_schalter` keine eigene Zeile steht. Im Admin prüfen, ob bestehende Zeilen die Vorgabe überschreiben.

## Offen

- "Heute ruhiger" (braucht Bilder).
- Code der gestrichenen Funktionen wirklich löschen.
- Zusammenlegungen (Welle 3).
- Echter KI-Test mit Genetik-Material (in der Cloud-Umgebung ist kein API-Schlüssel verfügbar). Probeseiten alt/neu liegen in den Projektdateien unter `welle-2/`.

Verwandt: [[Produkt-Audit 16.12.2026]] (Feature-Freeze "1 neu = 1 raus"), [[Interaktiv-Ausbau: Physik, Chemie, Karte]], [[Lern-Funktionen: Lernen tiefer, Formelsammlung, Podcast]].

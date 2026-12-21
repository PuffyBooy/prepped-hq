---
titel: Lern-Funktionen: Lernen tiefer, Formelsammlung, Podcast
bereich: produkt
---

# Lern-Funktionen: Lernen tiefer, Formelsammlung, Podcast

## Lernen tiefer (PR #154, gemergt 14.12.2026)

Sechs neue Lern-Funktionen, gebaut mit sechs Subagents in getrennten Worktrees. Alle Schalter stehen auf Vorgabe `tester`.

| Schalter | Inhalt |
|---|---|
| simulationen | Baustein `simulation`, Übersicht unter Üben/Simulationen (`lib/simulationen.ts`) |
| schritt_loesen | Aufgaben Schritt für Schritt lösen |
| erklaer_zurueck | Schüler:in erklärt dem Tutor zurück (`lib/erklaer-zurueck.ts`) |
| fehler_training | Training aus dem Fehlerheft (`lib/fehler-training.ts`) |
| wissenslandkarte | Landkarte je Fach, Voraussetzungen zwischen Themen |
| probe_matura | Probe-Matura als Art der Probeschularbeit (`lib/probe-matura.ts`) |

- Migration 0073: Fehlerheft-Wiederholung, Tabelle `erklaer_versuch` (mit Zeilenrechten), `thema_voraussetzung`, Felder `art`/`matura_fach` an der Probeschularbeit.
- Neue KI-Wege nutzen `kiSperreStreng`: Wer nicht eindeutig 14+ ist, wird wie unter 14 behandelt.
- Mathe-AHS-Schlüssel: 24+12 Punkte, Notengrenzen 32/27/22/17 (Korrekturheft 11.5.2026). Sprachen sind markierte Schätzungen.
- Offen: ein Satz in der Datenschutzerklärung zu `erklaer_versuch`; einige Meldungen nur auf Deutsch.
- Einordnung: Im Zuge der [[Feature-Inventur und Schalter-Bereinigung]] verlor die Probe-Matura ihre eigene Üben-Kachel.

## Formelsammlung statt PDF (ab 3.12.2026)

Die Mathe-Formelsammlung ist in Prepped integriert statt als PDF: Formeln selbst neu gesetzt (KaTeX, Kapitel unter `lib/formeln/kapitel/`), eigene Gliederung und Erklärungen, Schreibweise nach SRDP. Seite `/formelsammlung` mit Suche, Schublade beim Üben, Verknüpfung mit Themen. Schalter `formelsammlung_neu` (Vorgabe tester).
**Entscheidung 3.12.:** Das amtliche PDF wird sofort entfernt; wer die neue Version noch nicht sieht, bekommt einen Link zu matura.gv.at.
Hinweis: Stand 10.12. war auf main noch das PDF (kein Schalter im Code), siehe [[Repo-Auftritt: README und Sicherheit]].

## Podcast und Hörfassung (PR #153, 14.12.2026)

Wunsch: Podcasts sollen inhaltlich Sinn ergeben und nichts vorlesen, was sich nicht anhören lässt (Formeln, Tabellen, Code), in allen Fächern.
- Gemeinsame `OHR_REGEL` in `lib/podcast.ts` (Podcast-System und Hörfassung): höchstens eine sehr einfache Formel pro Kapitel, in Worten; sonst Verweis auf Lernseite oder Formelsammlung.
- Test-Mocks erkennen die Prompts an den Wörtern "Lern-Podcast" und "Hörfassung zum Anhören"; Test p43 prüft "Audio-Tags". Diese Wörter nicht ändern.
- Alte Podcasts werden nicht automatisch neu gebaut.
- Unverändert: Browser-"Vorlesen" (liest LaTeX per Regex in Worten) und Tutor-Stimme.
- Der Podcast bleibt laut Inventur eingeschaltet.

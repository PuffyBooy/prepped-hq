---
titel: Zusammen lernen: Lernräume und Dranbleiben
bereich: produkt
---

# Zusammen lernen: Lernräume und Dranbleiben

Am 14.12.2026 wünschte sich Alex auf der Stoffgebiet-Seite (`app/[fach]/[thema]`) rechts einen Knopf „Zusammen lernen“. Daraus entstand in mehreren Runden ein ganzes Paket.

## Ideenrunden

- **Erste Runde:** 8 Ideen: Wer lernt das auch, Live-Lernraum mit Timer und Häkchen, Quiz-Duell, Erklär dich gegenseitig, Lerntermin, Fragen-Pinnwand, Tutor moderiert, Zufallspartner. Zufallspartner (Fremde) wurden datenschutzrechtlich als rot eingestuft und weggelassen.
- **Datenschutz-Fassung:** Ampel je Idee, Grundregeln, lustige Varianten, dazu Boss-Kampf, Stille Bibliothek und Lern-Wette (`plaene/zusammen-lernen-ideen.md`).
- **Entscheidung Einladen:** immer nur per Code oder Link (QR), nie über Gruppen- oder Freundeslisten.
- **Stufen:** 1 Spielerisch, 2 Richtig üben (Aufgaben-Staffel, gegenseitig korrigieren, Karten-Ping-Pong, gemeinsame Lücken), 3 Prüfungsnah (Probeprüfung zu zweit, Mündliche, Lehrer-Rolle).
- **Kurswechsel:** Die spielerischen Skizzen wirkten zu verspielt. Es folgten eine sachliche Profi-Fassung (Kopf an Kopf, Fehleranalyse, Teamaufgabe, Probeprüfung; Heute mit Zeitwahl 5/25/60, Bereitschafts-Ring, Wochenziel mit Ausweichtag; Fokus-Sitzung) und schließlich Skizzen im echten Prepped-Look. Letztere gelten als Referenz. Fächer nicht nur Mathe: Geschichte, Englisch, Biologie, Deutsch.

## Regeln

Nur Gruppenmitglieder oder per Code Eingeladene. Unter 14 kein freier Text, nur vorgegebene Sätze und Emojis. Jede Funktion mit eigenem Schalter. Raumcode wie `K7Q-42F`, Raum 24 Stunden gültig, höchstens 4 Personen, die Ersteller:in lässt rein („Anklopfen“), sichtbar ist nur der Vorname.

## Gebaut (PR #163, gemergt 15.12.2026 gegen 17:46)

- Lernräume unter `/r/[code]` mit 4 Modi (Kopf an Kopf, Fehler finden, Teamaufgabe, Probetest zu zweit). Abfrage per Polling alle 2,5 Sekunden, API `/api/raum/` an der IP-Bremse vorbei, 90 Anfragen pro Minute und Person.
- Migrationen 0077 `gemeinsam_lernen` (4 Tabellen mit RLS) und 0078 `dranbleiben_woche` (`wochen_ziel`).
- Schalter: `gemeinsam_lernen`, `zeit_plan`, `bereit_tests`, `wochenziel`, `fokus_sitzung`. Tests p192 bis p199.

## Offene Punkte und Hinweise

- Das KI-Budget von 1 Dollar pro Schüler:in und Monat könnte knapp werden.
- Teamaufgabe „Zuordnung“ ist ungetestet.
- Möglicher Fehler in `lib/meldungen.ts` (Zeile ca. 394): `alsSystem(() => db.select())` ohne async/await läuft als eingeloggte Person.
- Worktrees brauchen echte `node_modules` (Hardlink-Kopie, kein Symlink).
- Echtzeit gab es bisher nicht im Code, daher Polling statt Server-Sent Events.

Siehe auch [[Feature-Schalter und Notfall-Aus]].

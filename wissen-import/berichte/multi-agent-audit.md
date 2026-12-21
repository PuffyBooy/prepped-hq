---
titel: Wissen: Multi-Agent-Audit vom 4.12.2026
bereich: berichte
---

# Multi-Agent-Audit vom 4.12.2026

Ein komplettes Audit mit 14 Experten-Agents und einer Moderation. Nur Analyse, kein Code. Der Bericht liegt als Management-Report (Markdown und HTML) samt Einzelberichten, Reviews, Diskussion und Bildbelegen in der Projektablage unter `audit/`; ein Artifact mit dem Bericht existiert ebenfalls.

## Ergebnis

Gewichtet **4,69 von 10**: „öffentliche Beta mit Produktionsrisiken“. Kein öffentlicher Launch. Nach 13 Override-Punkten (V01 bis V13) ist ein begleiteter Pilot möglich.

## Kritische Befunde

- Der Schalter `eltern_zustimmung` steht im Code nur auf „Tester“ (`lib/schalter.ts`). Damit nutzen Kinder unter 14 die KI ohne Eltern-Zustimmung.
- Der Tutor hat keine Krisenregel.
- Lehrkräfte finden und übernehmen Schüler:innen plattformweit.
- Die Client-IP-Angabe (`X-Real-IP`) ist fälschbar.
- Das Auto-Update spielt nach 3 Stunden ohne CI-Ergebnis ein (siehe [[Wissen: CI, Testzweige und Dependabot]]).
- Übungssets, die per `after()` erzeugt werden, hängen nach einem Deploy.

Offene Rückfrage am 4.12.: Schalterstand in Produktion prüfen (Antwort stand aus).

## Empfehlungen der Moderation (noch nicht entschieden)

- Richtung Lehrkraft und Klasse zuerst.
- Feature-Freeze als CI-Regel.
- Pilot im Jänner auf der Sacré-Coeur-Installation.
- Wow-Umbau erst nach dem Pilot.
- Challenges, Mini-Profil und Einladeprogramm löschen.

Das Audit ist die Grundlage für spätere Prüfungen, zum Beispiel den Rechts-Check vom 13.12.2026 und den Product Audit vom 16.12.2026.

Hinweis: Die lokale Audit-Instanz (Skripte `audit-tools/` im Container) ist nicht gesichert.

Verwandt: [[Wissen: Etappe 8 bis 17: Konten, Login, Fächer, Offline]] (Einladeprogramm und Mini-Profil kamen dort her), [[Wissen: Etappe 2 bis 5: Schulen, Admin-Zentrale, Upload, Teilen]] (Eltern-Zustimmung).

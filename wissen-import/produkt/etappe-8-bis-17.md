---
titel: Wissen: Etappe 8 bis 17: Konten, Login, Fächer, Offline
bereich: produkt
---

# Etappe 8 bis 17: Bau ab 2.12.2026

Am 2.12.2026 (abends) kam die Freigabe „alles bauen außer Bezahlen“. Plus gab es zunächst nur per Code. Gebaut wurde mit Subagents in getrennten Arbeitsverzeichnissen, Tests mit Sperrdatei, damit nicht zwei Testläufe gleichzeitig laufen.

## Etappen und PRs

| Etappe | Inhalt | PR / Migration |
|---|---|---|
| 8 | Konten, Kurz-IDs (`kurz_id` auf Person, Klasse, Schule, Thema, Seite), Benutzername-Regeln und Verlauf, Avatar, Mini-Profil, Einladen per Name, Admin: Zusammenführen und Schulfilter | PR #113, Migration 0054_konten, Tests p102/p103 |
| 9 | Google-Login, Einladeprogramm | PR #114, 0055_einladen, p104 |
| 10 | Lernseiten-Ansichten | PR #114, 0056_ansichten, p105 |
| 11 | Sprachen-Trainer | PR #115, 0057_sprachen, p106 |
| 12 | Mathe interaktiv | PR #115, p107 |
| 13 | Fach-Bausteine, Baukasten-Modi | PR #115, 0058_baukasten_modi |
| 14 | Probeschularbeit, Notenrechner, Tagesziel | PR #116, 0059_probeschularbeit |
| 15, 17 | App installieren (PWA), Offline | PR #115 |
| 16 | Bezahlen | bewusst zurückgestellt, später in [[Wissen: Bezahlen für Plus mit Stripe]] |

Alles auf main am 3.12.2026 gegen 02:15 Wien. PR #117 machte die Login-Karte „Willkommen zurück“ anklickbar.

## Entscheidungen

- Alle neuen Funktionen starten im Schalter-Stand „Tester“: `google_login`, `einladen_programm`, `lernseiten_ansichten`, `sprachen_trainer`, `mathe_interaktiv`, `faecher_bausteine`, `baukasten_modi`, `app_installieren`, `probeschularbeit`, `notenrechner`, `tagesziel`. `apple_login` steht auf „aus“.
- Kurz-ID ohne Vorsatz braucht keine Ziffer mehr (sonst waren etwa ein Sechstel der Personenkarten 404).
- Google-Login darf ohne 2FA-Abfrage laufen, weil Google selbst prüft. Die Google-Zugänge sind in der Server-Konfiguration hinterlegt (Redirect-Adresse unter /api/auth/callback/google).
- Offline-Speicher steht bereits in der Datenschutz-Erklärung. Der Abschnitt zu Google/Apple wurde geschrieben und an den Rechtstexte-Thread übergeben.

## Merkpunkte für den Bau

- Der Pull-Request-Zweig wurde ohne Force-Push neu auf main aufgebaut (Force-Push wird im Auto-Modus geblockt).
- Nach Neustart der lokalen Test-Umgebung muss die Datenbank erst gestartet werden.
- Migrationsnummern zwischen parallelen Threads abgleichen.

Konzept dahinter: [[Wissen: Ausbau-Ideen: Einladen, Login, Fach-Typen, Abos]]. Weitere Etappen: [[Wissen: Etappe 2 bis 5: Schulen, Admin-Zentrale, Upload, Teilen]] und [[Wissen: Etappe 6: Marke, Startseite und Mitgliedschaft]].

---
titel: Repo-Auftritt: README und Sicherheit
bereich: technik
---

# Repo-Auftritt: README und Sicherheit

PR #136 (10.12.2026) gibt dem öffentlichen Prepped-Repo einen ordentlichen Auftritt.

## Inhalt

- `README.md` und `README.de.md` neu: Tabelle mit Alleinstellungsmerkmalen, Bildergalerie, Rechtliches.
- `SECURITY.md`: Meldung von Lücken über den Kontakt im Impressum.
- `CONTRIBUTING.md`: Hinweis, dass das Projekt nicht Open Source ist.
- Issue-Vorlagen; LICENSE-Hinweis zu Statistik Austria und BEV (Schul- und Adressdaten).
- `docs/` wurde entstaubt. Interne Pläne gehören nicht ins öffentliche Repo.

## Screenshots

`docs/screenshots/*.png` (2x), lokal erzeugt mit den Testdaten aus `tests/e2e/basis` und Docker-Postgres. Das Tutor-Gespräch wurde direkt in die Test-Datenbank geschrieben, weil der Mock nur "Antwort Nr. n" liefert. Kopie in den Projektdateien unter `readme-screenshots/`. Hinweis aus dem LinkedIn-Paket: Der Tutor-Screenshot zeigt eine Schritt-für-Schritt-Lösung und passt nicht zu Werbung mit "Tipps statt Lösungen", siehe [[LinkedIn-Unternehmensseite]].

## Offen

- GitHub-About und Topics: Der Proxy blockiert Repo-Einstellungen (403); die Änderung nimmt der Owner selbst vor.
- Private Vulnerability Reporting ist ausgeschaltet.
- Stand 10.12.: Auf main war noch das amtliche SRDP-PDF als Formelsammlung (siehe [[Lern-Funktionen: Lernen tiefer, Formelsammlung, Podcast]]).

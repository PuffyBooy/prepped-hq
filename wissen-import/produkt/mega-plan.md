---
titel: Mega-Plan: Prepped für alle Schulen
bereich: produkt
---

# Mega-Plan: Prepped für alle Schulen

Der Plan (PR #65, 28.11.2026) liegt privat in den Projektdateien (`plaene/plan-mega.md`); seit 30.11. nicht mehr im öffentlichen Repo. Interne Pläne gehören nicht ins öffentliche Repo.

## Kern

- **Zwei Installationen** auf einem Server mit gemeinsamem Caddy-Eingang (on-demand TLS): das bisherige Sacré-Coeur-System (Zweig `sacre-coeur`) und das neue Prepped (Zweig `main`). Gruppen sind `klasse.art = gruppe`.
- **Umschaltung am 30.11.2026:** `prepped.at` zeigt das neue Prepped, Sacré Coeur läuft auf `sacrecoeur.prepped.at` und hat keine öffentliche Startseite mehr (Login, Demo/Anfrage führen zu prepped.at, Hilfe bleibt öffentlich).
- Beide Installationen holen alle 2 Minuten automatisch ihren Zweig (mit Backup). Spätere Entwicklung: Sacré Coeur läuft seit 9.12. auf dem main-Code im Schul-Modus.
- Server-Eckdaten (28.11.): aarch64, 1 CPU, 5,8 GB RAM, kein Swap, 90 GB frei.
- Die cloud-seitige Entwicklungsumgebung erreicht `*.prepped.at` nicht (Proxy 403); Live-Prüfungen macht der Owner selbst.

## Etappen und Stand

0a Worker/Upload-Fix (#67/#68), 0b zweite Installation (#71/#72), 0c Umschaltung (#74/#75), 1 E-Mails Stil A (#79), 1b Checklisten-Look plus Baukasten (Puck-Editor, #83/#84), 2 Schulen, 3 Pläne und Gratis-Startphase (#95), 3b Freemium für Stoff-Upload, 3c Admin-Zentrale (Übersicht, Suche, Tester-Gruppe, Feedback-Postfach, Medienablage, Änderungsprotokoll), danach 4 bis 17 (siehe [[Konto und Login: Design und Entscheidungen]]).

## Entscheidungen

- Themen einzeln freigeben; Anthropic direkt als KI-Anbieter; gleicher SMTP für beide; inoffizielle Schulseite öffentlich aber noindex; Betreiber ist derzeit eine Privatperson; Login nur vorausfüllen.
- **main enthält keinen fertigen Stoff** (`inhalte/` leer); Stoff nur auf dem Zweig `sacre-coeur`. Tests nutzen ein eigenes Test-Fach.
- **Etappe 1b:** nur der Checklisten-Look (Fachfarbe nur als kleiner Punkt); Schul-Touch (Logo, Akzentfarbe, Name) in Etappe 2.
- **Etappe 3 (Pläne, 1.12.):** Startphase bis 31.8.2027 (im Admin änderbar; live später auf 30.1.2027 gesetzt, siehe [[Produkt-Audit 16.12.2026]]). Gratis = Tutor 10/Tag und 3 Stapel/Monat. Plus = Tutor 50, Foto/mündlich, KI-Übungen, Probetest, Matura, Podcast, mehr Stapel. Gründer-Vorteil: Registrierte bis Startphase-Ende erhalten 3 Monate Plus. Schul-Plan = Plus für bestätigte Schulmitglieder mit eigenem Schulbudget. Kostenbremse 80 USD/Monat. Nicht auf `sacre-coeur`. Bis zum Bezahlen wird Plus per Einlösecode vergeben.
- Offene Lücke Etappe 3: Kostenbremse sperrt noch nicht `pdf_auszug`, laufende Stapel und "Nochmal".

## Überwachung

- Heartbeat von außen (`lib/herzschlag.ts`, Admin → Überwachung), PR #96.
- Fehler-Sammler (`lib/fehler-sammler.ts`, Browser → `/api/fehler`), PR #98; später durch Sentry ersetzt, siehe [[Leistung, Alarme und Fehlerüberwachung]].

## Betrieb

Nach Merges keine Deploy-Befehle an den Owner schicken; das Auto-Update übernimmt. Namen wie `sacrelernen-app`, `prepped-app-neu`, `prepped-update` sind hart codiert und kollidieren bei zwei Installationen.

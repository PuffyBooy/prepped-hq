---
titel: Bericht: KPIs, Tracking-Ereignisse und A/B-Tests
bereich: berichte
---
# Bericht: KPIs, Tracking-Ereignisse und A/B-Tests

Zusammenfassung von Kapitel 17 des Product Audits (`docs/product-audit/17-kpis-tracking-ab-tests.md`, Stand 16.12.2026) im Prepped-Repo. Es gibt noch keine Zielwerte, weil keine Basisdaten vorliegen; Zielwerte erst nach vier Wochen Messung.

## Kernaussagen

- Heute misst Prepped nur bis zur Registrierung. Im Erste-Seite-Assistenten, bei Upload-Fehlern, beim Bau und bei der ersten Frage gibt es keine Ereignisse; ein Schulbezug beendet die Messung. Deshalb ist die Messung Priorität P0.
- **Hauptkennzahl der Aktivierung: „Woche-1-Lerner“.** Eigene Seite gebaut **und** an mindestens zwei verschiedenen Tagen in den ersten sieben Tagen gelernt.
- Frühindikator: erster echter Abrufversuch aus eigenem Stoff innerhalb von 24 Stunden (nicht „korrekt“, nicht „irgendeine Eingabe“).
- Tempomaß: Zeit bis zur ersten Frage. Nur für den Klassenpilot: Anteil der Klasse mit mindestens drei Lerntagen vor einer Schularbeit.
- Nach etwa acht Wochen Daten prüfen, welche Kennzahl die Rückkehr nach 30 Tagen am besten vorhersagt (bei kleinen Zahlen eine Tendenz, kein Beweis).

## Datenschutzregeln für jede Messung

- **Unter 14 wird nichts gemessen.** Jedes Ereignis geht über die zentralen Hilfsfunktionen, die die Erlaubnis prüfen, nie direkt an PostHog.
- Nur mit Einwilligung „Statistik“. Keine Inhalte: nur feste Wörter, Wahrheitswerte, kleine Zahlen in Stufen und Fach-Kürzel; nie Dateinamen, Titel oder Freitext.
- Schulkonten: Heute beendet der Schulbezug die Messung. Eine Aufhebung für Konten ab 14 gibt es nur nach Rechtsprüfung; bis dahin steht in jeder Auswertung „Stichprobe ohne Schulkonten“.
- Käufe laufen über den Zahlungs-Webhook in die eigene Datenbank, nicht in PostHog. Demo-Konten werden nicht gemessen.
- Alle Zahlen beschreiben nur die messbare Gruppe (ab 14, Statistik erlaubt) und müssen als verzerrt gekennzeichnet werden.

## KPI-Auswahl (alle ohne Zielwert)

| Ebene | Kennzahlen |
|---|---|
| Akquise und Registrierung | Klickrate auf Registrieren, Registrier-Start, Formular-Abschluss, Bestätigung innerhalb von 24 Stunden |
| Onboarding und Qualität | Abbruch je Schritt, erster Upload, Upload-Fehlerquote, erste erfolgreiche Generierung, Bau-Fehlerquote und -Dauer |
| Aktivierung | erster Abrufversuch, erste Lerneinheit, **Woche-1-Lerner**, Zeit bis zur ersten Frage |
| Retention | Wiederkehr an Tag 1 und Tag 7, Prüfung eingetragen, Rückkehr per Erinnerung |
| Monetarisierung | Plus-Nutzung, Plus-Conversion, Kosten pro aktivierter Person |
| Wachstum | grober K-Faktor (Registrierungen mit Einladung je aktivem Konto) |

## Neue Ereignisse (Auswahl, alle noch zu bauen)

Landing und Registrierung (Klick auf Hauptknopf mit Ort und Ziel, Beispiel-Schritte, Demo gestartet, E-Mail bestätigt), Onboarding und erster Bau (Schritt im Assistenten, Upload-Fehler mit Grund, Bau gestartet, fertig, fehlgeschlagen), Lernen und Rückkehr (Frage beantwortet mit Merkmal „eigenes Material“, Karte bewertet, Prüfung eingetragen), Monetarisierung (Grenze erreicht, Kauf gestartet). Typisiert in `NutzungEreignisse` im Prepped-Code.

## Fünf priorisierte A/B-Tests

Voraussetzung: Messung live und mindestens vier Wochen Basisdaten. Fehler werden behoben, nicht getestet. Faustformel für die Stichprobe je Variante: n ≈ 16 · p(1−p) / Δ². Bei kleinem Traffic nur große Änderungen testen (30–50 % relativ), mindestens zwei volle Schulwochen, nicht in den Weihnachts- und Semesterferien, Abbruchkriterium vorher festlegen.

| Test | Frage |
|---|---|
| A1 Onboarding-Direktweg | Bauen mehr Neue ihre erste Seite, wenn der erste Schritt direkt „Foto vom Stoff“ ist? |
| A2 Kurze Registrierung | Steigt der Abschluss mit nur Vorname, E-Mail und Alter? |
| A3 Hero mit einem Weg | Erhöht ein Hero mit einem Haupt-Knopf die Registrier-Klicks? |
| A4 Erinnerungs-Holdout | Steigert eine Mail 3 und 1 Tag vor der eigenen Prüfung die Rückkehr (80 % Mail, 20 % Holdout)? |
| A5 Schularbeits-Pass vs. Abo | Verkauft ein einmaliger 7-Tage-Pass besser als ein Monatsabo? |

Zeitplan: Bis 6.1.2027 Messung live und keine Tests (Ferien); 7.1.–3.2. Basisdaten und Nutzertests; Februar A4 und A3; März und April A1 und A2 nacheinander; ab Mai A5, sofern Bezahlen live ist.

---
titel: Seitenwechsel und Ladebalken schneller
bereich: technik
---

# Seitenwechsel und Ladebalken schneller

Anlass (9.12.2026): Alex meldete, der Ladebalken „braucht ewig“.

## Messung auf prepped.at (Demo, eingebauter Browser)

- Server 20 bis 100 ms, Seitenwechsel 150 bis 450 ms.
- Danach eine Einblend-Animation von 0,4 bis 0,66 s. Sie war der Hauptgrund für das Trägheitsgefühl.
- Vereinzelt Hänger von 10 bis 25 s direkt nach dem Demo-Start. Nicht nachstellbar, Sentry zeigt keinen langsamen Server. Ursache offen.

## Änderungen (PR #133, gemergt 10.12.2026)

- Der Unterwegs-Balken erscheint sofort und läuft schneller an.
- `html[data-unterwegs]` macht die alte Seite blass.
- Einblendung 0,2 s statt bis 0,66 s.
- Datenbank-Pool für den Web-Dienst auf 20 (Worker 10).

## Bewusste Entscheidung

Kein `loading.tsx`. In Next 16 würden die 10 bis 25 Vorlade-Anfragen pro Seite sonst Layouts am Server rendern (heute rendern sie nichts). Außerdem rendert `router.refresh()` die komplette `app/layout.tsx` neu (ca. 25 Abfragen).

## Nächster Schritt bei Hängern

Browser-Tracing oder eine HAR-Aufzeichnung beim nächsten Hänger mitschneiden.

## Verwandt

Alarm-Mails „Seite langsam“ und Browser-Leistung in Sentry kamen in PR #134 (10.12.). Leistung, Layout und Sentry-Build auf GitHub: PR #124. Siehe [[Prepped: Überblick und Chronik]].

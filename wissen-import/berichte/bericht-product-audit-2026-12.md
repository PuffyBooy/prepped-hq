---
titel: Bericht: Product Audit von prepped.at (16.12.2026)
bereich: berichte
---
# Bericht: Product Audit von prepped.at (16.12.2026)

Zusammenfassung von `docs/product-audit/` im Prepped-Repo (README, Executive Summary, Top-10-Probleme, Roadmap). Reine Analyse: Am Produktcode wurde nichts geändert. Die Kapitel 1 bis 17 und der Anhang mit den neun Fachperspektiven liegen im Repo.

## Ergebnis

**Gesamtnote 4,3 von 10 (gewichtet).** Prepped kann viel, aber der wichtigste Weg, vom ersten eigenen Foto bis zur ersten beantworteten Frage, scheitert für neue Nutzer:innen ab 14 an der KI-Einwilligung. „Lernen mit dem eigenen Stoff“ ist 2026 kein Alleinstellungsmerkmal mehr. In den 12 Tagen seit dem Audit vom 4.12. ist die Produktqualität insgesamt nicht besser geworden (49 neue Funktionsschalter).

| Dimension | Note |
|---|---|
| Produkt | 4,0 |
| Wettbewerbsposition | 3,5 |
| Onboarding | 3,5 |
| Lernwirkung | 5,5 |
| UX | 4,5 |
| Conversion | 4,0 |
| Design | 5,5 |
| Texte | 5,5 |

Gewichtet ergibt das 4,25. Vier der acht Noten hat der Moderator gesetzt und sind weicher als die anderen.

## Die zehn größten Probleme

1. Das erste eigene Foto scheitert an der KI-Einwilligung (8 von 9 Berichten unabhängig).
2. Der erste Tag führt weg vom eigenen Stoff („Klasse beitreten“ zuerst, „Mitschrift hochladen“ landet an der falschen Stelle).
3. Die Website verspricht mehr, als das Produkt hält (Lernkarten-Wiederholung, Gratis-Übungen, „ca. 3 Minuten“).
4. Die Startphase endet am 30.1.2027 ohne kaufbaren Plus-Plan.
5. Aktivierung wird nicht gemessen; ein Schulbezug beendet die Messung.
6. Hürden vor dem Wert: zehn Angaben bei der Registrierung, Cookie-Hinweis verdeckt den Einstieg am Handy, Demo-Knopf führt auf eine Fehlerseite.
7. Bis zum ersten Erfolg vergehen geschätzt 7 bis 13 Minuten, und er ist nicht sicher.
8. Zu viel auf einmal: 94 Funktionsschalter, 30 Menüziele.
9. Der Lernkern hält nicht, was „bis zur Prüfung sitzt’s“ verspricht (keine Wiederholung bei Lernkarten, keine Evals).
10. Die Prüfung ist nicht das Zentrum; eigene Prüfungen bekommen keine Erinnerung.

Sechs der zehn Probleme liegen in den ersten 15 Minuten eines neuen Kontos. Die meisten Sofort-Maßnahmen (P0) sind klein (Aufwand S).

## Strategische Empfehlung

**Prüfung im Zentrum, Einzelweg repariert, Klasse als Pilot.**

- Zentrales Objekt ist die Prüfung. Ablauf: Termin, Stoff, Üben, Probetest, Rückblick.
- Zielgruppe Oberstufe ab 14; unter 14 nur über Schulen.
- Bis Ende Jänner Einzelaktivierung und Messung reparieren, danach ein Klassenpilot bis Ende April mit vorher festgelegten Schwellen.
- Feature-Freeze nach der Regel „1 neu = 1 raus“; Spezialwerkzeuge verbergen statt löschen.
- Bis 15.1.2027 über Startphase und Preise entscheiden; kleiner Bezahltest mit Pässen.
- Die Schlagzeile „Schularbeit am Freitag? Passt.“ bleibt; die Unterzeile stellt den Termin vor den Stoff.

Gegenstimmen bleiben sichtbar: Die Wettbewerbs-Sicht hält das für zu vorsichtig (Schularbeits-Saison Februar und März geht verloren), UX und Schüler-Simulation wollen keine Schul-App für Neue ohne Klasse, Growth hält den Pilot ohne Messung für wertlos, Lernwissenschaft will Wiederholung und Evals als P0.

## Die fünf Dinge für die erste Woche

1. KI-Einwilligung vor den Upload ziehen, Links an allen Sperren, Assistent merkt sich den Stand.
2. Alle falschen Versprechen streichen.
3. „Heute“ für Neue auf eine Aufgabe reduzieren.
4. Demo-Knopf ausblenden, Cookie-Hinweis als schmale Leiste, Erinnerungen 7/3/1 Tage auch für eigene Prüfungen.
5. Startphase-Entscheidung vorbereiten und Funnel-Ereignisse einbauen.

## Roadmap in Phasen

| Phase | Zeitraum | Schwerpunkt |
|---|---|---|
| 1 | 16.–22.12.2026 | Hauptweg reparieren, Falsches entfernen |
| 2 | 23.12.2026–13.1.2027 | Messen, erstes Ergebnis, kurze Registrierung (vor Schulbeginn am 7.1. live) |
| 3 | 14.–30.1.2027 | Startphase-Entscheidung, Onboarding und Tour kürzen, Hochladen-Formular, Eval-Set |
| 4 | Februar–April 2027 | Lernkern, Prüfung als Zentrum, Klassenpilot, Bezahlen live vor Ende des Gründer-Plus |
| 5 | ab Mai 2027 | Karteikasten, neue Markenlinie, übrige Maßnahmen nach Messung |

Weihnachtsferien (24.12.–6.1.): Es gehen keine Mitteilungen an Nutzer:innen hinaus. Keine A/B-Tests vor mindestens vier Wochen Basisdaten.

## Was der Audit nicht prüfen konnte

- KI-Qualität (KI lief als Mock), echte Nutzer:innen (Schüler-Sicht ist eine Simulation), Nutzungs-, Zahlungs- und Kostendaten (alle Zeiten sind Schätzungen).
- Produktion: Geprüft wurde eine lokale Instanz mit demselben Code. Live gilt für die Startphase der 30.1.2027.
- Nicht im Umfang: Technik, Sicherheit, Performance und Recht. Offene Lücken: Rechtslage unter 14 und Rechtsform für den Marktplatz Lernapps.
- Marktplatz Lernapps 2026/27: Frist verpasst, für 2027/28 ist es Papierarbeit.

---
titel: Produkt-Audit 16.12.2026
bereich: berichte
---

# Produkt-Audit 16.12.2026

Kompromisslos kritische Analyse von Produkt, UX/UI, Onboarding, Conversion und Texten (neun Agents plus Moderation). Ursprünglich nur Analyse, dazu ein Vorher/Nachher-Design-Canvas (7 Tafeln).

## Ablage

Repo `docs/product-audit/` (17 Kapitel, Anhang, Bilder; PR #176). Kopie inklusive rund 480 Screenshots in den Projektdateien unter `product-audit/`.

## Ergebnis

- **Gewichtete Note 4,3 von 10** (vergleichbare Bereiche 4,50, davor 4,58 am 4.12.).
- **84 Maßnahmen** PA-001 bis PA-084, davon 10 mal Priorität P0.
- **Haupt-P0:** Assistent "Deine erste Seite": Foto-Upload liefert 403 ("Bitte stimme zuerst im Tutor ... zu"), weil die Route die Einwilligung verlangt, der Assistent sie aber erst in Schritt 3 abfragt; danach beginnt er bei 1/5 von vorn (29 Klicks bis zur ersten Frage).
- **Weitere P0:** falsche Versprechen (Lernkarten "kommt öfter" ohne Wiederholungslogik, Gratis-Übungen, "ca. 3 Min", Tutor und Internet); "Heute" nach dem ersten Bau; "Heute" für Neue ("Klasse beitreten" zuerst, "Mitschrift hochladen" führt zu den Mitschriften); Demo-"Hochladen" liefert 404; Erinnerungen nur für Kurs-Prüfungen; Entscheidung zur Startphase bis **15.1.2027** (live endet 30.1.2027, Bezahlen aus); Funnel-Messung im Assistenten fehlt.

## Empfehlung der Moderation

- Prüfung ins Zentrum stellen, Einzelweg reparieren, danach Klassenpilot ab 14.
- **Feature-Freeze "1 neu = 1 raus"** (umgesetzt in der [[Feature-Inventur und Schalter-Bereinigung]]).
- Hero "Schularbeit am Freitag? Passt." bleibt, neue Unterzeile; die Formel "Dein Stoff. Deine Übungen ..." wurde verworfen.
- Onboarding-Variante D (Sofort-Fragen aus dem Foto) erst nach den P0 und nach Evals.

## Wettbewerb

Eigener Stoff ist Table Stake (StudySmarter, sofatutor, Knowunity mit Lernplan nach Prüfungsdatum, Gemini Study Notebooks gratis im EWR). Marktplatz Lernapps 2026/27 verpasst, 2027/28 vorbereiten (siehe [[Förderungen, Wettbewerbe und Credits]]).

## Umsetzung Stufe 1 (PA-001 bis 007, PR #176, gemergt 16.12. abends)

KI-Hinweis vor dem Upload (`components/KiZustimmen.tsx`, Seite `/ki-hinweis`), Assistenten-Entwurf in `hinweise_gesehen` ("erste-seite-entwurf:{JSON}"), Heute-Karte "Deine Seite ... ist fertig", Pflicht-Haken bei der Registrierung, Erklärseite für Demo-Hochladen. Tests p223-p225. Vorher/Nachher-Bilder unter `product-audit/stufe-1/`.

**Noch offen:** Hero/Meta/FAQ "Übungen" ohne Plus, alter Statistik-Haken in `app/fast-fertig`, Chat-Kopf "Mia · KI-Tutor", rechtliche Prüfung des Pflicht-Hakens, P0-8 bis P0-10 (Erinnerungen, Startphase-Entscheidung, Funnel-Messung).

**Testinstanz-Methode:** lokal Postgres mit `tests/e2e`-Grunddaten und `mock.js`, Schalter per SQL auf "fertig" (außer bezahlen). Das lokale Startphase-Datum 31.8.2027 ist die Code-Vorgabe, live gilt 30.1.2027 (im Admin gesetzt). Weiter: [[Stoff hochladen und selbst bauen]].

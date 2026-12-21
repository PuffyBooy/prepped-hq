---
titel: Wissen: Etappe 6: Marke, Startseite und Mitgliedschaft
bereich: marketing
---

# Etappe 6: Marke, Startseite, Presse (2.12.2026)

Ziel: neue öffentliche Startseite von prepped.at für Konsumenten (Schüler:innen und Eltern), anregend, mit mehreren Designvorschlägen. Gebaut wurde erst nach ausdrücklichem „Passt/Los“. Etappe 7 (Recht) war nicht Teil davon.

## Designweg

- Runde 1: drei Richtungen A „Frisch und verspielt“, B „Ruhig und hochwertig“, C „Dunkel und Energie“. B wurde abgelehnt, A und C gefielen.
- Runde 2: Kombination A+C (Kombi-Entwurf), mehr Logo-Ideen.
- Runde 3: Art-Director-Durchgang über alle Seiten (öffentlich und App), Vorschlag in drei PRs: Logo plus Designsystem, öffentliche Seiten plus SEO plus Presse, App-Redesigns.
- Logo: nach mehreren Wechseln Richtung 8 „Sticker“, Variante „8e“ (Zeichen von 8a, Schrift von 8c). Die Form liegt zentral in `lib/logo.ts` und ist an einer Stelle tauschbar. Bilder per Skript `scripts/logo-bilder.ts`, Icons in `components/Ikon.tsx`.

## Text-Regeln (Entscheidung)

- Witz und Lockerheit bleiben. Raus kommt unpassendes Meta-Wissen: „Server in der EU“, „keine Werbung“, „kostet nie was“, „ohne Kreditkarte“, Geräte-Leisten.
- Datenschutz nur einmal in der FAQ plus eine Zeile bei „Für Schulen“.
- Keine Erwähnung eines Einlösecodes öffentlich (kommt mit dem Bezahlen). Das Startphase-Datum auf der Website kommt dynamisch aus dem Admin.
- Hilfe: Tutor als Knopf „Frag den Tutor“.
- Presse abgespeckt (kein ZIP), FAQ, Kontakt und Fußzeile schlank.

## Gebaute PRs

- #108 Logo und Designsystem (mit Fix: „Server in der EU“ stimmte für die KI nicht, Anthropic arbeitet global).
- #109 Startseite und öffentliche Seiten.
- #110 Schnellfix (Menü unter 1100 px, kein Header-Blur, favicon.ico).
- #111 alle 28 Mails im neuen Sticker-Design (gemergt 2.12. 23:28).
- #112 App-Redesigns (Teil 3). Alles auf main am 3.12.2026, 00:09.

## App-Änderungen aus dem Feedback

Schüler: „Frage an Lehrkraft“ nur mit Lehrkraft, „Stoff wünschen“ entfällt, „Code einlösen“ wandert zu „Meine Kurse“. Lehrkraft: „Schülerstoff hochladen“ und „Wünsche und Fragen“ entfallen, der Lehrer-Tutor ist nachrangig.

Mitgliedschaft (`/konto/plan`): „Shop A2“ mit Kacheln und Vorschau, Schul-Plan nicht in der oberen Reihe, stattdessen Duo und Schularbeits-Pass. Kein Achievement- oder Stufen-System. Dazu der Feedback-Knopf (Variante 1, Schalter `feedback_knopf`, Test p101).

## Recht-Check (2.12.)

Eine Marken-Recherche fand keine AT/EU-Marke „Prepped“ (Register nicht abrufbar). Empfehlung: österreichische Wort-Bild-Marke, ca. 280 €. Rote Punkte (R1 bis R6 eingebaut, weitere in Etappe 7 vermerkt): Impressum und Nutzungsbedingungen überall verlinken, Datenschutzhinweis im Kontaktformular und bei der Registrierung, „startet kein Abo“, unter 14 KI nur mit Eltern.

## Offen nach dem Bau

Schalter `feedback_knopf` im Admin auf „Alle“ stellen. Test-Mail an ein echtes Postfach senden. Das Sacré-Coeur-Branding behält das alte Logo.

Verwandt: [[Wissen: Etappe 2 bis 5: Schulen, Admin-Zentrale, Upload, Teilen]], [[Wissen: Copy-Audit und weniger Text]].

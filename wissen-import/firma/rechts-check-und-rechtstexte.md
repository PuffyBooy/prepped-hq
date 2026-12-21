---
titel: Rechts-Check und Rechtstexte
bereich: firma
---

# Rechts-Check und Rechtstexte

Hinweis: Das ist keine Rechtsberatung. Fixes im Code erfolgten erst nach Alex’ OK. Offen bleibt die Prüfung durch eine Fachperson.

## Rechtstexte (PR #120, gemergt 3.12.2026)

- Datenschutzerklärung auf dem Stand aller Etappen, neue Seite `/nutzungsbedingungen` (DSA Art. 11, 12, 14, 16, 17), Impressum mit DSA-Kontaktstelle sowie Quellen und Lizenzen.
- `EINWILLIGUNG_FASSUNG` = 2026-12-03 (alle werden einmal neu gefragt). Migration 0061 leert OAuth-Tokens (werden nicht mehr gespeichert), Migration 0062 setzt `lernen_zeigen` standardmäßig auf aus.
- Entscheidung Alex: datenschutzfreundliche Voreinstellungen (DSGVO Art. 25, § 165 TKG). „Wer lernt was“ ist für neue Konten aus, „Willkommen zurück“ (Cookie `prepped_geraet`) nur mit Häkchen „Auf diesem Gerät merken“.
- Regel: Neue Funktionen mit Personendaten immer in `app/datenschutz/page.tsx`, im Export (`lib/meine-daten.ts`) und bei den Löschfristen (`lib/aufraeumen.ts`) nachziehen. Neue KI-Datenkategorien erhöhen `EINWILLIGUNG_FASSUNG` und verlangen angepasste Tests.
- Offen damals: DSA-Begründung bei Entfernung nur manuell, Nutzungsrecht der SRDP-Formelsammlung klären, Rechtstexte der Schul-Installation nicht angepasst.

## Rechts-Check mit Ampel (13.12.2026)

Auftrag: alles Rechtliche noch einmal prüfen (Code, Live-Seite, Recherche). Ablage in `rechtliches/` (BERICHT.md und Teilberichte zu Code, Live, Kinder/Schulen/KI, Impressum/Verträge/Geld, Urheberrecht), dazu ein Claude Doc.

**Rote Punkte (Stand main 1cd0dd8):** Audit-Punkte K1 bis K4 (Eltern-Zustimmung nur Tester, Tutor-Häkchen „Eltern einverstanden“ umgeht Sperre, keine Krisenregel 147/142, plattformweite Lehrkraft-Suche und Einladungen, X-Real-IP), kein Auftragsverarbeitungsvertrag und unklare Schulrolle, DSFA und Verarbeitungsverzeichnis fehlten, Cookie-Banner mit Vorab-Häkchen, Backup-Angabe „14 Tage“ falsch (bis 8 Wochen), „keine fremden Tracker“ auf `/fuer-schulen`, Impressum ohne PLZ/Ort, kein Melden und Blockieren von Personen.

**Fakten aus der Recherche:** SRDP-Materialien stehen unter CC BY 4.0 (matura.gv.at). AI Act: Hochrisiko Bildung erst ab 2.12.2027 (Omnibus), Art. 50 gilt. Widerrufsbutton nach § 13a FAGG ab 1.10.2026. Gewerbe erst ab 18. OeAD-Marktplatz Lernapps als Maßstab für Schulen. Mail-Anbieter World4You.

## Umsetzung

- 13.12.: Alex wählte „alle 8 Code-Fixes“, PR #152, am Abend im Sammel-PR #149 gemergt (Migrationen 0071 `eltern_widerruf`, 0072 `melden_blockieren`, Tests p155 bis p159). Cookie-Fassung 3, Kontaktkonstanten in `lib/kontakt.ts` (Adresse und `hallo@`, von Alex zu bestätigen). Admin-2FA bewusst nur als Hinweis (Aussperr-Risiko). Nach dem Merge: Caddy und Eingang neu laden (X-Real-IP).
- 14.12.: Entwürfe zu DSFA, Verarbeitungsverzeichnis und AVV-Muster für Schulen in `rechtliches/entwuerfe/` (privat, nicht im Repo, mit [OFFEN]/[PRÜFEN]-Stellen).
- PR #157 (14.12.): Datenschutz-Nachtrag (Stripe, „Erklär’s zurück“, Lernfunktionen aus #154, freie Bilder, 2FA). `EINWILLIGUNG_FASSUNG` bewusst nicht erhöht. Inaktive Konten: nach 24 Monaten Vorwarn-Mail, Löschung frühestens 30 Tage nach Versand (Schalter `inaktive_konten`, ENV `INAKTIV_LOESCHEN=aus|warnen`, `lib/inaktive-konten.ts`, Test p169). `KI_EU_WEG=false` (EU-Weg gesperrt). PostHog aus bei Schulbezug (`hatSchulbezug` in `lib/nutzung.ts`).
- Fristen Zahlungsdaten (Thread „Bezahlen sicher fertig bauen“): Kasse 2 Tage, Eltern-Anfrage 30 Tage, Ereignis 90 Tage, Abos 3 Jahre nach Ende.

## Noch offen

Protokoll behält Benutzernamen, Schritt-für-Schritt-Aufgabe in der URL, `sicherheit.md` sagt 6 Monate, der Code löscht Tutor-Chats nach 90 Tagen. Fachperson prüfen lassen (Liste C). Entscheidung zu unter 14 steht aus.

Verwandt: [[Sacré Coeur: Umzug auf den main-Code]] (Schul-Rechtstexte) und [[Prepped: Überblick und Chronik]].

---
titel: Konto und Login: Design und Entscheidungen
bereich: produkt
---

# Konto und Login: Design und Entscheidungen

Alle Entwürfe entstanden erst als Design und wurden nach Freigabe gebaut.

## Login und Registrierung (2.12.2026, PR #99)

- Anmelden per 6-stelligem Code per Mail; Passwort bleibt als Alternative. Name zuerst, dann Code oder Passwort. Passkeys. Registrierung in 3 Schritten mit E-Mail-Bestätigung per Code. Schulversion mit Logo und Farbe.
- **Microsoft-Login:** nur vorbereiteter Platz, später pro Schule einschaltbar (Schul-IT muss zustimmen).
- Gebaut mit better-auth, Migration 0049 (Passkeys), Tests p87 (Code-Login) und p88 (Passkeys). Gemergt 2.12.
- Spätere Änderung (14.12.): Das Passwort ist wieder der Hauptweg, der Code per Mail der zweite Knopf. Siehe [[Anmeldung: Pflicht-2FA, Google-Login, Altersfrage]].

## Konto-Seite neu (PR #105, gemergt 2.12.2026)

Sieben Bereiche als Unterseiten von `/konto`: Profil, Schule und Klassen, Plan und Codes, Anmeldung und Sicherheit, Benachrichtigungen, Darstellung und Hilfe, Daten und Privatsphäre. Dazu Konto-Check, ein Code-Feld für alle Codes und angemeldete Geräte. Migration 0051 (`user.bild_farbe`), Test p92. Alte Anker (`/konto#...`) bleiben über `KONTO_ANKER` gültig. Das Alter/Eltern-Zustimmung zeigt die Seite nur im Bereich Daten.

## Konten, IDs, Links, Profilbilder (Entscheidungen 2.12.2026)

- **Kurz-IDs** mit Vorsatz P-/G-/S-/T-/L-, 6 Zeichen aus einem 31er-Alphabet (ohne 0/O/1/I/L), ca. 887 Mio. Möglichkeiten je Art, bei Bedarf automatisch 7 Stellen.
- **Saubere Links** (Gruppen z. B. `/g/<name>-<id>`), Benutzernamen normalisiert, Admin-Karte pro Person, Doppel-Konten zusammenführen.
- **Avatar-Baukasten statt Fotos.** Profile sind nur in den eigenen Gruppen sichtbar.
- **Einladen per Benutzername:** genaue Eingabe, Avatar und Name zur Bestätigung, die Person muss annehmen. Der Avatar beim Login wird nur auf dem eigenen Gerät gemerkt (sonst würde der Login verraten, welche Namen existieren).
- **Bau-Plan** (Etappen 8-17): Konten/Links, Google plus Einladen, Lernseiten-Ansichten, Sprachen, Mathe, Geschichte, Probeschularbeit/Noten, Baukasten Einfach/Profi, Abos/Bezahlen (Start 1.9.2027), Handy-App.
- **Bezahlen** ganz ans Ende; bis dahin Plus nur per Einlösecode. Der Zahlungsanbieter war am 2.12. nicht entschieden (später: Stripe, siehe Bezahlen-Entscheidung im Projekt).
- Hinweis: Avatar und Mini-Profil wurden in der [[Feature-Inventur und Schalter-Bereinigung]] am 20.12. gestrichen (Schalter aus).

## Namenscheck (PR #121, gemergt 3.12.2026)

Verhindert unpassende Benutzer-, Vor- und Nachnamen bei Registrieren, "Fast fertig", Umbenennen und Konto. Wortlisten und Regeln in `lib/namenspruefung.ts` (Teil-/Ganz-Listen je Grund, harmlose Ausnahmen, Klarnamen-Ausnahmen); auch Türkisch und BKS-Wörter, Gruppennamen über `nameGueltig`. Fehlalarm: Wort in `HARMLOS` ergänzen plus Testfall. Von Lehrkräften angelegte Konten sind bewusst ausgenommen. Altbestand über die Admin-Seite "Namen" (Freigaben in der Einstellung `namen_ok`).

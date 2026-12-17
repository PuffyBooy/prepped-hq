# Brief: Prepped HQ – klickbarer Design-Entwurf (Artboards)

Du baust EIN oder ZWEI Artboards (Bildschirme) für einen klickbaren Entwurf von "Prepped HQ", der internen
Firmen-Plattform von Prepped (Lernplattform für Schüler:innen in Österreich, prepped.at). HQ läuft später als
eigene App unter team.prepped.at (eigenes Login, eigene Datenbank, getrennt von Schülerkonten).
Zielgruppe: Gründer Alex (Owner) + kleines Team (Social Media, Entwicklung, Support, externe Grafikerin).
Alles auf DEUTSCH (Österreich, "Jänner" ok aber "Januar" auch ok; Datum 16.12.2026 = heute, Mittwoch, KW 51).

## Dateien
- Arbeitsordner: /home/user/hq-design/project/  (NUR deine eigene(n) Datei(en) schreiben, sonst nichts ändern!)
- Vorlage, unbedingt zuerst lesen: /home/user/hq-design/project/Main.dc.html (Stil, Aufbau, Muster)
- Menü-Baustein (nicht ändern): /home/user/hq-design/project/Nav.dc.html – einbinden mit
  `<dc-import name="Nav" aktiv="<id>" hint-size="232px,900px"></dc-import>` (ids: heute, chat, aufgaben, kalender,
  social, postfach, wissen, zahlen, prepped, team, plan)
- Formatregeln: /home/user/hq-design/FORMAT.md (lesen!)
- Nichts veröffentlichen, nichts committen. Nur die Datei schreiben. Rendern kannst du nicht – lies dein Markup
  sorgfältig gegen die Regeln.

## Pflicht-Aufbau jedes Artboards (wie Main.dc.html)
- `<html lang="de">`, `<script src="./support.js"></script>` exakt so im head.
- Gleicher `<helmet>`-Block wie Main (Fonts-Link + die .hq/.hq.dk Variablen, .kn, .kn.voll, .zt, .eing). Höchstens
  25 Zeilen CSS außer Fonts. Farben NUR über var(--bg) var(--fl) var(--tx) var(--mu) var(--ln) var(--so) +
  Akzent #c6f432 (Limette, Text darauf #111) + Ink #111111 + Warn #b45309 + Kritisch #b91c1c. Keine Verläufe,
  keine Emojis, keine Regenbogenfarben, kein Card-Wildwuchs: ruhige Linien (1px var(--ln)), 6–8px Radius,
  hohe Informationsdichte (13px Text, 12px Nebentext, Überschriften Inter Tight 14–22px).
- Wurzel: `<div class="{{wurzel}}" style="display:flex;flex-wrap:wrap;min-height:100vh;background:var(--bg);...">`
  dann Nav-Import, dann `<main style="flex: 999 1 560px; min-width: 0; ...">` mit Kopfzeile (Brotkrume
  "HQ / <Seite>", rechts Hell/Dunkel-Knopf `dunkelUm` + Haupt-Aktion), dann Inhalt.
- Dunkelmodus: state.dunkel, `wurzel: s.dunkel ? 'hq dk' : 'hq'`.
- Script: `class Component extends DCLogic`, state im constructor, alles in renderVals(). data-props mit
  `{"$preview":{"width":1440,"height":1000}}`.
- Holes nur `{{a.b}}` – keine Ausdrücke. Alles in renderVals berechnen. Handler pro Listeneintrag in renderVals
  an das Element hängen (`items.map(x => ({...x, waehlen: () => this.setState(...)}))`).
- Alle UI in Markup, nie per innerHTML/appendChild. Keine globalen keydown-Handler. Keine iframes.
- Echte <button>, <a href>, <input>+<label>. Icon-Knöpfe mit aria-label. Icons: kleine inline-SVG (stroke) oder
  typografische Zeichen wie in Nav.
- Links zu anderen Seiten: `<a href="Aufgaben.dc.html">` (relativ, gleiche Ordnerebene).
- Seitenpanels (Detailansicht) und Modals als `position: fixed` Overlay in `<sc-if>` (siehe Main "Neu anlegen").
- Breite Tabellen in `overflow-x:auto`-Box. Bei phone-Breite muss es umbrechen (flex-wrap).
- Datentabellen: echte `<table>` (border-collapse: separate; border-spacing:0), Zeilen dürfen per sc-for kommen,
  wenn gefiltert/sortiert wird.
- KEIN Knopf ohne Wirkung, wenn er eine zentrale Funktion verspricht: Anlegen, Bearbeiten, Verschieben, Filtern,
  Tabs, Suchen müssen im state funktionieren und Änderungen bleiben auf der Seite konsistent.
- Größe: zielt auf ca. 15–30 KB pro Datei. Realistische, erfundene Beispieldaten, keine echten Schülerdaten,
  kein Lorem ipsum.

## Gemeinsame Beispieldaten (bitte konsistent verwenden)
Team:
- Alex Hoebe (AH) – Owner/Gründer – Avatar-Farbe #c6f432
- Mia Berger (MB) – Social Media & Content – #fde68a
- Jonas Leitner (JL) – Entwicklung – #bfdbfe
- Lena Kraus (LK) – Support (Werkstudentin, 15 h/Woche) – #fecaca
- Sarah Wimmer (SW) – Grafik, EXTERN, nur Social-Bereich, Zugang bis 31.1.2027 – #ddd6fe
Rollen: Owner, Admin, Entwicklung, Social Media, Support, Extern (eingeschränkt), Nur lesen.
Chat-Kanäle: #general #announcements #product #development #bugs #design #social #marketing #support #ideas
#releases #growth; DMs zwischen den Personen.
Aufgaben-IDs: PRE-1xx. Bekannte: PRE-129 Datenschutz-Text Bezahlen (Alex, Hoch, überfällig seit Mo),
PRE-133 TikTok-Konto verifizieren (Mia, überfällig), PRE-138 Bug Upload bricht bei großen PDFs (>20 MB) ab
(Jonas, In Arbeit), PRE-141 Wochenplan Social, PRE-142 Onboarding-Mail Schritt 2, PRE-117 Antwort an aws
(Förderung, Frist 18.12.), PRE-150 HQ-Entwurf durchklicken.
Projekte: Prepped Mobile Experience, Onboarding Redesign, Matura 2027, KI-Tutor verbessern, Neues Pricing,
Marketing Launch Jänner, Schulkooperationen, Prepped HQ.
Social: Kanäle Instagram, TikTok, LinkedIn (Unternehmensseite), YouTube Shorts. Posts über Buffer geplant.
Beispiel: Reel "Vergessenskurve" (Do 18.12. 18:00, zur Freigabe), Story "Matura-Countdown" (heute 18:00),
LinkedIn "Warum wir Lernseiten selbst bauen lassen", Karussell "5 Lernmythen".
Postfach-Adressen: support@prepped.at, schulen@prepped.at, presse@prepped.at, alex@prepped.at.
Prepped-Zahlen: ~2.900 Konten, 340 aktiv heute, 41 neue Registrierungen heute, 420 Lernseiten diese Woche,
KI-Kosten 38,20 € diese Woche (+31 %), Plus-Abo 6,99 €/Monat, Bezahlen noch AUS (Startphase gratis bis 31.8.2027),
also MRR = 0 € heute. Viele Nutzer minderjährig: Private Lernseiten, Tutor-Chats, Uploads sind im HQ NIE
standardmäßig sichtbar (nur Notfall-Einsicht mit Grund + Protokoll durch Owner).
Technik heute in Prepped: Next.js 16, Postgres (Drizzle, RLS), better-auth mit Passkey + Pflicht-2FA,
Sentry (Fehler, Uptime-Monitore), PostHog (Nutzung, nur mit Zustimmung, nie unter 14), Stripe (aus),
Anthropic (KI), Hetzner-ähnlicher eigener Server mit Docker + Caddy, Auto-Update alle 2 Min.

## Abgabe
Schreibe deine Datei(en), lies sie einmal komplett gegen FORMAT.md + diese Regeln (geschlossene Tags,
quoted Attribute, keine Ausdrücke in Holes, jedes Hole existiert in renderVals, sc-if/sc-for mit hint-*).
Antworte am Ende kurz: Dateiname(n), welche Interaktionen funktionieren, offene Punkte. Max 150 Wörter.

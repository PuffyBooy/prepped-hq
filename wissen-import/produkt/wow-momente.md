---
titel: Wow-Momente und Bewegung
bereich: produkt
---

# Wow-Momente und Bewegung

Ausgangslage 4.12.2026: App und Website wirkten zu generisch, gewünscht war ein professioneller Wow-Effekt. Recherche (Apple Design Awards, Brilliant, Duolingo, Things, Family, Linear, Trends 2026) ergab 20 Ideen mit 11 Live-Entwürfen. Ideenseite und Klick-Demo liegen als Artifacts vor, Dateien in `wow-ideen/` und `wow-demo/`.

## Auswahl

- **Top 5 der Empfehlung:** Abhak-Moment (Signatur), Logo-Kästchen lebt (statt Comic-Maskottchen), echte Aufgabe im Startbild, Warten wird zur Show (KI-Ladezeit), Sticker-Physik.
- **Zweite Welle:** Scroll-Geschichte, Semester-Rückblick.
- **Gewählt am 4.12.:** Ideen 2 (Abhak-Moment), 3 (Kästchen lebt), 7 (Textmarker und Randnotizen), 8 (Aufgabe auf der Startseite), 9 (Warten wird zur Show).
- **Für später gemerkt:** 14 (Bereit-Ring) und 19 (kleine Geheimnisse wie Logo-Pirouette oder 404-Seite). Idee 12 (Karte wird zur Seite, View Transitions) war nur eine Rückfrage. Ton (Idee 10) wurde nicht gewählt.

## Regeln

- Show nur bei seltenen Momenten, nicht dauerhaft.
- „Reduced motion“ und ruhiger Modus werden respektiert.
- Ton ist standardmäßig aus.
- Keine Streak-Angst, kein Druck.

## Umsetzung

PR #126 (Branch `claude/project-thread-on3dcg`), gemergt am 4.12.2026 gegen 19:29. Schalter `wow_momente` im Admin, Einstellung unter Konto, Darstellung, Bewegung (Wie Gerät, Voll, Ruhig; Cookie `bewegung`). Kern in `components/wow/`, Tests p129 bis p131.

## Folgenotizen (16.12., zum Merken, noch nicht gebaut)

- Tafel auf der Lernseite (PR #171) gefällt: Animationen flüssiger machen, inhaltlich schwache Tafelbilder (nur Beispiele) verbessern.
- In der App Nutzer:innen gezielt vorschlagen, neue Funktionen auszuprobieren.

## Verwandt

Maskottchen-Konzept (4.12., nur Ideenseite, kein App-Code): Statt eines Comic-Maskottchens setzt Prepped auf das lebendige Logo-Zeichen. Siehe [[Reaktive App: Mitdenken-Funktionen]].

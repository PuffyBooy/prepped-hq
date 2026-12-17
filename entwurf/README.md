# Design-Entwurf Prepped HQ

Der klickbare Entwurf, den Alex am 16.12.2026 freigegeben hat („passt gut“). Er zeigt **Aussehen, Aufbau und Abläufe**
jeder Seite mit erfundenen Beispieldaten. Er ist kein App-Code.

## Ansehen

- Im Browser von Alex: Design-Canvas auf claude.ai (https://claude.ai/artifact/FACB2UMzkadGGNk92gZvog).
- Lokal lassen sich die Dateien **nicht direkt öffnen**: Sie brauchen die Laufzeit `support.js` der Design-Canvas,
  die hier nicht liegt. Für Claude Code: das Markup und den `class Component`-Teil lesen. Dort stehen Texte,
  Beispieldaten, Zustände und was jeder Knopf tut.

## Inhalt

| Ordner/Datei | Was |
|---|---|
| `seiten/*.dc.html` | eine Datei pro Seite, Namen wie in `docs/SEITEN.md` (`Main` = Heute, `Claude` = KI verbinden, `Nutzer` = Prepped-Nutzer) |
| `seiten/Nav.dc.html` | Menü-Baustein, Gruppen und Reihenfolge |
| `seiten/AufgabenB.dc.html` | Reiter „Aufgaben“ im Chat-Kanal (Entwurf B) |
| `seiten/Plan.dc.html` | Besprechungsseite „Plan & Architektur“, kommt nicht in die App |
| `seiten/canvas.json` | Anordnung auf der Canvas |
| `varianten/` | Aufgaben-Varianten A (verworfen) und C (ursprüngliche Fassung, eingearbeitet in `seiten/Aufgaben.dc.html`) |
| `BRIEF.md` | Beispieldaten (Team, Kanäle, Aufgaben, Zahlen) und Stilregeln |
| `UEBERSICHT.md` | die 10 Regeln für übersichtliche Seiten |
| `FORMAT.md` | Format der `.dc.html`-Dateien (nur zum Lesen nötig) |

## Wichtig

- Farbwerte hell/dunkel: `<helmet>` in `seiten/Main.dc.html`.
- Bei Widerspruch gilt `docs/`. Bekannt veraltet im Entwurf: „Eigener E-Mail-Server nicht bauen“ (jetzt Stalwart,
  siehe `docs/MAIL.md`), Wochenbericht „Vorlage + Anthropic“ (jetzt ohne eingebaute KI), Demo-Knöpfe auf der
  Login-Seite, „Review-Modus“ im Menü.

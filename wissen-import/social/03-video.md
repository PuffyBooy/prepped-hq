---
titel: Social: Video-Handbuch
bereich: marketing
---

# Video-Handbuch

Gilt für TikTok und Instagram-Reels. Ab jetzt postet eine eigene Person die Videos über das HQ. Fertige Videos kommen in die [[Social: Videodatenbank]]. Diese Seite sagt, wie ein Video aussehen muss und was vor dem Hochladen zu prüfen ist.

## Aufbau (30 bis 40 Sekunden)

| Zeit | Teil | Was |
|---|---|---|
| 0 bis 2 s | Einstieg | Sofort etwas Großes: eine Frage, eine Zahl, „POV: 22:30, morgen Mathe-SA“. Kein Logo, kein „Hallo“. |
| 2 bis 8 s | Alltag | Schulsituation mit Übertreibung |
| 8 bis 22 s | Studie | Etikett „STUDIE · KANADA 2013“, Balken, Zähler, große Zahlen |
| 22 bis 30 s | Wendung und Tipp | Ein klarer Tipp, oft als Abhak-Liste |
| letzte 2 bis 3 s | Schluss | Papier-Hintergrund, Wortmarke groß, „Mehr auf prepped.at“ |

Alle 1 bis 3 Sekunden passiert etwas. Zahlen zählen hoch, Balken füllen sich, Haken zeichnen sich. Blitz oder Wackler nur bei der großen Pointe.

## Stile

Nie zweimal hintereinander derselbe Stil. Beispielvideos stehen im Marken-Ordner (Kanal TikTok, Motiv beginnt mit „Stil:“).

- **Kinetische Typo:** riesige Wörter fliegen und stempeln, hell.
- **Handy-POV:** Benachrichtigungen und Displays, Limette.
- **Duell / Split-Screen:** zwei Teams, wenn eine Studie zwei Gruppen vergleicht.
- **Karopapier / Notizzettel:** Heft-Look.
- **Retro-Arcade / 8-Bit:** dunkel, Neon-Gitter, SCORE, LEVEL UP.
- **Was wäre wenn (3D):** Low-Poly-Welt, „Versuch 3 von 6“, absurde Steigerung, durchgehender Beat.
- **Klassenchat-Mix:** POV, Chat-Blasen, dann Typo, Kurve oder App-Bild.

Echte App-Bilder höchstens 1- bis 2-mal pro Woche. Neue Stile sind willkommen, solange Farben, Figur, Untertitel und Schlussbild gleich bleiben.

## Untertitel

- Wort für Wort, 1 bis 3 Wörter pro Einblendung. Neue Gruppe bei Pause über 0,35 s oder nach Satzzeichen.
- Inter Display 900, 80 px, weiß mit schwarzer Kontur und Schatten, das aktuelle Wort in Limette.
- Zahlen als Ziffern.

## Stimme

- Locker, kurze Sätze, Witz durch Übertreibung. Wie unter Freund:innen, nicht wie Werbung.
- Die Stimme kommt aus einem Stimmklon (ElevenLabs). Welche Stimme pro Video benutzt wird, steht in der Tagesmappe. Eine echte Person muss die Verwendung ihrer Stimme erlaubt haben.
- „Was wäre wenn“: Telegramm-Sätze mit Zahlen („Acht Uhr. Gelernt: null.“), jeder Versuch beginnt mit „Also …“, ein Running Gag, Umkehr am Ende.

## Musik und Geräusche

- Eigene Musik, instrumental, passend zum Stil (Lo-fi-Klavier, Marimba, 8-Bit …).
- Leise: ca. 22 dB unter der Stimme. Stimme ca. −14 LUFS.
- Ausnahme „Was wäre wenn“: durchgehender Beat ca. 7 dB unter der Stimme, wird bei Pointen leiser, mit Soundeffekten.
- Dieselbe Musik höchstens 2- bis 3-mal.
- **Keine** fremden Songs und **keine** Trend-Sounds ins Video einbauen. Musik aus der TikTok-App gehört nur dort in die App, nie ins Video.

## Prüfliste vor dem Hochladen

- [ ] 1080 × 1920, MP4, 30 bis 40 Sekunden, unter 300 MB
- [ ] Einstieg in den ersten 2 Sekunden stark, kein Logo am Anfang
- [ ] Figur ohne Gesicht, Logo aus den Originaldateien
- [ ] Untertitel passen zur Stimme, Zahlen stimmen
- [ ] Quelle klein im Bild und in der Caption
- [ ] Keine fremde Musik, kein Trend-Sound
- [ ] Schluss mit Wortmarke und „Mehr auf prepped.at“
- [ ] Keine erkennbaren Schüler:innen, keine echten Namen
- [ ] Der Stil ist nicht derselbe wie beim letzten Video
- [ ] Ton läuft gleichmäßig, nichts übersteuert

## Technik (für die, die selbst bauen)

Videos entstehen als HTML-Szenen, gefilmt mit Playwright und zusammengesetzt mit ffmpeg. Die Wort-Zeitstempel der Stimme steuern die Schnitte. Die Bauskripte stehen im Marken-Ordner und in [[Social: Dateien und Vorlagen]]. Wer kein Video bauen will, kann ein fertiges Video einfach prüfen und posten.

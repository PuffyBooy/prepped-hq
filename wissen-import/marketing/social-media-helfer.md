---
titel: Social-Media-Helfer und Videoproduktion
bereich: marketing
---

# Social-Media-Helfer und Videoproduktion

Konzept vom 11.12.2026 (Claude Doc, zunächst kein Code), seitdem laufend ausgebaut. Ziel: täglich Social-Inhalte für Prepped erzeugen, die ein Mensch freigibt.

## Ablauf (Stand 20./21.12.)

- Eine geplante Claude-Aufgabe startet täglich um 18:37 (Wien) einen neuen Thread „Social-Mappe für TT.MM.“. Er liefert die Inhalte für den nächsten Tag unter `social/JJJJ-MM-TT/` (TAGESMAPPE.md plus Bilder und Videos).
- Nach Freigabe („passt“) plant der Thread alles über den **Buffer-Connector**: LinkedIn-Seite, Instagram (Karussell und Reel) und TikTok. Seit 17.12. geht alles **automatisch**, mit eigener eingebauter Musik, ohne Buffer-Erinnerungen. Postzeiten wechseln täglich (LinkedIn morgens, Karussell mittags, TikTok und Reel am späten Nachmittag und Abend).
- Reddit und gutefrage postet immer ein Mensch selbst. Pro Mappe 10 bis 20 Fragen mit Antwortentwurf, Schwerpunkt gutefrage.
- Buffer Free erlaubt 10 geplante Posts.

## Regeln

- Posts: interessante allgemeine Themen (Lernforschung, Mythen, Kurioses), keine Firmen-News und kein Tracking. Quellen angeben (z. B. Studien mit Zahlen).
- Kein ungeprüftes Auto-Posten auf Reddit oder gutefrage, auf Reddit offen als Gründer auftreten.
- Antworten enden locker mit dem Hinweis auf die selbst gebaute Lern-App (Link bevorzugt auf den passenden Ratgeber-Artikel). Bei gutefrage höchstens 1 Link pro Antwort und 1 bis 2 solche Antworten pro Tag. Entfällt, wenn ein Subreddit Eigenwerbung verbietet oder der Fragesteller unter 14 ist.
- Kinder nie direkt zum Kauf oder Download auffordern (UWG Anhang Z 28), keine DMs an Minderjährige, Sacré Coeur nicht als Partner nennen.
- Videos ohne KI-Kennzeichnung eingeplant (Entscheidung 17.12.). Hinweis an Alex: Stimmklone können nach TikTok-Regeln und EU-KI-Gesetz kennzeichnungspflichtig sein.
- TikTok-CML-Musik gehört nur in die TikTok-App, nicht ins Video. Trend-Sounds nie einbauen.

## Videos

- Technik: HyperFrames lokal mit GSAP, Playwright und ffmpeg. Wort-Zeitstempel aus ElevenLabs steuern die Schnitte. Stimme und Musik über ElevenLabs. Blender (bpy) für 3D-Szenen.
- Figur: nur das echte Logo-Zeichen (Kästchen, Haken, Funken), ohne Gesicht.
- Stile rotieren, nie zweimal hintereinander gleich: App im Rampenlicht, kinetische Typo, Klassenchat-POV, Neon-Kurve, Vorher/Nachher, Collage, später Handy-POV, Split-Screen, Karopapier, Retro-Arcade, Papier-Collage, Kreidetafel-Quiz, Code-Editor, Online-Quiz. Stilguide: `social/Prepped-Social-Stilguide.zip` und `social/STILGUIDE.pdf`.
- Stimmen: Stimmklone von Alex und eines Teammitglieds abwechselnd, dazu wechselnde Standard-Stimmen. Musik soll leise oder angenehm sein, nie generisch.
- „Was wäre wenn“-Stil nach einem TikTok-Vorbild: Low-Poly-3D-Welt, Telegrammsätze mit Zahlen, Zähler-Etikett, absurde Steigerung. Für diesen Stil gilt ein lauter Beat. Probevideo „Lernversuche“ gibt es auf Deutsch und Englisch (20.12.).

## Reichweite (15.12.)

Anfangs 0 Aufrufe: Instagram-Karussells alle 0, TikTok 3/2/0/0 Views, 1 Follower. Diagnose: neues Konto ohne App-Aktivität, nur API-Posts, Karussells erreichen kaum Nicht-Follower, Postzeit 8:00 während der Schulzeit. Maßnahmen: Reel zusätzlich, Zeiten 17 bis 19 Uhr, Stimme im Video. Bezahlte Werbung gibt es vorerst nicht (EU: keine Profiling-Werbung an Minderjährige).

## Grenzen der Quellen

Reddit blockt Cloud-Zugriffe, die API nimmt keine neuen Apps. Zugriff über Firecrawl (Suche per `site:reddit.com`, Alexandria-Scrape für Kommentare). Budget ca. 30 Credits pro Tag. Neue Sitzungen müssen `firecrawl-cli` installieren. gutefrage: Tag-Seiten (`/tag/lernen`, `/noten`, `/mathe`, `/schule`) per `--format rawHtml` abrufen, vorher prüfen, ob schon beantwortet.

## Offen

API-Lage: LinkedIn-Page-API nur für eingetragene Firmen, TikTok nur privat.

Siehe auch [[SEO und Google-Auffindbarkeit]] und [[E-Mail-Signatur, Mail-App und Outreach]].

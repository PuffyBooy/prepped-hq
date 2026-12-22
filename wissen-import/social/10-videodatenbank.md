---
titel: Social: Videodatenbank
bereich: marketing
---

# Videodatenbank

Alle fertigen Videos liegen im HQ unter **Marken-Ordner → Videos**. Wer ein Video produziert hat, lädt es dort hoch. Wer eine Tagesmappe baut (Mensch oder KI), sucht dort ein fertiges Video aus oder baut ein neues.

## Video hochladen (z. B. Diego)

1. HQ → Marken-Ordner → Tab **Videos** → „+ Hochladen“ (Art steht schon auf Video).
2. Datei wählen (MP4 oder WebM, bis 300 MB) und ein kurzes Motiv schreiben.
3. Wenn möglich gleich ausfüllen: **Thema** (z. B. „Mischen beim Üben“), **Stil** (z. B. Retro-Arcade), **Stimme** (z. B. Alex), **Skript oder Notiz**.
4. Alex gibt das Video frei. Bis dahin sehen es andere Externe nicht.

## „Gib es in die Videodatenbank“ (mit der KI)

Wer seine KI mit dem HQ verbunden hat (KI verbinden), sagt nach dem Hochladen zum Beispiel: „Ich habe ein neues Video hochgeladen, Thema Schlaf, Stil Handy-POV, Stimme Alex. Trag es in die Videodatenbank ein.“

- Die KI findet das Video (`videos_suchen`, am besten mit „nur unbeschrieben“) und trägt Thema, Stil, Stimme und Skript ein (`video_beschreiben`).
- Die KI **sieht das Video nicht**. Sie trägt nur ein, was du sagst, und fragt nach, wenn etwas fehlt.
- Je nach Einstellung unter KI verbinden → Automatik passiert das sofort (mit „Rückgängig“) oder als Entwurf, den du bestätigst.
- Posten, freigeben oder löschen kann die KI nie.

## Die KI lädt das Video selbst hoch (Hochlade-Link)

Wenn deine KI ein Video selbst erzeugt hat (zum Beispiel Claude mit Shell und Internet), kann sie es ohne dich ins HQ schicken:

1. Sie ruft `video_hochladelink` auf (mit Motiv, wenn bekannt auch Thema, Stil, Stimme, Skript) und bekommt einen **einmaligen Link**, der 30 Minuten gilt.
2. Sie schickt das Video per **PUT** an diesen Link, zum Beispiel mit `curl -X PUT --data-binary @video.mp4 "<Link>"` (MP4 oder WebM, bis 300 MB).
3. Das Video liegt danach in der Videodatenbank und **wartet auf die Freigabe** durch Alex. Die KI findet es mit `videos_suchen`.

Einmalig heißt: Der Link wird beim ersten Versuch verbraucht, auch wenn der Upload scheitert. Dann holt die KI einen neuen. Pro Person sind höchstens 5 offene Links möglich.

**Wichtig:** „Video selbst hochladen (Hochlade-Link)“ steht von Anfang an auf **Automatisch** (die Voreinstellungen lassen es auch so). Bei „Fragen“ bekäme nur die Person den Link im HQ, nie die KI; bei „Aus“ gibt es keinen Link. Das Video wartet danach in jedem Fall auf die Freigabe.

**Was nicht geht:** ChatGPT kann das meistens nicht. Der Code-Container von ChatGPT darf keine eigenen Anfragen ins Internet schicken (nur Paket-Installationen), also kann er auch keinen PUT an das HQ senden. Dort bleibt der Weg: Video herunterladen und im HQ unter Marken-Ordner › Videos hochladen. Claude mit Shell und freiem Internet (zum Beispiel Claude Code am Mac) kann es. Claude im Browser-Chat und ChatGPT ohne Shell nicht.

### Anweisung an die KI (zum Kopieren)

> Du hast Zugriff auf das Prepped HQ. Wenn du ein fertiges Video (MP4 oder WebM, höchstens 300 MB) erzeugt hast und es in die Videodatenbank soll: Rufe `video_hochladelink` mit einem kurzen Motiv auf (Thema, Stil, Stimme und Skript nur, wenn du sie sicher kennst). Schicke die Datei dann mit `curl --fail -X PUT --data-binary @VIDEO.mp4 "<upload_url>"` an den Link. Der Link gilt 30 Minuten und nur einmal. Prüfe mit `videos_suchen`, dass das Video da ist. Wenn du keine Shell mit Internet hast, sag das ehrlich und bitte mich, das Video im HQ unter Marken-Ordner › Videos hochzuladen. Behaupte nie, ein Video sei hochgeladen, wenn du es nicht geprüft hast. Posten oder freigeben kannst du nichts, das macht ein Mensch.

## Ein Video abholen (ansehen und einplanen)

Mit `video_abholen` (id aus `videos_suchen`) bekommt die KI einen Link, unter dem sie das Video herunterladen kann (zum Beispiel `curl -o video.mp4 "<download_url>"`). Der Link gilt 60 Minuten, nur für dieses eine Video, ohne Anmelden und mehrfach. So kann die KI das Video ansehen (Bilder daraus ziehen) und es Buffer als öffentliche Adresse geben. Posten oder freigeben kann sie nichts; geplant wird erst, wenn das Video freigegeben ist. Den Link nie weitergeben.

## Ein Video für die Tagesmappe wählen

- Suchen nach Thema, Stil oder Stimme, Stand **Bereit** (noch nicht gepostet).
- Stil wechseln: nicht denselben wie beim letzten Video nehmen ([[Social: Video-Handbuch]]).
- Thema nicht doppelt: erst schauen, ob es dazu schon ein gepostetes Video gibt (Stand **Schon gepostet**).
- Passt nichts, ein neues Video bauen lassen und hier eintragen.
- Nach dem Posten den Stand auf **Schon gepostet** setzen („Als gepostet markieren“, nur Team oder per KI).

## Stände

| Stand | Bedeutung |
|---|---|
| Bereit | fertig, noch nicht gepostet |
| Schon gepostet | wurde gepostet (Datum wird gemerkt) |
| Archiv | nicht mehr verwenden (veraltet, Fehler, neuere Fassung) |

## Aufräumen: gepostete Videos verschwinden

14 Tage nachdem ein Video auf **Schon gepostet** gesetzt wurde, löscht das HQ die Videodatei automatisch (das spart Platz). Thema, Stil, Stimme, Skript und Stand bleiben, damit man sieht, was schon war. Wer das Video noch braucht, lädt es vorher herunter. Ein Video mit Stand **Bereit** oder **Archiv** bleibt liegen.

## Regeln

- Nur Videos, die [[Social: Datenschutz und Verbote]] einhalten (keine erkennbaren Schüler:innen, keine fremde Musik).
- Thema und Quelle gehören ins Skript oder die Notiz, damit die Caption später stimmt.
- Fehlerhafte Videos nicht löschen, sondern auf Archiv setzen und in der Notiz schreiben, was falsch war.

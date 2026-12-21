---
titel: Wissen: Baukasten zeichnet selbst und freie Webbilder
bereich: produkt
---

# Baukasten: selbst zeichnen, freie Bilder, mehr Interaktivität

Konzept vom 13.12.2026. Wunsch: Der Baukasten soll zeichnen (zum Beispiel Physik-Graphen), Bilder aus dem Netz nur von Whitelist-Seiten mit freier Lizenz holen und besser zum Lernen taugen.

## Ist-Stand vor dem Bau

Der Tutor zeichnet schon Geometrie und Diagramme (`lib/zeichnung.ts`, `components/TutorZeichnung.tsx`), aber nicht als Seitenblock. Der Baukasten hat Funktion, Graph, Waage und Beschriftung, aber kein echtes Bild. Der Bild-Block ist nur Upload.

## Pakete und Entscheidung

- A: Geometrie und Diagramme als Block, „Erst raten, dann aufdecken“, „Erklär's mir anders“.
- B: freie Bilder, Bilder-Quiz, Bild mit Antippstellen.
- C: Physik (s-t- und v-t-Diagramm, Welle, Kräfte).
- D: Karte (selbst gehostete PMTiles, nicht OSM-Kacheln), Molekül, Reaktionsgleichung, Begriffsnetz. Später Stromkreis, 3D.

Am 13.12. wurde „A, danach B“ gewählt und mit drei Subagents gebaut. Danach sollte alles in einen Mega-PR: PR #151 zielt auf den Sammel-PR #149. Migration 0070_freie_bilder (Tabelle `webbild`, `meldung.material_id`). Tests p148 (Geometrie/Diagramm), p149 (Vorhersage und „Anders erklären“), p151 (freie Bilder). Schalter `lernen_interaktiv` und `freie_bilder` (Tester). Geometrie läuft unter `mathe_interaktiv`, Diagramm unter `faecher_bausteine`.

## Regeln für freie Bilder

- Quellen-Whitelist in dieser Reihenfolge: Wikimedia Commons, Openverse (nur als Suchindex), Smithsonian, NASA, Europeana/Rijksmuseum, Library of Congress (Free-to-Use), Pixabay (eingeschränkt).
- Erlaubte Lizenzen: Public Domain, CC0, CC BY, CC BY-SA.
- Nicht verwenden: Unsplash (Hotlink-Pflicht), Pexels, OpenStax (NC), Google, Flickr direkt.
- Lizenz wird serverseitig aus der Quelle gelesen, nie von der KI. Anzeige mit Namensnennungszeile (TASL). SA-Bilder nicht verändern.
- Bilder werden auf den eigenen Server kopiert (DSGVO), mit Lizenz-Snapshot. Es gibt einen Melden/Ersetzen-Knopf.
- KI-Bildprüfung vor Verwendung, unter 14 strenger. Keine Privatpersonen und keine Logos.
- Das Zitatrecht für Unterricht (§ 42g UrhG) gilt für Prepped nicht.
- GeoGebra einbetten ist kommerziell nur mit Lizenz möglich. PhET-Simulationen (Stand vor 29.03.2026) stehen unter CC BY 4.0 und dürfen selbst gehostet werden.
- Wünsche der KI nach Bildern werden vor der Übernahme in Blöcke aufgelöst (`materialId` am KI-Block), damit es auch in „Vorhersage“ funktioniert.

## Offen

Live-Test gegen echte Commons-, NASA- und Openverse-Antworten. Ein Satz in der Datenschutzerklärung zu den freien Bildern.

Verwandt: [[Wissen: Bessere Erklärungen auf der Lernseite]], [[Wissen: Prepped für HTL und HAK: Informatik]].

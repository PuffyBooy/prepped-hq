---
titel: Interaktiv-Ausbau: Physik, Chemie, Karte
bereich: produkt
---

# Interaktiv-Ausbau: Physik, Chemie, Karte

Wunsch vom 14.12.2026: "die nächsten Stufen, interaktiver". Umgesetzt mit sieben Subagents in Worktrees als PR #159 (Label alle-tests), zusammengeführt im Sammel-PR **#160** (zusammen mit #156, #157, #158). #159 wird nicht einzeln gemergt.

## 18 neue Schalter (alle Vorgabe tester)

- **Physik** (`lib/physik.ts`): bewegung, kraefte, welle.
- **Chemie** (`lib/chemie/`): molekuel, reaktionsgleichung.
- **Karte/Begriffsnetz** (`lib/karte.ts`, `lib/begriffsnetz.ts`): karte, begriffsnetz.
- **Üben** (`components/ueben/`): bild_antippen, bilder_quiz, feld_sofort, naechster_schritt, selbst_einschaetzen.
- **Heute** (`app/HeuteInteraktiv.tsx`): heute_gestern, fehler_revanche, plan_anpassen.
- **Lehrkräfte** (`components/lehrer/`): klassen_puls, lehrer_live, stolperstellen.

Tour-Zeilen wurden gesammelt (neues/bauNeu/neuImUnterricht). Tests p180-p186 (Physik bis Lehrer). Screens liegen in den Projektdateien unter `interaktiv-ausbau/`.

## Technik im Detail

- **Karte:** maplibre-gl und pmtiles. Die PMTiles-Datei liegt am Server im `KARTEN_ORDNER` (Standard `uploads/karten/basis.pmtiles`), Anleitung in `docs/karten.md`. Ohne Datei fällt die Karte auf eine SVG-Umrisskarte zurück. `proxy.ts` lässt `/api/karten/` an der IP-Bremse vorbei.
- **Migration 0076** (`user.klassen_puls_aus`, Tabelle `aufgabe_antwort` mit Zeilenrechten; Test p22 zählt 29 RLS-Tabellen).
- **Drizzle-Falle:** Migrationen laufen nur, wenn `when` im Journal größer ist als die zuletzt angewandte. Wer 0074/0075 nach 0076 mergt, muss dort `when` erhöhen. Im Sammel-PR wurde die Reihenfolge 0074 → 0075 → 0076 mit neu verketteten Snapshots hergestellt.
- Nebenbei: `lib/db/rls.ts` teilt Speicher über `globalThis` (`alsSystem` wirkte in manchen Modulen nicht).

## CI-Fixes in #160

Bild-Zuordnen-Klicksperre nur bei Maus oder gleichem Begriff (p183); Admin-Tour hat 13 Schritte (p41); Such-Listen markieren per `onMouseMove` statt `onMouseEnter` (p78). Dependabot-PRs #139/#128 bewusst nicht enthalten.

## Einordnung

Die reaktiven Ideen ("App arbeitet mit dir") sind hier teils umgesetzt. In der [[Feature-Inventur und Schalter-Bereinigung]] wurde das Ausmaß der Schalter später überprüft. Verwandt: [[Lern-Funktionen: Lernen tiefer, Formelsammlung, Podcast]].

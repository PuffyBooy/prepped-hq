---
titel: Einführungs-Tour und Mitmach-Tutorial „Deine erste Seite“
bereich: produkt
---

# Einführungs-Tour und Mitmach-Tutorial „Deine erste Seite“

## Tour neu (PR #118, gemergt 3.12.2026)

Alex wollte das Tutorial neu. `components/Tour.tsx` baut die Schritte aus Rolle, Vorname und den aktiven Funktionen (`schritte(rolle, vorname, {funktionen, mitLehrkraft})`). `Heute.tsx` übergibt `aktiveFunktionen` und `hatLehrkraft`. Funktionen im Teststadium erscheinen nur im Schritt „Neu dabei“ (Schüler:innen) bzw. „Neu im Baukasten“ (Lehrkräfte), und nur wenn sie an sind. Look: Limetten-Sticker am Start und Ende, Karten mit Symbol und Fortschrittsbalken.

Regeln für die Pflege:

- Neue Funktion mit Schalter: auch in `Tour.tsx` (Listen `neues` und `bauNeu`) eintragen.
- Test-Falle: `lib/schalter.ts` merkt sich Schalter 30 Sekunden. Nach einer Änderung in der Datenbank in Tests die Admin-Seite `/admin/tester` speichern (p41 `schalterNeuLaden`).

## Mitmach-Tutorial „Deine erste Seite“ (14.12.2026, PR #156)

Das Tutorial baut optional gleich die erste Lernseite. Entwurf als Artifact, Dateien in `tutorial-mitmachen/`.

Entscheidungen vom 14.12.:

- Erscheint beim ersten Login statt der Tour.
- Eigenes Material ist Pflicht (kein Nur-Thema, kein Beispiel).
- Die erste Seite zählt normal zum Stapel-Limit.
- Kein Weg für unter 14: Die Altersfrage kommt fest in die Registrierung (PR #155). Wer die KI nicht nutzen darf, bekommt die Tour.

Technik: Schalter `erste_seite` (Vorgabe Tester, keine Migration). Der Stand liegt in `user.hinweise_gesehen` (`erste-seite-spaeter`, `erste-seite-bau-<id>`, `erste-seite-fertig`). Dateien: `lib/erste-seite.ts`, `app/erste-seite/`, `components/ErsteSeiteStart.tsx`, Einbau in `app/Heute.tsx`. CSS-Klassen heißen `ers-*`. Test p190. PR #156 gemergt am 14.12. gegen 20:47.

## Audit-Befund (16.12.)

Der Produkt-Audit fand als P0 eine fehlende KI-Einwilligung im Erste-Seite-Assistenten (Audits liegen unter berichte).

Bekannte rote CI-Tests, nicht von diesem PR: p137 (Schalter `mitdenken`, auch auf main) und p66 (Speicher, wackelig).

---
titel: Stoff hochladen und selbst bauen
bereich: produkt
---

# Stoff hochladen und selbst bauen

Leitidee: Schüler:innen und Lehrkräfte geben ihren Stoff einfach ab, die KI erkennt das Fach, plant Themen und baut Lernseiten. Der Weg entstand in drei Schritten.

## 1. KI-Themen aus hochgeladenem Stoff (ab 1.12.2026)

- **Bestand:** `lib/stoff-bau.ts` ("Mach daraus Stoff") plante schon Themen (bestehend oder neu, höchstens 6, je höchstens 4 Seiten) und baute Entwürfe. Lücken: Fach musste vorher gewählt werden, nur alles übernehmen oder verwerfen, Datum war "heute", Material blieb ohne Thema, nur für Admin.
- **Entscheidung 1.12. ("Überall"):** Admin und Lehrkräfte (Unterricht, Mein Stoff). Fach automatisch erkennen, gleich bauen, Themen einzeln freigeben, Datum und Prüfung aus dem Material, Material ans Thema hängen, große Stapel in Runden.
- **Chat vor dem Bauen:** Die KI fragt zurück, der Vorschlag ändert sich mit, erst "Jetzt bauen" startet; Haken "ohne Rückfragen gleich bauen". Gilt für Upload-Stapel und einzelne Seiten (`lib/ki-klaeren.ts`, Baukasten "Eigener Wunsch").
- PR #93 (main) und #94 (sacre-coeur) gemergt 1.12.; Migrationen 0044/0045 (dort 0042/0043).
- **10.12. (PR #135):** Der Einstieg im Baukasten fehlte seit Etappe 6.3; jetzt Karte oben, Reiter "Stoff hochladen (KI)", Textfeld für Stoff, "KI schlägt vor" (Abhaken-Liste), "Ganze Seite mit KI verbessern", HEIC-Umwandlung für die KI (`lib/heic.ts`).
- Freemium-Idee: gratis wenige Stapel, Plus mehr und größer plus Übungen/Probetest, Schul-Plan mit gemeinsamem Budget. Grenzen sind einhängbar gebaut, siehe [[Mega-Plan: Prepped für alle Schulen]].

## 2. "+ Hochladen" für Schüler:innen (PR #146, gemergt 12.12.2026)

Wunsch: Schüler:innen bauen autonom, ohne Admin oder Lehrkraft; der Name "Hochladen" bleibt.
- Vorher führte der Knopf zu den Mitschriften (Datei geht an die Lehrkraft). Jetzt: Fach oder Lerngruppe wählen, Klär-Chat, bauen, lernen. Ergebnis unter "Mein Stoff" und im Baukasten.
- **Regeln:** Keine Freigabe nötig (in der Gruppe sofort sichtbar), Lehrkraft wird automatisch benachrichtigt, Admin sieht neue Schüler-Lernseiten und kann zuweisen. Nur ein Fach gewählt = privat, bis der Admin "für alle" freigibt. Datenschutz und Nutzungsbedingungen: "ungeprüft, eigene Verantwortung". Unter 14 gelten die gleichen Sperren (Eltern-OK, KI-Einwilligung). Optional "Wofür?" mit eigener Prüfung; der Admin kann sie zur Klassen-Prüfung machen.
- Technik: Migration 0067, Schalter `selbst_bauen`, Seiten für Hochladen, "Meins" und Admin-Übersicht, `lib/selbst-bauen.ts`, Tests p143/p144. Kosten über `stapel_pro_monat`.
- Sacré Coeur läuft seit 9.12. auf dem main-Code, der Schalter wird dort im Admin gesetzt.
- Nachbesserung PR #165 (15.12.): Vorgabe "Nur für mich, die KI erkennt das Fach" (kein Fach-Zwang), Chip "Weiß ich nicht" im Assistenten.

## 3. Mit der Klasse teilen (PR #168, 15.12.2026)

Knopf, um selbst gebaute Seiten ohne Freigabe "auf eigene Gefahr" mit der Klasse zu teilen. Steckt im Sammel-PR #170 (Migration 0081; Schalter `klasse_teilen` laut Entscheidung auf "fertig").
- Regeln: nur ab 14, Haken "eigene Verantwortung", nur offizielle Klasse, eigene Prüfung wird nicht Klassen-Prüfung, Meldung "unpassend" oder "Urheberrecht" zieht sofort zurück, Lehrkräfte im Fach bekommen einen Postfach-Hinweis, Besitzer:in kann weiter bearbeiten, Konto löschen löscht auch Geteiltes, Nutzungsbedingungen (de/en) ergänzt.
- Diese Regeln hat die Entwicklung selbst festgelegt; sie wurden nicht einzeln abgestimmt.

Verwandt: [[Produkt-Audit 16.12.2026]] (Assistent "Deine erste Seite" als größter Schwachpunkt).

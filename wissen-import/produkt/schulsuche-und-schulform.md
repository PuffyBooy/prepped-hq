---
titel: Schulsuche und Schulform-Vorsortierung
bereich: produkt
---

# Schulsuche und Schulform-Vorsortierung

## Schulsuche neu (3.12.2026, PR #119)

Wunsch: Die Schulsuche soll die Adresse kennen und Akzente ignorieren.

- `lib/schulsuche.ts` sucht im Speicher und lädt bei geändertem Fingerabdruck neu.
- Wiener Postleitzahlen werden aus der Gemeindekennziffer abgeleitet. Die Straße ist im Admin pflegbar.
- Schuladressen kommen aus dem **BEV-Adressregister** (CC BY 4.0). Pflichtvermerk: „© Österreichisches Adressregister, Stichtagsdaten vom TT.MM.JJJJ“.
- Neu: `lib/bev-adressen.ts`, `lib/schul-adressen.ts`, `npm run schulen:adressen`, im Admin unter Schulen der Knopf „Adressen ergänzen“. Migration 0060 (`schule.adresse_stand`; null bedeutet von Hand gepflegt und wird nie überschrieben).
- Tests p112 und p113. PR #119 gemergt am 3.12.2026.
- Ungeprüft am echten Datensatz, weil statistik.at und bev.gv.at aus der Cloud gesperrt waren: aktuelle ZIP-URL und Wien-Gemeindekennziffer (wird auf 90001 angeglichen). Nach dem Merge: Trockenlauf und Protokoll ansehen.

## Vorsortierung nach Schulform (15.12.2026, PR #167)

Entscheidung: Kein eigener Programmierbereich. Alle behalten alles, Prepped sortiert nur vor. Ohne Schule wählt man bei der Registrierung einmal die Schulform (freiwillig, „weiß nicht“ möglich), mit Schule ergibt sie sich automatisch.

- Werte: ahs, htl, hak, bhs, ms, andere. Null bedeutet unbekannt.
- Ableitung aus der Hauptschule über Schultyp und Schulart („Technik“ = HTL, „HAK/HAS“ = HAK) oder über den Namen. Code in `lib/schulform.ts` und `lib/schulform-server.ts`.
- Wirkung: Informatik zuerst bei HTL und HAK, Matura-BHS zuerst, Übungen-Kacheln (bei MS Matura hinten), Heute-Startfrage (nur bei weniger als 2 Vorschlägen), KI-Zeile im ungecachten Teil (Seitenbau, Übungen, Tutor, Baukasten).
- Schalter `schulform` (erst Tester, dann über den Mega-PR #170 am 16.12. auf „fertig“). Migration 0080 `user.schulform`. Test p211.

## Offen

- `code` als Übungsart im Übungen-Bauer: Das Codefeld meldet keine Ergebnisse an Punkte und Fehlerheft.
- Frage nach Google- und Apple-Login fehlt noch.

Siehe auch [[Feature-Schalter und Notfall-Aus]].

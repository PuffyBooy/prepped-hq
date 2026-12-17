# Runde 2: Übersichtlicher machen (Alex: "mach das Design auch übersichtlicher")

Das Menü (Nav.dc.html) ist schon neu: 3 aufklappbare Gruppen. Neue Nav-ids: heute, chat, aufgaben, kalender |
social, marke, postfach, schulen, wissen | zahlen, bericht, releases, foerderungen, prepped, team | plan.
Neue Dateien: Marke.dc.html, Schulen.dc.html, Bericht.dc.html, Releases.dc.html, Foerderungen.dc.html.
"Team & Rollen" heißt jetzt "Team & Zugänge".

## Regeln für jede Seite (bestehende umbauen, neue gleich so bauen)
1. Oben: H1 (Inter Tight 22px) + EIN Satz darunter, der sagt, was gerade wichtig ist (z. B. "2 Posts warten auf
   Freigabe, nächster Post heute 18:00"). Kopfzeile darüber nur: Brotkrume links, rechts Hell/Dunkel + höchstens EIN
   Limetten-Knopf (die Haupt-Aktion). Weitere Aktionen als normale Knöpfe oder im "…"-Menü.
2. Höchstens EINE Tab-Reihe. Höchstens 5 Tabs; was darüber hinausgeht, zusammenlegen.
3. Filter einklappen: sichtbar nur Suchfeld + Knopf "Filter" (zeigt Zahl aktiver Filter); Klick klappt die
   Dropdowns auf. Rollen-Umschalter ("Ansehen als") als kleines Dropdown statt Knopfreihe.
4. Höchstens ZWEI Spalten neben dem Menü. Dritte Spalten (Kontext, Kommentare, Versionen …) wandern in ein
   Seitenpanel, das man öffnet, oder in einen Tab.
5. Keine Kästen in Kästen. Abschnitte = eine Fläche var(--fl) mit 1px Rand, darin Zeilen mit Trennlinien.
   Abstand zwischen Abschnitten 16px, Zeilenhöhe ~40px, Innenabstand 14px.
6. Weniger Farbe: Status als kleiner Punkt + Wort; Priorität nur "Hoch" rot zeigen, sonst nichts; Limette nur für
   die Haupt-Aktion, "heute" und Auswahl. Keine bunten Chips-Wüsten: Labels grau (var(--so)).
7. Nebeninfos (IDs, Zeit, Herkunft) in EINER Zeile 12px var(--mu). Zahlen-Abzeichen nur, wenn man etwas tun muss.
8. Leere Zustände: ein Satz + ein Knopf.
9. Alle bisherigen Funktionen bleiben erhalten und funktionieren (nur umordnen/verstecken, nichts kaputt machen).
   Daten konsistent zu BRIEF.md lassen.
10. Dateigröße: bestehende eher kleiner machen (Ziel < 45 KB), unnötige Wiederholungen streichen.

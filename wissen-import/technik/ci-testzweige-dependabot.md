---
titel: Wissen: CI, Testzweige und Dependabot
bereich: technik
---

# CI, Testzweige und Dependabot

## CI (PR #86, 30.11.2026)

- Pull Requests testen nur die betroffenen Browser-Tests (Auswahl in `tests/e2e/auswahl.mjs`). Das Label `alle-tests` erzwingt alle. Pushes auf main, sacre-coeur, test und test-sc laufen immer komplett, in 4 Teilen (`lauf.sh --teil`).
- Der Pflicht-Check heißt „Tests fertig“.
- Das Auto-Update spielt erst ein, wenn „Tests fertig“ für den Commit grün ist. Nach einem Merge dauert das etwa 10 bis 15 Minuten. Notausgang nach 3 Stunden. Mit `AUTO_UPDATE_TESTS_ABWARTEN=nein` lässt es sich abschalten.
- Das nachträgliche Setzen des Labels `alle-tests` bricht den ersten CI-Lauf ab. Ein rotes „Tests fertig“ ist dann harmlos, der neue Lauf zählt.
- Am 1.12.2026 wurde ein Ruleset „main + sacre“ angelegt: PR Pflicht, 0 Freigaben, Check „Tests fertig“, kein Bypass. PR #88 bringt denselben Stand für den Zweig sacre-coeur.

## Testzweige

- Zweig `test` führt zu test.prepped.at über das Testsystem (`testsystem.sh start-zweig`, zieht automatisch nach). Zweig `test-sc` gehört zur Sacré-Coeur-Installation (test-sc.prepped.at). Beide dürfen überschrieben werden und sollen nicht geschützt werden. Die Zweitinstallation wurde mit `zweite-installation.sh` eingerichtet.
- Von der Cloud aus ist test.prepped.at nicht prüfbar.

## Dependabot (Stand 2.12.2026)

- Patch- und Minor-Updates sowie Sicherheits-Updates werden bei grünen Tests selbst gemergt. Major-Updates nur nach Rückfrage.
- Entscheidung: Node 22 auf 26 (Docker #76, `@types/node` #78) jetzt nicht, PRs geschlossen. Später als eigene Aufgabe (Dockerfile, CI `node-version` und `@types/node` gemeinsam).
- `actions/deploy-pages` v5 (nur Demo-Seite) wurde freigegeben. Kleine Updates liefen über einen eigenen Branch (zum Beispiel better-auth zusammen mit dem Login-PR #99). Gemergt: #89, #100, #104; danach keine Dependabot-PRs mehr offen.
- Schließt man einen Dependabot-Gruppen-PR, öffnet Dependabot sofort einen neuen.

Verwandt: [[Wissen: Multi-Agent-Audit vom 4.12.2026]] (Kritik am Auto-Update ohne CI), [[Wissen: Etappe 2 bis 5: Schulen, Admin-Zentrale, Upload, Teilen]].

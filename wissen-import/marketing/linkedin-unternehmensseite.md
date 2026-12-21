---
titel: LinkedIn-Unternehmensseite
bereich: marketing
---

# LinkedIn-Unternehmensseite

Stand 11.12.2026: Die Unternehmensseite von Prepped steht (linkedin.com/company/prepped-at). Sie ist als `sameAs` in `lib/suchmaschinen.ts` (PROFILE) eingetragen (PR #138, Test p65 prüft das).

## Paket

Liegt in den Projektdateien unter `linkedin/`: `LINKEDIN-SEITE.md` mit Name, URL-Vorschlag `prepped-at`, Tagline, Info auf Deutsch und Englisch, Branche "E-Learning-Anbieter", Größe 0-1 / selbstständig, Rechtliches, Anleitung und fünf Beispiel-Posts. Dazu Logo (400 px), Banner (1512x256 und 1128x191) und drei Post-Bilder (1200x1200).

Die Bilder wurden per HTML und Playwright aus `lib/logo.ts` (Symbol vollflächig, Maßstab 0,78) und den Screenshots in `docs/screenshots` gebaut. Die Banner-Größe 1512x256 stammt aus Guides für 2026 und ist nicht offiziell geprüft.

## Regeln

- Kein Firmentyp "Privatunternehmen" wählen.
- Impressum-Link in der Info angeben.
- Sacré Coeur nicht als Partner nennen.
- Kontaktadresse wie im Impressum (`lib/kontakt.ts`).
- Der Tutor-Screenshot zeigt eine Lösung Schritt für Schritt und passt nicht zur Werbeaussage "Tipps statt Lösungen"; nicht für diese Aussage verwenden.

## Hinweise

LinkedIn blockt Bots, daher legt der Owner die Seite selbst an und pflegt sie. Für weitere Social-Arbeit siehe die Social-Seiten im HQ ([[Prepped HQ: Ziel und Entscheidungen]]) und die Wiederverwendung der Logo- und Screenshot-Quellen aus dem [[Repo-Auftritt: README und Sicherheit]].

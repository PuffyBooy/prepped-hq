---
titel: Wissen: Bezahlen für Plus mit Stripe
bereich: produkt
---

# Bezahlen für Plus mit Stripe

Stand: PR #150 (13.12.2026) und Schutz-Paket PR #158 (14.12.2026). Der Schalter bleibt aus.

## Entscheidung

Am 13.12.2026 sollte der Bezahl-Code für Plus eingebaut werden, nur mit einem Schalter zum Umschalten (Vorgabe aus). Er geht über den Sammel-PR #149 (Wunsch: ein Mega-PR statt vieler Einzel-Merges).

Anbieter: **Stripe**. Nach Recherche am 13.12.: Lemon Squeezy nimmt keine Neuanmeldungen mehr, Mollie nur für Firmen, Paddle ist Plan B. Optional gibt es Stripe Managed Payments (Merchant of Record, übernimmt die Umsatzsteuer) per Umgebungswert `STRIPE_MANAGED_PAYMENTS=ja`. Dabei gibt es kein EPS und kein PayPal.

## Technik

- Schalter `bezahlen` (Vorgabe aus).
- Umgebungswerte: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PREIS_PLUS`, `STRIPE_MANAGED_PAYMENTS`, `BEZAHLEN_LIVE`. Live-Schlüssel werden nur mit `BEZAHLEN_LIVE=ja` benutzt. Die Werte stehen nur auf dem Server, nie im Repo.
- Webhook unter `/api/zahlung/stripe`. Migration 0069_bezahlen. Test p150. Anleitung in `docs/bezahlen.md`.

## Ablauf für Nutzer:innen

- Lehrkräfte zahlen selbst.
- Schüler:innen wählen „Eltern zahlen“ (Mail mit Link /eltern/plus?t=…) oder „ich bin 18+“.
- Vor der Kasse zwei Häkchen nach FAGG (Verbraucher-Fernabsatz).
- Zunächst nur Plus mit 6,99 € pro Monat. Mini, Duo und Pass sind noch nicht kaufbar (Preise siehe [[Wissen: Copy-Audit und weniger Text]]).

## Schutz-Paket (PR #158, Migration 0075, Test p168)

- Doppel-Abo-Schutz: Advisory-Lock auf eigener Verbindung (`mitPersonenSperre`), alte Kassen werden beendet, der Webhook beendet und erstattet ein zweites Abo (`zahlung_abo.doppelt_am`).
- Bekannt Minderjährige (mind14 nicht true oder Eltern-OK/-Mail) zahlen nie selbst (`volljaehrig_am`).
- Export „zahlungen“ in der Datenauskunft.
- Aufbewahrung: Kasse 2 Tage (Lastschrift 30 Tage), Eltern-Bitten 30 Tage, Ereignisse 90 Tage, beendete Abos 3 Jahre.
- Stripe-Attrappe für Tests in `tests/e2e/mock.js` (`STRIPE_API_BASIS` nur im Testmodus).

## Offen

- Stripe-Konto anlegen. Für Konten von Minderjährigen gelten Einschränkungen bei der Kontoinhaberschaft, das vorher klären.
- Rechtstexte: Datenschutz-Entwurf liegt in `docs/bezahlen.md`, ein eigener Thread („Offene Rechts-Unterlagen“) schreibt den Text.
- Startphase bis 31.8.2027: alles gratis. Bezahlen frühestens danach einschalten.

Verwandt: [[Wissen: Ausbau-Ideen: Einladen, Login, Fach-Typen, Abos]].

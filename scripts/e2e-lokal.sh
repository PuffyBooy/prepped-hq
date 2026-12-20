#!/usr/bin/env bash
# =====================================================================
# e2e-lokal.sh – Browser-Tests lokal: Port frei machen, bauen, App starten, Tests laufen lassen, App beenden.
#
#   bash scripts/e2e-lokal.sh
#
# Braucht eine lokale Testdatenbank (docker compose -f docker-compose.dev.yml up -d) und die Werte aus .env.
# Die Tests LEEREN die Tabellen der Datenbank aus DATABASE_URL (e2e/lauf.ts weigert sich bei fremden Datenbanken).
# =====================================================================
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

set -a
. ./.env
set +a
export HQ_URL="http://localhost:3040"
export HQ_LOGIN_BREMSE_MAX=200   # die Tests melden sich öfter an als ein Mensch
export HQ_2FA_BREMSE_MAX=200
export HQ_MAIL_TESTDATEI=/tmp/hq-mail-test.jsonl   # Brevo ist nicht verbunden: Mails landen in dieser Datei (lib/mail.ts)
unset BREVO_SMTP_USER BREVO_SMTP_PASSWORT          # sicher kein echter Versand aus einem Test
: > "$HQ_MAIL_TESTDATEI"
# Chat-Uploads der Tests landen in einem Wegwerf-Ordner, nicht im Repo
export HQ_DATEIEN="$(mktemp -d /tmp/hq-dateien-e2e.XXXXXX)"

# Alten Server auf 3040 beenden (sonst liefert er den alten Stand aus und der neue startet nicht)
if lsof -ti :3040 >/dev/null 2>&1; then
  kill "$(lsof -ti :3040)" 2>/dev/null || true
  sleep 1
fi

# Nachgebautes Prepped (nur Tests): Zahlen, Server & Status und Prepped-Nutzer laufen in den Browser-Tests dagegen
export PREPPED_INTERN_URL="http://127.0.0.1:3021"
export PREPPED_HQ_SCHLUESSEL="hq_test_schluessel_nur_fuer_tests"
PREPPED_MOCK_PORT=3021 npx tsx scripts/prepped-mock.ts >/tmp/hq-e2e-prepped-mock.log 2>&1 &
MOCK=$!

rm -rf .next
npm run build >/tmp/hq-e2e-build.log 2>&1 || { tail -30 /tmp/hq-e2e-build.log; exit 1; }
npm run start >/tmp/hq-e2e-start.log 2>&1 &
SERVER=$!
trap 'kill "$SERVER" "$MOCK" 2>/dev/null || true; kill "$(lsof -ti :3040)" 2>/dev/null || true' EXIT

curl --retry 30 --retry-delay 1 --retry-connrefused --fail -s -o /dev/null http://localhost:3040/api/gesund
npm run test:e2e

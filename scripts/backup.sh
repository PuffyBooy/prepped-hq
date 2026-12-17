#!/usr/bin/env bash
# =====================================================================
# backup.sh – sichert Datenbank (pg_dump) und Dateien (Volume hq-dateien) nach backups/.
#
#   bash scripts/backup.sh
#
# Läuft jede Nacht um 03:30 (cron, siehe docs/BETRIEB.md) und vor jedem Update (scripts/deploy.sh).
# Behält die letzten 14 Nächte. Verschlüsselt wird mit BACKUP_PASSPHRASE aus der .env (openssl, AES-256).
# Ohne BACKUP_PASSPHRASE bricht das Skript ab – unverschlüsselte Sicherungen gibt es nicht.
# Die Kopie an den Offsite-Ort (derselbe wie bei Prepped) macht der Server nach diesem Skript (docs/BETRIEB.md).
# =====================================================================
set -euo pipefail

PROJEKT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJEKT"

wert() { sed -n "s/^$1=//p" .env 2>/dev/null | tail -n 1 | tr -d "\"'"; }
export PASSPHRASE="${BACKUP_PASSPHRASE:-$(wert BACKUP_PASSPHRASE)}"
[[ -n "$PASSPHRASE" ]] || { echo "BACKUP_PASSPHRASE fehlt in .env (openssl rand -base64 32)."; exit 1; }
DB_USER="$(wert POSTGRES_USER)"; DB_USER="${DB_USER:-hq}"
DB_NAME="$(wert POSTGRES_DB)"; DB_NAME="${DB_NAME:-hq}"
PROJEKT_NAME="$(wert COMPOSE_PROJECT_NAME)"; PROJEKT_NAME="${PROJEKT_NAME:-prepped-hq}"

mkdir -p backups
STAND="$(date +%Y-%m-%d_%H%M%S)"

echo "Datenbank sichern …"
docker compose exec -T hq-db pg_dump -U "$DB_USER" -d "$DB_NAME" --format=custom \
  | openssl enc -aes-256-cbc -pbkdf2 -salt -pass env:PASSPHRASE -out "backups/db_${STAND}.dump.enc"

echo "Dateien sichern …"
docker run --rm -v "${PROJEKT_NAME}_hq-dateien:/daten:ro" alpine tar -C /daten -czf - . \
  | openssl enc -aes-256-cbc -pbkdf2 -salt -pass env:PASSPHRASE -out "backups/dateien_${STAND}.tar.gz.enc"

# nur die letzten 14 Nächte behalten (Sicherungen „vor Update“ zählen mit)
for muster in 'db_*.dump.enc' 'dateien_*.tar.gz.enc'; do
  ls -1t backups/$muster 2>/dev/null | tail -n +15 | xargs -r rm -f
done

echo "Fertig: backups/db_${STAND}.dump.enc und backups/dateien_${STAND}.tar.gz.enc"

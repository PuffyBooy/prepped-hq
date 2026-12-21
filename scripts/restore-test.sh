#!/usr/bin/env bash
# =====================================================================
# restore-test.sh – prüft, dass ein Backup wirklich wiederherstellbar ist, OHNE die echte Datenbank anzufassen.
#
#   bash scripts/restore-test.sh                                  # neuestes Backup in backups/
#   bash scripts/restore-test.sh backups/db_2026-12-20_033000.dump.enc
#
# Was passiert:
#   1. Die Datenbank-Sicherung wird mit BACKUP_PASSPHRASE entschlüsselt (nichts landet unverschlüsselt auf der Platte).
#   2. In einer EIGENEN, neuen Test-Datenbank (hq_restore_test) wird sie eingespielt. Die echte Datenbank (hq) bleibt unberührt.
#   3. Geprüft wird: Zahl der Tabellen laut Sicherung = Zahl der Tabellen nach dem Einspielen, jede Tabelle mit Daten in der
#      Tabelle hat nach dem Einspielen genau so viele Zeilen, wie die Sicherung enthält, es gibt mindestens ein Konto und
#      die Migrationen sind vermerkt.
#      Zeilenzahlen je Tabelle werden angezeigt (und, wenn möglich, neben die der echten Datenbank gestellt: Unterschiede sind
#      normal, weil seit der Sicherung etwas passiert ist).
#   4. Die Dateien-Sicherung (Volume hq-dateien) wird entschlüsselt und nur auf Lesbarkeit geprüft (Zahl der Einträge).
#   5. Die Test-Datenbank wird wieder gelöscht.
# Ergebnis: Exit-Code 0 = Backup ist wiederherstellbar, sonst Abbruch mit Grund.
#
# Normalbetrieb (am Server): Docker Compose, die Test-Datenbank entsteht im Container hq-db.
# Zum Testen ohne Docker: RESTORE_PG_URL=postgres://benutzer:passwort@host:port (ein Test-Server mit Recht, Datenbanken
# anzulegen; dann laufen psql und pg_restore auf diesem Rechner). Optional RESTORE_VERGLEICH_URL=…/datenbank für den Vergleich.
# Nie gegen den echten Server mit RESTORE_PG_URL laufen lassen: Das Skript legt dort eine Datenbank an und löscht sie wieder.
# =====================================================================
set -euo pipefail

PROJEKT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJEKT"

wert() { sed -n "s/^$1=//p" .env 2>/dev/null | tail -n 1 | tr -d "\"'" || true; }
export PASSPHRASE="${BACKUP_PASSPHRASE:-$(wert BACKUP_PASSPHRASE)}"
[[ -n "$PASSPHRASE" ]] || { echo "BACKUP_PASSPHRASE fehlt (in .env oder als Umgebungsvariable)."; exit 1; }
DB_USER="$(wert POSTGRES_USER)"; DB_USER="${DB_USER:-hq}"
DB_NAME="$(wert POSTGRES_DB)"; DB_NAME="${DB_NAME:-hq}"
TESTDB="hq_restore_test"
[[ "$TESTDB" != "$DB_NAME" ]] || { echo "Abbruch: Die Test-Datenbank darf nicht die echte sein."; exit 1; }

DUMP="${1:-$(ls -1t backups/db_*.dump.enc 2>/dev/null | head -n 1 || true)}"
[[ -n "$DUMP" && -f "$DUMP" ]] || { echo "Keine Datenbank-Sicherung gefunden (backups/db_*.dump.enc). Erst bash scripts/backup.sh laufen lassen."; exit 1; }
STAND="${DUMP##*/db_}"; STAND="${STAND%.dump.enc}"
DATEIEN="$(dirname "$DUMP")/dateien_${STAND}.tar.gz.enc"

# --- Zugriff auf die Datenbank: Docker (Normalfall) oder ein Test-Server (RESTORE_PG_URL) ---
if [[ -n "${RESTORE_PG_URL:-}" ]]; then
  ADMIN_URL="${RESTORE_PG_URL%/}"
  psql_admin() { psql "${ADMIN_URL}/postgres" -v ON_ERROR_STOP=1 -X -q -tA "$@"; }
  psql_test() { psql "${ADMIN_URL}/${TESTDB}" -v ON_ERROR_STOP=1 -X -q -tA "$@"; }
  restore_in_test() { pg_restore --no-owner --no-privileges --exit-on-error -d "${ADMIN_URL}/${TESTDB}"; }
  psql_live() { [[ -n "${RESTORE_VERGLEICH_URL:-}" ]] && psql "$RESTORE_VERGLEICH_URL" -v ON_ERROR_STOP=1 -X -q -tA "$@" || return 1; }
  PG_LISTE() { pg_restore --list; }
  PG_DATEN() { pg_restore --data-only -f -; }
else
  command -v docker >/dev/null || { echo "docker fehlt (oder RESTORE_PG_URL setzen, siehe Kopf dieser Datei)."; exit 1; }
  psql_admin() { docker compose exec -T hq-db psql -U "$DB_USER" -d postgres -v ON_ERROR_STOP=1 -X -q -tA "$@"; }
  psql_test() { docker compose exec -T hq-db psql -U "$DB_USER" -d "$TESTDB" -v ON_ERROR_STOP=1 -X -q -tA "$@"; }
  restore_in_test() { docker compose exec -T hq-db pg_restore -U "$DB_USER" --no-owner --no-privileges --exit-on-error -d "$TESTDB"; }
  psql_live() { docker compose exec -T hq-db psql -U "$DB_USER" -d "$DB_NAME" -v ON_ERROR_STOP=1 -X -q -tA "$@"; }
  PG_LISTE() { docker compose exec -T hq-db pg_restore --list; }
  PG_DATEN() { docker compose exec -T hq-db pg_restore --data-only -f -; }
fi

entschluesseln() { openssl enc -d -aes-256-cbc -pbkdf2 -pass env:PASSPHRASE -in "$1"; }

aufraeumen() { psql_admin -c "DROP DATABASE IF EXISTS ${TESTDB}" >/dev/null 2>&1 || true; }
trap aufraeumen EXIT

fehler() { echo "FEHLER: $*"; exit 1; }
ok() { echo "  ok: $*"; }

echo "Backup: $DUMP"

echo "1. Entschlüsseln und Inhaltsverzeichnis lesen …"
LISTE="$(entschluesseln "$DUMP" | PG_LISTE)" || fehler "Entschlüsseln oder Lesen fehlgeschlagen (falsche BACKUP_PASSPHRASE oder beschädigte Datei)."
# Zeilen wie „215; 1259 16443 TABLE public konto hq“ (Tabellen) und „…TABLE DATA public konto hq“ (Inhalte)
TABELLEN_DUMP="$(grep -E '^[0-9]+; [0-9]+ [0-9]+ TABLE [a-z_]+ ' <<<"$LISTE" | awk '{print $5"."$6}' | sort -u)"
ANZAHL_DUMP="$(grep -c . <<<"$TABELLEN_DUMP" || true)"
[[ "$ANZAHL_DUMP" -gt 0 ]] || fehler "Die Sicherung enthält keine Tabellen."
ok "$ANZAHL_DUMP Tabellen laut Sicherung"

echo "2. In neue Test-Datenbank einspielen …"
aufraeumen
psql_admin -c "CREATE DATABASE ${TESTDB}" >/dev/null
entschluesseln "$DUMP" | restore_in_test || fehler "pg_restore ist fehlgeschlagen."
ok "eingespielt in ${TESTDB}"

echo "3. Prüfen …"
TABELLEN_TEST="$(psql_test -c "select table_schema||'.'||table_name from information_schema.tables where table_type='BASE TABLE' and table_schema not in ('pg_catalog','information_schema') order by 1")"
ANZAHL_TEST="$(grep -c . <<<"$TABELLEN_TEST" || true)"
[[ "$ANZAHL_TEST" == "$ANZAHL_DUMP" ]] || { echo "Nur in der Sicherung:"; comm -23 <(sort <<<"$TABELLEN_DUMP") <(sort <<<"$TABELLEN_TEST"); fehler "Tabellen: $ANZAHL_DUMP in der Sicherung, aber $ANZAHL_TEST nach dem Einspielen."; }
ok "Zahl der Tabellen stimmt ($ANZAHL_TEST)"

# Zeilen je Tabelle laut Sicherung selbst (COPY-Blöcke zählen) gegen die Zeilen nach dem Einspielen
ZEILEN_DUMP="$(entschluesseln "$DUMP" | PG_DATEN | awk '/^COPY /{t=$2; gsub(/"/,"",t); n=0; im=1; next} /^\\\.$/{ if(im) print t, n; im=0; next} im{n++}')" || fehler "Zeilen in der Sicherung nicht zählbar."
ABWEICHUNG=""
printf '  %-44s %10s %10s %10s\n' "Tabelle" "Sicherung" "Test-DB" "echte DB"
while IFS= read -r t; do
  [[ -n "$t" ]] || continue
  s="${t%%.*}"; n="${t#*.}"
  zeilen="$(psql_test -c "select count(*) from \"$s\".\"$n\"")"
  erwartet="$(awk -v t="$t" '$1==t{print $2}' <<<"$ZEILEN_DUMP")"; erwartet="${erwartet:-0}"
  live="-"; if live_wert="$(psql_live -c "select count(*) from \"$s\".\"$n\"" 2>/dev/null)"; then live="$live_wert"; fi
  printf '  %-44s %10s %10s %10s\n' "$t" "$erwartet" "$zeilen" "$live"
  [[ "$zeilen" == "$erwartet" ]] || ABWEICHUNG+=" $t($erwartet/$zeilen)"
done <<<"$TABELLEN_TEST"
[[ -z "$ABWEICHUNG" ]] || fehler "Zeilenzahl nach dem Einspielen weicht von der Sicherung ab (Sicherung/Test-DB):$ABWEICHUNG"
ok "jede Tabelle hat nach dem Einspielen genau die Zeilen der Sicherung"

KONTEN="$(psql_test -c "select count(*) from konto")"
[[ "$KONTEN" -ge 1 ]] || fehler "Keine Konten in der wiederhergestellten Datenbank (leere Sicherung?)."
ok "$KONTEN Konto/Konten vorhanden"
MIGRATIONEN="$(psql_test -c "select count(*) from drizzle.__drizzle_migrations")"
[[ "$MIGRATIONEN" -ge 1 ]] || fehler "Migrationen sind nicht vermerkt."
ok "$MIGRATIONEN Migrationen vermerkt"

echo "4. Dateien-Sicherung …"
if [[ -f "$DATEIEN" ]]; then
  EINTRAEGE="$(entschluesseln "$DATEIEN" | tar -tzf - | wc -l | tr -d ' ')" || fehler "Dateien-Sicherung nicht lesbar."
  ok "$DATEIEN lesbar ($EINTRAEGE Einträge)"
else
  echo "  übersprungen: $DATEIEN gibt es nicht"
fi

echo "5. Test-Datenbank löschen …"
aufraeumen
trap - EXIT
echo "FERTIG: Das Backup vom $STAND ist wiederherstellbar. Die echte Datenbank wurde nicht verändert."

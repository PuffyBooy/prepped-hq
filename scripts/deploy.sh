#!/usr/bin/env bash
# =====================================================================
# deploy.sh – spielt den Stand ein, für den die Tests auf GitHub grün waren (Stil wie Prepped, scripts/deploy.sh).
#
#   bash scripts/deploy.sh <commit>   genau diesen Stand (so ruft ihn auto-update.sh auf)
#   bash scripts/deploy.sh            neuester Stand von origin/main
#   bash scripts/deploy.sh --vorher   zurück zur vorigen Version
#
# Schritte:
#   1. Stand holen (git) und das fertige Image ghcr.io/puffybooy/prepped-hq:<commit> laden (am Server wird nicht gebaut)
#   2. Sicherung der Datenbank vorher (scripts/backup.sh)
#   3. Migrationen (nur Ergänzungen)
#   4. hq-app und hq-worker tauschen, /api/gesund prüfen – klappt das nicht, geht es automatisch zurück
#
# Was passiert ist, steht in backups/.update-status.
# =====================================================================
set -euo pipefail

PROJEKT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJEKT"

[[ -f .env ]] || { echo "Es gibt noch keine .env (siehe docs/BETRIEB.md, Schritt 3)."; exit 1; }

BILD="${HQ_BILD:-ghcr.io/puffybooy/prepped-hq}"

# Gemeinsames Docker-Netz mit Prepped (docker-compose.prepped-netz.yml): nur einschalten, wenn das Netz da ist.
# Fehlt es, läuft das HQ wie bisher und braucht keine Anbindung (dann „nicht verbunden“ bei Zahlen/Nutzer).
PREPPED_NETZ="$(sed -n 's/^PREPPED_NETZ=//p' .env | tail -n 1 | tr -d "\"'")"
PREPPED_NETZ="${PREPPED_NETZ:-prepped_default}"
if docker network inspect "$PREPPED_NETZ" >/dev/null 2>&1; then
  if ! grep -q '^COMPOSE_FILE=' .env; then
    printf '\nCOMPOSE_FILE=docker-compose.yml:docker-compose.prepped-netz.yml\n' >>.env
    echo "Netz $PREPPED_NETZ gefunden: HQ wird damit verbunden (COMPOSE_FILE in .env)."
  fi
else
  echo "(Netz $PREPPED_NETZ gibt es nicht – das HQ läuft ohne Anbindung an Prepped im Docker-Netz.)"
fi
# Zweite Installation (Etappe 15, Sacré Coeur): eigenes Compose-Projekt, eigenes Netz. Nur einschalten, wenn das Netz da ist.
# Die Weiche heißt in beiden Projekten „weiche“; bei zwei Netzen wäre der Name nicht eindeutig, darum trägt das Skript den
# Containernamen der Weiche in die .env ein (SC_INTERN_URL_DOCKER, bei beiden Netzen auch PREPPED_INTERN_URL_DOCKER).
env_setzen() { # NAME WERT: nur setzen, wenn die .env den Namen noch nicht hat (von Hand Gesetztes bleibt)
  grep -q "^$1=" .env || printf '%s=%s\n' "$1" "$2" >>.env
}
weiche_name() { # NETZ: Name des Containers „weiche“ in diesem Netz (leer, wenn keiner läuft)
  docker ps --filter "network=$1" --filter "name=weiche" --format '{{.Names}}' 2>/dev/null | head -n 1
}
SC_NETZ="$(sed -n 's/^SC_NETZ=//p' .env | tail -n 1 | tr -d "\"'")"
SC_NETZ="${SC_NETZ:-sacrelernen_default}"
if docker network inspect "$SC_NETZ" >/dev/null 2>&1; then
  if grep -q '^COMPOSE_FILE=' .env; then
    grep '^COMPOSE_FILE=' .env | grep -q 'docker-compose.sc-netz.yml' || sed -i 's|^\(COMPOSE_FILE=.*\)$|\1:docker-compose.sc-netz.yml|' .env
  else
    printf '\nCOMPOSE_FILE=docker-compose.yml:docker-compose.sc-netz.yml\n' >>.env
  fi
  echo "Netz $SC_NETZ gefunden: HQ wird damit verbunden (Sacré Coeur)."
  SC_WEICHE="$(weiche_name "$SC_NETZ")"
  if [[ -n "$SC_WEICHE" ]]; then env_setzen SC_INTERN_URL_DOCKER "http://$SC_WEICHE:3000"; fi
  if docker network inspect "$PREPPED_NETZ" >/dev/null 2>&1; then
    P_WEICHE="$(weiche_name "$PREPPED_NETZ")"
    if [[ -n "$P_WEICHE" ]]; then env_setzen PREPPED_INTERN_URL_DOCKER "http://$P_WEICHE:3000"; fi
  fi
else
  echo "(Netz $SC_NETZ gibt es nicht – Sacré Coeur ist im HQ nur über SC_INTERN_URL erreichbar, falls SC_HQ_SCHLUESSEL gesetzt ist.)"
fi
APP_PORT="$(sed -n 's/^APP_PORT=//p' .env | tail -n 1 | tr -d "\"'")"
APP_PORT="${APP_PORT:-3040}"
mkdir -p backups
STATUS=backups/.update-status
START=$(date +%s)

schritt() { echo; echo "==> $*"; }
merken() { # ok text
  printf 'ZEIT=%s\nOK=%s\nCOMMIT=%s\nDAUER=%s\nTEXT=%s\n' "$(date -Is)" "$1" "$(git rev-parse --short HEAD 2>/dev/null || echo '?')" "$(( $(date +%s) - START ))" "$(printf '%s' "$2" | tr -d '\n\r' | cut -c1-300)" >"$STATUS"
}
fehler() { merken 0 "$1"; echo "FEHLER: $1"; exit 1; }
trap 'merken 0 "Abgebrochen in Zeile $LINENO"' ERR

gesund() { # wartet, bis /api/gesund antwortet
  local i
  for i in $(seq 1 45); do
    if curl -fsS "http://127.0.0.1:${APP_PORT}/api/gesund" >/dev/null 2>&1; then return 0; fi
    sleep 2
  done
  return 1
}

if [[ ${1:-} == --vorher ]]; then
  schritt "Zurück zur vorigen Version"
  docker image inspect "$BILD:vorher" >/dev/null 2>&1 || fehler "Es gibt keine vorige Version (erst nach dem nächsten Update)."
  docker tag "$BILD:latest" "$BILD:danach" 2>/dev/null || true
  docker tag "$BILD:vorher" "$BILD:latest"
  docker tag "$BILD:danach" "$BILD:vorher" 2>/dev/null || true
else
  schritt "1/4 Stand holen"
  git fetch --quiet origin main
  ZIEL="${1:-$(git rev-parse origin/main)}"
  ZIEL="$(git rev-parse --verify --quiet "$ZIEL^{commit}")" || fehler "Commit ${1:-} gibt es hier nicht."
  git merge --ff-only --quiet "$ZIEL"
  echo "Stand ${ZIEL:0:7}: $(git log -1 --format=%s | cut -c1-100)"
  docker pull "$BILD:$ZIEL" || fehler "Das Image für ${ZIEL:0:7} gibt es noch nicht (GitHub baut es noch?). Die bisherige Version läuft weiter."
  if docker image inspect "$BILD:latest" >/dev/null 2>&1; then docker tag "$BILD:latest" "$BILD:vorher"; fi
  docker tag "$BILD:$ZIEL" "$BILD:latest"

  schritt "2/4 Datenbank sichern"
  if docker compose ps --status running -q hq-db 2>/dev/null | grep -q .; then
    bash scripts/backup.sh >>backups/backup.log 2>&1 || echo "(Sicherung fehlgeschlagen – siehe backups/backup.log; Update läuft trotzdem)"
  fi

  schritt "3/4 Datenbank starten und Migrationen ausführen"
  docker compose up -d --wait hq-db
  docker compose run --rm --no-deps hq-app node_modules/.bin/tsx scripts/migrate.ts
fi

schritt "4/4 Austauschen und prüfen"
docker compose up -d --remove-orphans
if ! gesund; then
  docker compose logs --tail 30 hq-app 2>&1 | tail -30
  if docker image inspect "$BILD:vorher" >/dev/null 2>&1 && [[ ${1:-} != --vorher ]]; then
    echo "Die neue Version antwortet nicht – zurück zur vorigen."
    docker tag "$BILD:vorher" "$BILD:latest"
    docker compose up -d --remove-orphans
  fi
  fehler "Die neue Version war nicht gesund (/api/gesund). Die vorige läuft wieder."
fi

docker image prune -f >/dev/null
trap - ERR
merken 1 "Eingespielt: $(git log -1 --format='%h %s' | cut -c1-200)"
echo
docker compose ps
echo
echo "Fertig! Das HQ läuft intern auf 127.0.0.1:${APP_PORT}, der gemeinsame Eingang leitet https://team.prepped.at dorthin."

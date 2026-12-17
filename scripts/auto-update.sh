#!/usr/bin/env bash
# =====================================================================
# auto-update.sh – alle 2 Minuten per cron/systemd-Timer (wie Prepped, docs/BETRIEB.md).
#
# Fragt GitHub: Ist auf main ein neuer Commit, für den die Tests grün waren UND das Image schon gebaut ist?
# Wenn ja: scripts/deploy.sh <commit>. Sonst passiert nichts. Läuft nie zweimal gleichzeitig (flock).
# Braucht nur Lesezugriff: git fetch und docker pull (ghcr.io-Paket ist privat → einmal docker login, siehe BETRIEB.md).
# =====================================================================
set -euo pipefail

PROJEKT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJEKT"
mkdir -p backups

exec 9>backups/.auto-update.lock
flock -n 9 || exit 0

BILD="${HQ_BILD:-ghcr.io/puffybooy/prepped-hq}"
git fetch --quiet origin main
NEU="$(git rev-parse origin/main)"
ALT="$(git rev-parse HEAD)"
[[ "$NEU" != "$ALT" ]] || exit 0

# Das Image gibt es erst, wenn die Tests grün waren (ci.yml baut es nur danach). Fehlt es: später nochmal.
if ! docker manifest inspect "$BILD:$NEU" >/dev/null 2>&1; then
  exit 0
fi

echo "$(date -Is) neuer Stand ${NEU:0:7}, spiele ein …"
bash scripts/deploy.sh "$NEU" >>backups/auto-update.log 2>&1 || echo "$(date -Is) Update ${NEU:0:7} fehlgeschlagen, siehe backups/auto-update.log"

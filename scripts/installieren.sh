#!/usr/bin/env bash
# =====================================================================
# installieren.sh – richtet Prepped HQ am Server in einem Rutsch ein (Schritte 1, 3, 4, 5, 6 aus docs/BETRIEB.md).
#
#   bash installieren.sh            (Ordner ~/prepped-hq wird angelegt)
#
# Was du vorher selbst machen musst (Alex):
#   - DNS-Eintrag `team` (A) bei World4You auf die Server-IP
#   - PR im Prepped-Repo gemergt (team im Eingang), sonst gibt es kein Zertifikat
#   - GitHub-Token mit Recht read:packages (das Skript fragt danach, die Eingabe ist unsichtbar)
# Das Skript ist wiederholbar: Vorhandenes (.env, Owner, cron) wird nie überschrieben.
# =====================================================================
set -euo pipefail

ZIEL="${HQ_ORDNER:-$HOME/prepped-hq}"
REPO="https://github.com/PuffyBooy/prepped-hq.git"
schritt() { echo; echo "==> $*"; }
fehler() { echo "FEHLER: $*" >&2; exit 1; }
zufall() { openssl rand -base64 32 | tr -d '\n'; }

schritt "1/7 Voraussetzungen prüfen"
for b in git docker openssl curl; do command -v "$b" >/dev/null || fehler "$b fehlt."; done
docker compose version >/dev/null 2>&1 || fehler "Docker Compose fehlt."
docker ps --format '{{.Names}}' >/dev/null 2>&1 || fehler "Docker läuft nicht oder dein Benutzer darf es nicht benutzen."
frei=$(free -m | awk '/^Mem:/ {print $7}')
[[ "${frei:-0}" -ge 1500 ]] || echo "Hinweis: nur ${frei:-?} MB frei, das HQ will ca. 1,5 GB Reserve (docs/BETRIEB.md, Schritt 1)."

schritt "2/7 Code holen"
if [[ -d "$ZIEL/.git" ]]; then git -C "$ZIEL" pull --ff-only; else git clone "$REPO" "$ZIEL"; fi
cd "$ZIEL"

schritt "3/7 .env anlegen (Geheimnisse werden erzeugt, nichts davon wird angezeigt)"
if [[ -f .env ]]; then
  echo ".env gibt es schon, sie bleibt unverändert."
else
  cp .env.example .env
  setze() { # NAME WERT
    if grep -q "^$1=" .env; then sed -i "s|^$1=.*|$1=$2|" .env; else echo "$1=$2" >> .env; fi
  }
  setze POSTGRES_PASSWORD "$(zufall | tr -d '/+=')"
  setze BETTER_AUTH_SECRET "$(zufall)"
  setze HQ_VERSCHLUESSELUNG_SCHLUESSEL "$(zufall)"
  setze BACKUP_PASSPHRASE "$(zufall)"
  chmod 600 .env
  echo "Erzeugt. WICHTIG: Lege jetzt POSTGRES_PASSWORD, HQ_VERSCHLUESSELUNG_SCHLUESSEL und BACKUP_PASSPHRASE"
  echo "aus der Datei $ZIEL/.env in deinen Passwort-Manager (ohne die beiden letzten sind Backups und gespeicherte Zugänge unbrauchbar)."
  read -r -p "Erledigt? Mit Enter weiter. " _
fi

schritt "4/7 Anmeldung bei ghcr.io (Token mit read:packages)"
if docker pull ghcr.io/puffybooy/prepped-hq:latest >/dev/null 2>&1; then
  echo "Schon angemeldet."
else
  read -r -s -p "GitHub-Token (unsichtbar): " TOKEN; echo
  echo "$TOKEN" | docker login ghcr.io -u PuffyBooy --password-stdin
  unset TOKEN
fi

schritt "5/7 Starten (Sicherung, Migrationen, Gesundheitsprüfung)"
bash scripts/deploy.sh
docker compose ps
curl -fsS http://127.0.0.1:3040/api/gesund && echo

schritt "6/7 Auto-Update alle 2 Minuten und Backup um 03:30 (cron)"
mkdir -p backups
alt="$(crontab -l 2>/dev/null || true)"
neu="$alt"
grep -q "prepped-hq && bash scripts/auto-update.sh" <<<"$alt" || neu+=$'\n'"*/2 * * * * cd $ZIEL && bash scripts/auto-update.sh >> backups/auto-update-cron.log 2>&1"
grep -q "prepped-hq && bash scripts/backup.sh" <<<"$alt" || neu+=$'\n'"30 3 * * * cd $ZIEL && bash scripts/backup.sh >> backups/backup.log 2>&1"
printf '%s\n' "$neu" | sed '/^$/d' | crontab -
echo "cron ist eingetragen."

schritt "7/7 Ersten Owner anlegen"
read -r -p "Owner jetzt anlegen? (j/N) " a
if [[ "$a" == "j" ]]; then
  docker compose run --rm hq-app node_modules/.bin/tsx scripts/owner-erstellen.ts
else
  echo "Später: docker compose run --rm hq-app node_modules/.bin/tsx scripts/owner-erstellen.ts"
fi

echo
echo "Fertig. Öffne https://team.prepped.at, melde dich an und richte zuerst 2FA ein."
echo "Mail-Server (optional, später): siehe mail/README.md."

# ---------------------------------------------------------------
# Bauanleitung für das HQ-Image (hq-app und hq-worker nutzen dasselbe Image).
# Läuft auf ARM (Oracle Cloud) und x86 (Mac, Tests): das Basis-Image node:22-bookworm-slim gibt es für beide.
# Stil wie im Prepped-Repo (Dockerfile): mehrstufig, am Ende nicht als root.
# ---------------------------------------------------------------

# 1) Abhängigkeiten installieren
FROM node:22-bookworm-slim AS abhaengigkeiten
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# 2) Webseite bauen
FROM abhaengigkeiten AS bauen
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY . .
# Beim Bauen gibt es keine Datenbank und keine .env (die Seiten öffnen die Verbindung erst beim ersten Zugriff).
RUN npm run build && npm prune --omit=dev --ignore-scripts

# 3) Fertiger Container zum Ausführen
FROM node:22-bookworm-slim AS laufen
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3040 \
    HOSTNAME=0.0.0.0

COPY --from=bauen /app/package.json /app/package-lock.json /app/next.config.ts /app/tsconfig.json ./
COPY --from=bauen /app/node_modules ./node_modules
COPY --from=bauen /app/.next ./.next
COPY --from=bauen /app/public ./public
# Migrationen, Skripte (Migration, Seed, Worker) und der Code, den sie brauchen
COPY --from=bauen /app/drizzle ./drizzle
COPY --from=bauen /app/scripts ./scripts
COPY --from=bauen /app/wissen-import ./wissen-import
COPY --from=bauen /app/lib ./lib

# Ordner für Anhänge (Volume hq-dateien) – gehört dem Benutzer „node“
RUN mkdir -p /app/dateien && chown node:node /app/dateien

# Nicht als root laufen (den Benutzer „node“ gibt es im Node-Image schon)
USER node
EXPOSE 3040
# HQ_ROLLE=web (Standard): die Webseite. HQ_ROLLE=worker: Hintergrund-Jobs (siehe docker-compose.yml).
CMD ["sh", "-c", "if [ \"$HQ_ROLLE\" = \"worker\" ]; then exec node_modules/.bin/tsx scripts/worker.ts; else exec node_modules/.bin/next start --port \"$PORT\"; fi"]

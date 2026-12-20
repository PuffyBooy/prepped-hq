/**
 * Nachgebautes Prepped für die Browser-Tests (nur Tests, nie am Server): `npx tsx scripts/prepped-mock.ts`.
 * Antwortet wie docs/PREPPED-SCHNITTSTELLE.md (Daten aus test/prepped-mock.ts, alle erfunden). Zur Steuerung aus den Tests:
 *   POST /__steuerung  {"modus":"aus"}  → alle Aufrufe bekommen 503 (Prepped „ausgefallen“)
 *   POST /__steuerung  {"modus":"an"}   → wieder normal
 * Die App muss mit PREPPED_INTERN_URL=http://127.0.0.1:<PREPPED_MOCK_PORT> und PREPPED_HQ_SCHLUESSEL=<SCHLUESSEL aus test/prepped-mock.ts> laufen.
 */
import { createServer } from "node:http";
import { neuesPreppedMock, SCHLUESSEL } from "../test/prepped-mock";

const port = Number(process.env.PREPPED_MOCK_PORT ?? 3021);
const mock = neuesPreppedMock();
let aus = false;

const server = createServer(async (anfrage, antwort) => {
  const teile: Buffer[] = [];
  for await (const t of anfrage) teile.push(t as Buffer);
  const body = Buffer.concat(teile).toString();
  const url = `http://127.0.0.1:${port}${anfrage.url ?? "/"}`;
  if (anfrage.url === "/__steuerung" && anfrage.method === "POST") {
    aus = (JSON.parse(body) as { modus?: string }).modus === "aus";
    antwort.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ aus }));
    return;
  }
  if (aus) {
    antwort.writeHead(503, { "content-type": "application/json" }).end(JSON.stringify({ fehler: { code: "aus", text: "Prepped ist für den Test ausgeschaltet" } }));
    return;
  }
  const kopf: Record<string, string> = {};
  for (const [k, v] of Object.entries(anfrage.headers)) if (typeof v === "string") kopf[k] = v;
  const r = await mock.handler(url, { method: anfrage.method, headers: kopf, body: body || undefined });
  antwort.writeHead(r.status, { "content-type": "application/json" }).end(await r.text());
});

server.listen(port, "127.0.0.1", () => console.log(`Prepped-Mock (nur Tests) auf Port ${port}, Schlüssel ${SCHLUESSEL.slice(0, 8)}…`));

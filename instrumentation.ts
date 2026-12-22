/**
 * Läuft einmal beim Start des Servers (Next.js). Hängt die Fehler-Meldung an Sentry ein (lib/fehler/melden.ts,
 * nur mit HQ_SENTRY_DSN): Fehler beim Anzeigen von Seiten, in Server-Funktionen und Routen sowie unbehandelte Fehler im Prozess.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  if (!process.env.HQ_SENTRY_DSN?.trim()) return;
  const { fehlerMelden } = await import("./lib/fehler/melden");
  process.on("unhandledRejection", (grund) => void fehlerMelden(grund, { quelle: "unhandledRejection" }));
  process.on("uncaughtExceptionMonitor", (fehler) => void fehlerMelden(fehler, { quelle: "uncaughtException" }));
}

export async function onRequestError(
  fehler: unknown,
  anfrage: { path: string; method: string },
  kontext: { routerKind: string; routePath: string; routeType: string },
) {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.HQ_SENTRY_DSN?.trim()) return;
  const { fehlerMelden, pfadSaeubern } = await import("./lib/fehler/melden");
  await fehlerMelden(fehler, {
    quelle: "server",
    route: pfadSaeubern(kontext.routePath),
    art: kontext.routeType,
    methode: anfrage.method,
  });
}

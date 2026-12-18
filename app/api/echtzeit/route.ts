import { darf, hatZweitenFaktor, zfaPflichtAn } from "@/lib/rechte";
import { verteiler, zuhoeren } from "@/lib/echtzeit";
import { aktuellerZugriff } from "@/lib/sitzung";

// Nie zwischenspeichern, nie vorab erzeugen: Jede Verbindung gehört einer angemeldeten Person.
export const dynamic = "force-dynamic";

const PULS_MS = 25_000;

/**
 * Server-Sent Events: pro Browser eine offene Verbindung (docs/ARCHITEKTUR.md, „Echtzeit“).
 * Ohne Anmeldung gibt es 401, bei gesperrtem Konto ebenfalls (aktuellerZugriff prüft Status und Ablaufdatum).
 * Der Strom trägt nur IDs und „online“-Meldungen. Inhalte holt der Browser selbst, mit seinen eigenen Rechten.
 * Alle 25 Sekunden kommt ein Kommentar-Puls, damit Proxys (Caddy) die Verbindung nicht für tot halten.
 */
export async function GET(anfrage: Request) {
  const z = await aktuellerZugriff();
  if (!z) return new Response("Nicht angemeldet.", { status: 401, headers: { "cache-control": "no-store" } });
  // Wie bei den Seiten und der Suche: Mit offener 2FA-Pflicht gibt es nichts außer der Einrichtung
  if ((await zfaPflichtAn()) && !hatZweitenFaktor(z)) return new Response("Richte zuerst 2FA ein.", { status: 403, headers: { "cache-control": "no-store" } });
  await zuhoeren();

  const kodierer = new TextEncoder();
  let beenden: (() => void) | null = null;
  let puls: ReturnType<typeof setInterval> | null = null;

  const strom = new ReadableStream<Uint8Array>({
    start(controller) {
      let offen = true;
      const schreiben = (text: string) => {
        if (!offen) return;
        try {
          controller.enqueue(kodierer.encode(text));
        } catch {
          offen = false;
        }
      };
      const schliessen = () => {
        if (!offen) return;
        offen = false;
        if (puls) clearInterval(puls);
        beenden?.();
        try {
          controller.close();
        } catch {
          // schon zu
        }
      };

      const abo = verteiler().abonnieren({
        kontoId: z.konto.id,
        // Wer „heute“ nicht sehen darf (Externe), sieht auch nicht, wer online ist
        darfOnline: darf(z, "heute", "lesen"),
        senden: (typ, daten) => schreiben(`event: ${typ}\ndata: ${JSON.stringify(daten)}\n\n`),
        schliessen,
      });
      beenden = abo.beenden;

      // retry: Der Browser verbindet nach einem Abbruch nach 3 Sekunden neu
      schreiben(`retry: 3000\nevent: bereit\ndata: ${JSON.stringify({ online: darf(z, "heute", "lesen") ? verteiler().onlineIds() : [] })}\n\n`);
      puls = setInterval(() => schreiben(": puls\n\n"), PULS_MS);
      anfrage.signal.addEventListener("abort", schliessen);
    },
    cancel() {
      if (puls) clearInterval(puls);
      beenden?.();
    },
  });

  return new Response(strom, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store, no-transform",
      connection: "keep-alive",
      // Caddy/nginx dürfen den Strom nicht puffern
      "x-accel-buffering": "no",
    },
  });
}

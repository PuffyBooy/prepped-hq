import { aktuellerZugriff } from "@/lib/sitzung";
import { geraeteHilfe } from "@/lib/postfach/adressen";

export const dynamic = "force-dynamic";

/**
 * Download des Apple-Mail-Profils (.mobileconfig) einer Adresse. Nur für Angemeldete mit Zugriff auf die Adresse (oder Owner/Admin,
 * außer bei alex@). Das Profil enthält KEIN Passwort (lib/postfach-profil.ts).
 */
export async function GET(_anfrage: Request, { params }: { params: Promise<{ id: string }> }) {
  const z = await aktuellerZugriff();
  if (!z) return new Response("Bitte melde dich an.", { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Nicht gefunden.", { status: 404 });
  try {
    const h = await geraeteHilfe(z, id);
    return new Response(h.profil, {
      headers: {
        "content-type": "application/x-apple-aspen-config; charset=utf-8",
        "content-disposition": `attachment; filename="${h.dateiname}"`,
        "cache-control": "no-store",
      },
    });
  } catch {
    // gleiche Antwort wie bei „gibt es nicht“: kein Hinweis auf fremde Adressen
    return new Response("Nicht gefunden.", { status: 404 });
  }
}

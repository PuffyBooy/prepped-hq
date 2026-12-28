import { Seitenrahmen } from "@/components/seitenrahmen";
import { SeitenHinweisServer } from "@/components/seiten-hinweis-server";
import { socialSeite } from "@/lib/social/lesen";
import { seitenZugriff } from "@/lib/sitzung";
import { SocialSeite } from "./social-seite";

export const metadata = { title: "Social Media" };
export const dynamic = "force-dynamic";

const erstes = (w: string | string[] | undefined) => (Array.isArray(w) ? w[0] : w);

/**
 * Social Media (docs/SEITEN.md, Entwurf Social.dc.html). Wochenplan, Pipeline, Ideen, Auswertung. Gepostet wird nur nach Freigabe
 * durch Alex und nur über Buffer. Externe sehen nur ihre Grafik-Aufträge. `?post=…` öffnet ein Post-Panel (Links aus Hinweisen),
 * `?als=…` ist „Ansehen als“ (nur für den Owner).
 */
export default async function Social({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const z = await seitenZugriff("social");
  const sp = await searchParams;
  const daten = await socialSeite(z, { als: erstes(sp.als) });
  const post = erstes(sp.post);
  return (
    <Seitenrahmen seite="Social Media">
      <SeitenHinweisServer seite="social" kontoId={z.konto.id} />
      <SocialSeite daten={daten} anfangPost={post && daten.posts.some((p) => p.id === post) ? post : null} anfangFormat={erstes(sp.neu) ?? null} youtubeHinweis={erstes(sp.youtube) ?? null} />
    </Seitenrahmen>
  );
}

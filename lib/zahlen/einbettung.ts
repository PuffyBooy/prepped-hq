/**
 * PostHog-Dashboards in Zahlen einbetten. Die Adressen kommen aus `POSTHOG_EMBED_URLS` (nur in .env am Server, nie im Repo):
 * kommagetrennt, je Eintrag `Titel|https://eu.posthog.com/embedded/<Schlüssel>` (in PostHog: Dashboard teilen, „Einbetten“).
 * Erlaubt sind nur https-Adressen auf posthog.com (und die Domain aus POSTHOG_URL), alles andere wird still ignoriert.
 */
export type Einbettung = { titel: string; url: string };

export function einbettungenVon(roh: string | undefined, eigeneUrl?: string): Einbettung[] {
  const hosts = new Set<string>();
  if (eigeneUrl) try { hosts.add(new URL(eigeneUrl).hostname); } catch { /* ignorieren */ }
  const ok = (h: string) => h === "posthog.com" || h.endsWith(".posthog.com") || hosts.has(h);
  return (roh ?? "").split(",").flatMap((teil) => {
    const [titelRoh, ...rest] = teil.split("|");
    const adresse = rest.join("|").trim();
    if (!adresse) return [];
    try {
      const u = new URL(adresse);
      if (u.protocol !== "https:" || !ok(u.hostname) || u.username || u.password) return [];
      return [{ titel: (titelRoh ?? "").trim().slice(0, 80) || "PostHog", url: u.toString() }];
    } catch {
      return [];
    }
  }).slice(0, 4);
}

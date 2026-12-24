import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Kein „standalone“: Das Image enthält node_modules, damit Migrationen, Seed und Worker (tsx) im selben Image laufen.
  poweredByHeader: false,
  // Die Regel „Next-Doku in node_modules/next/dist/docs/ lesen“ steht schon in CLAUDE.md.
  // Ohne diese Schalter schreibt `next dev` bei jedem Start eine AGENTS.md ins Repo.
  agentRules: false,
  // pdfkit liest seine Schrift-Dateien aus node_modules: nicht bündeln (Bestätigungs-PDF der Mitarbeitererklärung)
  serverExternalPackages: ["pdfkit"],
  // authInterrupts: nötig für forbidden() = Seite „Kein Zugriff“ mit Status 403 (lib/sitzung.ts, app/forbidden.tsx)
  experimental: { agentUpgrade: false, authInterrupts: true },
  // Läuft hinter dem gemeinsamen Eingang (Caddy), der Browser sieht nur team.prepped.at
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
      // Der Service Worker darf nie aus dem Browser-Zwischenspeicher kommen, sonst bleibt eine alte Version hängen
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
    ];
  },
};

export default nextConfig;

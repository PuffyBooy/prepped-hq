import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Kleines Image für Docker: nur nötige Dateien (siehe Dockerfile)
  output: "standalone",
  poweredByHeader: false,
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
    ];
  },
};

export default nextConfig;

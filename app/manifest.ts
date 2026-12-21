import type { MetadataRoute } from "next";

/** Installierbar als App (Etappe 12): Name, Farben und Symbole aus dem Prepped-Zeichen (public/icons/, scripts/pwa-icons.ts). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Prepped HQ",
    short_name: "HQ",
    description: "Interne Plattform des Prepped-Teams",
    lang: "de-AT",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f2f2ec",
    theme_color: "#111111",
    icons: [
      { src: "/icons/symbol-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/symbol-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/symbol-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

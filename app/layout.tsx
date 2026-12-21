import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { Unterwegs } from "@/components/unterwegs";
import { PwaRegistrierung } from "@/components/pwa-registrierung";
import "./globals.css";

// Selbst gehostet (Dateien in app/fonts/, SIL Open Font License), nichts wird von Google geladen.
const inter = localFont({
  src: "./fonts/Inter-latin-wght.woff2",
  weight: "100 900",
  variable: "--schrift-text",
  display: "swap",
});

const interTight = localFont({
  src: "./fonts/InterTight-latin-wght.woff2",
  weight: "100 900",
  variable: "--schrift-titel",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Prepped HQ", template: "%s · Prepped HQ" },
  description: "Interne Plattform des Prepped-Teams",
  robots: { index: false, follow: false },
  // Installierbar (app/manifest.ts); auf dem iPhone „Zum Home-Bildschirm“ mit eigenem Symbol
  icons: { apple: "/icons/apple-touch-180.png" },
  appleWebApp: { capable: true, title: "HQ", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f2ec" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0d0c" },
  ],
};

// Läuft vor dem ersten Zeichnen: gespeichertes Theme setzen, sonst folgt die Seite dem System.
const themeSkript = `try{var t=localStorage.getItem("hq-theme");if(t==="hell"||t==="dunkel"){document.documentElement.setAttribute("data-theme",t)}}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="de-AT" className={`${inter.variable} ${interTight.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeSkript }} />
      </head>
      <body>
        {children}
        <Unterwegs />
        <PwaRegistrierung />
      </body>
    </html>
  );
}

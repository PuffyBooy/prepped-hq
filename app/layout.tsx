import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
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
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

// Läuft vor dem ersten Zeichnen: gespeichertes Theme setzen, sonst folgt die Seite dem System.
const themeSkript = `try{var t=localStorage.getItem("hq-theme");if(t==="hell"||t==="dunkel"){document.documentElement.setAttribute("data-theme",t)}}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="de-AT" className={`${inter.variable} ${interTight.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeSkript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}

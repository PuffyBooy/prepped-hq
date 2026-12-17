import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Prepped HQ",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="de-AT">
      <body>{children}</body>
    </html>
  );
}

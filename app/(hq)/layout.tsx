import type { ReactNode } from "react";
import { MeldungenAnbieter } from "@/components/meldungen";

/** Gemeinsamer Rahmen aller HQ-Seiten: die Meldungs-Leiste bleibt beim Seitenwechsel bestehen. */
export default function HqLayout({ children }: { children: ReactNode }) {
  return <MeldungenAnbieter>{children}</MeldungenAnbieter>;
}

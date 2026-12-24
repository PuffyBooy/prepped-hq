import { redirect } from "next/navigation";
import { LoginRahmen } from "@/components/login-rahmen";
import { ersteErlaubteSeite, zugriffMitOffenerErklaerung } from "@/lib/sitzung";
import { sichererPfad } from "@/lib/weiter";
import { AnmeldeFormular } from "./anmelde-formular";

export const metadata = { title: "Anmelden" };
export const dynamic = "force-dynamic";

// Schon angemeldet? Dann gleich weiter (kein zweites Login nötig)
// `weiter` (nur Pfade im HQ): z. B. die Zustimmungsseite einer KI, die sich verbinden will
export default async function Anmelden({ searchParams }: { searchParams: Promise<{ weiter?: string | string[] }> }) {
  const weiter = sichererPfad((await searchParams).weiter);
  const z = await zugriffMitOffenerErklaerung();
  if (z?.konto.erklaerungOffen) redirect(weiter ? `/erklaerung?weiter=${encodeURIComponent(weiter)}` : "/erklaerung");
  if (z) redirect(weiter ?? ersteErlaubteSeite(z));
  return (
    <LoginRahmen>
      <AnmeldeFormular weiter={weiter} />
    </LoginRahmen>
  );
}

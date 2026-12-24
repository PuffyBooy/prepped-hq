import { redirect } from "next/navigation";
import { LoginRahmen } from "@/components/login-rahmen";
import { ersteErlaubteSeite, zugriffMitOffenerErklaerung } from "@/lib/sitzung";
import { sichererPfad } from "@/lib/weiter";
import { ErklaerungFormular } from "./erklaerung-formular";

export const metadata = { title: "Mitarbeitererklärung" };
export const dynamic = "force-dynamic";

/** Zustimmung zur Mitarbeitererklärung: ein Häkchen, der volle Text liegt hinter dem Link. Wer schon zugestimmt hat, geht weiter. */
export default async function Erklaerung({ searchParams }: { searchParams: Promise<{ weiter?: string | string[] }> }) {
  const weiter = sichererPfad((await searchParams).weiter);
  const z = await zugriffMitOffenerErklaerung();
  if (!z) redirect("/anmelden");
  if (!z.konto.erklaerungOffen) redirect(weiter ?? ersteErlaubteSeite(z));
  return (
    <LoginRahmen>
      <ErklaerungFormular weiter={weiter ?? undefined} />
    </LoginRahmen>
  );
}

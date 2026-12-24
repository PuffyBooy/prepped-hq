import { redirect } from "next/navigation";
import { LoginRahmen } from "@/components/login-rahmen";
import { ersteErlaubteSeite, zugriffMitOffenerErklaerung } from "@/lib/sitzung";
import { ErklaerungFormular } from "./erklaerung-formular";

export const metadata = { title: "Mitarbeitererklärung" };
export const dynamic = "force-dynamic";

/** Zustimmung zur Mitarbeitererklärung: ein Häkchen, der volle Text liegt hinter dem Link. Wer schon zugestimmt hat, geht weiter. */
export default async function Erklaerung() {
  const z = await zugriffMitOffenerErklaerung();
  if (!z) redirect("/anmelden");
  if (!z.konto.erklaerungOffen) redirect(ersteErlaubteSeite(z));
  return (
    <LoginRahmen>
      <ErklaerungFormular />
    </LoginRahmen>
  );
}

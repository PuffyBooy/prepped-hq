import { redirect } from "next/navigation";
import { LoginRahmen } from "@/components/login-rahmen";
import { aktuellerZugriff, ersteErlaubteSeite } from "@/lib/sitzung";
import { AnmeldeFormular } from "./anmelde-formular";

export const metadata = { title: "Anmelden" };
export const dynamic = "force-dynamic";

// Schon angemeldet? Dann gleich weiter (kein zweites Login nötig)
export default async function Anmelden() {
  const z = await aktuellerZugriff();
  if (z) redirect(ersteErlaubteSeite(z));
  return (
    <LoginRahmen>
      <AnmeldeFormular />
    </LoginRahmen>
  );
}

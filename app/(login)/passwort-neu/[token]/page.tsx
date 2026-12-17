import { LoginRahmen } from "@/components/login-rahmen";
import { NeuFormular } from "./neu-formular";

export const metadata = { title: "Neues Passwort" };

export default async function PasswortNeu({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <LoginRahmen>
      <NeuFormular token={token} />
    </LoginRahmen>
  );
}

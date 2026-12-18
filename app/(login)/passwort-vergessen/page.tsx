import { LoginRahmen } from "@/components/login-rahmen";
import { VergessenFormular } from "./vergessen-formular";

export const metadata = { title: "Passwort vergessen" };

export default function PasswortVergessen() {
  return (
    <LoginRahmen>
      <VergessenFormular />
    </LoginRahmen>
  );
}

import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

// Alle Anmelde-Wege von better-auth (Passwort, Passkey, 2FA). Eigene Server-Actions regeln Einladungen und Konten.
export const dynamic = "force-dynamic";

export async function GET(anfrage: Request) {
  return toNextJsHandler(auth()).GET(anfrage);
}

export async function POST(anfrage: Request) {
  return toNextJsHandler(auth()).POST(anfrage);
}

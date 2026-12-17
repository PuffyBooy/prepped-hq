import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { basisUrl } from "@/lib/auth";

export const dynamic = "force-dynamic";

// Abmelden (nur POST, damit ein fremder Link niemanden abmelden kann). Löscht die Sitzung in der Datenbank
// und das Cookie, dann zurück zur Anmeldung. 303, damit der Browser danach per GET weitergeht.
export async function POST() {
  try {
    await auth().api.signOut({ headers: await headers() });
  } catch {
    // keine Sitzung (mehr): trotzdem zur Anmeldung
  }
  return NextResponse.redirect(new URL("/anmelden", basisUrl()), 303);
}

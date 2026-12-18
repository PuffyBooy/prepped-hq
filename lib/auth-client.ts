"use client";

import { createAuthClient } from "better-auth/react";
import { twoFactorClient } from "better-auth/client/plugins";
import { passkeyClient } from "@better-auth/passkey/client";

/**
 * Anmelde-Funktionen für den Browser (Passwort, Passkey, 2FA). Der Pfad /api/auth ist der Standard von better-auth;
 * die Adresse kommt aus dem Browser selbst, darum läuft es auch lokal ohne Einstellung.
 */
export const authClient = createAuthClient({
  plugins: [twoFactorClient(), passkeyClient()],
});

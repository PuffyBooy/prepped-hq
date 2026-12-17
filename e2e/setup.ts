import { zustandSchreiben } from "./zustand";
import { vorbereiten } from "./vorbereiten";

/** Läuft einmal vor allen Browser-Tests: Datenbank zurücksetzen, Alex und Jonas anlegen, Zustand schreiben */
export default async function setup() {
  const { alexPasswort, jonasPasswort } = await vorbereiten();
  zustandSchreiben({ alexPw: alexPasswort, jonasPw: jonasPasswort, links: {} });
}

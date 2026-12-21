import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Etappe 15: Cookie `hq_installation` am Server. `next/headers` und die Anmeldung sind ersetzt; geprüft wird, dass nur eingerichtete
 * Installationen aus dem Cookie angenommen werden und dass die Aktion nichts anderes ins Cookie schreibt.
 */
const cookieWert = vi.hoisted(() => ({ wert: undefined as string | undefined, gesetzt: [] as unknown[][] }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (n: string) => (n === "hq_installation" && cookieWert.wert !== undefined ? { name: n, value: cookieWert.wert } : undefined), set: (...a: unknown[]) => { cookieWert.gesetzt.push(a); } }),
}));
vi.mock("@/lib/sitzung", () => ({ aktionsZugriff: async () => ({}) }));

import { installationWaehlenAktion } from "@/app/(hq)/installation-aktion";
import { aktiveInstallation } from "@/lib/integrationen/installationen";
import { gewaehlteInstallation, mitGewaehlterInstallation, umschalterDaten } from "@/lib/installation-wahl";

let alt: NodeJS.ProcessEnv;
beforeEach(() => { alt = { ...process.env }; process.env.PREPPED_HQ_SCHLUESSEL = "a"; process.env.SC_HQ_SCHLUESSEL = "b"; cookieWert.wert = undefined; cookieWert.gesetzt = []; });
afterEach(() => { process.env = alt; });

describe("Gewählte Installation aus dem Cookie", () => {
  it("Standard prepped; gültige Kennung wird zum Kontext; Unbekanntes ergibt prepped", async () => {
    expect(await mitGewaehlterInstallation(async () => aktiveInstallation())).toBe("prepped");
    cookieWert.wert = "sacre-coeur";
    expect(await mitGewaehlterInstallation(async () => aktiveInstallation())).toBe("sacre-coeur");
    for (const boese of ["irgendwas", "SACRE-COEUR", "sc:", ""]) {
      cookieWert.wert = boese;
      expect(await gewaehlteInstallation()).toBe("prepped");
    }
  });

  it("eine nicht eingerichtete Installation im Cookie wird ignoriert", async () => {
    delete process.env.SC_HQ_SCHLUESSEL;
    cookieWert.wert = "sacre-coeur";
    expect(await mitGewaehlterInstallation(async () => aktiveInstallation())).toBe("prepped");
  });

  it("Umschalter erscheint erst ab 2 eingerichteten Installationen und enthält nur Kennung und Name", async () => {
    delete process.env.SC_HQ_SCHLUESSEL;
    expect(await umschalterDaten()).toBeNull();
    process.env.SC_HQ_SCHLUESSEL = "b";
    cookieWert.wert = "sacre-coeur";
    const d = await umschalterDaten();
    expect(d).toEqual({ liste: [{ kennung: "prepped", name: "prepped.at" }, { kennung: "sacre-coeur", name: "Sacré Coeur" }], aktiv: "sacre-coeur" });
    expect(JSON.stringify(d)).not.toMatch(/http|"a"|"b"/);
  });
});

describe("Aktion „Installation wählen“", () => {
  it("setzt das Cookie nur für eingerichtete Installationen", async () => {
    expect(await installationWaehlenAktion({ kennung: "sacre-coeur" })).toEqual({ ok: true });
    expect(cookieWert.gesetzt).toHaveLength(1);
    expect(cookieWert.gesetzt[0]).toMatchObject(["hq_installation", "sacre-coeur", { httpOnly: true, sameSite: "lax", path: "/" }]);
    for (const roh of [{ kennung: "gibt-es-nicht" }, { kennung: "" }, { kennung: 5 }, {}, null, "sacre-coeur"]) {
      expect(await installationWaehlenAktion(roh)).toMatchObject({ ok: false });
    }
    delete process.env.SC_HQ_SCHLUESSEL;
    expect(await installationWaehlenAktion({ kennung: "sacre-coeur" })).toMatchObject({ ok: false });
    expect(cookieWert.gesetzt).toHaveLength(1);
  });
});

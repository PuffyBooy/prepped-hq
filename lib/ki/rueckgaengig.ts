import { videoWiederherstellen } from "@/lib/marke/schreiben";
import "server-only";
import { and, eq } from "drizzle-orm";
import { z as zod } from "zod";
import { seiteLoeschen, seiteSpeichern } from "@/lib/wissen/schreiben";
import { feldAendern, loeschen } from "@/lib/aufgaben/aendern";
import { statusSetzen } from "@/lib/aufgaben/schreiben";
import { terminAendern, terminLoeschen } from "@/lib/kalender/schreiben";
import { terminEingabe } from "@/lib/kalender-schemas";
import { antragAendern, antragLoeschen, fristAendern, fristLoeschen } from "@/lib/fristen/schreiben";
import { gespraechAendern } from "@/lib/postfach/schreiben";
import { postAendern, postLoeschen } from "@/lib/social/schreiben";
import { db } from "@/lib/db";
import { kiAktion } from "@/lib/db/schema";
import { protokolliere } from "@/lib/protokoll";
import { KeinZugriffFehler, type Zugriff } from "@/lib/rechte";
import { Eingabefehler } from "@/lib/team/fehler";
import type { Rueckgaengig } from "./automatik-regeln";

/**
 * „Rückgängig“ für eine automatische Aktion der KI. Es läuft mit dem Zugriff des MENSCHEN, der klickt (Person der KI oder Owner).
 * Ein Schritt lässt sich nur einmal zurücknehmen; ist die Aufgabe inzwischen gelöscht, meldet es das freundlich.
 */

const schritt = zod.discriminatedUnion("art", [
  zod.object({ art: zod.literal("aufgabe_anlegen"), id: zod.string().uuid() }),
  zod.object({
    art: zod.literal("aufgabe_felder"), id: zod.string().uuid(),
    vorher: zod.object({ titel: zod.string().optional(), beschreibung: zod.string().optional(), zustaendigId: zod.string().uuid().nullable().optional(), frist: zod.string().nullable().optional(), prio: zod.enum(["hoch", "mittel", "niedrig"]).optional() }),
  }),
  zod.object({ art: zod.literal("termin_angelegt"), id: zod.string().uuid() }),
  zod.object({ art: zod.literal("wissen_angelegt"), id: zod.string().uuid() }),
  zod.object({ art: zod.literal("wissen_inhalt"), id: zod.string().uuid(), titel: zod.string(), inhalt: zod.string() }),
  zod.object({ art: zod.literal("video_felder"), id: zod.string().uuid(), vorher: zod.object({ motiv: zod.string(), stil: zod.string(), thema: zod.string(), stimme: zod.string(), skript: zod.string(), videoStatus: zod.string(), verwendetAm: zod.string().nullable() }) }),
  zod.object({ art: zod.literal("termin_felder"), id: zod.string().uuid(), vorher: terminEingabe }),
  zod.object({ art: zod.literal("frist_angelegt"), id: zod.string().uuid() }),
  zod.object({ art: zod.literal("frist_felder"), id: zod.string().uuid(), vorher: zod.object({ titel: zod.string(), datum: zod.string(), zustId: zod.string().uuid().nullable(), erledigt: zod.boolean(), erinnernTage: zod.array(zod.number().int()) }) }),
  zod.object({ art: zod.literal("antrag_angelegt"), id: zod.string().uuid() }),
  zod.object({ art: zod.literal("antrag_felder"), id: zod.string().uuid(), vorher: zod.object({ programm: zod.string(), stelle: zod.string(), betrag: zod.string(), ergebnis: zod.string(), notizen: zod.string(), zustaendigId: zod.string().uuid().nullable() }) }),
  zod.object({ art: zod.literal("post_angelegt"), id: zod.string().uuid() }),
  zod.object({ art: zod.literal("post_felder"), id: zod.string().uuid(), vorher: zod.object({ titel: zod.string(), text: zod.string(), format: zod.string(), hashtags: zod.string(), datum: zod.string().nullable(), uhr: zod.string().nullable(), kanaele: zod.array(zod.string()) }) }),
  zod.object({ art: zod.literal("gespraech_felder"), id: zod.string().uuid(), vorher: zod.object({ status: zod.string(), prio: zod.string(), kategorie: zod.string(), zustId: zod.string().uuid().nullable() }) }),
  zod.object({ art: zod.literal("aufgabe_status"), id: zod.string().uuid(), von: zod.enum(["eingang", "geplant", "in_arbeit", "review", "erledigt"]) }),
]);

export function rueckschrittLesen(json: string | null): Rueckgaengig | null {
  try {
    const p = zod.object({ undo: schritt }).safeParse(JSON.parse(json ?? "null"));
    return p.success ? p.data.undo : null;
  } catch {
    return null;
  }
}

export async function aktionRueckgaengig(z: Zugriff, roh: unknown): Promise<void> {
  const e = zod.object({ id: zod.string().uuid() }).safeParse(roh);
  if (!e.success) throw new Eingabefehler("Das ist keine gültige Angabe.");
  const [a] = await db().select().from(kiAktion).where(and(eq(kiAktion.id, e.data.id), eq(kiAktion.art, "schreiben")));
  if (!a || a.status !== "erledigt" || (a.kontoId !== z.konto.id && !z.istOwner)) throw new KeinZugriffFehler("Diese Aktion gibt es nicht, oder sie ist schon zurückgenommen.");
  const r = rueckschrittLesen(a.payloadJson);
  if (!r) throw new Eingabefehler("Diese Aktion lässt sich nicht automatisch zurücknehmen.");
  // Einmalig beanspruchen: Doppelklick nimmt nichts zweimal zurück
  const [geholt] = await db().update(kiAktion).set({ status: "zurueckgesetzt", bestaetigtVon: z.konto.id, entschiedenAm: new Date() }).where(and(eq(kiAktion.id, a.id), eq(kiAktion.status, "erledigt"))).returning({ id: kiAktion.id });
  if (!geholt) throw new KeinZugriffFehler("Diese Aktion gibt es nicht, oder sie ist schon zurückgenommen.");
  try {
    if (r.art === "aufgabe_anlegen") await loeschen(z, r.id);
    else if (r.art === "termin_angelegt") await terminLoeschen(z, r.id);
    else if (r.art === "wissen_angelegt") await seiteLoeschen(z, { id: r.id });
    else if (r.art === "wissen_inhalt") await seiteSpeichern(z, { id: r.id, titel: r.titel, inhalt: r.inhalt });
    else if (r.art === "video_felder") await videoWiederherstellen(z, r.id, r.vorher);
    else if (r.art === "aufgabe_felder") await feldAendern(z, r.id, r.vorher);
    else if (r.art === "termin_felder") await terminAendern(z, r.id, r.vorher);
    else if (r.art === "frist_angelegt") await fristLoeschen(z, r.id);
    else if (r.art === "frist_felder") await fristAendern(z, r.id, r.vorher);
    else if (r.art === "antrag_angelegt") await antragLoeschen(z, r.id);
    else if (r.art === "antrag_felder") await antragAendern(z, r.id, r.vorher);
    else if (r.art === "post_angelegt") await postLoeschen(z, { id: r.id });
    else if (r.art === "post_felder") await postAendern(z, { id: r.id, ...r.vorher });
    else if (r.art === "gespraech_felder") await gespraechAendern(z, r.id, r.vorher as Parameters<typeof gespraechAendern>[2]);
    else await statusSetzen(z, r.id, r.von);
  } catch (f) {
    await db().update(kiAktion).set({ status: "erledigt", bestaetigtVon: null, entschiedenAm: null }).where(eq(kiAktion.id, a.id));
    throw f instanceof KeinZugriffFehler || f instanceof Eingabefehler ? f : new Eingabefehler("Das ließ sich nicht zurücknehmen. Wahrscheinlich wurde die Aufgabe inzwischen verändert oder gelöscht.");
  }
  await protokolliere(z.akteur, "KI-Aktion zurückgenommen", a.ziel.slice(0, 200), "ki");
}

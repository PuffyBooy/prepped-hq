import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { z as zod } from "zod";
import { anlegen as aufgabeAnlegen, verlaufSchreiben } from "@/lib/aufgaben/schreiben";
import { db } from "@/lib/db";
import { aufgabe, konto, kiAktion, kiPerson, kiRecht, kiVerbindung, postfachNachricht, rolle } from "@/lib/db/schema";
import { protokolliere } from "@/lib/protokoll";
import { KeinZugriffFehler, nurOwner, type Zugriff } from "@/lib/rechte";
import { gespraechZugang, schreibenPruefen as postfachSchreibenPruefen } from "@/lib/postfach/zugriff";
import { MAX_TEXT as MAX_CHAT_TEXT } from "@/lib/chat-regeln";
import { senden as chatSenden } from "@/lib/chat/schreiben";
import { postAnlegen } from "@/lib/social/schreiben";
import { FORMATE, KANAELE, nummerText } from "@/lib/social-regeln";
import { Eingabefehler } from "@/lib/team/fehler";
import { verbindungBeenden } from "./oauth";
import { istKi, istKiStufe, istWerDarf, kiBereich, KI_NAME, KIS, type KiArt } from "./regeln";
import { einstellungSetzen, erlaubteKisLesen, personLesen } from "./einstellungen";
import { autoStufeSpeichern, autoStufenSpeichern, pauseSpeichern } from "./automatik";
import { AUTO_AKTIONEN, VORGABEN, autoAktion, istAutoStufe, istVorgabe, vorgabeStufe, type AutoStufe, type Vorgabe } from "./automatik-regeln";
import { werkzeugVon } from "./werkzeuge";

/**
 * KI verbinden: Aktionen der Menschen. Jede Funktion prüft zuerst das Recht (am Server), danach die Eingabe (zod), und schreibt
 * ins Protokoll. Entwürfe der KI werden hier BESTÄTIGT (dann entsteht erst etwas, mit dem Zugriff des bestätigenden Menschen)
 * oder abgelehnt (dann entsteht nichts). Die KI selbst ruft nichts davon auf.
 */

const lesen = <T>(schema: zod.ZodType<T>, roh: unknown): T => {
  const p = schema.safeParse(roh);
  if (!p.success) throw new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");
  return p.data;
};
const id = zod.string().uuid("Das ist keine gültige Angabe.");

export const KEINE_AKTION = "Diesen Entwurf gibt es nicht, oder er ist schon entschieden.";

// ---------------------------------------------------------------- Verbindungen

/** „Trennen“: Tokens weg, wirkt sofort. Die eigene Verbindung darf jede Person trennen, fremde nur der Owner. */
export async function verbindungTrennen(z: Zugriff, roh: unknown): Promise<void> {
  const e = lesen(zod.object({ id }), roh);
  const [v] = await db().select().from(kiVerbindung).where(eq(kiVerbindung.id, e.id));
  if (!v || v.getrenntAm || (v.kontoId !== z.konto.id && !z.istOwner)) throw new KeinZugriffFehler("Diese Verbindung gibt es nicht.");
  await verbindungBeenden(v.id);
  await protokolliere(z.akteur, "KI getrennt", `${v.name} (${KI_NAME[istKi(v.ki) ? v.ki : "andere"]})${v.kontoId === z.konto.id ? "" : " einer anderen Person"}`, "ki");
}

// ---------------------------------------------------------------- eigene Einschränkungen

const personEingabe = zod.object({ bereich: zod.string().max(40), art: zod.enum(["lesen", "entwurf"]), an: zod.boolean() });

/** „Was meine KI darf“: abwählen, was die eigene KI nicht tun soll. Mehr als die Rolle erlaubt lässt sich damit nie einschalten. */
export async function eigenesRechtSetzen(z: Zugriff, roh: unknown): Promise<void> {
  const e = lesen(personEingabe, roh);
  const b = kiBereich(e.bereich);
  if (!b || (e.art === "entwurf" && !b.entwurf)) throw new Eingabefehler("Diesen Bereich gibt es für die KI nicht.");
  const aus = new Set((await personLesen(z.konto.id)).aus);
  const schluessel = `${e.bereich}:${e.art}`;
  if (e.an) aus.delete(schluessel);
  else aus.add(schluessel);
  const json = JSON.stringify([...aus].sort());
  await db().insert(kiPerson).values({ kontoId: z.konto.id, ausJson: json }).onConflictDoUpdate({ target: kiPerson.kontoId, set: { ausJson: json } });
  await protokolliere(z.akteur, `Eigene KI-Rechte geändert: ${b.name} ${e.art === "lesen" ? "Lesen" : "Entwürfe"} ${e.an ? "an" : "aus"}`, b.name, "ki");
}

// ---------------------------------------------------------------- Owner-Einstellungen

export async function werSetzen(z: Zugriff, roh: unknown): Promise<void> {
  nurOwner(z);
  const e = lesen(zod.object({ wer: zod.string().refine(istWerDarf, "Diese Auswahl gibt es nicht.") }), roh);
  await einstellungSetzen("ki_wer", e.wer);
  await protokolliere(z.akteur, "KI verbinden: wer darf verbinden geändert", e.wer === "intern" ? "Alle internen" : e.wer === "extern" ? "Auch Externe" : "Niemand", "ki");
}

export async function erlaubteKisSetzen(z: Zugriff, roh: unknown): Promise<void> {
  nurOwner(z);
  const e = lesen(zod.object({ ki: zod.string().refine(istKi, "Diese KI gibt es nicht."), erlaubt: zod.boolean() }), roh);
  const jetzt = new Set<KiArt>(await erlaubteKisLesen());
  if (e.erlaubt) jetzt.add(e.ki as KiArt);
  else jetzt.delete(e.ki as KiArt);
  await einstellungSetzen("ki_erlaubt", KIS.filter((k) => jetzt.has(k)));
  await protokolliere(z.akteur, `KI verbinden: ${KI_NAME[e.ki as KiArt]} ${e.erlaubt ? "erlaubt" : "nicht mehr erlaubt"}`, KI_NAME[e.ki as KiArt], "ki");
}

/** Rechte je Rolle: Eine KI bekommt nie mehr als die Rolle selbst (das schneidet lib/ki/regeln.ts bei jedem Aufruf), hier wird nur eingeschränkt oder zurückgenommen. */
export async function kiRechtSetzen(z: Zugriff, roh: unknown): Promise<void> {
  nurOwner(z);
  const e = lesen(zod.object({ rolleId: id, bereich: zod.string().max(40), stufe: zod.string().refine(istKiStufe, "Diese Stufe gibt es nicht.") }), roh);
  const b = kiBereich(e.bereich);
  if (!b) throw new Eingabefehler("Diesen Bereich gibt es für die KI nicht.");
  const [r] = await db().select({ name: rolle.name }).from(rolle).where(eq(rolle.id, e.rolleId));
  if (!r) throw new Eingabefehler("Diese Rolle gibt es nicht.");
  await db().insert(kiRecht).values({ rolleId: e.rolleId, bereich: e.bereich, stufe: e.stufe }).onConflictDoUpdate({ target: [kiRecht.rolleId, kiRecht.bereich], set: { stufe: e.stufe } });
  await protokolliere(z.akteur, `KI-Recht geändert: ${r.name}, ${b.name}`, e.stufe === "entwurf" ? "Entwurf" : e.stufe === "lesen" ? "Lesen" : "kein Zugriff", "ki");
}

/** Zugang entziehen beendet alle Verbindungen der Person sofort; „Erlauben“ gibt ihn wieder frei (verbinden muss sie sich neu). */
export async function zugangSetzen(z: Zugriff, roh: unknown): Promise<void> {
  nurOwner(z);
  const e = lesen(zod.object({ kontoId: id, entzogen: zod.boolean() }), roh);
  if (e.kontoId === z.konto.id) throw new Eingabefehler("Den eigenen Zugang kannst du nicht entziehen.");
  const [k] = await db().select({ name: konto.name }).from(konto).where(eq(konto.id, e.kontoId));
  if (!k) throw new Eingabefehler("Diese Person gibt es nicht.");
  await db().insert(kiPerson).values({ kontoId: e.kontoId, entzogen: e.entzogen }).onConflictDoUpdate({ target: kiPerson.kontoId, set: { entzogen: e.entzogen } });
  if (e.entzogen) {
    const vs = await db().select({ id: kiVerbindung.id }).from(kiVerbindung).where(and(eq(kiVerbindung.kontoId, e.kontoId), sql`${kiVerbindung.getrenntAm} is null`));
    for (const v of vs) await verbindungBeenden(v.id);
  }
  await protokolliere(z.akteur, e.entzogen ? "KI-Zugang entzogen" : "KI-Zugang wieder erlaubt", k.name, "ki");
}

// ---------------------------------------------------------------- Entwürfe bestätigen oder ablehnen

const nutzlast = zod.discriminatedUnion("art", [
  zod.object({ art: zod.literal("aufgabe"), titel: zod.string().min(1).max(400), beschreibung: zod.string().max(10_000), zustaendigId: zod.string().uuid().nullable(), zustaendigName: zod.string().nullable(), frist: zod.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(), prio: zod.enum(["hoch", "mittel", "niedrig"]) }),
  zod.object({ art: zod.literal("social"), titel: zod.string().min(1).max(400), text: zod.string().max(10_000), format: zod.enum(FORMATE), kanaele: zod.array(zod.enum(KANAELE)).max(4) }),
  zod.object({ art: zod.literal("werkzeug"), name: zod.string().max(60), args: zod.record(zod.string(), zod.unknown()), anzeige: zod.string().max(3000).optional() }),
  zod.object({ art: zod.literal("chat"), kanalId: zod.string().uuid(), kanalName: zod.string().max(200), text: zod.string().trim().min(1).max(MAX_CHAT_TEXT) }),
  zod.object({ art: zod.literal("postfach"), gespraechId: zod.string().uuid(), betreff: zod.string().max(400), text: zod.string().min(1).max(20_000) }),
]);
export type Nutzlast = zod.infer<typeof nutzlast>;
export const nutzlastLesen = (json: string | null): Nutzlast | null => {
  try {
    const p = nutzlast.safeParse(JSON.parse(json ?? "null"));
    return p.success ? p.data : null;
  } catch {
    return null;
  }
};

async function offeneAktion(z: Zugriff, aktionId: string) {
  const [a] = await db().select().from(kiAktion).where(and(eq(kiAktion.id, aktionId), eq(kiAktion.art, "entwurf")));
  // Nur die Person, deren KI den Entwurf gemacht hat, oder der Owner darf entscheiden; sonst wie „gibt es nicht“
  if (!a || a.status !== "offen" || (a.kontoId !== z.konto.id && !z.istOwner)) throw new KeinZugriffFehler(KEINE_AKTION);
  return a;
}

/**
 * „Bestätigen“: Erst jetzt entsteht etwas, und zwar mit den Rechten des bestätigenden MENSCHEN (fehlt ihm ein Recht, scheitert es).
 * Aufgabe → Aufgabe im Eingang; Social → Post-Entwurf; Postfach → interne Notiz im Gespräch; Chat → Nachricht im Kanal (mit dem Namen des
 * Bestätigenden). Werkzeug-Entwürfe (art „werkzeug“) führen die Aktion mit den Rechten des Bestätigenden aus, auch Senden, Veröffentlichen,
 * Löschen, Einladen und Rechte (Werkzeuge mit `nurFragen`): Das ist der einzige Weg dafür, die KI selbst führt sie nie aus.
 */
export async function entwurfBestaetigen(z: Zugriff, roh: unknown): Promise<{ ergebnis: string }> {
  const e = lesen(zod.object({ id }), roh);
  const a = await offeneAktion(z, e.id);
  const n = nutzlastLesen(a.payloadJson);
  if (!n) throw new Eingabefehler("Dieser Entwurf ist beschädigt und kann nicht bestätigt werden. Bitte lehne ihn ab.");
  // Einmalig beanspruchen: Wer doppelt klickt, legt nichts doppelt an
  const [geholt] = await db().update(kiAktion).set({ status: "bestaetigt", bestaetigtVon: z.konto.id, entschiedenAm: new Date() }).where(and(eq(kiAktion.id, a.id), eq(kiAktion.status, "offen"))).returning({ id: kiAktion.id });
  if (!geholt) throw new KeinZugriffFehler(KEINE_AKTION);
  const kiName = KI_NAME[istKi(a.ki) ? a.ki : "andere"];
  try {
    let ergebnis: string;
    if (n.art === "aufgabe") {
      const neu = await aufgabeAnlegen(z, { titel: n.titel, beschreibung: `${n.beschreibung}${n.beschreibung ? "\n\n" : ""}Entwurf von ${kiName}, bestätigt von ${z.konto.name}.`.slice(0, 5000), zustaendigId: n.zustaendigId, prio: n.prio as "hoch" | "mittel" | "niedrig", frist: n.frist });
      await db().update(aufgabe).set({ quelle: "ki" }).where(eq(aufgabe.id, neu.id));
      await verlaufSchreiben(neu.id, null, `Als Entwurf von ${kiName} angelegt, bestätigt von ${z.konto.name}.`);
      ergebnis = `PRE-${neu.nummer}`;
    } else if (n.art === "social") {
      const neu = await postAnlegen(z, { titel: n.titel, format: n.format, kanaele: n.kanaele, text: n.text });
      ergebnis = nummerText(neu.nummer);
    } else if (n.art === "werkzeug") {
      const w = werkzeugVon(n.name);
      if (!w || w.art !== "schreiben") throw new Eingabefehler("Dieses Werkzeug gibt es nicht mehr. Bitte lehne den Entwurf ab.");
      const eingabe = w.eingabe.safeParse(n.args);
      if (!eingabe.success) throw new Eingabefehler("Die Angaben im Entwurf stimmen nicht mehr. Bitte lehne ihn ab.");
      const ausgang = await w.ausfuehren({ z, jetzt: new Date() }, eingabe.data as never);
      ergebnis = (ausgang.ziel ?? ausgang.was).slice(0, 200);
    } else if (n.art === "chat") {
      // Erst hier, mit den Rechten des bestätigenden Menschen (Mitglied, Recht „Chat“ voll, Kanal nicht archiviert), geht die Nachricht raus
      await chatSenden(z, { kanalId: n.kanalId, text: n.text, anhangIds: [] });
      ergebnis = `Nachricht in #${n.kanalName}`.slice(0, 200);
    } else {
      postfachSchreibenPruefen(z);
      const g = await gespraechZugang(z, n.gespraechId);
      await db().insert(postfachNachricht).values({ gespraechId: g.id, richtung: "intern", intern: true, autorId: z.konto.id, von: `Entwurf von ${kiName}`, text: `Antwort-Entwurf (von ${kiName}, bestätigt von ${z.konto.name}). Bitte prüfen und selbst senden:\n\n${n.text}` });
      ergebnis = "Notiz im Gespräch";
    }
    await db().update(kiAktion).set({ ergebnis }).where(eq(kiAktion.id, a.id));
    await protokolliere(z.akteur, `KI-Entwurf bestätigt (${kiName})`, `${a.ziel} → ${ergebnis}`.slice(0, 200), "ki");
    return { ergebnis };
  } catch (f) {
    // Hat es nicht geklappt (z. B. fehlendes Recht), bleibt der Entwurf offen
    await db().update(kiAktion).set({ status: "offen", bestaetigtVon: null, entschiedenAm: null }).where(eq(kiAktion.id, a.id));
    throw f;
  }
}

export async function entwurfAblehnen(z: Zugriff, roh: unknown): Promise<void> {
  const e = lesen(zod.object({ id }), roh);
  const a = await offeneAktion(z, e.id);
  const [geholt] = await db().update(kiAktion).set({ status: "abgelehnt", bestaetigtVon: z.konto.id, entschiedenAm: new Date(), payloadJson: null }).where(and(eq(kiAktion.id, a.id), eq(kiAktion.status, "offen"))).returning({ id: kiAktion.id });
  if (!geholt) throw new KeinZugriffFehler(KEINE_AKTION);
  await protokolliere(z.akteur, `KI-Entwurf abgelehnt (${KI_NAME[istKi(a.ki) ? a.ki : "andere"]})`, a.ziel, "ki");
}

// ---------------------------------------------------------------- Automatik

/** Eigene Einstellung „Was darf meine KI allein?“ je schreibender Aktion: automatisch, fragen oder aus */
export async function autoSetzen(z: Zugriff, roh: unknown): Promise<void> {
  const e = lesen(zod.object({ werkzeug: zod.string().max(60), stufe: zod.string().refine(istAutoStufe, "Diese Einstellung gibt es nicht.") }), roh);
  const a = autoAktion(e.werkzeug);
  if (!a) throw new Eingabefehler("Diese Aktion gibt es nicht.");
  // Senden, Veröffentlichen, Löschen, Einladen, Rechte: nie „automatisch“ (gilt am Server, nicht nur im Knopf)
  if (a.nurFragen && e.stufe === "auto") throw new Eingabefehler("Diese Aktion geht immer nur nach deiner Bestätigung. „Automatisch“ gibt es dafür nicht.");
  await autoStufeSpeichern(z.konto.id, a.werkzeug, e.stufe as "auto" | "fragen" | "aus");
  await protokolliere(z.akteur, `KI-Automatik geändert: ${a.name}`, e.stufe === "auto" ? "automatisch" : e.stufe === "fragen" ? "fragen" : "aus", "ki");
}

/** Voreinstellung („Vorsichtig“, „Ausgewogen“, „Viel selbst“): setzt die Stufe aller Aktionen der Person auf einmal. Riskantes bleibt immer „fragen“. */
export async function vorgabeSetzen(z: Zugriff, roh: unknown): Promise<void> {
  const e = lesen(zod.object({ vorgabe: zod.string().refine(istVorgabe, "Diese Voreinstellung gibt es nicht.") }), roh);
  const v = e.vorgabe as Vorgabe;
  const neu: Record<string, AutoStufe> = {};
  for (const a of AUTO_AKTIONEN) neu[a.werkzeug] = vorgabeStufe(v, a);
  await autoStufenSpeichern(z.konto.id, neu);
  await protokolliere(z.akteur, "KI-Voreinstellung geändert", VORGABEN.find((x) => x.id === v)?.name ?? v, "ki");
}

/** Pause für alle KI-Aktionen im ganzen HQ (nur Owner). Lesen bleibt möglich, jede Änderung und jeder Entwurf wird abgewiesen. */
export async function pauseSetzen(z: Zugriff, roh: unknown): Promise<void> {
  nurOwner(z);
  const e = lesen(zod.object({ an: zod.boolean() }), roh);
  await pauseSpeichern(e.an);
  await protokolliere(z.akteur, e.an ? "KI-Aktionen pausiert" : "KI-Pause aufgehoben", "alle Personen", "ki");
}

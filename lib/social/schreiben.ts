import "server-only";
import { and, asc, count, eq, isNull, ne, sql } from "drizzle-orm";
import { istExtern } from "@/lib/chat/zugriff";
import { medienKopieren, medienLoeschen, medienSpeichern } from "@/lib/dateien-speicher";
import { videoFuerPost } from "@/lib/marke/lesen";
import { db } from "@/lib/db";
import { konto, socialDatei, socialIdee, socialIdeeStimme, socialKanalPost, socialKommentar, socialPost } from "@/lib/db/schema";
import { anlegen as aufgabeNeu } from "@/lib/aufgaben/schreiben";
import { benachrichtige } from "@/lib/benachrichtigungen";
import { dateinameBereinigen } from "@/lib/chat-regeln";
import { BufferFehler } from "@/lib/integrationen/buffer";
import { ausgangPlanen, ausgangZurueckziehen, geheDirektZuYoutube, istYoutubeKennung } from "./ausgang";
import { bufferClient } from "@/lib/integrationen/buffer";
import { tagVon, uhrVon, wienerZeit } from "@/lib/kalender-regeln";
import { protokolliere } from "@/lib/protokoll";
import { KeinZugriffFehler, zugriffFuerKonto, darf, type Zugriff } from "@/lib/rechte";
import {
  aenderungEingabe, aufgabeEingabe, grafikAuftragEingabe, idEingabe, ideeNeuEingabe, kennzahlenEingabe, kommentarEingabe, postAendernEingabe, postNeuEingabe, postVerschiebenEingabe,
} from "@/lib/social-schemas";
import {
  freigabeLuecken, hashtagsBereinigen, istPostStatus, kanaeleNachVerschieben, kennzahlenLesen, nummerText, uebergangErlaubt, KANAL_NAME, MAX_DATEI_BYTES,
  type Kanal, type PostStatus,
} from "@/lib/social-regeln";
import { freigabePruefsumme } from "@/lib/social-pruefsumme";
import { Eingabefehler } from "@/lib/team/fehler";
import { freigegebenerPost } from "./freigabe";
import { darfSelbstFreigeben, externePersonen, freigebenPruefen, KEIN_POST, NUR_INTERN, schreibenPruefen } from "./zugriff";

/**
 * Social Media schreiben. Jede Funktion prüft zuerst das Recht (Server), danach die Eingabe mit zod, und schreibt Verwaltungs-
 * schritte ins Protokoll (Anlegen, Freigabe, Änderungswunsch, Buffer, Zurückziehen, Grafik-Auftrag, Löschen).
 *
 * Kern der Etappe: Ohne Freigabe durch den Owner geht NICHTS an Buffer (lib/social/freigabe.ts). Jede inhaltliche Änderung nach
 * „Zur Freigabe“ oder „Freigegeben“ setzt den Post zurück in „Entwurf“ (die Freigabe gilt nur für genau diese Fassung).
 */

const lesen = <T>(schema: { safeParse: (x: unknown) => { success: true; data: T } | { success: false; error: { issues: { message: string }[] } } }, roh: unknown): T => {
  const p = schema.safeParse(roh);
  if (!p.success) throw new Eingabefehler(p.error.issues[0]?.message ?? "Die Eingabe stimmt nicht.");
  return p.data;
};

export async function postHolen(z: Zugriff, id: string) {
  const [p] = await db().select().from(socialPost).where(eq(socialPost.id, id));
  if (!p) throw new KeinZugriffFehler(KEIN_POST);
  if (istExtern(z) && p.grafikVon !== z.konto.id) throw new KeinZugriffFehler(KEIN_POST);
  return p;
}

export async function kanaeleDesPosts(postId: string): Promise<Kanal[]> {
  const z = await db().select({ kanal: socialKanalPost.kanal }).from(socialKanalPost).where(eq(socialKanalPost.postId, postId)).orderBy(asc(socialKanalPost.kanal));
  return z.map((k) => k.kanal as Kanal);
}

async function systemKommentar(postId: string, autorId: string | null, text: string): Promise<void> {
  await db().insert(socialKommentar).values({ postId, autorId, text, system: true });
}

/** Wiener Datum + Uhrzeit zu einem Zeitpunkt (oder null) */
function zeitpunkt(datum: string | null | undefined, uhr: string | null | undefined): Date | null {
  if (!datum) return null;
  return wienerZeit(datum, uhr || "12:00");
}

/** Wer ist zuständig? Nur Teammitglieder mit Recht „Social Media“ (voll), keine Externen */
async function zustaendigePruefen(kontoId: string | null | undefined): Promise<string | null> {
  if (!kontoId) return null;
  const zg = await zugriffFuerKonto(kontoId);
  if (!zg || istExtern(zg) || !darf(zg, "social", "schreiben")) throw new Eingabefehler("Diese Person darf Social Media nicht bearbeiten.");
  return kontoId;
}

export async function postAnlegen(z: Zugriff, roh: unknown): Promise<{ id: string; nummer: number }> {
  schreibenPruefen(z);
  const e = lesen(postNeuEingabe, roh);
  const zust = e.zustId === undefined ? z.konto.id : await zustaendigePruefen(e.zustId);
  const [p] = await db().insert(socialPost).values({
    titel: e.titel, format: e.format, text: e.text ?? "", hashtags: hashtagsBereinigen(e.hashtags ?? ""),
    geplantFuer: zeitpunkt(e.datum, e.uhr), zustId: zust, erstelltVon: z.konto.id,
  }).returning({ id: socialPost.id, nummer: socialPost.nummer });
  if (!p) throw new Error("Post wurde nicht angelegt.");
  const kanaele = [...new Set(e.kanaele)];
  if (kanaele.length > 0) await db().insert(socialKanalPost).values(kanaele.map((kanal) => ({ postId: p.id, kanal })));
  await protokolliere(z.akteur, "Social-Post angelegt", `${nummerText(p.nummer)} ${e.titel}`, "social");
  return p;
}

export async function postAendern(z: Zugriff, roh: unknown): Promise<{ zurueckAnEntwurf: boolean }> {
  schreibenPruefen(z);
  const e = lesen(postAendernEingabe, roh);
  const p = await postHolen(z, e.id);
  const status = istPostStatus(p.status) ? p.status : "entwurf";
  if (status === "veroeffentlicht") throw new Eingabefehler("Ein veröffentlichter Post lässt sich nicht mehr ändern.");

  const set: Partial<typeof socialPost.$inferInsert> = {};
  let inhalt = false;
  if (e.titel !== undefined && e.titel !== p.titel) { set.titel = e.titel; inhalt = true; }
  if (e.format !== undefined && e.format !== p.format) { set.format = e.format; inhalt = true; }
  if (e.text !== undefined && e.text !== p.text) { set.text = e.text; inhalt = true; }
  if (e.hashtags !== undefined) { const h = hashtagsBereinigen(e.hashtags); if (h !== p.hashtags) { set.hashtags = h; inhalt = true; } }
  if (e.datum !== undefined || e.uhr !== undefined) {
    const alt = p.geplantFuer;
    const neu = e.datum === null ? null : zeitpunkt(e.datum ?? (alt ? alt.toISOString().slice(0, 10) : null), e.uhr ?? "12:00");
    if ((neu?.getTime() ?? null) !== (alt?.getTime() ?? null)) { set.geplantFuer = neu; inhalt = true; }
  }
  const alteKanaele = await kanaeleDesPosts(p.id);
  let neueKanaele: Kanal[] | null = null;
  if (e.kanaele !== undefined) {
    const n = [...new Set(e.kanaele)].sort();
    if (n.join() !== [...alteKanaele].sort().join()) { neueKanaele = n; inhalt = true; }
  }
  if (inhalt && (status === "geplant")) throw new Eingabefehler("Der Post ist in Buffer geplant. Ziehe die Planung zuerst zurück, dann kannst du ihn ändern.");

  if (e.zustId !== undefined && e.zustId !== p.zustId) set.zustId = await zustaendigePruefen(e.zustId);
  const zurueck = inhalt && (status === "zur_freigabe" || status === "freigegeben");
  if (zurueck) {
    Object.assign(set, { status: "entwurf", freigabeVon: null, freigabeAm: null, freigabePruefsumme: null });
  }
  if (Object.keys(set).length === 0 && !neueKanaele) return { zurueckAnEntwurf: false };
  await db().transaction(async (tx) => {
    if (neueKanaele) {
      await tx.delete(socialKanalPost).where(eq(socialKanalPost.postId, p.id));
      if (neueKanaele.length > 0) await tx.insert(socialKanalPost).values(neueKanaele.map((kanal) => ({ postId: p.id, kanal })));
    }
    await tx.update(socialPost).set({ ...set, geaendertAm: new Date() }).where(eq(socialPost.id, p.id));
  });
  if (zurueck) {
    await systemKommentar(p.id, z.konto.id, "Geändert. Die Freigabe gilt nicht mehr, der Post ist wieder im Entwurf.");
    await protokolliere(z.akteur, "Social-Post nach Freigabe geändert, Freigabe aufgehoben", `${nummerText(p.nummer)} ${p.titel}`, "social");
  }
  return { zurueckAnEntwurf: zurueck };
}

/**
 * Wochenplan: Post auf einen anderen Tag und/oder Kanal ziehen (Maus oder Tastatur). Die Uhrzeit bleibt. Es gelten genau die
 * Regeln von `postAendern` (Recht „Social Media“ voll, nicht extern; „geplant“ und „veröffentlicht“ lassen sich nicht verschieben;
 * ein Post in „Zur Freigabe“ oder „Freigegeben“ fällt auf „Entwurf“ zurück, weil Zeit und Kanäle in der Freigabe-Prüfsumme stecken).
 * Ins Protokoll kommt das Verschieben mit altem und neuem Platz.
 */
export async function postVerschieben(z: Zugriff, roh: unknown): Promise<{ zurueckAnEntwurf: boolean }> {
  schreibenPruefen(z);
  const e = lesen(postVerschiebenEingabe, roh);
  const p = await postHolen(z, e.id);
  const alt = await kanaeleDesPosts(p.id);
  const neu = kanaeleNachVerschieben(alt, e.von, e.nach);
  if (!neu) throw new Eingabefehler("Der Post läuft in diesem Kanal nicht.");
  const altTag = p.geplantFuer ? tagVon(p.geplantFuer) : null;
  const uhr = p.geplantFuer ? uhrVon(p.geplantFuer) : "18:00";
  if (altTag === e.datum && e.von === e.nach) return { zurueckAnEntwurf: false };
  const r = await postAendern(z, { id: p.id, datum: e.datum, uhr, kanaele: neu });
  await protokolliere(z.akteur, "Social-Post im Wochenplan verschoben", `${nummerText(p.nummer)} ${p.titel}: ${KANAL_NAME[e.von]} ${altTag ?? "ohne Termin"} → ${KANAL_NAME[e.nach]} ${e.datum}`, "social");
  return r;
}

async function ownerIds(): Promise<string[]> {
  const z = await db().execute<{ id: string }>(sql`select k.id from konto k join rolle r on r.id = k.rolle_id where r.schluessel = 'owner' and k.status = 'aktiv'`);
  return [...z].map((r) => r.id);
}

/**
 * Schickt den Entwurf zur Freigabe. Hat der Owner der Person erlaubt, selbst freizugeben, gilt das gleich als Freigabe und der Post geht
 * ohne weiteren Schritt an Buffer oder YouTube (Ergebnis zurück). Sonst wartet er auf den Owner (Ergebnis `null`). Mit `nurStatus` (KI-Werkzeug
 * „zur Freigabe schicken“) gibt es nie eine Selbst-Freigabe: Die KI darf nichts nach außen schicken, das tut nur `social_veroeffentlichen` mit Bestätigung.
 */
export async function zurFreigabe(z: Zugriff, roh: unknown, optionen: { nurStatus?: boolean } = {}): Promise<FreigabeErgebnis | null> {
  schreibenPruefen(z);
  const { id } = lesen(idEingabe, roh);
  const p = await postHolen(z, id);
  if (p.status !== "entwurf") throw new Eingabefehler("Nur ein Entwurf lässt sich zur Freigabe schicken.");
  const kanaele = await kanaeleDesPosts(id);
  const luecken = freigabeLuecken({ format: p.format, titel: p.titel, text: p.text, geplantFuer: p.geplantFuer, kanaele });
  if (luecken.length > 0) throw new Eingabefehler(luecken[0] ?? "Der Post ist noch nicht vollständig.");
  await db().update(socialPost).set({ status: "zur_freigabe", aenderungText: null, geaendertAm: new Date() }).where(eq(socialPost.id, id));
  await systemKommentar(id, z.konto.id, "Zur Freigabe geschickt.");
  await protokolliere(z.akteur, "Social-Post zur Freigabe geschickt", `${nummerText(p.nummer)} ${p.titel}`, "social");
  if (darfSelbstFreigeben(z) && !z.istOwner && !optionen.nurStatus && eigenerPost(z, p)) {
    try {
      return await freigeben(z, { id });
    } catch (f) {
      // Der Post bleibt „Zur Freigabe“: Dann soll wenigstens der Owner wissen, dass er wartet
      for (const o of await ownerIds()) await benachrichtige(o, { art: "social", text: `„${p.titel}“ (${nummerText(p.nummer)}) von ${z.konto.name} wartet auf deine Freigabe: Die Selbst-Freigabe hat nicht geklappt.`, link: `/social?post=${id}` });
      throw f;
    }
  }
  for (const o of await ownerIds()) if (o !== z.konto.id) await benachrichtige(o, { art: "social", text: `${z.konto.name} schickt „${p.titel}“ (${nummerText(p.nummer)}) zur Freigabe.`, link: `/social?post=${id}` });
  return null;
}

/** Selbst-Freigabe gilt nur für eigene Posts (angelegt oder zuständig); fremde Posts gibt der Owner frei */
function eigenerPost(z: Zugriff, p: { erstelltVon: string | null; zustId: string | null }): boolean {
  return z.istOwner || p.erstelltVon === z.konto.id || p.zustId === z.konto.id;
}

export type FreigabeErgebnis = { uebergeben: boolean; hinweis: string | null };

/** Der Owner und wer er dafür freigeschaltet hat. Gibt genau diese Fassung frei und versucht danach die Übergabe an Buffer (scheitert die, bleibt „Freigegeben“). */
export async function freigeben(z: Zugriff, roh: unknown): Promise<FreigabeErgebnis> {
  freigebenPruefen(z);
  const { id } = lesen(idEingabe, roh);
  const p = await postHolen(z, id);
  if (p.status !== "zur_freigabe") throw new Eingabefehler("Nur ein Post, der zur Freigabe geschickt wurde, lässt sich freigeben.");
  if (!eigenerPost(z, p)) throw new KeinZugriffFehler("Du darfst nur eigene Posts selbst freigeben. Diesen Post gibt Alex frei.");
  const kanaele = await kanaeleDesPosts(id);
  const luecken = freigabeLuecken({ format: p.format, titel: p.titel, text: p.text, geplantFuer: p.geplantFuer, kanaele });
  if (luecken.length > 0) throw new Eingabefehler(luecken[0] ?? "Der Post ist noch nicht vollständig.");
  const summe = freigabePruefsumme({ titel: p.titel, text: p.text, hashtags: p.hashtags, geplantFuer: p.geplantFuer, kanaele });
  await db().update(socialPost).set({ status: "freigegeben", freigabeVon: z.konto.id, freigabeAm: new Date(), freigabePruefsumme: summe, aenderungText: null, geaendertAm: new Date() }).where(eq(socialPost.id, id));
  await systemKommentar(id, z.konto.id, "Freigegeben.");
  await protokolliere(z.akteur, "Social-Post freigegeben", `${nummerText(p.nummer)} ${p.titel}`, "social");
  if (p.zustId && p.zustId !== z.konto.id) await benachrichtige(p.zustId, { art: "social", text: `„${p.titel}“ (${nummerText(p.nummer)}) ist freigegeben.`, link: `/social?post=${id}` });
  // Hat jemand mit erlaubter Selbst-Freigabe freigegeben, erfährt der Owner es (Protokoll steht oben schon)
  if (!z.istOwner) for (const o of await ownerIds()) await benachrichtige(o, { art: "social", text: `${z.konto.name} hat „${p.titel}“ (${nummerText(p.nummer)}) selbst freigegeben.`, link: `/social?post=${id}` });
  return anBufferUebergeben(z, { id }).catch((f: unknown) => ({ uebergeben: false, hinweis: f instanceof Error ? f.message : "Die Übergabe an Buffer hat nicht geklappt." }));
}

/** Gibt einen FREIGEGEBENEN Post an Buffer. Ohne Freigabe (oder nach einer Änderung) wirft `freigegebenerPost`. */
export async function anBufferUebergeben(z: Zugriff, roh: unknown): Promise<FreigabeErgebnis> {
  if (!z.istOwner) schreibenPruefen(z);
  const { id } = lesen(idEingabe, roh);
  const p = await postHolen(z, id);
  if (istExtern(z)) throw new KeinZugriffFehler(NUR_INTERN);
  const kanaele = await db().select().from(socialKanalPost).where(eq(socialKanalPost.postId, id));
  const direktYoutube = await geheDirektZuYoutube("youtube");
  if (!bufferClient().eingerichtet() && !(direktYoutube && kanaele.some((k) => k.kanal === "youtube"))) return { uebergeben: false, hinweis: "Buffer ist noch nicht verbunden. Der Post bleibt freigegeben; sobald BUFFER_TOKEN gesetzt ist, übergibst du ihn mit „An Buffer übergeben“." };
  let fehler: string | null = null;
  for (const k of kanaele) {
    if (k.bufferId || k.status === "uebergabe") continue;
    // Atomar reservieren: Läuft die Übergabe schon (Doppelklick, KI und Knopf gleichzeitig), startet keine zweite, sonst gäbe es ein Video doppelt
    const reserviert = await db().update(socialKanalPost).set({ status: "uebergabe", fehler: null }).where(and(eq(socialKanalPost.id, k.id), isNull(socialKanalPost.bufferId), ne(socialKanalPost.status, "uebergabe"))).returning({ id: socialKanalPost.id });
    if (reserviert.length === 0) continue;
    try {
      const freigegeben = await freigegebenerPost(id, k.kanal);
      const { bufferId, hinweis } = await ausgangPlanen(freigegeben);
      if (hinweis) await systemKommentar(id, z.konto.id, hinweis);
      await db().update(socialKanalPost).set({ bufferId, status: "geplant", fehler: null }).where(eq(socialKanalPost.id, k.id));
    } catch (f) {
      const text = f instanceof BufferFehler || f instanceof Eingabefehler ? f.message : "Buffer hat den Post nicht angenommen.";
      fehler = `${KANAL_NAME[k.kanal as Kanal] ?? k.kanal}: ${text}`;
      await db().update(socialKanalPost).set({ status: "fehler", fehler: text }).where(eq(socialKanalPost.id, k.id));
    }
  }
  const danach = await db().select({ status: socialKanalPost.status }).from(socialKanalPost).where(eq(socialKanalPost.postId, id));
  const alle = danach.length > 0 && danach.every((k) => k.status === "geplant" || k.status === "veroeffentlicht");
  if (alle) {
    await db().update(socialPost).set({ status: "geplant", geaendertAm: new Date() }).where(eq(socialPost.id, id));
    await protokolliere(z.akteur, "Social-Post an Buffer übergeben", `${nummerText(p.nummer)} ${p.titel}`, "social");
    return { uebergeben: true, hinweis: null };
  }
  if (fehler) await protokolliere(z.akteur, "Übergabe an Buffer fehlgeschlagen", `${nummerText(p.nummer)}: ${fehler}`, "social");
  return { uebergeben: false, hinweis: fehler ?? "Es ist kein Kanal gewählt." };
}

/** Nur der Owner. Zurück an den Entwurf mit Text an die zuständige Person */
export async function aenderungAnfordern(z: Zugriff, roh: unknown): Promise<void> {
  freigebenPruefen(z);
  const e = lesen(aenderungEingabe, roh);
  const p = await postHolen(z, e.id);
  if (p.status !== "zur_freigabe") throw new Eingabefehler("Eine Änderung lässt sich nur bei einem Post anfordern, der auf Freigabe wartet.");
  if (!eigenerPost(z, p)) throw new KeinZugriffFehler("Du darfst nur bei eigenen Posts Änderungen anfordern. Bei diesem Post entscheidet Alex.");
  await db().update(socialPost).set({ status: "entwurf", aenderungText: e.text, geaendertAm: new Date() }).where(eq(socialPost.id, e.id));
  await db().insert(socialKommentar).values({ postId: e.id, autorId: z.konto.id, text: `Änderung gewünscht: ${e.text}`, system: true });
  await protokolliere(z.akteur, "Änderung an Social-Post angefordert", `${nummerText(p.nummer)} ${p.titel}`, "social");
  const an = p.zustId ?? p.erstelltVon;
  if (an && an !== z.konto.id) await benachrichtige(an, { art: "social", text: `${z.konto.name} wünscht eine Änderung an „${p.titel}“: ${e.text}`, link: `/social?post=${e.id}` });
}

/** Planung zurückziehen: in Buffer löschen, Freigabe aufheben, zurück in den Entwurf. Scheitert Buffer, bleibt alles wie es war. */
export async function planungZurueckziehen(z: Zugriff, roh: unknown): Promise<void> {
  schreibenPruefen(z);
  const { id } = lesen(idEingabe, roh);
  const p = await postHolen(z, id);
  if (p.status !== "freigegeben" && p.status !== "geplant") throw new Eingabefehler("Nur ein freigegebener oder geplanter Post lässt sich zurückziehen.");
  const kanaele = await db().select().from(socialKanalPost).where(eq(socialKanalPost.postId, id));
  if (kanaele.some((k) => k.status === "veroeffentlicht")) throw new Eingabefehler("Ein Kanal ist schon veröffentlicht. Das lässt sich hier nicht zurückziehen.");
  const mitBuffer = kanaele.filter((k) => k.bufferId);
  if (mitBuffer.length > 0) {
    if (mitBuffer.some((k) => !istYoutubeKennung(k.bufferId as string)) && !bufferClient().eingerichtet()) throw new Eingabefehler("Buffer ist nicht verbunden. Der Post ist dort geplant und lässt sich nur mit Verbindung zurückziehen.");
    try {
      for (const k of mitBuffer) await ausgangZurueckziehen(k.bufferId as string);
    } catch (f) {
      throw new Eingabefehler(f instanceof BufferFehler ? f.message : "Das Zurückziehen wurde nicht bestätigt.");
    }
  }
  await db().transaction(async (tx) => {
    await tx.update(socialKanalPost).set({ bufferId: null, status: "offen", fehler: null }).where(eq(socialKanalPost.postId, id));
    await tx.update(socialPost).set({ status: "entwurf", freigabeVon: null, freigabeAm: null, freigabePruefsumme: null, geaendertAm: new Date() }).where(eq(socialPost.id, id));
  });
  await systemKommentar(id, z.konto.id, "Planung zurückgezogen. Der Post ist wieder im Entwurf.");
  await protokolliere(z.akteur, "Social-Post: Planung zurückgezogen", `${nummerText(p.nummer)} ${p.titel}`, "social");
}

export async function postLoeschen(z: Zugriff, roh: unknown): Promise<void> {
  schreibenPruefen(z);
  const { id } = lesen(idEingabe, roh);
  const p = await postHolen(z, id);
  if (p.status === "geplant" || p.status === "freigegeben") throw new Eingabefehler("Ziehe zuerst die Planung zurück, dann lässt sich der Post löschen.");
  const dateien = await db().select({ pfad: socialDatei.pfad }).from(socialDatei).where(eq(socialDatei.postId, id));
  await db().delete(socialPost).where(eq(socialPost.id, id));
  await medienLoeschen(dateien.map((d) => d.pfad));
  await protokolliere(z.akteur, "Social-Post gelöscht", `${nummerText(p.nummer)} ${p.titel}`, "social");
}

/** Grafik-Auftrag an eine externe Person (oder entfernen). Sie sieht danach genau diesen Post. */
export async function grafikAuftrag(z: Zugriff, roh: unknown): Promise<void> {
  schreibenPruefen(z);
  const e = lesen(grafikAuftragEingabe, roh);
  const p = await postHolen(z, e.id);
  if (p.status === "veroeffentlicht") throw new Eingabefehler("Der Post ist schon veröffentlicht.");
  if (e.kontoId && !(await externePersonen()).some((x) => x.id === e.kontoId)) throw new Eingabefehler("Diese Person ist kein externes Konto mit Zugang zu Social Media.");
  if (e.kontoId === p.grafikVon) return;
  await db().update(socialPost).set({ grafikVon: e.kontoId, geaendertAm: new Date() }).where(eq(socialPost.id, e.id));
  const wer = e.kontoId ? (await db().select({ n: konto.name }).from(konto).where(eq(konto.id, e.kontoId)))[0]?.n ?? "" : "";
  await systemKommentar(e.id, z.konto.id, e.kontoId ? `Grafik-Auftrag an ${wer}.` : "Grafik-Auftrag entfernt.");
  await protokolliere(z.akteur, e.kontoId ? "Grafik-Auftrag vergeben" : "Grafik-Auftrag entfernt", `${nummerText(p.nummer)} ${p.titel}${wer ? ` → ${wer}` : ""}`, "social");
  if (e.kontoId) await benachrichtige(e.kontoId, { art: "social", text: `${z.konto.name} bittet dich um eine Grafik für „${p.titel}“ (${nummerText(p.nummer)}).`, link: `/social?post=${e.id}` });
}

/** Kommentar: Teammitglieder mit „voll“ und Externe an ihren eigenen Posts */
export async function kommentieren(z: Zugriff, roh: unknown): Promise<void> {
  const e = lesen(kommentarEingabe, roh);
  const extern = istExtern(z);
  if (!extern) schreibenPruefen(z);
  else if (!darf(z, "social", "lesen")) throw new KeinZugriffFehler();
  const p = await postHolen(z, e.id);
  await db().insert(socialKommentar).values({ postId: p.id, autorId: z.konto.id, text: e.text });
  const an = new Set([p.zustId, p.grafikVon, p.erstelltVon].filter((x): x is string => Boolean(x) && x !== z.konto.id));
  for (const k of an) await benachrichtige(k, { art: "social", text: `${z.konto.name} kommentiert „${p.titel}“.`, link: `/social?post=${p.id}` });
}

/** Grafik zu einem Post hochladen: Team (voll) und die externe Person mit Auftrag. Gibt nichts frei und ändert den Status nicht. */
export async function dateiHochladen(z: Zugriff, postId: string, datei: { name: string; groesse: number; bytes: Uint8Array }): Promise<{ id: string; name: string }> {
  const extern = istExtern(z);
  if (!extern) schreibenPruefen(z);
  else if (!darf(z, "social", "lesen")) throw new KeinZugriffFehler();
  const p = await postHolen(z, postId);
  if (p.status === "veroeffentlicht") throw new Eingabefehler("Der Post ist schon veröffentlicht.");
  if (p.status === "freigegeben" || p.status === "geplant") throw new Eingabefehler("Der Post ist freigegeben. Zieh die Freigabe zurück, bevor du Dateien änderst.");
  const [n] = await db().select({ n: count() }).from(socialDatei).where(eq(socialDatei.postId, postId));
  if ((n?.n ?? 0) >= 20) throw new Eingabefehler("Zu einem Post passen höchstens 20 Dateien.");
  if (datei.groesse > MAX_DATEI_BYTES) throw new Eingabefehler("Die Datei ist größer als 50 MB.");
  const gespeichert = await medienSpeichern("social", datei);
  const name = dateinameBereinigen(datei.name);
  const [neu] = await db().insert(socialDatei).values({ postId, hochgeladenVon: z.konto.id, name, mime: gespeichert.mime, groesse: datei.groesse, pfad: gespeichert.pfad }).returning({ id: socialDatei.id, name: socialDatei.name });
  if (!neu) throw new Error("Datei wurde nicht gespeichert.");
  await systemKommentar(postId, z.konto.id, `${z.konto.name} hat ${name} hochgeladen.`);
  const an = [p.zustId, p.erstelltVon].filter((x): x is string => Boolean(x) && x !== z.konto.id);
  for (const k of new Set(an)) await benachrichtige(k, { art: "social", text: `${z.konto.name} hat eine Grafik zu „${p.titel}“ hochgeladen.`, link: `/social?post=${postId}` });
  return neu;
}

/** Ein Video aus der Videodatenbank als Datei an einen Post hängen (Kopie). Nur bei Posts, die noch nicht freigegeben sind. */
export async function dateiAusVideodatenbank(z: Zugriff, postId: string, videoId: string): Promise<{ id: string; name: string }> {
  schreibenPruefen(z);
  const p = await postHolen(z, postId);
  if (p.status === "veroeffentlicht") throw new Eingabefehler("Der Post ist schon veröffentlicht.");
  if (p.status === "freigegeben" || p.status === "geplant") throw new Eingabefehler("Der Post ist freigegeben. Zieh die Freigabe zurück, bevor du Dateien änderst.");
  const [n] = await db().select({ n: count() }).from(socialDatei).where(eq(socialDatei.postId, postId));
  if ((n?.n ?? 0) >= 20) throw new Eingabefehler("Zu einem Post passen höchstens 20 Dateien.");
  let v;
  try { v = await videoFuerPost(z, videoId); } catch (f) { if (f instanceof KeinZugriffFehler) throw new Eingabefehler(f.message); throw f; }
  const kopie = await medienKopieren(v.pfad, "social").catch(() => { throw new Eingabefehler("Die Videodatei ist nicht mehr da."); });
  const [neu] = await db().insert(socialDatei).values({ postId, hochgeladenVon: z.konto.id, name: dateinameBereinigen(v.name), mime: v.mime, groesse: v.groesse, pfad: kopie.pfad }).returning({ id: socialDatei.id, name: socialDatei.name });
  if (!neu) throw new Error("Datei wurde nicht gespeichert.");
  await systemKommentar(postId, z.konto.id, `${z.konto.name} hat das Video ${neu.name} aus der Videodatenbank angehängt.`);
  return neu;
}

export async function dateiLoeschen(z: Zugriff, roh: unknown): Promise<void> {
  schreibenPruefen(z);
  const { id } = lesen(idEingabe, roh);
  const [d] = await db().select().from(socialDatei).where(eq(socialDatei.id, id));
  if (!d) throw new Eingabefehler("Diese Datei gibt es nicht mehr.");
  const p = await postHolen(z, d.postId);
  if (p.status === "freigegeben" || p.status === "geplant") throw new Eingabefehler("Der Post ist freigegeben. Zieh die Freigabe zurück, bevor du Dateien änderst.");
  await db().delete(socialDatei).where(eq(socialDatei.id, id));
  await medienLoeschen([d.pfad]);
}

/* ---------- Ideen ---------- */

export async function ideeAnlegen(z: Zugriff, roh: unknown): Promise<{ id: string }> {
  schreibenPruefen(z);
  const e = lesen(ideeNeuEingabe, roh);
  const [i] = await db().insert(socialIdee).values({ titel: e.titel, quelle: e.quelle ?? "", autorId: z.konto.id, stimmen: 1 }).returning({ id: socialIdee.id });
  if (!i) throw new Error("Idee wurde nicht angelegt.");
  await db().insert(socialIdeeStimme).values({ ideeId: i.id, kontoId: z.konto.id });
  return i;
}

/** Stimme geben oder zurücknehmen (eine je Person) */
export async function ideeStimme(z: Zugriff, roh: unknown): Promise<{ gestimmt: boolean }> {
  schreibenPruefen(z);
  const { id } = lesen(idEingabe, roh);
  const [i] = await db().select().from(socialIdee).where(eq(socialIdee.id, id));
  if (!i || i.status !== "offen") throw new Eingabefehler("Diese Idee gibt es nicht mehr.");
  const weg = await db().delete(socialIdeeStimme).where(and(eq(socialIdeeStimme.ideeId, id), eq(socialIdeeStimme.kontoId, z.konto.id))).returning({ id: socialIdeeStimme.id });
  if (weg.length === 0) await db().insert(socialIdeeStimme).values({ ideeId: id, kontoId: z.konto.id });
  await db().update(socialIdee).set({ stimmen: sql`(select count(*)::int from social_idee_stimme where idee_id = ${id})` }).where(eq(socialIdee.id, id));
  return { gestimmt: weg.length === 0 };
}

export async function ideeInEntwurf(z: Zugriff, roh: unknown): Promise<{ postId: string }> {
  schreibenPruefen(z);
  const { id } = lesen(idEingabe, roh);
  const [i] = await db().select().from(socialIdee).where(eq(socialIdee.id, id));
  if (!i || i.status !== "offen") throw new Eingabefehler("Diese Idee gibt es nicht mehr oder ist schon umgewandelt.");
  const p = await postAnlegen(z, { titel: i.titel.slice(0, 160), format: "reel", kanaele: [] });
  await db().update(socialIdee).set({ status: "umgewandelt", postId: p.id }).where(eq(socialIdee.id, id));
  return { postId: p.id };
}

export async function ideeVerwerfen(z: Zugriff, roh: unknown): Promise<void> {
  schreibenPruefen(z);
  const { id } = lesen(idEingabe, roh);
  const [i] = await db().select().from(socialIdee).where(eq(socialIdee.id, id));
  if (!i) return;
  await db().delete(socialIdee).where(eq(socialIdee.id, id));
  await protokolliere(z.akteur, "Social-Idee verworfen", i.titel, "social");
}

/* ---------- Kennzahlen (nur Summen) und Aufgabe ---------- */

/** Summen je Kanal eintragen (Buffer liefert nicht alles; Klicks und Registrierungen kommen über die UTM-Links). Nur fünf Zahlen, nie Personen. */
export async function kennzahlenEintragen(z: Zugriff, roh: unknown): Promise<void> {
  schreibenPruefen(z);
  const e = lesen(kennzahlenEingabe, roh);
  const p = await postHolen(z, e.id);
  if (p.status !== "veroeffentlicht") throw new Eingabefehler("Kennzahlen gibt es erst, wenn der Post veröffentlicht ist.");
  const [k] = await db().select().from(socialKanalPost).where(and(eq(socialKanalPost.postId, e.id), eq(socialKanalPost.kanal, e.kanal)));
  if (!k) throw new Eingabefehler("Dieser Kanal gehört nicht zum Post.");
  const neu = { reichweite: e.reichweite, saves: e.saves, shares: e.shares, klicks: e.klicks, registrierungen: e.registrierungen };
  await db().update(socialKanalPost).set({ kennzahlenJson: JSON.stringify(neu) }).where(eq(socialKanalPost.id, k.id));
  await protokolliere(z.akteur, "Social-Kennzahlen eingetragen", `${nummerText(p.nummer)} ${KANAL_NAME[e.kanal]}`, "social");
}

/** Verknüpfte Aufgabe anlegen (PRE-…) für diesen Post */
export async function aufgabeAnlegen(z: Zugriff, roh: unknown): Promise<{ nummer: number }> {
  schreibenPruefen(z);
  const { id } = lesen(aufgabeEingabe, roh);
  const p = await postHolen(z, id);
  if (p.aufgabeId) throw new Eingabefehler("Zu diesem Post gibt es schon eine Aufgabe.");
  if (!darf(z, "aufgaben", "schreiben")) throw new KeinZugriffFehler("Für Aufgaben fehlt dir das Recht.");
  const a = await aufgabeNeu(z, { titel: `Social: ${p.titel}`, beschreibung: `Post ${nummerText(p.nummer)} im Social-Planer.`, zustaendigId: p.zustId ?? z.konto.id });
  await db().update(socialPost).set({ aufgabeId: a.id, geaendertAm: new Date() }).where(eq(socialPost.id, id));
  return { nummer: a.nummer };
}

/** Wie viele Posts warten auf Freigabe (für Satz und Hinweise) */
export async function wartendeZahl(): Promise<number> {
  const [n] = await db().select({ n: count() }).from(socialPost).where(eq(socialPost.status, "zur_freigabe"));
  return n?.n ?? 0;
}

export { istPostStatus, uebergangErlaubt, kennzahlenLesen };
export type { PostStatus };

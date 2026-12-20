import "server-only";
import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { antwortVorlage, konto, postfachAdresse, postfachGespraech, postfachNachricht, postfachSignatur, postfachZugriff, protokoll } from "@/lib/db/schema";
import { brevoApiEingerichtet } from "@/lib/integrationen/brevo";
import { stalwartEingerichtet, stalwartFehlt } from "@/lib/integrationen/stalwart";
import { mailVerbunden } from "@/lib/mail";
import { darf, pruefe, type Zugriff } from "@/lib/rechte";
import { istKategorie, istPrio, istQuelle, istStatus, kuerzeAdresse, wartezeitStunden, type AdressArt } from "@/lib/postfach-regeln";
import type { AdresseZeile, GespraechDetail, GespraechZeile, NachrichtZeile, SeitenDaten } from "@/lib/postfach-typen";
import { darfVerwalten, gespraechZugang, personenFuerPostfach, sichtbarBedingung, sichtbareAdressIds } from "./zugriff";

/**
 * Daten für die Seite „Postfach“. Nur, was die Person sehen darf. Adressen von Absendern sind in Listen gekürzt (`m•••@gmx.at`);
 * die volle Adresse kommt nie in die Liste, nur beim Antworten am Server zum Einsatz.
 */

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
/** Mail-Adressen in einem Text kürzen (für Vorschauen in Listen) */
export const adressenKuerzen = (text: string): string => text.replace(EMAIL, (m) => kuerzeAdresse(m));

const vorschauVon = (text: string): string => adressenKuerzen(text.replace(/\s+/g, " ").trim()).slice(0, 140);

export async function gespraecheLesen(z: Zugriff, jetzt: Date = new Date()): Promise<GespraechZeile[]> {
  pruefe(z, "postfach", "lesen");
  const ids = await sichtbareAdressIds(z);
  const zeilen = await db()
    .select({
      g: postfachGespraech, adresse: postfachAdresse.adresse, zustName: konto.name,
      vorschau: sql<string>`coalesce((select n.text from postfach_nachricht n where n.gespraech_id = ${postfachGespraech.id} and n.richtung = 'ein' order by n.zeit desc limit 1), '')`,
    })
    .from(postfachGespraech)
    .leftJoin(postfachAdresse, eq(postfachAdresse.id, postfachGespraech.adresseId))
    .leftJoin(konto, eq(konto.id, postfachGespraech.zustId))
    .where(sichtbarBedingung(ids))
    .orderBy(desc(postfachGespraech.letzterEingangAm))
    .limit(500);
  return zeilen.map(({ g, adresse, zustName, vorschau }) => ({
    id: g.id,
    quelle: istQuelle(g.quelle) ? g.quelle : "mail",
    adresse: adresse ?? null,
    adresseId: g.adresseId,
    betreff: g.betreff,
    vonKurz: kuerzeAdresse(g.vonAdresse),
    vonName: g.vonName,
    vorschau: vorschauVon(vorschau),
    kategorie: istKategorie(g.kategorie) ? g.kategorie : "sonstiges",
    prio: istPrio(g.prio) ? g.prio : "mittel",
    status: istStatus(g.status) ? g.status : "offen",
    zustId: g.zustId,
    zustName: zustName ?? null,
    wartetStunden: g.status === "erledigt" ? 0 : wartezeitStunden(g.letzterEingangAm, jetzt),
    letzterEingangAm: g.letzterEingangAm.toISOString(),
    verknuepft: g.verknuepftJson,
  }));
}

export async function gespraechDetail(z: Zugriff, id: string, jetzt: Date = new Date()): Promise<GespraechDetail> {
  const g = await gespraechZugang(z, id);
  const zeile = (await gespraecheLesen(z, jetzt)).find((x) => x.id === id);
  if (!zeile) throw new Error("Gespräch nicht gefunden");
  const nachrichten = await db()
    .select({ n: postfachNachricht, autor: konto.name, eigeneAdresse: postfachAdresse.adresse })
    .from(postfachNachricht)
    .leftJoin(konto, eq(konto.id, postfachNachricht.autorId))
    .leftJoin(postfachAdresse, eq(postfachAdresse.id, postfachNachricht.adresseId))
    .where(eq(postfachNachricht.gespraechId, id))
    .orderBy(asc(postfachNachricht.zeit));
  const liste: NachrichtZeile[] = nachrichten.map(({ n, autor }) => ({
    id: n.id,
    richtung: n.richtung === "aus" ? "aus" : n.richtung === "intern" ? "intern" : "ein",
    wer: n.richtung === "ein" ? (g.vonName || kuerzeAdresse(g.vonAdresse) || "Absender:in") : (autor ?? "Team"),
    // Absender:innen nur gekürzt; eigene @prepped.at-Adressen im Klartext
    werAdresse: n.richtung === "ein" ? kuerzeAdresse(n.von) : n.von,
    text: n.text,
    zeit: n.zeit.toISOString(),
  }));
  let hatSignatur = false;
  if (g.adresseId) {
    const [s] = await db().select({ id: postfachSignatur.id }).from(postfachSignatur).where(eq(postfachSignatur.adresseId, g.adresseId));
    hatSignatur = Boolean(s);
  }
  const kannAntworten = Boolean(g.adresseId) && g.quelle === "mail" && darf(z, "postfach", "schreiben") && Boolean(g.vonAdresse);
  return { ...zeile, nachrichten: liste, antwortAn: kannAntworten ? kuerzeAdresse(g.vonAdresse) : null, kannAntworten, hatSignatur, preppedKontoRef: g.preppedKontoRef };
}

export async function adressenLesen(z: Zugriff): Promise<AdresseZeile[]> {
  if (!darfVerwalten(z)) return [];
  const adressen = await db().select().from(postfachAdresse).orderBy(asc(postfachAdresse.adresse));
  const zugriffe = await db().select({ adresseId: postfachZugriff.adresseId, kontoId: konto.id, name: konto.name }).from(postfachZugriff).innerJoin(konto, eq(konto.id, postfachZugriff.kontoId));
  const signaturen = await db().select().from(postfachSignatur);
  return adressen.map((a) => {
    const s = signaturen.find((x) => x.adresseId === a.id);
    return {
      id: a.id,
      adresse: a.adresse,
      art: (a.art === "persoenlich" || a.art === "alias" ? a.art : "team") as AdressArt,
      zugriff: zugriffe.filter((x) => x.adresseId === a.id).map((x) => ({ id: x.kontoId, name: x.name })),
      signatur: s ? (s.vorlage === "team" ? "H1 + H2" : "A1 + C2") : "–",
      status: a.status === "einladung" || a.status === "deaktiviert" || a.status === "fehler" ? a.status : "aktiv",
      fehler: a.fehler,
      speicherMb: a.speicherMb,
      weiterleitung: a.weiterleitung,
      zuletztAbgeholt: a.zuletztAbgeholtAm?.toISOString() ?? null,
      mitSignatur: Boolean(s),
      signaturDaten: s ? { vorlage: s.vorlage === "team" ? "team" : "persoenlich", name: s.name, rolle: s.rolle, telefon: s.telefon } : null,
    };
  });
}

export async function datenLesen(z: Zugriff, jetzt: Date = new Date()): Promise<SeitenDaten> {
  pruefe(z, "postfach", "lesen");
  const ids = await sichtbareAdressIds(z);
  const eingangAdressen = ids.length
    ? (await db().select({ id: postfachAdresse.id, adresse: postfachAdresse.adresse }).from(postfachAdresse).orderBy(asc(postfachAdresse.adresse))).filter((a) => ids.includes(a.id))
    : [];
  const verwalten = darfVerwalten(z);
  const [letzte] = await db().select({ am: sql<Date | null>`max(${postfachAdresse.zuletztAbgeholtAm})` }).from(postfachAdresse);
  const vorlagen = await db().select({ id: antwortVorlage.id, titel: antwortVorlage.titel, text: antwortVorlage.text }).from(antwortVorlage).orderBy(asc(antwortVorlage.titel));
  const protokollZeilen = verwalten
    ? await db().select({ id: protokoll.id, zeit: protokoll.zeit, wer: protokoll.werName, was: protokoll.was }).from(protokoll).where(and(eq(protokoll.art, "postfach"), ne(protokoll.was, ""))).orderBy(desc(protokoll.zeit)).limit(20)
    : [];
  const verwaltungPersonen = verwalten
    ? (await personenFuerPostfach(jetzt)).map(async (p) => {
        const [k] = await db().select({ mail: konto.email }).from(konto).where(eq(konto.id, p.id));
        return { ...p, mail: k?.mail ?? "" };
      })
    : [];
  const gespraeche = await gespraecheLesen(z, jetzt);
  return {
    ich: z.konto.id,
    darfSchreiben: darf(z, "postfach", "schreiben"),
    darfVerwalten: verwalten,
    jetzt: jetzt.toISOString(),
    gespraeche,
    eingangAdressen,
    personen: await personenFuerPostfach(jetzt),
    vorlagen,
    adressen: await adressenLesen(z),
    verwaltungPersonen: await Promise.all(verwaltungPersonen),
    protokoll: protokollZeilen.map((p) => ({ id: p.id, zeit: p.zeit.toISOString(), wer: p.wer, was: p.was })),
    system: {
      stalwart: stalwartEingerichtet(),
      stalwartFehlt: stalwartFehlt(),
      brevoApi: brevoApiEingerichtet(),
      brevoSmtp: mailVerbunden(),
      letzteAbholung: letzte?.am ? new Date(letzte.am).toISOString() : null,
    },
    preppedHinweis: "Feedback, „Fehler melden“ und Wünsche aus prepped.at erscheinen hier, sobald Prepped sie über die Schnittstelle liefert (noch offen, siehe docs/PLAN.md).",
  };
}

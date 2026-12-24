import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { konto, postfachAdresse, postfachEinrichtung, postfachSignatur, postfachZugriff, zugang } from "@/lib/db/schema";
import { absenderAnlegen, brevoApiEingerichtet, BrevoFehler } from "@/lib/integrationen/brevo";
import { aliasEntfernen, aliasHinzufuegen, passwortSetzen, postfachLoeschen, postfachAnlegen, stalwartEingerichtet, StalwartFehler, stalwartFehlt } from "@/lib/integrationen/stalwart";
import { mailSenden } from "@/lib/mail";
import { benachrichtige } from "@/lib/benachrichtigungen";
import { protokolliere, SYSTEM } from "@/lib/protokoll";
import { einrichtungsMailHtml, einrichtungsMailText, mobileconfig, sparkAnleitung } from "@/lib/postfach-profil";
import { adresseSichtbar, ALEX_ADRESSE, lokalTeilFehler, vollAdresse, zugriffMoeglich, ADRESS_ART_NAME, type AdressArt } from "@/lib/postfach-regeln";
import { signaturErzeugen, type SignaturDaten } from "@/lib/postfach-signatur";
import { neuerToken, tokenHash } from "@/lib/token";
import { MIN_PASSWORT, MAX_PASSWORT } from "@/lib/team-schemas";
import { pruefe, zugriffFuerKonto, type Zugriff } from "@/lib/rechte";
import { Eingabefehler } from "@/lib/team/fehler";
import { personenFuerPostfach, verwaltenPruefen } from "./zugriff";

/**
 * Adressen & Signaturen: Assistent „Neue Adresse“ (docs/MAIL.md). Ein Klick am Ende legt an: Postfach oder Alias in Stalwart,
 * Absender bei Brevo, Signatur, Zugriff, Eintrag in Team & Zugänge, Einrichtungs-Mail (mit Einmal-Link, ohne Passwort) und
 * Protokoll. Schlägt Stalwart fehl, wird nichts angelegt. Brevo ist nicht zwingend: ohne Brevo-Schlüssel steht ein Hinweis da.
 */

export const EINRICHTUNG_TAGE = 7;

export type NeueAdresse = {
  lokal: string;
  art: AdressArt;
  /** persönlich: genau eine Person; Team-Postfach: alle mit Zugriff (die erste setzt das Passwort); Alias: leer */
  personIds: string[];
  /** nur Alias: Ziel (lokaler Teil, z. B. „alex“) */
  ziel?: string;
  signatur?: { name: string; rolle: string; telefon: string };
};

export type AnlegenErgebnis = { id: string; adresse: string; hinweise: string[]; einrichtungsLink: string | null; mailGesendet: boolean };

function hqUrl(): string {
  return (process.env.HQ_URL ?? "http://localhost:3040").replace(/\/$/, "");
}

export async function einrichtungsLinkErzeugen(adresseId: string, ab: Date = new Date()): Promise<string> {
  const { token, hash } = neuerToken();
  await db().insert(postfachEinrichtung).values({ adresseId, tokenHash: hash, bis: new Date(ab.getTime() + EINRICHTUNG_TAGE * 86_400_000) });
  return `${hqUrl()}/mail-einrichten/${token}`;
}

async function personenPruefen(ids: string[], adresse: string): Promise<{ id: string; name: string; mail: string }[]> {
  const erlaubt = await personenFuerPostfach();
  const ergebnis: { id: string; name: string; mail: string }[] = [];
  for (const id of new Set(ids)) {
    const p = erlaubt.find((x) => x.id === id);
    if (!p) throw new Eingabefehler("Eine ausgewählte Person gibt es nicht oder sie hat keinen Zugang zum Postfach.");
    const zg = await zugriffFuerKonto(id);
    if (!zg || !zugriffMoeglich(adresse, zg.istOwner)) throw new Eingabefehler("Das Postfach alex@ ist nur für Alex.");
    ergebnis.push({ id, name: p.name, mail: zg.konto.email });
  }
  return ergebnis;
}

export async function adresseAnlegen(z: Zugriff, e: NeueAdresse): Promise<AnlegenErgebnis> {
  verwaltenPruefen(z);
  const fehler = lokalTeilFehler(e.lokal);
  if (fehler) throw new Eingabefehler(fehler);
  const adresse = vollAdresse(e.lokal);
  const [da] = await db().select({ id: postfachAdresse.id }).from(postfachAdresse).where(eq(postfachAdresse.adresse, adresse));
  if (da) throw new Eingabefehler(`${adresse} gibt es schon.`);
  if (!stalwartEingerichtet()) throw new Eingabefehler(`Der Mail-Server ist noch nicht verbunden: ${stalwartFehlt()} Es wurde nichts angelegt.`);
  const hinweise: string[] = [];

  // ----- Alias / Weiterleitung -----
  if (e.art === "alias") {
    const zielAdresse = vollAdresse(e.ziel ?? "");
    const [ziel] = await db().select().from(postfachAdresse).where(eq(postfachAdresse.adresse, zielAdresse));
    if (!ziel || ziel.art === "alias" || !ziel.stalwartId) throw new Eingabefehler("Das Ziel der Weiterleitung muss eine bestehende Adresse mit eigenem Postfach sein.");
    try {
      await aliasHinzufuegen(ziel.stalwartId, e.lokal.trim().toLowerCase());
    } catch (f) {
      if (f instanceof StalwartFehler) throw new Eingabefehler(`Stalwart: ${f.message} Es wurde nichts angelegt.`);
      throw f;
    }
    const [neu] = await db().insert(postfachAdresse).values({ adresse, art: "alias", weiterleitung: zielAdresse, status: "aktiv" }).returning({ id: postfachAdresse.id });
    await protokolliere(z.akteur, `Weiterleitung ${adresse} an ${zielAdresse} angelegt`, adresse, "postfach");
    return { id: neu!.id, adresse, hinweise: ["Eine Weiterleitung hat keine eigene Signatur: Antworten gehen vom Ziel mit dessen Signatur raus."], einrichtungsLink: null, mailGesendet: false };
  }

  // ----- Postfach (persönlich oder Team) -----
  const personen = await personenPruefen(e.personIds, adresse);
  if (personen.length === 0) throw new Eingabefehler("Bitte mindestens eine Person auswählen.");
  if (e.art === "persoenlich" && personen.length !== 1) throw new Eingabefehler("Ein persönliches Postfach gehört genau einer Person.");
  const sig = e.signatur ?? { name: e.art === "team" ? "Prepped-Team" : (personen[0]?.name ?? ""), rolle: "", telefon: "" };
  if (!sig.name.trim()) throw new Eingabefehler("Bitte einen Namen für die Signatur angeben.");

  let stalwartId: string;
  try {
    stalwartId = await postfachAnlegen({ lokal: e.lokal.trim().toLowerCase(), anzeigename: sig.name.trim() });
  } catch (f) {
    if (f instanceof StalwartFehler) throw new Eingabefehler(`Stalwart: ${f.message} Es wurde nichts angelegt.`);
    throw f;
  }

  let brevoId: string | null = null;
  if (brevoApiEingerichtet()) {
    try {
      brevoId = (await absenderAnlegen({ name: sig.name.trim(), email: adresse })).id;
    } catch (f) {
      hinweise.push(f instanceof BrevoFehler ? `Brevo-Absender nicht angelegt (${f.message}). Bitte in Brevo unter Absender von Hand anlegen.` : "Brevo-Absender nicht angelegt.");
    }
  } else {
    hinweise.push("Brevo ist nicht verbunden (BREVO_API_KEY fehlt): Absender bitte in Brevo von Hand anlegen.");
  }

  const daten: SignaturDaten = { vorlage: e.art === "team" ? "team" : "persoenlich", name: sig.name.trim(), rolle: sig.rolle.trim(), telefon: sig.telefon.trim(), mail: adresse };
  const s = signaturErzeugen(daten);
  const [neu] = await db().insert(postfachAdresse).values({ adresse, art: e.art, stalwartId, brevoAbsender: brevoId, status: "einladung" }).returning({ id: postfachAdresse.id });
  const id = neu!.id;
  await db().insert(postfachSignatur).values({ adresseId: id, vorlage: daten.vorlage, name: daten.name, rolle: daten.rolle, telefon: daten.telefon, grossHtml: s.gross, kompaktHtml: s.kompakt });
  await db().insert(postfachZugriff).values(personen.map((p) => ({ adresseId: id, kontoId: p.id })));
  // Team & Zugänge: nur die Liste (wer hat Zugang), nie ein Passwort
  await db().insert(zugang).values(personen.map((p) => ({ dienst: `Mail ${adresse}`, beschreibung: `${ADRESS_ART_NAME[e.art]} auf mx.prepped.at`, kontoId: p.id, besitzerId: z.konto.id, rolleDort: e.art === "team" ? "Bearbeiten" : "Admin", verwaltetIn: "HQ › Postfach › Adressen & Signaturen", geprueftAm: new Date() })));

  // Einrichtungs-Mail an die erste Person (bei Team-Postfach setzt sie das gemeinsame Passwort)
  const erste = personen[0]!;
  const link = await einrichtungsLinkErzeugen(id);
  const mail = await mailSenden(erste.mail, `Dein Postfach ${adresse}`, einrichtungsMailText({ name: erste.name, adresse, link, gueltigTage: EINRICHTUNG_TAGE }), einrichtungsMailHtml({ name: erste.name, adresse, link, gueltigTage: EINRICHTUNG_TAGE }));
  if (!mail.gesendet) hinweise.push("Die Einrichtungs-Mail konnte nicht verschickt werden (Brevo-SMTP nicht verbunden oder Fehler). Gib der Person den Link unten selbst weiter.");
  for (const p of personen) if (p.id !== z.konto.id) await benachrichtige(p.id, { art: "postfach", text: `Du hast Zugriff auf das Postfach ${adresse}.`, link: "/postfach" });
  await protokolliere(z.akteur, `Adresse ${adresse} angelegt (${ADRESS_ART_NAME[e.art]}), Zugriff: ${personen.map((p) => p.name).join(", ")}`, adresse, "postfach");
  return { id, adresse, hinweise, einrichtungsLink: mail.gesendet ? null : link, mailGesendet: mail.gesendet };
}

/**
 * Adresse löschen: Postfach (samt allen Mails) oder Weiterleitung in Stalwart, Zugriff, Signatur und der Eintrag in der Zugänge-Liste.
 * Unwiderruflich. Die Gespräche im HQ bleiben (ohne Adresse). Der Absender bei Brevo muss von Hand entfernt werden (die API dafür ist nicht angebunden).
 */
export async function adresseLoeschen(z: Zugriff, adresseId: string): Promise<{ adresse: string; hinweise: string[] }> {
  verwaltenPruefen(z);
  const [a] = await db().select().from(postfachAdresse).where(eq(postfachAdresse.id, adresseId));
  if (!a) throw new Eingabefehler("Diese Adresse gibt es nicht mehr.");
  if (a.adresse === ALEX_ADRESSE && !z.istOwner) throw new Eingabefehler("Das Postfach alex@ ist nur für Alex.");
  const hinweise: string[] = [];
  if (a.art === "alias") {
    if (a.weiterleitung && stalwartEingerichtet()) {
      const [ziel] = await db().select({ stalwartId: postfachAdresse.stalwartId }).from(postfachAdresse).where(eq(postfachAdresse.adresse, a.weiterleitung));
      if (ziel?.stalwartId) {
        try {
          await aliasEntfernen(ziel.stalwartId, a.adresse.split("@")[0]!);
        } catch (f) {
          if (f instanceof StalwartFehler) throw new Eingabefehler(`Stalwart: ${f.message} Es wurde nichts gelöscht.`);
          throw f;
        }
      }
    }
  } else if (a.stalwartId) {
    if (!stalwartEingerichtet()) throw new Eingabefehler(`Der Mail-Server ist nicht verbunden: ${stalwartFehlt()} Es wurde nichts gelöscht.`);
    try {
      await postfachLoeschen(a.stalwartId);
    } catch (f) {
      if (f instanceof StalwartFehler) throw new Eingabefehler(`Stalwart: ${f.message} Es wurde nichts gelöscht.`);
      throw f;
    }
    if (a.brevoAbsender) hinweise.push("Der Absender bei Brevo besteht noch. Entferne ihn dort unter Absender von Hand.");
  }
  // Weiterleitungen, die auf diese Adresse zeigen, würden ins Leere laufen
  const darauf = await db().select({ id: postfachAdresse.id }).from(postfachAdresse).where(eq(postfachAdresse.weiterleitung, a.adresse));
  if (darauf.length) hinweise.push(`${darauf.length} Weiterleitung(en) zeigten auf diese Adresse. Lösche sie ebenfalls.`);
  await db().delete(zugang).where(eq(zugang.dienst, `Mail ${a.adresse}`));
  await db().delete(postfachAdresse).where(eq(postfachAdresse.id, a.id)); // Zugriff, Signatur und Einrichtungs-Links gehen mit
  await protokolliere(z.akteur, `Adresse ${a.adresse} gelöscht (${ADRESS_ART_NAME[a.art as AdressArt] ?? a.art})`, a.adresse, "postfach");
  return { adresse: a.adresse, hinweise };
}

/** Signatur neu erzeugen (z. B. nach geänderter Rolle oder Nummer) */
export async function signaturNeu(z: Zugriff, adresseId: string, eingabe: { name: string; rolle: string; telefon: string }): Promise<void> {
  verwaltenPruefen(z);
  const [a] = await db().select().from(postfachAdresse).where(eq(postfachAdresse.id, adresseId));
  if (!a || a.art === "alias") throw new Eingabefehler("Für diese Adresse gibt es keine Signatur.");
  if (!eingabe.name.trim()) throw new Eingabefehler("Bitte einen Namen für die Signatur angeben.");
  const daten: SignaturDaten = { vorlage: a.art === "team" ? "team" : "persoenlich", name: eingabe.name.trim(), rolle: eingabe.rolle.trim(), telefon: eingabe.telefon.trim(), mail: a.adresse };
  const s = signaturErzeugen(daten);
  await db().insert(postfachSignatur).values({ adresseId, vorlage: daten.vorlage, name: daten.name, rolle: daten.rolle, telefon: daten.telefon, grossHtml: s.gross, kompaktHtml: s.kompakt })
    .onConflictDoUpdate({ target: postfachSignatur.adresseId, set: { name: daten.name, rolle: daten.rolle, telefon: daten.telefon, grossHtml: s.gross, kompaktHtml: s.kompakt, geaendertAm: new Date() } });
  await protokolliere(z.akteur, `Signatur ${s.codeGross} + ${s.codeKompakt} neu erzeugt`, a.adresse, "postfach");
}

export type MeineSignatur = { adresseId: string; adresse: string; name: string; rolle: string; telefon: string; gross: string };

/** Persönliche Adressen, auf die die Person Zugriff hat, samt Signatur (für „Meine Signatur“ unter Mein Konto) */
export async function meineSignaturen(z: Zugriff): Promise<MeineSignatur[]> {
  pruefe(z, "postfach", "lesen");
  const zeilen = await db()
    .select({ id: postfachAdresse.id, adresse: postfachAdresse.adresse, s: postfachSignatur })
    .from(postfachZugriff)
    .innerJoin(postfachAdresse, eq(postfachAdresse.id, postfachZugriff.adresseId))
    .innerJoin(postfachSignatur, eq(postfachSignatur.adresseId, postfachAdresse.id))
    .where(and(eq(postfachZugriff.kontoId, z.konto.id), eq(postfachAdresse.art, "persoenlich")));
  return zeilen
    .filter((r) => adresseSichtbar(r.adresse, true, z.istOwner))
    .map((r) => ({ adresseId: r.id, adresse: r.adresse, name: r.s.name, rolle: r.s.rolle, telefon: r.s.telefon, gross: r.s.grossHtml }))
    .sort((a, b) => a.adresse.localeCompare(b.adresse));
}

/** Eigene Signatur ändern (Name, Titel, Telefon): nur für persönliche Adressen, auf die die Person selbst Zugriff hat */
export async function eigeneSignaturAendern(z: Zugriff, adresseId: string, eingabe: { name: string; rolle: string; telefon: string }): Promise<void> {
  const eigene = await meineSignaturen(z);
  const a = eigene.find((e) => e.adresseId === adresseId);
  if (!a) throw new Eingabefehler("Diese Signatur gibt es nicht, oder sie gehört dir nicht.");
  const name = eingabe.name.trim();
  if (!name) throw new Eingabefehler("Bitte einen Namen für die Signatur angeben.");
  const daten: SignaturDaten = { vorlage: "persoenlich", name, rolle: eingabe.rolle.trim(), telefon: eingabe.telefon.trim(), mail: a.adresse };
  const s = signaturErzeugen(daten);
  await db().update(postfachSignatur).set({ name: daten.name, rolle: daten.rolle, telefon: daten.telefon, grossHtml: s.gross, kompaktHtml: s.kompakt, geaendertAm: new Date() }).where(eq(postfachSignatur.adresseId, adresseId));
  await protokolliere(z.akteur, `Eigene Signatur ${s.codeGross} + ${s.codeKompakt} geändert`, a.adresse, "postfach");
}

/** Wer darf die Adresse sehen: Zugriff ändern (Liste ersetzen) */
export async function zugriffSetzen(z: Zugriff, adresseId: string, personIds: string[]): Promise<void> {
  verwaltenPruefen(z);
  const [a] = await db().select().from(postfachAdresse).where(eq(postfachAdresse.id, adresseId));
  if (!a || a.art === "alias") throw new Eingabefehler("Diese Adresse gibt es nicht oder sie hat kein eigenes Postfach.");
  const personen = await personenPruefen(personIds, a.adresse);
  await db().delete(postfachZugriff).where(eq(postfachZugriff.adresseId, adresseId));
  if (personen.length) await db().insert(postfachZugriff).values(personen.map((p) => ({ adresseId, kontoId: p.id })));
  await protokolliere(z.akteur, `Zugriff geändert: ${personen.map((p) => p.name).join(", ") || "niemand"}`, a.adresse, "postfach");
}

/** Einrichtungs-Mail erneut senden (neuer Link, alte Links bleiben bis zum Ablauf gültig, aber nur einmal nutzbar) */
export async function einrichtungErneut(z: Zugriff, adresseId: string): Promise<{ einrichtungsLink: string | null; mailGesendet: boolean }> {
  verwaltenPruefen(z);
  const [a] = await db().select().from(postfachAdresse).where(eq(postfachAdresse.id, adresseId));
  if (!a || a.art === "alias") throw new Eingabefehler("Für diese Adresse gibt es keine Einrichtung.");
  const [erste] = await db().select({ name: konto.name, mail: konto.email }).from(postfachZugriff).innerJoin(konto, eq(konto.id, postfachZugriff.kontoId)).where(eq(postfachZugriff.adresseId, adresseId)).limit(1);
  if (!erste) throw new Eingabefehler("Zuerst eine Person mit Zugriff eintragen.");
  const link = await einrichtungsLinkErzeugen(adresseId);
  const mail = await mailSenden(erste.mail, `Dein Postfach ${a.adresse}`, einrichtungsMailText({ name: erste.name, adresse: a.adresse, link, gueltigTage: EINRICHTUNG_TAGE }), einrichtungsMailHtml({ name: erste.name, adresse: a.adresse, link, gueltigTage: EINRICHTUNG_TAGE }));
  await protokolliere(z.akteur, `Einrichtungs-Mail erneut gesendet an ${erste.name}`, a.adresse, "postfach");
  return { einrichtungsLink: mail.gesendet ? null : link, mailGesendet: mail.gesendet };
}

/** Darf die Person die Signatur/das Profil dieser Adresse holen? Verwalter:innen oder wer Zugriff auf die Adresse hat */
async function adresseFuerGeraet(z: Zugriff, adresseId: string) {
  pruefe(z, "postfach", "lesen");
  const [a] = await db().select().from(postfachAdresse).where(eq(postfachAdresse.id, adresseId));
  if (!a || a.art === "alias") throw new Eingabefehler("Diese Adresse gibt es nicht.");
  const [eintrag] = await db().select({ id: postfachZugriff.id }).from(postfachZugriff).where(and(eq(postfachZugriff.adresseId, adresseId), eq(postfachZugriff.kontoId, z.konto.id)));
  const verwalter = z.konto.rolleSchluessel === "owner" || z.konto.rolleSchluessel === "admin";
  // alex@ gibt es nur für Alex, auch für Admins nicht
  if (!adresseSichtbar(a.adresse, Boolean(eintrag), z.istOwner) && !(verwalter && a.adresse !== ALEX_ADRESSE)) throw new Eingabefehler("Diese Adresse gibt es nicht, oder du hast keinen Zugriff darauf.");
  return a;
}

export async function signaturHolen(z: Zugriff, adresseId: string, variante: "gross" | "kompakt"): Promise<{ html: string; code: string }> {
  const a = await adresseFuerGeraet(z, adresseId);
  const [s] = await db().select().from(postfachSignatur).where(eq(postfachSignatur.adresseId, a.id));
  if (!s) throw new Eingabefehler("Für diese Adresse gibt es keine Signatur.");
  const team = s.vorlage === "team";
  return variante === "gross" ? { html: s.grossHtml, code: team ? "H1" : "A1" } : { html: s.kompaktHtml, code: team ? "H2" : "C2" };
}

export async function geraeteHilfe(z: Zugriff, adresseId: string): Promise<{ profil: string; dateiname: string; spark: string }> {
  const a = await adresseFuerGeraet(z, adresseId);
  const [s] = await db().select({ name: postfachSignatur.name }).from(postfachSignatur).where(eq(postfachSignatur.adresseId, a.id));
  return { profil: mobileconfig(a.adresse, s?.name ?? a.adresse), dateiname: `prepped-mail-${a.adresse.split("@")[0]}.mobileconfig`, spark: sparkAnleitung(a.adresse) };
}

// ---------- Einrichtungs-Link (öffentliche Seite, ohne Anmeldung) ----------

export type EinrichtungInfo = { adresse: string } | null;

async function einrichtungZeile(token: string, jetzt: Date) {
  const [e] = await db()
    .select({ id: postfachEinrichtung.id, bis: postfachEinrichtung.bis, benutzt: postfachEinrichtung.benutztAm, adresseId: postfachAdresse.id, adresse: postfachAdresse.adresse, stalwartId: postfachAdresse.stalwartId })
    .from(postfachEinrichtung)
    .innerJoin(postfachAdresse, eq(postfachAdresse.id, postfachEinrichtung.adresseId))
    .where(eq(postfachEinrichtung.tokenHash, tokenHash(token)));
  if (!e || e.benutzt || e.bis.getTime() < jetzt.getTime() || !e.stalwartId) return null;
  return { ...e, stalwartId: e.stalwartId };
}

export async function einrichtungPruefen(token: string, jetzt: Date = new Date()): Promise<EinrichtungInfo> {
  const e = await einrichtungZeile(token, jetzt);
  return e ? { adresse: e.adresse } : null;
}

/**
 * Die Person setzt ihr Mail-Passwort selbst. Das Passwort geht nur an Stalwart: nicht in die Datenbank, nicht ins Protokoll.
 * Der Link gilt einmal und 7 Tage.
 */
export async function passwortMitLinkSetzen(token: string, passwort: string, jetzt: Date = new Date()): Promise<{ adresse: string }> {
  if (passwort.length < MIN_PASSWORT) throw new Eingabefehler(`Das Passwort braucht mindestens ${MIN_PASSWORT} Zeichen.`);
  if (passwort.length > MAX_PASSWORT) throw new Eingabefehler(`Höchstens ${MAX_PASSWORT} Zeichen.`);
  const e = await einrichtungZeile(token, jetzt);
  if (!e) throw new Eingabefehler("Dieser Link ist abgelaufen oder wurde schon benutzt. Bitte lass dir einen neuen schicken.");
  if (!stalwartEingerichtet()) throw new Eingabefehler("Der Mail-Server ist gerade nicht verbunden. Bitte versuche es später noch einmal.");
  try {
    await passwortSetzen(e.stalwartId, passwort);
  } catch (f) {
    if (f instanceof StalwartFehler) console.error("Mail-Passwort setzen fehlgeschlagen:", f.message);
    if (f instanceof StalwartFehler) throw new Eingabefehler("Das Passwort konnte nicht gesetzt werden. Bitte versuche es später noch einmal.");
    throw f;
  }
  // einmalig: erst nach Erfolg als benutzt markieren
  await db().update(postfachEinrichtung).set({ benutztAm: jetzt }).where(eq(postfachEinrichtung.id, e.id));
  await db().update(postfachAdresse).set({ status: "aktiv", geaendertAm: jetzt }).where(and(eq(postfachAdresse.id, e.adresseId), inArray(postfachAdresse.status, ["einladung"])));
  await protokolliere(SYSTEM, "Mail-Passwort über den Einrichtungs-Link gesetzt", e.adresse, "postfach");
  return { adresse: e.adresse };
}

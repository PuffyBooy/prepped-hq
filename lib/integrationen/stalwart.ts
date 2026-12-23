import { randomUUID } from "node:crypto";
import { DOMAIN, messageIdListe, messageIdNormal } from "@/lib/postfach-regeln";

/**
 * Stalwart (docs/MAIL.md): Postfächer, Adressen, Aliase, Passwörter, Relay (Verwaltung) und Mails lesen/senden (JMAP).
 * Diese Datei kennt NUR Stalwart (HTTP, Formate). Wer wann was tut, regeln lib/postfach/* und der Worker. Das HTTP steckt in
 * EINER austauschbaren Funktion (`stalwartHttpSetzen`), damit Tests nie einen echten Server ansprechen.
 *
 * STAND: gegen einen echten Stalwart NICHT geprüft (es gab keinen Zugang). Quellen und Annahmen: docs/MAIL.md, Abschnitt
 * „Schnittstellen zu Stalwart (Quellen und Annahmen)“. Kurz: Verwaltung per JMAP (`/jmap/`, Methoden `x:Account/set`,
 * `x:Domain/set`, `x:MtaRoute/set`, Capability `urn:stalwart:jmap`, Bearer-Schlüssel) laut stalw.art/docs/ref/; Mails per
 * Standard-JMAP (RFC 8620/8621). Annahme: der Admin-Schlüssel darf die Postfächer anderer Konten per `accountId` lesen.
 */

export type StalwartHttp = (url: string, init?: RequestInit) => Promise<Response>;
const echtesHttp: StalwartHttp = (url, init) => fetch(url, init);
let http: StalwartHttp = echtesHttp;

/** Nur für Tests: eigene Funktion statt echtem `fetch` (ohne Argument wieder das echte) */
export function stalwartHttpSetzen(f?: StalwartHttp): void {
  http = f ?? echtesHttp;
}

export const stalwartEingerichtet = (env: NodeJS.ProcessEnv = process.env): boolean => Boolean(env.STALWART_URL && env.STALWART_ADMIN_TOKEN);
export function stalwartFehlt(env: NodeJS.ProcessEnv = process.env): string | null {
  if (!env.STALWART_URL) return "STALWART_URL fehlt in der .env am Server.";
  if (!env.STALWART_ADMIN_TOKEN) return "STALWART_ADMIN_TOKEN fehlt in der .env am Server.";
  return null;
}

export class StalwartFehler extends Error {
  constructor(message: string, readonly status = 0) {
    super(message);
    this.name = "StalwartFehler";
  }
}

const CORE = "urn:ietf:params:jmap:core";
const MAIL = "urn:ietf:params:jmap:mail";
const SUBMISSION = "urn:ietf:params:jmap:submission";
const STALWART = "urn:stalwart:jmap";

type Konfig = { url: string; token: string };
function konfig(env: NodeJS.ProcessEnv = process.env): Konfig {
  const fehlt = stalwartFehlt(env);
  if (fehlt) throw new StalwartFehler(fehlt);
  return { url: (env.STALWART_URL ?? "").replace(/\/$/, ""), token: env.STALWART_ADMIN_TOKEN ?? "" };
}

type Aufruf = [string, Record<string, unknown>, string];
type Antwort = [string, Record<string, unknown>, string];

/** Ein JMAP-Aufruf mit mehreren Methoden; Fehlerantworten („error“) werden zu `StalwartFehler` (ohne Zugangsdaten im Text) */
export async function jmap(aufrufe: Aufruf[], using: string[], env: NodeJS.ProcessEnv = process.env): Promise<Antwort[]> {
  const k = konfig(env);
  let antwort: Response;
  try {
    antwort = await http(`${k.url}/jmap/`, {
      method: "POST",
      headers: { authorization: `Bearer ${k.token}`, "content-type": "application/json" },
      body: JSON.stringify({ using, methodCalls: aufrufe }),
    });
  } catch {
    throw new StalwartFehler("Stalwart ist nicht erreichbar.");
  }
  if (antwort.status === 401 || antwort.status === 403) throw new StalwartFehler("Stalwart lehnt den Admin-Schlüssel ab.", antwort.status);
  if (!antwort.ok) throw new StalwartFehler(`Stalwart antwortet mit ${antwort.status}.`, antwort.status);
  const json = (await antwort.json().catch(() => null)) as { methodResponses?: Antwort[] } | null;
  const antworten = json?.methodResponses;
  if (!antworten) throw new StalwartFehler("Stalwart hat keine gültige JMAP-Antwort geschickt.");
  for (const a of antworten) {
    if (a[0] === "error") {
      const art = String(a[1].type ?? "unbekannt"), text = String(a[1].description ?? "");
      throw new StalwartFehler(`Stalwart meldet einen Fehler (${art})${text ? `: ${text}` : ""}`);
    }
  }
  return antworten;
}

/** Ergebnis von `.../set` auf einen Eintrag prüfen: Stalwart meldet Fehler je Eintrag in `notCreated`/`notUpdated` */
function setPruefen(antwort: Record<string, unknown>, schluessel: string): Record<string, unknown> {
  for (const feld of ["notCreated", "notUpdated"] as const) {
    const f = (antwort[feld] as Record<string, { type?: string; description?: string; properties?: string[] }> | null | undefined)?.[schluessel];
    if (f) throw new StalwartFehler(`Stalwart hat die Änderung abgelehnt (${f.type ?? "Fehler"}${f.description ? `: ${f.description}` : ""}${f.properties?.length ? ` [${f.properties.join(", ")}]` : ""}).`);
  }
  return antwort;
}

// ---------- Verwaltung ----------

/** Id der Domain (z. B. prepped.at) oder `null`. Annahme: `x:Domain/get` ohne `ids` liefert alle Domains. */
export async function domainIdFinden(domain = DOMAIN, env?: NodeJS.ProcessEnv): Promise<string | null> {
  const [a] = await jmap([["x:Domain/get", { ids: null }, "d"]], [CORE, STALWART], env);
  const liste = (a?.[1].list as { id: string; name: string }[] | undefined) ?? [];
  return liste.find((d) => d.name.toLowerCase() === domain.toLowerCase())?.id ?? null;
}

/** Legt die Domain an, falls sie fehlt (Zertifikate und DNS verwaltet Alex selbst: `Manual`, siehe docs/MAIL.md) */
export async function domainSicherstellen(domain = DOMAIN, env?: NodeJS.ProcessEnv): Promise<string> {
  const da = await domainIdFinden(domain, env);
  if (da) return da;
  const [a] = await jmap([["x:Domain/set", { create: { neu: { name: domain, certificateManagement: { "@type": "Manual" }, dnsManagement: { "@type": "Manual" } } } }, "c"]], [CORE, STALWART], env);
  setPruefen(a![1], "neu");
  const id = (a![1].created as Record<string, { id: string }> | undefined)?.neu?.id;
  if (!id) throw new StalwartFehler("Stalwart hat die Domain nicht angelegt.");
  return id;
}

/** DNS-Zonendaten der Domain (SPF, DKIM, MX …) zum Anzeigen für Alex, aus dem Feld `dnsZoneFile` */
export async function dnsZoneLesen(domainId: string, env?: NodeJS.ProcessEnv): Promise<string> {
  const [a] = await jmap([["x:Domain/get", { ids: [domainId], properties: ["name", "dnsZoneFile"] }, "z"]], [CORE, STALWART], env);
  const d = (a?.[1].list as { dnsZoneFile?: string }[] | undefined)?.[0];
  return d?.dnsZoneFile ?? "";
}

/** Legt ein Postfach (Konto vom Typ User) ohne Passwort an. Das Passwort setzt die Person selbst (`passwortSetzen`). */
export async function postfachAnlegen(p: { lokal: string; anzeigename: string }, env?: NodeJS.ProcessEnv): Promise<string> {
  const domainId = await domainSicherstellen(DOMAIN, env);
  const [a] = await jmap(
    [["x:Account/set", { create: { neu: { "@type": "User", name: p.lokal, domainId, description: p.anzeigename, credentials: {}, aliases: {}, memberGroupIds: {}, quotas: {}, roles: { "@type": "User" }, permissions: { "@type": "Inherit" } } } }, "c"]],
    [CORE, STALWART],
    env,
  );
  setPruefen(a![1], "neu");
  const id = (a![1].created as Record<string, { id: string }> | undefined)?.neu?.id;
  if (!id) throw new StalwartFehler("Stalwart hat das Postfach nicht angelegt.");
  return id;
}

type AliasEintrag = { name: string; domainId: string; enable?: boolean };

/**
 * Listen (`List<T>`) kodiert Stalwart als Objekt mit den Positionen als Schlüssel ("0", "1" …), nie als JSON-Array
 * (stalw.art/docs/configuration/object-encoding). Einzelne Einträge ändert man mit Pfaden wie `aliases/1` (JMAP-Patch):
 * `null` entfernt, ein Wert fügt hinzu oder ersetzt. So bleiben andere Einträge (z. B. App-Passwörter) unberührt.
 */
function listeLesen<T>(l: unknown): [string, T][] {
  return l && typeof l === "object" ? (Object.entries(l as Record<string, T>)) : [];
}
function naechsterSchluessel(eintraege: [string, unknown][]): string {
  const zahlen = eintraege.map(([k]) => Number(k)).filter((n) => Number.isInteger(n) && n >= 0);
  return String(zahlen.length ? Math.max(...zahlen) + 1 : 0);
}
async function kontoListe<T>(kontoId: string, feld: string, env?: NodeJS.ProcessEnv): Promise<[string, T][]> {
  const [g] = await jmap([["x:Account/get", { ids: [kontoId], properties: [feld] }, "g"]], [CORE, STALWART], env);
  return listeLesen<T>((g?.[1].list as Record<string, unknown>[] | undefined)?.[0]?.[feld]);
}

/** Fügt einer Adresse (Konto) einen Alias hinzu. Jede Adresse gehört genau einem Konto: Ein Alias ist die zusätzliche Adresse des Ziels. */
export async function aliasHinzufuegen(kontoId: string, lokal: string, env?: NodeJS.ProcessEnv): Promise<void> {
  const domainId = await domainSicherstellen(DOMAIN, env);
  const liste = await kontoListe<AliasEintrag>(kontoId, "aliases", env);
  if (liste.some(([, x]) => x.name === lokal && x.domainId === domainId)) return;
  const [a] = await jmap([["x:Account/set", { update: { [kontoId]: { [`aliases/${naechsterSchluessel(liste)}`]: { name: lokal, domainId, enable: true } } } }, "u"]], [CORE, STALWART], env);
  setPruefen(a![1], kontoId);
}

/** Entfernt eine zusätzliche Adresse (Alias) von einem Konto. Fehlt der Alias schon, passiert nichts. */
export async function aliasEntfernen(kontoId: string, lokal: string, env?: NodeJS.ProcessEnv): Promise<void> {
  const domainId = await domainSicherstellen(DOMAIN, env);
  const liste = await kontoListe<AliasEintrag>(kontoId, "aliases", env);
  const weg = liste.filter(([, x]) => x.name === lokal && x.domainId === domainId);
  if (!weg.length) return;
  const patch = Object.fromEntries(weg.map(([k]) => [`aliases/${k}`, null]));
  const [a] = await jmap([["x:Account/set", { update: { [kontoId]: patch } }, "u"]], [CORE, STALWART], env);
  setPruefen(a![1], kontoId);
}

/** Löscht ein Postfach samt allen Mails in Stalwart (unwiderruflich). Gibt es das Konto dort nicht mehr, ist das in Ordnung. */
export async function postfachLoeschen(kontoId: string, env?: NodeJS.ProcessEnv): Promise<void> {
  const [a] = await jmap([["x:Account/set", { destroy: [kontoId] }, "d"]], [CORE, STALWART], env);
  const fehler = (a![1].notDestroyed as Record<string, { type?: string; description?: string }> | null | undefined)?.[kontoId];
  if (fehler && fehler.type !== "notFound") throw new StalwartFehler(`Stalwart hat das Postfach nicht gelöscht (${fehler.type ?? "Fehler"}${fehler.description ? `: ${fehler.description}` : ""}).`);
}

/**
 * Setzt das Passwort eines Postfachs (nur über den Einrichtungs-Link, den die Person selbst öffnet). Das Passwort wird nur
 * durchgereicht: nicht gespeichert, nicht protokolliert. `credentials` ist eine Liste (Positionen als Schlüssel): Ein vorhandenes
 * Passwort wird an seiner Position ersetzt, sonst kommt eines dazu. App-Passwörter und Schlüssel des Kontos bleiben unberührt.
 * Stalwart hasht das Klartext-Passwort selbst (stalw.art/docs/auth/authentication/password).
 */
export async function passwortSetzen(kontoId: string, passwort: string, env?: NodeJS.ProcessEnv): Promise<void> {
  const liste = await kontoListe<{ "@type"?: string }>(kontoId, "credentials", env);
  const vorhanden = liste.find(([, c]) => c["@type"] === "Password");
  const schluessel = vorhanden ? vorhanden[0] : naechsterSchluessel(liste);
  const [a] = await jmap([["x:Account/set", { update: { [kontoId]: { [`credentials/${schluessel}`]: { "@type": "Password", secret: passwort } } } }, "p"]], [CORE, STALWART], env);
  setPruefen(a![1], kontoId);
}

/** Name der Relay-Route in Stalwart: Routen werden in der Strategie über ihren Namen angesprochen, nicht über die Id */
export const RELAY_NAME = "brevo";

/**
 * Relay für ausgehende Mails (Brevo): Route anlegen und als Weg für fremde Domains eintragen. Läuft einmal beim Einrichten
 * (scripts/mail-einrichten.ts) und darf beliebig oft laufen: Gibt es die Route `brevo` schon (z. B. von Hand angelegt), wird
 * sie nicht noch einmal angelegt, nur die Strategie wird gesetzt. Stalwart verlangt beim Anlegen einen `name` (sonst `validationFailed`).
 */
export async function relayEinrichten(p: { host: string; port: number; benutzer: string; passwort: string }, env?: NodeJS.ProcessEnv): Promise<void> {
  const [liste] = await jmap([["x:MtaRoute/get", { ids: null }, "l"]], [CORE, STALWART], env);
  const vorhanden = ((liste?.[1].list as { name?: string }[] | undefined) ?? []).some((r) => r.name === RELAY_NAME);
  if (!vorhanden) {
    const [r] = await jmap(
      [["x:MtaRoute/set", { create: { neu: { "@type": "Relay", name: RELAY_NAME, host: p.host, port: p.port, protocol: "smtp", implicitTls: false, allowInvalidCerts: false, auth: { "@type": "Basic", username: p.benutzer, secret: { "@type": "Value", secret: p.passwort } } } } }, "r"]],
      [CORE, STALWART],
      env,
    );
    setPruefen(r![1], "neu");
    const routeId = (r![1].created as Record<string, { id: string }> | undefined)?.neu?.id;
    if (!routeId) throw new StalwartFehler("Stalwart hat das Relay nicht angelegt.");
  }
  // Die Route wird in der Strategie über ihren Namen angesprochen (docs „MtaOutboundStrategy“, Feld route)
  const [s] = await jmap(
    [["x:MtaOutboundStrategy/set", { update: { singleton: { route: { match: { "0": { if: "is_local_domain(rcpt_domain)", then: "'local'" } }, else: `'${RELAY_NAME}'` } } } }, "s"]],
    [CORE, STALWART],
    env,
  );
  setPruefen(s![1], "singleton");
}

// ---------- Mails lesen ----------

export type EmpfangeneMail = {
  jmapId: string; messageId: string; inReplyTo: string[]; references: string[]; betreff: string;
  vonName: string; vonAdresse: string; an: string; zeit: Date; text: string; html: string | null;
};

type JmapAdresse = { name?: string | null; email?: string };
type JmapMail = {
  id: string; messageId?: string[] | null; inReplyTo?: string[] | null; references?: string[] | null; subject?: string | null;
  from?: JmapAdresse[] | null; to?: JmapAdresse[] | null; receivedAt?: string; sentAt?: string | null;
  textBody?: { partId?: string }[]; htmlBody?: { partId?: string }[]; bodyValues?: Record<string, { value: string }>;
};

const LESE_FELDER = ["id", "messageId", "inReplyTo", "references", "subject", "from", "to", "receivedAt", "sentAt", "textBody", "htmlBody", "bodyValues"];
const MAX_KOERPER = 200_000;

function mailAus(m: JmapMail): EmpfangeneMail {
  const koerper = (teile?: { partId?: string }[]) => (teile ?? []).map((t) => (t.partId ? m.bodyValues?.[t.partId]?.value ?? "" : "")).join("\n").trim();
  const von = m.from?.[0];
  const html = koerper(m.htmlBody);
  const text = koerper(m.textBody);
  return {
    jmapId: m.id,
    messageId: messageIdNormal(m.messageId?.[0]) || `jmap-${m.id}`,
    inReplyTo: messageIdListe(m.inReplyTo ?? []),
    references: messageIdListe(m.references ?? []),
    betreff: (m.subject ?? "").trim() || "(ohne Betreff)",
    vonName: (von?.name ?? "").trim(),
    vonAdresse: (von?.email ?? "").trim().toLowerCase(),
    an: (m.to ?? []).map((x) => x.email ?? "").filter(Boolean).join(", "),
    zeit: new Date(m.receivedAt ?? m.sentAt ?? Date.now()),
    text: text || (html ? html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : ""),
    html: html || null,
  };
}

/** Die Konten, auf die der Admin-Schlüssel zugreifen darf (aus der JMAP-Sitzung) */
export async function erreichbareKonten(env: NodeJS.ProcessEnv = process.env): Promise<string[]> {
  const k = konfig(env);
  const antwort = await http(`${k.url}/.well-known/jmap`, { headers: { authorization: `Bearer ${k.token}` } });
  if (!antwort.ok) throw new StalwartFehler(`Stalwart-Sitzung nicht lesbar (${antwort.status}).`, antwort.status);
  const s = (await antwort.json()) as { accounts?: Record<string, unknown> };
  return Object.keys(s.accounts ?? {});
}

async function ordnerIds(kontoId: string, env?: NodeJS.ProcessEnv): Promise<Record<string, string>> {
  const [a] = await jmap([["Mailbox/get", { accountId: kontoId, properties: ["id", "role"] }, "m"]], [CORE, MAIL], env);
  const ids: Record<string, string> = {};
  for (const m of (a?.[1].list as { id: string; role?: string | null }[] | undefined) ?? []) if (m.role) ids[m.role] = m.id;
  return ids;
}

/**
 * Neue Mails im Eingang eines Postfachs. Mit `stand` (Email-Zustand vom letzten Mal) nur die Änderungen seit dann
 * (`Email/changes`); ohne Stand (oder wenn Stalwart den Stand nicht mehr kennt) die letzten `anzahl` Mails.
 * Rückgabe: die Mails und der neue Stand, den der Worker für das nächste Mal speichert.
 */
export async function neueMailsHolen(kontoId: string, stand: string | null, anzahl = 50, env?: NodeJS.ProcessEnv): Promise<{ mails: EmpfangeneMail[]; stand: string | null }> {
  const ordner = await ordnerIds(kontoId, env);
  const eingang = ordner.inbox;
  if (!eingang) throw new StalwartFehler("Das Postfach hat keinen Eingang-Ordner.");
  const lese = { accountId: kontoId, properties: LESE_FELDER, fetchTextBodyValues: true, fetchHTMLBodyValues: true, maxBodyValueBytes: MAX_KOERPER };
  let ids: string[] | null = null;
  if (stand) {
    try {
      const [c] = await jmap([["Email/changes", { accountId: kontoId, sinceState: stand, maxChanges: 200 }, "c"]], [CORE, MAIL], env);
      ids = (c?.[1].created as string[] | undefined) ?? [];
    } catch (fehler) {
      if (!(fehler instanceof StalwartFehler) || !/cannotCalculateChanges/.test(fehler.message)) throw fehler;
    }
  }
  if (ids === null) {
    const [q] = await jmap([["Email/query", { accountId: kontoId, filter: { inMailbox: eingang }, sort: [{ property: "receivedAt", isAscending: false }], limit: anzahl }, "q"]], [CORE, MAIL], env);
    ids = (q?.[1].ids as string[] | undefined) ?? [];
  }
  const [g] = await jmap([["Email/get", { ...lese, ids, properties: [...LESE_FELDER, "mailboxIds"] }, "g"]], [CORE, MAIL], env);
  const roh = ((g?.[1].list as (JmapMail & { mailboxIds?: Record<string, boolean> })[] | undefined) ?? []).filter((m) => m.mailboxIds?.[eingang]);
  const mails = roh.map(mailAus).sort((x, y) => x.zeit.getTime() - y.zeit.getTime());
  return { mails, stand: (g?.[1].state as string | undefined) ?? stand };
}

/** Löscht Mails in einem Postfach (JMAP `Email/set` mit `destroy`). Eine Mail, die es dort nicht mehr gibt, ist kein Fehler. */
export async function mailsLoeschen(kontoId: string, jmapIds: string[], env?: NodeJS.ProcessEnv): Promise<void> {
  if (jmapIds.length === 0) return;
  const [a] = await jmap([["Email/set", { accountId: kontoId, destroy: jmapIds }, "d"]], [CORE, MAIL], env);
  const nicht = (a?.[1].notDestroyed as Record<string, { type?: string; description?: string }> | null | undefined) ?? {};
  const echt = Object.values(nicht).find((f) => f.type !== "notFound");
  if (echt) throw new StalwartFehler(`Stalwart hat eine Mail nicht gelöscht (${echt.type ?? "Fehler"}${echt.description ? `: ${echt.description}` : ""}).`);
}

// ---------- Mails senden ----------

export type AusgehendeMail = {
  vonAdresse: string; vonName: string; an: string; betreff: string; text: string; html: string | null;
  inReplyTo: string | null; references: string[];
};

/**
 * Sendet über Stalwart (JMAP-Submission); Stalwart reicht an das Relay (Brevo) weiter. Die Mail landet auch im IMAP-Ordner
 * „Gesendet“. Die Message-ID setzt das HQ selbst, damit Antworten auf diese Mail dem Gespräch zugeordnet werden können.
 */
export async function mailUeberStalwartSenden(kontoId: string, m: AusgehendeMail, env?: NodeJS.ProcessEnv): Promise<{ jmapId: string; messageId: string }> {
  const ordner = await ordnerIds(kontoId, env);
  const entwurf = ordner.drafts, gesendet = ordner.sent;
  if (!entwurf) throw new StalwartFehler("Das Postfach hat keinen Entwurfs-Ordner.");
  // Identität (Absender) holen, sonst anlegen
  const [i] = await jmap([["Identity/get", { accountId: kontoId }, "i"]], [CORE, SUBMISSION], env);
  let identitaet = ((i?.[1].list as { id: string; email: string }[] | undefined) ?? []).find((x) => x.email.toLowerCase() === m.vonAdresse.toLowerCase())?.id;
  if (!identitaet) {
    const [n] = await jmap([["Identity/set", { accountId: kontoId, create: { neu: { name: m.vonName, email: m.vonAdresse } } }, "n"]], [CORE, SUBMISSION], env);
    setPruefen(n![1], "neu");
    identitaet = (n![1].created as Record<string, { id: string }> | undefined)?.neu?.id;
    if (!identitaet) throw new StalwartFehler("Stalwart hat keine Absender-Identität angelegt.");
  }
  const messageId = `${randomUUID()}@${DOMAIN}`;
  const koerper: Record<string, { value: string }> = { t: { value: m.text } };
  const mail: Record<string, unknown> = {
    mailboxIds: { [entwurf]: true },
    keywords: { $draft: true },
    messageId: [messageId],
    from: [{ name: m.vonName, email: m.vonAdresse }],
    to: m.an.split(",").map((x) => ({ email: x.trim() })).filter((x) => x.email),
    subject: m.betreff,
    textBody: [{ partId: "t", type: "text/plain" }],
    bodyValues: koerper,
  };
  if (m.html) {
    koerper.h = { value: m.html };
    mail.htmlBody = [{ partId: "h", type: "text/html" }];
  }
  if (m.inReplyTo) mail.inReplyTo = [m.inReplyTo];
  if (m.references.length) mail.references = m.references;
  const update: Record<string, unknown> = { "keywords/$draft": null };
  if (gesendet) { update[`mailboxIds/${entwurf}`] = null; update[`mailboxIds/${gesendet}`] = true; }
  const antworten = await jmap(
    [
      ["Email/set", { accountId: kontoId, create: { mail } }, "e"],
      ["EmailSubmission/set", { accountId: kontoId, create: { senden: { identityId: identitaet, emailId: "#mail" } }, onSuccessUpdateEmail: { "#senden": update } }, "s"],
    ],
    [CORE, MAIL, SUBMISSION],
    env,
  );
  setPruefen(antworten[0]![1], "mail");
  const jmapId = (antworten[0]![1].created as Record<string, { id: string }> | undefined)?.mail?.id;
  const sub = antworten.find((x) => x[0] === "EmailSubmission/set");
  if (sub) setPruefen(sub[1], "senden");
  if (!jmapId) throw new StalwartFehler("Stalwart hat die Mail nicht angelegt.");
  return { jmapId, messageId };
}

import { count } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { signaturErzeugen } from "../postfach-signatur";
import { antwortVorlage, konto, postfachAdresse, postfachGespraech, postfachNachricht, postfachSignatur, postfachZugriff } from "./schema";

/**
 * Beispiel-Postfach nach entwurf/BRIEF.md: Adressen support@, schulen@, presse@ (Weiterleitung an alex@), alex@ und mia@ mit
 * erfundenen Gesprächen (Eltern, Lehrkraft, Presse …). ALLES ERFUNDEN: Absender haben Adressen auf example.at, nie echte Personen.
 * Es gibt keine Stalwart-IDs (`stalwart_id` leer): Der Seed legt nur HQ-Daten an, nichts auf dem Mail-Server. Läuft nur, wenn
 * es noch keine Adresse gibt. Zugriff: support@ Lena und Alex, schulen@ Alex und Mia, alex@ nur Alex, mia@ Mia.
 */

const stunden = (n: number) => new Date(Date.now() - n * 3_600_000);

const VORLAGEN = [
  { titel: "Passwort zurücksetzen", text: "Hallo,\n\nauf der Anmeldeseite von Prepped findest du unter dem Passwortfeld „Passwort vergessen“. Dort bekommst du einen Link per Mail. Schau bitte auch im Spam-Ordner nach. Kommt nach 10 Minuten nichts an, melde dich gern noch einmal bei uns.\n\nLiebe Grüße" },
  { titel: "Schulzugang Infos", text: "Guten Tag,\n\nvielen Dank für Ihr Interesse an einem Schulzugang. Wir schicken Ihnen gern die Unterlagen (Ablauf, Datenschutz, Auftragsverarbeitung). Wie viele Klassen möchten Sie ab wann testen?\n\nFreundliche Grüße" },
  { titel: "Datenschutz Eltern", text: "Guten Tag,\n\nvielen Dank für Ihre Frage. Private Lernseiten, Chats und Uploads von Schüler:innen sind für das Team nicht einsehbar. Wir verwenden die Inhalte nicht, um eine KI zu trainieren. Die genauen Angaben stehen in unserer Datenschutzerklärung auf prepped.at. Bei Fragen helfen wir gern weiter.\n\nFreundliche Grüße" },
  { titel: "Danke für Feedback", text: "Hallo,\n\nvielen Dank für dein Feedback! Wir lesen jede Nachricht und geben sie an das Team weiter.\n\nLiebe Grüße" },
];

export async function postfachSeed(db: PostgresJsDatabase<Record<string, unknown>>): Promise<{ angelegt: number }> {
  const [da] = await db.select({ n: count() }).from(postfachAdresse);
  if ((da?.n ?? 0) > 0) return { angelegt: 0 };
  const konten = await db.select({ id: konto.id, mail: konto.email }).from(konto);
  const von = (mail: string) => konten.find((k) => k.mail === mail)?.id ?? null;

  for (const v of VORLAGEN) await db.insert(antwortVorlage).values(v).onConflictDoNothing();

  const adresse = async (a: string, art: "persoenlich" | "team" | "alias", zugriff: string[], sig: { name: string; rolle: string; telefon?: string } | null, weiter?: string) => {
    const [neu] = await db.insert(postfachAdresse).values({ adresse: a, art, status: "aktiv", weiterleitung: weiter ?? null }).returning({ id: postfachAdresse.id });
    const id = neu!.id;
    for (const m of zugriff) { const k = von(m); if (k) await db.insert(postfachZugriff).values({ adresseId: id, kontoId: k }); }
    if (sig && art !== "alias") {
      const s = signaturErzeugen({ vorlage: art === "team" ? "team" : "persoenlich", name: sig.name, rolle: sig.rolle, telefon: sig.telefon ?? "", mail: a });
      await db.insert(postfachSignatur).values({ adresseId: id, vorlage: art === "team" ? "team" : "persoenlich", name: sig.name, rolle: sig.rolle, telefon: sig.telefon ?? "", grossHtml: s.gross, kompaktHtml: s.kompakt });
    }
    return id;
  };
  const support = await adresse("support@prepped.at", "team", ["lena@prepped.at", "alex@prepped.at"], { name: "Prepped-Team", rolle: "" });
  const schulen = await adresse("schulen@prepped.at", "team", ["alex@prepped.at", "mia@prepped.at"], { name: "Prepped-Team", rolle: "" });
  await adresse("presse@prepped.at", "alias", [], null, "alex@prepped.at");
  const alex = await adresse("alex@prepped.at", "persoenlich", ["alex@prepped.at"], { name: "Alex Hoebe", rolle: "Gründer von Prepped" });
  await adresse("mia@prepped.at", "persoenlich", ["mia@prepped.at"], { name: "Mia Berger", rolle: "Social Media" });

  const lena = von("lena@prepped.at"), jonas = von("jonas@prepped.at"), alexK = von("alex@prepped.at");
  type G = { adresseId: string | null; quelle?: string; betreff: string; name: string; mail: string; kat: string; prio: string; zust: string | null; status?: string; alt: number; text: string; ref?: string };
  const faelle: G[] = [
    { adresseId: support, betreff: "Welche Daten speichert ihr über meine Tochter?", name: "Martina K. (Elternteil)", mail: "martina.k@example.at", kat: "datenschutz", prio: "hoch", zust: null, alt: 31, text: "Guten Tag, meine Tochter (13) möchte Prepped für die Schule nutzen. Welche Daten speichern Sie über sie, wer kann ihre Lernseiten sehen und wird mit den Daten eine KI trainiert? Muss ich als Mutter irgendwo zustimmen?" },
    { adresseId: schulen, betreff: "Wie lege ich eine Klasse an?", name: "Thomas R. (Lehrkraft)", mail: "thomas.r@example.at", kat: "konto", prio: "mittel", zust: lena, alt: 5, text: "Sehr geehrtes Team, ich unterrichte Biologie an einer AHS in Graz und würde gern meine 6B (24 Schüler:innen) anlegen. Gibt es eine Klassenfunktion, und sehe ich dann, was die Kinder lernen?" },
    { adresseId: support, betreff: "Passwort vergessen, Reset-Mail kommt nicht", name: "Lea (Schüler:in)", mail: "lea.s@example.at", kat: "konto", prio: "mittel", zust: lena, alt: 2, text: "Hallo, ich komm nicht mehr in mein Konto und die Mail zum Zurücksetzen kommt nicht an. Morgen ist Mathe-Schularbeit!!" },
    { adresseId: schulen, betreff: "Schulzugang für drei 7. Klassen", name: "Mag. Eva S. (Direktion)", mail: "eva.s@example.at", kat: "schulzugang", prio: "hoch", zust: null, alt: 6, text: "Guten Morgen, wir würden Prepped gerne ab dem Sommersemester in drei 7. Klassen testen. Was kostet ein Schulzugang, wie läuft die Anmeldung der Schüler:innen und gibt es einen Auftragsverarbeitungsvertrag?" },
    { adresseId: alex, betreff: "Anfrage: KI-Lernhilfen an Schulen", name: "Katharina P. (Redaktion)", mail: "katharina.p@example.at", kat: "presse", prio: "hoch", zust: alexK, alt: 3, text: "Hallo Herr Hoebe, ich schreibe über KI-Lernhilfen an österreichischen Schulen. Hätten Sie diese Woche 20 Minuten für ein Telefonat? Redaktionsschluss ist Freitag." },
    { adresseId: null, quelle: "prepped_fehler", betreff: "PDF-Upload bricht ab", name: "Prepped-Nutzer:in", mail: "", kat: "bug", prio: "hoch", zust: jonas, alt: 30, text: "Wenn ich mein Geschichte-Skript (34 MB) hochlade, bleibt der Balken bei 80 % stehen und dann kommt „Upload fehlgeschlagen“. Gerät: Chrome · Windows · Seite /upload.", ref: "konto-ref-1877" },
    { adresseId: null, quelle: "prepped_wunsch", betreff: "Wunsch aus Prepped", name: "Prepped-Nutzer:in", mail: "", kat: "feature", prio: "niedrig", zust: null, alt: 20, text: "Es wäre super, wenn man Lernkarten auch als PDF zum Ausdrucken exportieren könnte." },
  ];
  for (const f of faelle) {
    const zeit = stunden(f.alt);
    const [g] = await db.insert(postfachGespraech).values({
      quelle: f.quelle ?? "mail", adresseId: f.adresseId, externId: f.quelle ? `seed-${f.alt}` : null, betreff: f.betreff, kategorie: f.kat, prio: f.prio, zustId: f.zust,
      status: f.status ?? "offen", vonName: f.name, vonAdresse: f.mail, preppedKontoRef: f.ref ?? null, letzterEingangAm: zeit,
    }).returning({ id: postfachGespraech.id });
    await db.insert(postfachNachricht).values({ gespraechId: g!.id, richtung: "ein", messageId: f.mail ? `seed-${f.alt}@example.at` : null, adresseId: f.mail ? f.adresseId : null, von: f.mail, an: "", text: f.text, zeit });
  }
  return { angelegt: faelle.length + 5 };
}

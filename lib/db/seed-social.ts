import { count, eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { tageDazu } from "../aufgaben-regeln";
import { wienerTag } from "../datum";
import { wienerZeit } from "../kalender-regeln";
import { kurzname } from "../wissen-regeln";
import { konto, markeVorlage, socialIdee, socialKanalPost, socialPost, wissenSeite, wissenVersion } from "./schema";

/**
 * Beispieldaten für Social Media, Marken-Ordner und Wissen nach entwurf/BRIEF.md (Reel „Vergessenskurve“, Story „Matura-Countdown“,
 * LinkedIn „Warum wir Lernseiten selbst bauen lassen“, Karussell „5 Lernmythen“). Alles ERFUNDEN. Es gibt bewusst keinen Post im
 * Status „geplant“: Der entsteht nur, wenn Alex freigibt und Buffer wirklich übernimmt. Läuft nur, wenn es noch keinen Post und
 * keine Wissen-Seite gibt.
 */
export async function socialSeed(db: PostgresJsDatabase<Record<string, unknown>>, heute: string = wienerTag()): Promise<{ angelegt: number }> {
  const [p] = await db.select({ n: count() }).from(socialPost);
  const [w] = await db.select({ n: count() }).from(wissenSeite);
  if ((p?.n ?? 0) > 0 || (w?.n ?? 0) > 0) return { angelegt: 0 };
  const id = async (mail: string) => (await db.select({ id: konto.id }).from(konto).where(eq(konto.email, mail)))[0]?.id ?? null;
  const [alex, mia, sarah] = await Promise.all([id("alex@prepped.at"), id("mia@prepped.at"), id("sarah@example.at")]);
  let n = 0;

  type Neu = { titel: string; text: string; hashtags: string; format: string; status: string; tag: number; uhr: string; kanaele: string[]; grafik?: boolean };
  const posts: Neu[] = [
    { titel: "Reel „Vergessenskurve“", text: "Nach einem Tag ist schon viel vergessen. So wiederholst du schlauer, nicht länger.", hashtags: "#lernen #matura #prepped", format: "reel", status: "zur_freigabe", tag: 3, uhr: "18:00", kanaele: ["instagram", "tiktok"], grafik: true },
    { titel: "Story „Matura-Countdown“", text: "Noch 100 Tage bis zur Matura. Was steht diese Woche an?", hashtags: "", format: "story", status: "entwurf", tag: 0, uhr: "18:00", kanaele: ["instagram"] },
    { titel: "LinkedIn „Warum wir Lernseiten selbst bauen lassen“", text: "Warum wir Schüler:innen ihre Lernseiten selbst bauen lassen und was wir dabei gelernt haben.", hashtags: "#edtech #österreich", format: "post", status: "entwurf", tag: 5, uhr: "09:00", kanaele: ["linkedin"] },
    { titel: "Karussell „5 Lernmythen“", text: "Fünf Lernmythen, die sich hartnäckig halten.", hashtags: "#lernen #lerntipps", format: "karussell", status: "entwurf", tag: 6, uhr: "17:30", kanaele: ["instagram", "linkedin"], grafik: true },
  ];
  for (const x of posts) {
    const [neu] = await db.insert(socialPost).values({
      titel: x.titel, text: x.text, hashtags: x.hashtags, format: x.format, status: x.status, zustId: mia, erstelltVon: mia,
      grafikVon: x.grafik ? sarah : null, geplantFuer: wienerZeit(tageDazu(heute, x.tag), x.uhr),
    }).returning({ id: socialPost.id });
    if (!neu) continue;
    await db.insert(socialKanalPost).values(x.kanaele.map((k) => ({ postId: neu.id, kanal: k })));
    n++;
  }

  const ideen: [string, string, number][] = [
    ["Gründer-Vlog: Matura und Firma gleichzeitig", "Alex", 2],
    ["Matura-Quiz in der Story", "Mia", 1],
    ["Lernplan-Vorlage zum Mitnehmen", "Mia", 0],
  ];
  for (const [titel, quelle, stimmen] of ideen) { await db.insert(socialIdee).values({ titel, quelle, autorId: mia, stimmen }); n++; }

  const vorlagen = [
    { name: "Reel-Cover", format: "1080 × 1920 px · 9:16", hinweis: "Titel oben, Zeichen unten rechts.", link: "https://www.canva.com/", postFormat: "reel" },
    { name: "Karussell", format: "1080 × 1350 px · 4:5", hinweis: "Erste Folie mit Frage, letzte mit Aufruf.", link: "https://www.canva.com/", postFormat: "karussell" },
  ];
  for (const [i, v] of vorlagen.entries()) { await db.insert(markeVorlage).values({ ...v, reihenfolge: i }); n++; }

  const seiten: { titel: string; bereich: string; sicht: string; md: string }[] = [
    { titel: "Markenleitfaden", bereich: "marketing", sicht: "alle", md: "# Markenleitfaden\n\nWir sprechen Schüler:innen locker an, aber nie von oben herab.\n\n- Farben und Logo: siehe Marken-Ordner\n- Siehe auch [[Wie wir Posts freigeben]]\n" },
    { titel: "Wie wir Posts freigeben", bereich: "marketing", sicht: "alle", md: "# Wie wir Posts freigeben\n\n1. Entwurf schreiben\n2. Zur Freigabe schicken\n3. Alex gibt frei, erst dann geht der Post an Buffer\n\nGrafiken kommen von Sarah, sie gibt nichts frei.\n" },
    { titel: "Förderungen", bereich: "firma", sicht: "owner_admin", md: "# Förderungen\n\nProgramme, Fristen und Zuständigkeiten. Die Anträge selbst stehen unter Förderungen & Fristen.\n" },
    { titel: "Release-Ablauf", bereich: "technik", sicht: "alle", md: "# Release-Ablauf\n\nAuto-Update alle zwei Minuten, danach Sentry beobachten.\n\n- [ ] Tests grün\n- [ ] Änderungen im Changelog\n" },
  ];
  for (const s of seiten) {
    const [neu] = await db.insert(wissenSeite).values({ titel: s.titel, pfad: kurzname(s.titel), bereich: s.bereich, sichtbarFuer: s.sicht, inhaltMd: s.md, autorId: alex, geaendertVon: alex }).returning({ id: wissenSeite.id });
    if (neu) await db.insert(wissenVersion).values({ seiteId: neu.id, nr: 1, titel: s.titel, inhaltMd: s.md, autorId: alex, hinweis: "Angelegt" });
    n++;
  }
  return { angelegt: n };
}

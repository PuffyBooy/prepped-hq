import { count, eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { tageDazu } from "../aufgaben-regeln";
import { wienerTag } from "../datum";
import { montagVon, wienerZeit } from "../kalender-regeln";
import { konto, termin, terminTeilnehmer } from "./schema";

/**
 * Beispiel-Termine nach entwurf/BRIEF.md (Team Alex, Mia, Jonas, Lena; Story „Matura-Countdown“, Reel „Vergessenskurve“,
 * Release „Upload-Fix“, Marketing Launch Jänner, Lenas Urlaub). Alles ERFUNDEN. Die Wochentermine liegen relativ zu heute,
 * damit der Kalender auch Wochen später etwas zeigt; Alex hat Schule bis 17:00, darum liegen Teamtermine ab 17:30.
 * Läuft nur, wenn es noch keinen Termin gibt.
 */
export async function kalenderSeed(db: PostgresJsDatabase<Record<string, unknown>>, heute: string = wienerTag()): Promise<{ angelegt: number }> {
  const [da] = await db.select({ n: count() }).from(termin);
  if ((da?.n ?? 0) > 0) return { angelegt: 0 };
  const id = async (mail: string) => (await db.select({ id: konto.id }).from(konto).where(eq(konto.email, mail)))[0]?.id ?? null;
  const [alex, mia, jonas, lena] = await Promise.all([id("alex@prepped.at"), id("mia@prepped.at"), id("jonas@prepped.at"), id("lena@prepped.at")]);
  const montag = montagVon(heute);
  const tag = (n: number) => tageDazu(montag, n);

  type Neu = { titel: string; ebene: string; tag: string; von?: string; bis?: string; bisTag?: string; wiederholung?: string; erinnerung?: number; notiz?: string; wer: string | null; mit: (string | null)[] };
  const liste: Neu[] = [
    { titel: "Weekly Team-Call", ebene: "team", tag: tag(0), von: "18:00", bis: "18:45", wiederholung: "woche", erinnerung: 10, notiz: "Agenda: Zahlen der Woche, Blocker, Social-Plan", wer: alex, mit: [alex, mia, jonas, lena] },
    { titel: "Sprint-Planung Prepped HQ", ebene: "team", tag: tag(1), von: "17:30", bis: "18:30", erinnerung: 60, wer: alex, mit: [alex, jonas] },
    { titel: "Fokus: Datenschutz-Text Bezahlen", ebene: "meine", tag: tag(2), von: "19:00", bis: "20:00", wer: alex, mit: [alex] },
    { titel: "Release: Upload-Fix große PDFs", ebene: "release", tag: tag(2), von: "08:00", bis: "08:30", notiz: "PRE-138 · Auto-Update, Sentry beobachten", wer: jonas, mit: [jonas] },
    { titel: "Story „Matura-Countdown“", ebene: "social", tag: heute, von: "18:00", bis: "18:30", notiz: "Instagram · geplant über Buffer", wer: mia, mit: [mia] },
    { titel: "Reel „Vergessenskurve“", ebene: "social", tag: tag(3), von: "18:00", bis: "18:30", notiz: "Instagram + TikTok · zur Freigabe bei Alex", wer: mia, mit: [mia, alex] },
    { titel: "Newsletter Dezember versenden", ebene: "marketing", tag: tag(2), von: "10:00", bis: "10:30", wer: mia, mit: [mia] },
    { titel: "Kickoff Marketing Launch Jänner", ebene: "marketing", tag: "2027-01-07", von: "18:00", bis: "19:00", wer: mia, mit: [alex, mia] },
    { titel: "Launch-Kampagne Jänner", ebene: "marketing", tag: "2027-01-11", bisTag: "2027-01-17", wer: mia, mit: [mia] },
    { titel: "Lena Kraus: Urlaub", ebene: "abwesenheit", tag: "2026-12-23", bisTag: "2027-01-06", notiz: "Vertretung support@: Jonas (vormittags), Alex (abends)", wer: lena, mit: [lena] },
  ];
  for (const n of liste) {
    const ganz = !n.von;
    const [t] = await db.insert(termin).values({
      quelle: "hq", titel: n.titel, ebene: n.ebene, ganztag: ganz, wiederholung: n.wiederholung ?? "keine", erinnerungMin: n.erinnerung ?? 0, notiz: n.notiz ?? "", erstellerId: n.wer,
      start: wienerZeit(n.tag, n.von ?? "00:00"), ende: ganz ? wienerZeit(tageDazu(n.bisTag ?? n.tag, 1), "00:00") : wienerZeit(n.tag, n.bis ?? "00:00"),
    }).returning({ id: termin.id });
    const mit = [...new Set(n.mit.filter((m): m is string => Boolean(m)))];
    if (t && mit.length > 0) await db.insert(terminTeilnehmer).values(mit.map((k) => ({ terminId: t.id, kontoId: k })));
  }
  return { angelegt: liste.length };
}

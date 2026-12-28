"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sicher, type Ergebnis } from "@/lib/aktion";
import { einladungsLink, einladungMail } from "@/lib/konto-mails";
import { aktionsZugriff } from "@/lib/sitzung";
import { einladen, einladungErneuern, einladungGesendet, einladungZurueckziehen, type NeueEinladung } from "@/lib/team/einladungen";
import { rolleAendern, sitzungBeenden, zugangEntfernen, zugangWiederherstellen, zugriffBisSetzen } from "@/lib/team/konten";
import { idEingabe } from "@/lib/team-schemas";
import { passwortLinkErzeugen, personAbmelden, personBearbeiten, personSperren, personZfaZuruecksetzen, socialSelbstFreigebenSetzen } from "@/lib/team/personen";
import { EINLADUNG_TAGE } from "@/lib/token";

/**
 * Server-Actions für Team & Zugänge: Einladungen und Konten. Bei JEDER Action: erst `aktionsZugriff()` (angemeldet,
 * aktiv, 2FA-Pflicht erfüllt), dann prüft die Fachfunktion in lib/team/* das Recht (CLAUDE.md: Rechte am Server,
 * nie nur im Menü) und schreibt ins Protokoll. Eingaben prüft Zod.
 */

export type EinladungErgebnis = { link: string; mailGesendet: boolean; mail: string; gueltigTage: number; adresse: string | null };

async function versenden(z: Awaited<ReturnType<typeof aktionsZugriff>>, e: NeueEinladung): Promise<EinladungErgebnis> {
  const link = einladungsLink(e.token);
  // Nach außen senden nur auf Klick eines Menschen: Das hier IST dieser Klick („Einladen“ / „Erneut senden“)
  const mail = await einladungMail(e.mail, z.konto.name, e.rolleName, link, EINLADUNG_TAGE);
  if (mail.gesendet) await einladungGesendet(e.id);
  revalidatePath("/team");
  return { link, mailGesendet: mail.gesendet, mail: e.mail, gueltigTage: EINLADUNG_TAGE, adresse: e.adresse };
}

export async function einladenAktion(roh: unknown): Promise<Ergebnis<EinladungErgebnis>> {
  return sicher(async () => {
    const z = await aktionsZugriff();
    return versenden(z, await einladen(z, roh));
  });
}

export async function einladungErneuernAktion(roh: unknown): Promise<Ergebnis<EinladungErgebnis>> {
  return sicher(async () => {
    const z = await aktionsZugriff();
    const p = idEingabe.parse(roh);
    return versenden(z, await einladungErneuern(z, p.id));
  });
}

export async function einladungZurueckziehenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const z = await aktionsZugriff();
    await einladungZurueckziehen(z, idEingabe.parse(roh).id);
    revalidatePath("/team");
  });
}

const kontoId = z.object({ kontoId: z.string().uuid() });

export async function zugangEntfernenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const zg = await aktionsZugriff();
    await zugangEntfernen(zg, kontoId.parse(roh).kontoId);
    revalidatePath("/team");
  });
}

export async function zugangWiederherstellenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const zg = await aktionsZugriff();
    await zugangWiederherstellen(zg, kontoId.parse(roh).kontoId);
    revalidatePath("/team");
  });
}

const bisEingabe = z.object({ kontoId: z.string().uuid(), datum: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable() });

export async function zugriffBisAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const zg = await aktionsZugriff();
    const p = bisEingabe.parse(roh);
    await zugriffBisSetzen(zg, p.kontoId, p.datum);
    revalidatePath("/team");
  });
}

export async function rolleAendernAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    await rolleAendern(await aktionsZugriff(), roh);
    revalidatePath("/team");
  });
}

export async function sitzungBeendenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    await sitzungBeenden(await aktionsZugriff(), idEingabe.parse(roh).id);
    revalidatePath("/team");
  });
}

export async function socialSelbstFreigebenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    await socialSelbstFreigebenSetzen(await aktionsZugriff(), roh);
    revalidatePath("/team");
  });
}

export async function personBearbeitenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    await personBearbeiten(await aktionsZugriff(), roh);
    revalidatePath("/team");
  });
}

const sperrEingabe = z.object({ kontoId: z.string().uuid(), bis: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable() });

export async function personSperrenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const p = sperrEingabe.parse(roh);
    await personSperren(await aktionsZugriff(), p.kontoId, p.bis);
    revalidatePath("/team");
  });
}

export async function personAbmeldenAktion(roh: unknown): Promise<Ergebnis<{ geraete: number }>> {
  return sicher(async () => {
    const r = await personAbmelden(await aktionsZugriff(), kontoId.parse(roh).kontoId);
    revalidatePath("/team");
    return r;
  });
}

export async function personZfaAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    await personZfaZuruecksetzen(await aktionsZugriff(), kontoId.parse(roh).kontoId);
    revalidatePath("/team");
  });
}

const linkEingabe = z.object({ kontoId: z.string().uuid(), mailen: z.boolean() });

export async function passwortLinkAktion(roh: unknown): Promise<Ergebnis<{ link: string; mailGesendet: boolean; minuten: number }>> {
  return sicher(async () => {
    const p = linkEingabe.parse(roh);
    return passwortLinkErzeugen(await aktionsZugriff(), p.kontoId, p.mailen);
  });
}

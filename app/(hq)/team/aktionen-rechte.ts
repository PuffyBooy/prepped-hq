"use server";

import { revalidatePath } from "next/cache";
import { sicher, type Ergebnis } from "@/lib/aktion";
import { aktionsZugriff } from "@/lib/sitzung";
import { allgemeinSpeichern, zfaPflichtSetzen } from "@/lib/team/einstellungen";
import { eigeneRolleAnlegen, eigeneRolleLoeschen, rechteGruppeAendern, rechtAendern, rolleUmbenennenNeu } from "@/lib/team/rollen";
import { zugangEntziehen, zugangGeben, zugangGeprueft } from "@/lib/team/zugaenge";
import { z } from "zod";

/** Server-Actions für Rechte-Matrix, Zugänge und Einstellungen (Prüfung wie in aktionen.ts: erst Zugriff, dann Recht, dann Protokoll). */

export async function rechtAendernAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    await rechtAendern(await aktionsZugriff(), roh);
    revalidatePath("/team");
  });
}

export async function eigeneRolleAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    await eigeneRolleAnlegen(await aktionsZugriff(), roh);
    revalidatePath("/team");
  });
}

export async function zugangGebenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    await zugangGeben(await aktionsZugriff(), roh);
    revalidatePath("/team");
  });
}

export async function zugangEntziehenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    await zugangEntziehen(await aktionsZugriff(), roh);
    revalidatePath("/team");
  });
}

export async function zugangGeprueftAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    await zugangGeprueft(await aktionsZugriff(), roh);
    revalidatePath("/team");
  });
}

export async function allgemeinSpeichernAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    await allgemeinSpeichern(await aktionsZugriff(), roh);
    revalidatePath("/team");
  });
}

export async function zfaPflichtAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    const p = z.object({ an: z.boolean() }).parse(roh);
    await zfaPflichtSetzen(await aktionsZugriff(), p.an);
    revalidatePath("/team");
  });
}

export async function rolleUmbenennenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    await rolleUmbenennenNeu(await aktionsZugriff(), roh);
    revalidatePath("/team");
  });
}

export async function rolleLoeschenAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    await eigeneRolleLoeschen(await aktionsZugriff(), roh);
    revalidatePath("/team");
  });
}

export async function rechteGruppeAktion(roh: unknown): Promise<Ergebnis> {
  return sicher(async () => {
    await rechteGruppeAendern(await aktionsZugriff(), roh);
    revalidatePath("/team");
  });
}

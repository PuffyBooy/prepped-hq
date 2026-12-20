/** Reine Teile von Server & Status (auch im Browser benutzbar): Arten und Ziele des Störungsbanners */
export type StoerungEntwurf = { art: "wartung" | "stoerung" | "info"; ziel: "app" | "website" | "beides"; text: string; geaendertAm: string | null };
export const STOERUNG_ARTEN: Record<StoerungEntwurf["art"], string> = { wartung: "Wartung", stoerung: "Störung", info: "Hinweis" };
export const STOERUNG_ZIELE: Record<StoerungEntwurf["ziel"], string> = { app: "In der App", website: "Auf der Website", beides: "App und Website" };

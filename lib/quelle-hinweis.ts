import type { Quelle } from "@/lib/zahlen/speicher";

/** Dieselbe Quelle ohne die Daten (die Seite zeigt über den Daten nur den ruhigen Hinweis „nicht verbunden / Beispieldaten“) */
export function hinweisVon<T>(q: Quelle<T>): Quelle<null> {
  return q.zustand === "ok" || q.zustand === "veraltet" ? { ...q, daten: null } : q;
}

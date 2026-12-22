"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { ZweistufigKnopf } from "@/components/zweistufig";
import { MENUE } from "@/lib/menue";
import { BEREICH_INFO } from "@/lib/rechte-beschreibung";
import { eigeneRolleAktion, rechteGruppeAktion, rechtAendernAktion, rolleLoeschenAktion, rolleUmbenennenAktion } from "./aktionen-rechte";
import type { TeamDaten } from "./daten";

type Stufe = "voll" | "lesen" | "keins";
const STUFEN: { stufe: Stufe; text: string }[] = [
  { stufe: "keins", text: "Kein Zugriff" },
  { stufe: "lesen", text: "Lesen" },
  { stufe: "voll", text: "Voll" },
];

/** Bereiche in der Reihenfolge des Menüs; was im Menü fehlt (z. B. Nutzer, Team), kommt in „Weitere“ */
function gruppen(bereiche: string[]): { name: string; bereiche: string[] }[] {
  const imMenue = new Set(MENUE.flatMap((g) => g.punkte.map((p) => p.bereich)));
  const liste = MENUE.map((g) => ({ name: g.name, bereiche: g.punkte.map((p) => p.bereich).filter((b) => bereiche.includes(b)) })).filter((g) => g.bereiche.length > 0);
  const rest = bereiche.filter((b) => !imMenue.has(b));
  if (rest.length) liste.push({ name: "Weitere", bereiche: rest });
  return liste;
}

/**
 * Rollen und Rechte: links die Rollen (Liste), rechts die Rechte der gewählten Rolle als Liste nach Menü-Gruppen,
 * je Bereich drei Stufen (Kein Zugriff, Lesen, Voll) mit Farbe und Wort und einer Erklärung. Ändern darf nur der Owner.
 */
export function RechteMatrix({ daten }: { daten: TeamDaten }) {
  const router = useRouter();
  const id = useId();
  const [rolleId, setRolleId] = useState(daten.rollen.find((r) => r.schluessel === "extern")?.id ?? daten.rollen[0]?.id ?? "");
  const [fehler, setFehler] = useState<string | null>(null);
  const [lauf, setLauf] = useState(false);
  const [neu, setNeu] = useState("");
  const [vorlage, setVorlage] = useState("");
  const [name, setName] = useState<string | null>(null);

  const rolle = daten.rollen.find((r) => r.id === rolleId) ?? daten.rollen[0];
  const stufeVon = (b: string): Stufe => (rolle?.schluessel === "owner" ? "voll" : ((daten.stufen[rolle?.id ?? ""]?.[b] ?? "keins") as Stufe));
  const gesperrt = !daten.istOwner || Boolean(rolle?.gesperrt);
  const zaehler = { voll: 0, lesen: 0, keins: 0 };
  for (const b of daten.bereiche) zaehler[stufeVon(b)]++;
  const personen = daten.mitglieder.filter((m) => m.rolleId === rolle?.id && m.status === "aktiv").length;

  async function tun(f: () => Promise<{ ok: true } | { ok: false; fehler: string }>): Promise<boolean> {
    setFehler(null);
    setLauf(true);
    const a = await f();
    setLauf(false);
    if (!a.ok) setFehler(a.fehler);
    router.refresh();
    return a.ok;
  }

  async function anlegen(e: React.FormEvent) {
    e.preventDefault();
    if (await tun(() => eigeneRolleAktion({ name: neu, vorlageId: vorlage || undefined }))) {
      setNeu("");
      setVorlage("");
    }
  }

  if (!rolle) return null;
  return (
    <section className="flaeche" aria-labelledby={`${id}-t`}>
      <div className="abschnitt-kopf">
        <h2 id={`${id}-t`}>Rollen und Rechte</h2>
        <span className="nb">{daten.istOwner ? "Rolle wählen, dann je Bereich die Stufe setzen. Es wirkt sofort." : "Nur der Owner ändert die Rechte."}</span>
      </div>
      {fehler ? <div role="alert" className="meldung fehler-meldung" style={{ margin: 14 }}>{fehler}</div> : null}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 18, padding: 14, alignItems: "flex-start" }}>
        <nav aria-label="Rollen" style={{ flex: "0 0 220px", display: "flex", flexDirection: "column", gap: 4, minWidth: 200 }}>
          {daten.rollen.map((r) => {
            const aktiv = r.id === rolle.id;
            const n = daten.mitglieder.filter((m) => m.rolleId === r.id && m.status === "aktiv").length;
            return (
              <button key={r.id} type="button" className="kn" aria-pressed={aktiv} onClick={() => { setRolleId(r.id); setName(null); }}
                style={{ justifyContent: "space-between", textAlign: "left", fontWeight: aktiv ? 700 : 500, background: aktiv ? "var(--fl)" : undefined, borderColor: aktiv ? "var(--tx)" : undefined }}>
                <span>{r.name}{r.eigen ? " (eigene)" : ""}</span>
                <span className="nb">{n}</span>
              </button>
            );
          })}
          {daten.istOwner ? (
            <form onSubmit={anlegen} style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 10 }}>
              <label htmlFor={`${id}-neu`} style={{ fontWeight: 600 }}>Neue Rolle</label>
              <input id={`${id}-neu`} className="eing" placeholder="z. B. Praktikant:in" value={neu} onChange={(e) => setNeu(e.target.value)} maxLength={40} />
              <label htmlFor={`${id}-vorlage`} className="nb">Start wie</label>
              <select id={`${id}-vorlage`} className="eing" value={vorlage} onChange={(e) => setVorlage(e.target.value)}>
                <option value="">Nur lesen</option>
                {daten.rollen.filter((r) => r.schluessel !== "owner").map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
              <button type="submit" className="kn" disabled={lauf || neu.trim().length < 2}>+ Rolle anlegen</button>
            </form>
          ) : null}
        </nav>

        <div style={{ flex: "1 1 460px", minWidth: 0 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginBottom: 6 }}>
            <h3 style={{ margin: 0, fontFamily: "var(--schrift-kopf, inherit)" }}>{rolle.name}</h3>
            <span className="nb">{personen} {personen === 1 ? "Person" : "Personen"} · {zaehler.voll} voll · {zaehler.lesen} lesen · {zaehler.keins} kein Zugriff</span>
            {daten.istOwner && rolle.eigen ? (
              <span style={{ display: "inline-flex", gap: 6, marginLeft: "auto" }}>
                {name === null ? (
                  <button type="button" className="kn" onClick={() => setName(rolle.name)}>Umbenennen</button>
                ) : (
                  <form style={{ display: "inline-flex", gap: 6 }} onSubmit={async (e) => { e.preventDefault(); if (await tun(() => rolleUmbenennenAktion({ rolleId: rolle.id, name }))) setName(null); }}>
                    <label className="nur-screenreader" htmlFor={`${id}-name`}>Neuer Name</label>
                    <input id={`${id}-name`} className="eing" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} style={{ width: 160 }} />
                    <button type="submit" className="kn" disabled={lauf}>Speichern</button>
                  </form>
                )}
                <ZweistufigKnopf text="Rolle löschen" frage="Wirklich löschen?" laedt={lauf} ausfuehren={() => void tun(async () => { const a = await rolleLoeschenAktion({ rolleId: rolle.id }); if (a.ok) setRolleId(daten.rollen[0]?.id ?? ""); return a; })} />
              </span>
            ) : null}
          </div>
          {rolle.schluessel === "owner" ? <p className="nb">Der Owner darf alles. Das ist fest und lässt sich nicht ändern.</p> : null}

          {gruppen(daten.bereiche).map((g) => (
            <div key={g.name} style={{ marginTop: 16 }}>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, borderBottom: "1px solid var(--ln)", paddingBottom: 6 }}>
                <h4 style={{ margin: 0, fontSize: 12, textTransform: "uppercase", letterSpacing: 0.4, color: "var(--mu)" }}>{g.name}</h4>
                {!gesperrt ? (
                  <span style={{ marginLeft: "auto", display: "inline-flex", gap: 4 }} role="group" aria-label={`Ganze Gruppe ${g.name} setzen`}>
                    {STUFEN.map((s) => (
                      <button key={s.stufe} type="button" className="kn" style={{ height: 24, fontSize: 11 }} disabled={lauf} onClick={() => void tun(() => rechteGruppeAktion({ rolleId: rolle.id, bereiche: g.bereiche, stufe: s.stufe }))}>
                        Alle: {s.text}
                      </button>
                    ))}
                  </span>
                ) : null}
              </div>
              {g.bereiche.map((b) => {
                const info = BEREICH_INFO[b];
                const stufe = stufeVon(b);
                return (
                  <div key={b} style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", alignItems: "center", padding: "9px 0", borderBottom: "1px solid var(--ln)" }}>
                    <div style={{ flex: "1 1 230px", minWidth: 0 }}>
                      <div style={{ fontWeight: 600 }}>{info?.name ?? b}</div>
                      {info ? <div className="nb">{info.teile}</div> : null}
                      {info ? <div className="nb" style={{ color: stufe === "keins" ? "var(--mu)" : "var(--tx)" }}>{stufe === "voll" ? `Voll: ${info.voll}` : stufe === "lesen" ? `Lesen: ${info.lesen}` : "Kein Zugriff: der Bereich ist im Menü nicht sichtbar."}</div> : null}
                    </div>
                    <div role="radiogroup" aria-label={`${info?.name ?? b} für ${rolle.name}`} style={{ display: "inline-flex", border: "1px solid var(--ln)", borderRadius: 7, overflow: "hidden" }}>
                      {STUFEN.map((s) => {
                        const an = stufe === s.stufe;
                        const farbe = s.stufe === "voll" ? { background: "#c6f432", color: "#111" } : s.stufe === "lesen" ? { background: "#fde7c4", color: "#111" } : { background: "var(--so)", color: "var(--tx)" };
                        return (
                          <button
                            key={s.stufe}
                            type="button"
                            role="radio"
                            aria-checked={an}
                            disabled={gesperrt || lauf}
                            onClick={() => { if (!an) void tun(() => rechtAendernAktion({ rolleId: rolle.id, bereich: b, stufe: s.stufe })); }}
                            style={{ height: 28, padding: "0 10px", fontSize: 12, fontWeight: an ? 700 : 500, border: 0, borderLeft: s.stufe === "keins" ? 0 : "1px solid var(--ln)", cursor: gesperrt ? "default" : "pointer", background: an ? farbe.background : "transparent", color: an ? farbe.color : "var(--mu)" }}
                          >
                            {an ? "● " : ""}{s.text}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

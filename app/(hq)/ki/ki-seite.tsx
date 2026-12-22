"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Dialog } from "@/components/dialog";
import { useEchtzeitLaden } from "@/components/echtzeit-client";
import { Ladeknopf } from "@/components/ladeknopf";
import { useMeldung } from "@/components/meldungen";
import { useKopfplatz } from "@/components/kopfplatz";
import { Leerzustand } from "@/components/leerzustand";
import { Seitenkopf } from "@/components/seitenkopf";
import { Status } from "@/components/status";
import { Tabs } from "@/components/tabs";
import { datumZeit } from "@/lib/datum";
import { BEISPIELE, FESTE_REGELN, KI_NAME, KIS, NIE_SIEHT, type KiArt, type KiStufe, type WerDarf } from "@/lib/ki/regeln";
import type { AktionZeile, EntwurfZeile, KiSeitenDaten, TeamZeile, VerbindungZeile } from "@/lib/ki-typen";
import { Zeitgesteuert } from "./zeitgesteuert";
import { vorgabeErkennen, VORGABEN, type Vorgabe } from "@/lib/ki/automatik-regeln";
import { autoAktion, pauseAktion, vorgabeAktion, rueckgaengigAktion, ablehnenAktion, bestaetigenAktion, eigenesRechtAktion, erlaubteKisAktion, kiRechtAktion, trennenAktion, schluesselAktion, werAktion, zugangAktion } from "./aktionen";

async function kopieren(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

const STUFE_NAME: Record<KiStufe, string> = { entwurf: "Entwurf", lesen: "Lesen", keins: "–" };
const STATUS_NAME: Record<string, string> = { gelesen: "gelesen", offen: "wartet", bestaetigt: "bestätigt", abgelehnt: "abgelehnt", abgewiesen: "abgewiesen", fehler: "Fehler", erledigt: "automatisch erledigt", zurueckgesetzt: "zurückgenommen" };
const STATUS_ART = (s: string) => (s === "offen" ? "warnung" : s === "abgewiesen" || s === "fehler" ? "kritisch" : s === "bestaetigt" || s === "erledigt" ? "ok" : "neutral") as "neutral" | "ok" | "warnung" | "kritisch";

const ANLEITUNG: Record<KiArt, { wo: string; titel: string; info: string; code: boolean; hinweis?: string }> = {
  claude: { wo: "Für claude.ai, die Claude App oder Claude Code.", titel: "In Claude: Einstellungen › Connectors › Connector hinzufügen", info: "Name „Prepped HQ“, URL einfügen, speichern.", code: true },
  chatgpt: { wo: "Für ChatGPT im Browser oder in der App.", titel: "In ChatGPT: Einstellungen › Apps & Connectors › Erweitert › Entwicklermodus an", info: "Dann „Connector erstellen“: Name „Prepped HQ“, URL einfügen, speichern.", code: false, hinweis: "Der Entwicklermodus ist je nach ChatGPT-Abo verfügbar (z. B. Plus, Pro oder Business)." },
  andere: { wo: "Für jede KI, die MCP-Connectors kann, z. B. Gemini CLI, Cursor oder Mistral Le Chat.", titel: "In deiner KI einen MCP-Connector (Remote-Server) hinzufügen", info: "Name „Prepped HQ“, dieselbe URL einfügen. Wo genau, steht in der Hilfe deiner KI.", code: false },
};

export function KiSeite({ daten }: { daten: KiSeitenDaten }) {
  const router = useRouter();
  const kopfplatz = useKopfplatz();
  const [tab, setTab] = useState("meine");
  const toast = useMeldung();

  // Neue KI-Aktionen und Entwürfe erscheinen ohne Neuladen; mehrere Signale hintereinander laden nur einmal (kein Flackern)
  const wartet = useRef<ReturnType<typeof setTimeout> | null>(null);
  const live = useCallback(() => {
    if (wartet.current) return;
    wartet.current = setTimeout(() => { wartet.current = null; router.refresh(); }, 600);
  }, [router]);
  useEffect(() => () => { if (wartet.current) clearTimeout(wartet.current); }, []);
  useEchtzeitLaden("ki", live);

  const melde = (m: string) => { toast({ text: m }); router.refresh(); };
  const scheitere = (f: string) => toast({ text: f, art: "fehler" });
  async function url() { melde((await kopieren(daten.url)) ? "Connector-URL kopiert." : "Kopieren ging nicht. Markiere die URL und kopiere sie von Hand."); }

  const tabs = daten.owner
    ? [{ id: "meine", name: "Meine KI" }, { id: "automatik", name: "Automatik" }, { id: "team", name: "Team" }, { id: "rechte", name: "Rechte" }, { id: "protokoll", name: `Protokoll${daten.owner.offeneInsgesamt > 0 ? ` (${daten.owner.offeneInsgesamt} offen)` : ""}` }]
    : [{ id: "meine", name: "Meine KI" }, { id: "automatik", name: "Automatik" }];

  return (
    <>
      {kopfplatz ? createPortal(<button type="button" className="kn voll" onClick={() => void url()}>Connector-URL kopieren</button>, kopfplatz) : null}
      <Seitenkopf titel="KI verbinden" satz={daten.satz} />
      {tabs ? <Tabs tabs={tabs} aktiv={tab} beiWechsel={setTab} label="Bereiche" /> : null}
      <div className="ss-inhalt" role={tabs ? "tabpanel" : undefined} aria-labelledby={tabs ? `tab-${tab}` : undefined}>
        {tab === "meine" ? <MeineKi daten={daten} beiMeldung={melde} beiFehler={scheitere} /> : null}
        {tab === "automatik" ? <AutomatikTab daten={daten} beiMeldung={melde} beiFehler={scheitere} /> : null}
        {daten.owner && tab === "team" ? <TeamTab daten={daten} beiMeldung={melde} beiFehler={scheitere} /> : null}
        {daten.owner && tab === "rechte" ? <RechteTab daten={daten} beiMeldung={melde} beiFehler={scheitere} /> : null}
        {daten.owner && tab === "protokoll" ? <ProtokollTab daten={daten} beiMeldung={melde} beiFehler={scheitere} /> : null}
      </div>
    </>
  );
}

type Rueck = { beiMeldung: (m: string) => void; beiFehler: (f: string) => void };

// ------------------------------------------------------------------ Tab „Meine KI“

function MeineKi({ daten, beiMeldung, beiFehler }: { daten: KiSeitenDaten } & Rueck) {
  const router = useRouter();
  const [ki, setKi] = useState<KiArt>("claude");
  const [trennen, setTrennen] = useState<VerbindungZeile | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [schluesselName, setSchluesselName] = useState("");
  const [neuerSchluessel, setNeuerSchluessel] = useState<string | null>(null);
  const a = ANLEITUNG[ki];

  async function schluesselErstellen() {
    setLaeuft(true);
    const r = await schluesselAktion({ name: schluesselName });
    setLaeuft(false);
    if (r.ok) { setNeuerSchluessel(r.schluessel); setSchluesselName(""); router.refresh(); } else beiFehler(r.fehler);
  }

  async function wirklichTrennen() {
    if (!trennen) return;
    setLaeuft(true);
    const r = await trennenAktion({ id: trennen.id });
    setLaeuft(false);
    setTrennen(null);
    if (r.ok) beiMeldung("Getrennt. Der Zugriff ist beendet."); else beiFehler(r.fehler);
  }

  async function recht(bereich: string, art: "lesen" | "entwurf", an: boolean) {
    const r = await eigenesRechtAktion({ bereich, art, an });
    if (r.ok) beiMeldung("Gespeichert."); else beiFehler(r.fehler);
  }

  return (
    <div className="ki-spalten">
      <div className="ki-spalte">
        {daten.offen.length > 0 ? (
          <section className="flaeche" aria-labelledby="ki-offen">
            <div className="abschnitt-kopf"><h2 id="ki-offen" className="ki-h2">Wartet auf deine Bestätigung</h2><span className="nb">{daten.offen.length} offen</span></div>
            {daten.offen.map((e) => <Entwurf key={e.id} e={e} beiMeldung={beiMeldung} beiFehler={beiFehler} />)}
          </section>
        ) : null}

        <section className="flaeche" aria-labelledby="ki-verb">
          <div className="abschnitt-kopf"><h2 id="ki-verb" className="ki-h2">Meine Verbindungen</h2><span className="nb">{daten.meine.length === 0 ? "keine" : `${daten.meine.length} verbunden`}</span></div>
          {daten.meine.length === 0 ? (
            <Leerzustand satz="Du hast noch keine KI mit HQ verbunden. Wähle unten deine KI und folge den drei Schritten." aktion={<button type="button" className="kn" onClick={() => void kopieren(daten.url)}>URL kopieren</button>} />
          ) : (
            daten.meine.map((v) => (
              <div key={v.id} className="zeile ki-zeile">
                <span className="ki-text">
                  <strong>{v.name}</strong> <span className="nb">· {KI_NAME[v.ki]} · </span><Status art={v.pausiert ? "warnung" : "ok"}>{v.pausiert ? "pausiert" : "verbunden"}</Status>
                  <span className="nb ki-info">seit {datumZeit(v.seit)} · {v.zuletzt ? `zuletzt ${datumZeit(v.zuletzt)}${v.letzteAktion ? `, ${v.letzteAktion}` : ""}` : "noch nicht genutzt"}</span>
                  {v.pausiert ? <span className="nb ki-info">{v.pausiert}</span> : null}
                </span>
                <button type="button" className="kn" aria-label={`${v.name} trennen`} onClick={() => setTrennen(v)}>Trennen</button>
              </div>
            ))
          )}
          <p className="nb ki-fuss">Jede KI arbeitet mit genau deinen Rechten, nie mit mehr. Trennen beendet den Zugriff dieser KI sofort.</p>
          {daten.verbindenVerboten ? <p className="nb ki-fuss" role="status"><strong>{daten.verbindenVerboten}</strong></p> : null}
        </section>

        <section className="flaeche" aria-labelledby="ki-anl">
          <div className="abschnitt-kopf">
            <h2 id="ki-anl" className="ki-h2">So verbindest du deine KI</h2>
            <div role="radiogroup" aria-label="Welche KI?" className="ki-auswahl">
              {KIS.map((k) => <button key={k} type="button" role="radio" aria-checked={ki === k} className={`ki-seg${ki === k ? " an" : ""}`} onClick={() => setKi(k)}>{KI_NAME[k]}</button>)}
            </div>
          </div>
          <p className="nb ki-fuss" style={{ paddingTop: 0 }}>{a.wo}</p>
          <ol className="ki-schritte">
            <li><span>Connector-URL kopieren</span><code>{daten.url}</code><button type="button" className="kn" onClick={() => void kopieren(daten.url).then((ok) => (ok ? beiMeldung("Connector-URL kopiert.") : beiFehler("Kopieren ging nicht.")))}>Kopieren</button></li>
            <li>
              <span>{a.titel}</span><span className="nb">{a.info}</span>
              {a.code ? <span className="nb">In Claude Code: <code>{daten.befehl}</code> <button type="button" className="kn" onClick={() => void kopieren(daten.befehl).then((ok) => (ok ? beiMeldung("Befehl kopiert.") : beiFehler("Kopieren ging nicht.")))}>Befehl kopieren</button></span> : null}
              {a.hinweis ? <span className="nb">{a.hinweis}</span> : null}
            </li>
            <li><span>Mit deinem HQ-Konto anmelden</span><span className="nb">Es öffnet sich eine Seite von team.prepped.at: Passkey oder Passwort (plus 2FA, wenn eingerichtet), dann „Erlauben“. Danach steht die KI oben unter „Meine Verbindungen“.</span></li>
          </ol>
        </section>

        <section className="flaeche" aria-labelledby="ki-schl">
          <div className="abschnitt-kopf"><h2 id="ki-schl" className="ki-h2">Zugangsschlüssel</h2><span className="nb">wenn die Anmeldung im Browser nicht klappt</span></div>
          <p className="nb ki-fuss" style={{ paddingTop: 0 }}>Ein Schlüssel verbindet ein KI-Programm ohne Browser-Anmeldung, mit genau deinen Rechten. Er gilt 180 Tage, wird nur einmal angezeigt und erscheint oben unter „Meine Verbindungen“, wo du ihn mit „Trennen“ sofort widerrufst. Gib ihn nie weiter und schreib ihn nicht in Chats.</p>
          <div className="zeile ki-zeile">
            <label htmlFor="schl-name" className="nb">Name</label>
            <input id="schl-name" className="eing" maxLength={40} placeholder="z. B. Codex am Mac" value={schluesselName} onChange={(e) => setSchluesselName(e.target.value)} />
            <button type="button" className="kn" disabled={laeuft || !schluesselName.trim()} onClick={() => void schluesselErstellen()}>Schlüssel erstellen</button>
          </div>
        </section>

        <section className="flaeche" aria-labelledby="ki-darf">
          <div className="abschnitt-kopf"><h2 id="ki-darf" className="ki-h2">Was meine KI darf</h2><span className="nb">gilt für alle meine Verbindungen</span></div>
          <p className="nb ki-fuss" style={{ paddingTop: 0 }}>Mehr als deine Rolle und die Einstellungen des Owners erlauben, geht nie. Hier kannst du es nur weiter einschränken.</p>
          <h3 className="zt ki-gruppe">Lesen</h3>
          {daten.rechte.map((r) => (
            <label key={`l-${r.bereich}`} className="zeile ki-zeile" style={{ cursor: r.kannLesen ? "pointer" : "default" }}>
              <input type="checkbox" checked={r.lesenAn} disabled={!r.kannLesen} onChange={(e) => void recht(r.bereich, "lesen", e.target.checked)} />
              <span className="ki-text">{r.name} <span className="nb">· {r.kannLesen ? r.lesenInfo : "mit deiner Rolle nicht möglich"}</span></span>
            </label>
          ))}
          <h3 className="zt ki-gruppe">Entwürfe anlegen</h3>
          {daten.rechte.filter((r) => r.gibtEntwurf).map((r) => (
            <label key={`e-${r.bereich}`} className="zeile ki-zeile" style={{ cursor: r.kannEntwurf ? "pointer" : "default" }}>
              <input type="checkbox" checked={r.entwurfAn} disabled={!r.kannEntwurf || !r.lesenAn} onChange={(e) => void recht(r.bereich, "entwurf", e.target.checked)} />
              <span className="ki-text">{r.name} <span className="nb">· {r.kannEntwurf ? r.entwurfInfo : "mit deiner Rolle nicht möglich"}</span></span>
            </label>
          ))}
          <h3 className="zt ki-gruppe">Bestätigung</h3>
          <label className="zeile ki-zeile"><input type="checkbox" checked disabled /><span className="ki-text">Nach außen immer nachfragen: Mail senden, Post veröffentlichen, Chat-Nachricht schicken <span className="nb">· fest, nicht abschaltbar</span></span></label>
        </section>

        {!daten.istOwner && daten.meinProtokoll.length > 0 ? (
          <section className="flaeche" aria-labelledby="ki-prot">
            <div className="abschnitt-kopf"><h2 id="ki-prot" className="ki-h2">Meine letzten KI-Aktionen</h2></div>
            {daten.meinProtokoll.map((p) => <div key={p.id} className="zeile ki-zeile"><span className="nb" style={{ minWidth: 110 }}>{datumZeit(p.zeit)}</span><span className="ki-text">{p.was}{p.ziel ? <span className="nb"> · {p.ziel}</span> : null}</span><Status art={STATUS_ART(p.status)}>{STATUS_NAME[p.status] ?? p.status}</Status>{p.rueckgaengig ? <RueckgaengigKnopf id={p.id} was={p.was} /> : null}</div>)}
          </section>
        ) : null}
      </div>

      <div className="ki-spalte">
        <section className="flaeche" aria-labelledby="ki-bsp">
          <div className="abschnitt-kopf"><h2 id="ki-bsp" className="ki-h2">Zum Ausprobieren</h2></div>
          {BEISPIELE.map((b) => (
            <div key={b} className="zeile ki-zeile"><span className="ki-text">„{b}“</span><button type="button" className="kn" aria-label={`Beispiel kopieren: ${b}`} onClick={() => void kopieren(b).then((ok) => (ok ? beiMeldung("Beispiel kopiert.") : beiFehler("Kopieren ging nicht.")))}>Kopieren</button></div>
          ))}
          <p className="nb ki-fuss">In deine KI einfügen. Antworten kommen nur aus Bereichen, die du freigegeben hast.</p>
        </section>
        <section className="flaeche" aria-labelledby="ki-nie">
          <div className="abschnitt-kopf"><h2 id="ki-nie" className="ki-h2">Was deine KI nie sieht</h2></div>
          {NIE_SIEHT.map((t) => <div key={t} className="zeile ki-zeile"><span className="ki-text">{t}</span></div>)}
          <p className="nb ki-fuss">Alle festen Regeln stehen für den Owner unter „Rechte“. Jeder Aufruf steht im Protokoll.</p>
        </section>
      </div>

      <Dialog offen={neuerSchluessel !== null} beiSchliessen={() => setNeuerSchluessel(null)} titel="Dein Zugangsschlüssel" fuss={<><button type="button" className="kn" onClick={() => void kopieren(neuerSchluessel ?? "").then((ok) => (ok ? beiMeldung("Schlüssel kopiert.") : beiFehler("Kopieren ging nicht.")))}>Schlüssel kopieren</button><button type="button" className="kn" onClick={() => setNeuerSchluessel(null)}>Fertig</button></>}>
        <p style={{ margin: 0 }}>Kopiere den Schlüssel jetzt. Er wird nur dieses eine Mal angezeigt.</p>
        <p><code style={{ wordBreak: "break-all" }}>{neuerSchluessel}</code></p>
        <p className="nb" style={{ margin: 0 }}>In Codex trägst du ihn so ein: Lege eine Umgebungsvariable <code>PREPPED_HQ_KEY</code> mit dem Schlüssel an und füge in <code>~/.codex/config.toml</code> hinzu: <code>[mcp_servers.prepped_hq]</code>, <code>url = &quot;{daten.url}&quot;</code>, <code>bearer_token_env_var = &quot;PREPPED_HQ_KEY&quot;</code>. Danach Codex neu starten.</p>
      </Dialog>
      <Dialog offen={trennen !== null} beiSchliessen={() => setTrennen(null)} titel="Verbindung trennen" fuss={<><button type="button" className="kn" onClick={() => setTrennen(null)}>Abbrechen</button><button type="button" className="kn" disabled={laeuft} onClick={() => void wirklichTrennen()}>Trennen</button></>}>
        <p style={{ margin: 0 }}>{trennen ? `${trennen.name} (${KI_NAME[trennen.ki]}) verliert den Zugriff sofort.` : ""} Offene Entwürfe bleiben erhalten. Du kannst dich jederzeit neu verbinden.</p>
      </Dialog>
    </div>
  );
}

function Entwurf({ e, beiMeldung, beiFehler }: { e: EntwurfZeile } & Rueck) {
  const [laeuft, setLaeuft] = useState(false);
  async function los(art: "ja" | "nein") {
    setLaeuft(true);
    const r = art === "ja" ? await bestaetigenAktion({ id: e.id }) : await ablehnenAktion({ id: e.id });
    setLaeuft(false);
    if (r.ok) beiMeldung(art === "ja" ? `Bestätigt: ${(r as { ergebnis: string }).ergebnis}.` : "Abgelehnt. Es wurde nichts angelegt."); else beiFehler(r.fehler);
  }
  return (
    <div className="ki-entwurf">
      <div className="ki-entwurf-kopf"><span><strong>{e.was}</strong> <span className="nb">· {KI_NAME[e.ki]}{e.eigener ? "" : ` von ${e.person}`} · {datumZeit(e.zeit)}</span></span></div>
      {e.inhalt ? <pre className="ki-inhalt" aria-label="Inhalt des Entwurfs">{e.inhalt}</pre> : null}
      <div className="ss-knoepfe">
        <Ladeknopf laedt={laeuft} ladetext="Einen Moment …" onClick={() => void los("ja")}>Bestätigen</Ladeknopf>
        <button type="button" className="kn" disabled={laeuft} onClick={() => void los("nein")}>Ablehnen</button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Tab „Team“ (Owner)

function TeamTab({ daten, beiMeldung, beiFehler }: { daten: KiSeitenDaten } & Rueck) {
  const o = daten.owner!;
  async function wer(w: WerDarf) {
    const r = await werAktion({ wer: w });
    if (r.ok) beiMeldung("Gespeichert. Das gilt sofort für alle Verbindungen."); else beiFehler(r.fehler);
  }
  async function erlaubt(ki: KiArt, an: boolean) {
    const r = await erlaubteKisAktion({ ki, erlaubt: an });
    if (r.ok) beiMeldung(an ? `${KI_NAME[ki]} ist im Team erlaubt.` : `${KI_NAME[ki]} ist nicht mehr erlaubt. Bestehende Verbindungen sind sofort pausiert.`); else beiFehler(r.fehler);
  }
  async function zugang(t: TeamZeile, entziehen: boolean) {
    const r = await zugangAktion({ kontoId: t.kontoId, entzogen: entziehen });
    if (r.ok) beiMeldung(entziehen ? `KI-Zugang für ${t.name} entzogen. Laufende Verbindungen sind beendet.` : `${t.name} darf wieder eine KI verbinden.`); else beiFehler(r.fehler);
  }
  const verbunden = o.team.filter((t) => t.status === "verbunden").length;
  return (
    <section className="flaeche" aria-labelledby="ki-team">
      <div className="abschnitt-kopf"><h2 id="ki-team" className="ki-h2">Wer hat eine KI verbunden</h2><span className="nb">{verbunden} von {o.team.length} verbunden</span></div>
      <div className="zeile ki-zeile" style={{ flexWrap: "wrap", gap: 16 }}>
        <label className="ki-feld">Wer darf eine KI verbinden
          <select className="eing" value={o.wer} onChange={(e) => void wer(e.target.value as WerDarf)}>
            <option value="intern">Alle internen</option>
            <option value="extern">Auch Externe</option>
            <option value="niemand">Niemand</option>
          </select>
        </label>
        <fieldset className="ki-erlaubt"><legend className="nb">Erlaubte KIs</legend>
          {KIS.map((k) => <label key={k}><input type="checkbox" checked={o.erlaubt.includes(k)} onChange={(e) => void erlaubt(k, e.target.checked)} />{KI_NAME[k]}</label>)}
        </fieldset>
      </div>
      <div className="tabelle-huelle">
        <table className="tabelle">
          <caption className="nur-screenreader">Wer hat eine KI verbunden</caption>
          <thead><tr><th scope="col">Person</th><th scope="col">Status</th><th scope="col">KI</th><th scope="col">Letzte Nutzung</th><th scope="col">Aktionen (7 Tage)</th><th scope="col">Owner</th></tr></thead>
          <tbody>
            {o.team.map((t) => (
              <tr key={t.kontoId}>
                <td><strong>{t.name}</strong><br /><span className="nb">{t.rolle}</span></td>
                <td><Status art={t.status === "verbunden" ? "ok" : t.status === "entzogen" ? "kritisch" : t.status === "pausiert" ? "warnung" : "neutral"}>{t.status === "verbunden" ? "Verbunden" : t.status === "entzogen" ? "Zugang entzogen" : t.status === "pausiert" ? "Pausiert" : t.status === "nicht erlaubt" ? "Nicht erlaubt" : "Nicht verbunden"}</Status></td>
                <td>{t.kis.length ? t.kis.join(" + ") : "–"}</td>
                <td className="nb">{t.zuletzt ? datumZeit(t.zuletzt) : "–"}</td>
                <td>{t.aktionenWoche}</td>
                <td>{t.ich ? <span className="nb">Eigener Zugang</span> : t.status === "entzogen" ? <button type="button" className="kn" onClick={() => void zugang(t, false)}>Erlauben</button> : <button type="button" className="kn" onClick={() => void zugang(t, true)}>Zugang entziehen</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="nb ki-fuss">{o.wer === "niemand" ? "Gerade darf niemand eine KI verbinden, alle bestehenden Verbindungen sind pausiert." : o.wer === "extern" ? "Auch externe Konten dürfen eine KI verbinden, mit den Rechten der Rolle Extern (Standard: nur Social Media)." : "Alle internen Teammitglieder dürfen eine KI verbinden. Externe nicht."} Änderungen wirken sofort.</p>
    </section>
  );
}

// ------------------------------------------------------------------ Tab „Rechte“ (Owner)

function RechteTab({ daten, beiMeldung, beiFehler }: { daten: KiSeitenDaten } & Rueck) {
  const o = daten.owner!;
  const bereiche = daten.rechte;
  async function weiter(rolleId: string, rolle: string, bereich: string, stufe: KiStufe, max: KiStufe) {
    const reihe: KiStufe[] = ["keins", "lesen", "entwurf"];
    const grenze = reihe.indexOf(max);
    if (grenze <= 0) { beiFehler(`${rolle} hat selbst keinen Zugriff auf diesen Bereich, also auch keine KI.`); return; }
    const naechste = reihe[(reihe.indexOf(stufe) + 1) % (grenze + 1)] ?? "keins";
    const r = await kiRechtAktion({ rolleId, bereich, stufe: naechste });
    if (r.ok) beiMeldung(`${rolle}: ${STUFE_NAME[naechste]}`); else beiFehler(r.fehler);
  }
  return (
    <>
      <section className="flaeche" aria-labelledby="ki-rechte">
        <div className="abschnitt-kopf"><h2 id="ki-rechte" className="ki-h2">Was darf die KI je Rolle sehen?</h2><span className="nb">Feld anklicken zum Ändern.</span></div>
        <p className="nb ki-fuss" style={{ paddingTop: 0 }}>Hier legst du fest, wie viel die KI einer Rolle sehen darf: „–“ nichts, „Lesen“ nur ansehen, „Entwurf“ ansehen und etwas vorschlagen. Eine KI bekommt nie mehr als die Rolle selbst. Wenn du unsicher bist, lass es so, wie es ist.</p>
        <div className="tabelle-huelle">
          <table className="tabelle">
            <caption className="nur-screenreader">Rechte der KI je Rolle und Bereich</caption>
            <thead><tr><th scope="col">Rolle</th>{bereiche.map((b) => <th scope="col" key={b.bereich}>{b.name}</th>)}</tr></thead>
            <tbody>
              {o.rollen.map((r) => (
                <tr key={r.id}>
                  <th scope="row">{r.name}</th>
                  {bereiche.map((b) => {
                    const c = r.zellen[b.bereich] ?? { stufe: "keins" as KiStufe, max: "keins" as KiStufe };
                    return <td key={b.bereich}><button type="button" className={`ki-zelle${c.stufe === "keins" ? " aus" : ""}`} aria-label={`${r.name}, ${b.name}: ${c.stufe === "entwurf" ? "Entwurf" : c.stufe === "lesen" ? "Lesen" : "kein Zugriff"}. Klicken zum Ändern`} onClick={() => void weiter(r.id, r.name, b.bereich, c.stufe, c.max)}>{STUFE_NAME[c.stufe]}</button></td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="nb ki-fuss">Entwurf = lesen und Entwürfe anlegen, die ein Mensch bestätigt. Lesen = nur lesen. – = kein Zugriff. Gilt gleich für Claude, ChatGPT und jede andere KI.</p>
      </section>
      <section className="flaeche" aria-labelledby="ki-regeln">
        <div className="abschnitt-kopf"><h2 id="ki-regeln" className="ki-h2">Feste Regeln</h2><span className="nb">gelten für alle Rollen und alle KIs, auch für den Owner</span></div>
        {FESTE_REGELN.map((t) => <div key={t} className="zeile ki-zeile"><span className="ki-text">{t}</span><span className="nb">fest</span></div>)}
      </section>
    </>
  );
}

// ------------------------------------------------------------------ Tab „Protokoll“ (Owner)

function ProtokollTab({ daten, beiMeldung, beiFehler }: { daten: KiSeitenDaten } & Rueck) {
  const o = daten.owner!;
  const [person, setPerson] = useState("");
  const [laeuft, setLaeuft] = useState<string | null>(null);
  const personen = [...new Map(o.protokoll.map((p) => [p.kontoId, p.person])).entries()];
  const zeilen: AktionZeile[] = o.protokoll.filter((p) => !person || p.kontoId === person);
  async function entscheide(id: string, ja: boolean) {
    setLaeuft(id);
    const r = ja ? await bestaetigenAktion({ id }) : await ablehnenAktion({ id });
    setLaeuft(null);
    if (r.ok) beiMeldung(ja ? `Bestätigt: ${(r as { ergebnis: string }).ergebnis}.` : "Abgelehnt. Es wurde nichts angelegt."); else beiFehler(r.fehler);
  }
  return (
    <section className="flaeche" aria-labelledby="ki-protokoll">
      <div className="abschnitt-kopf">
        <h2 id="ki-protokoll" className="ki-h2">Protokoll ({zeilen.length})</h2>
        <label className="ki-feld" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>Person
          <select className="eing" value={person} onChange={(e) => setPerson(e.target.value)}>
            <option value="">Alle</option>
            {personen.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
      </div>
      {zeilen.length === 0 ? <Leerzustand satz="Noch hat keine KI etwas getan." /> : (
        <div className="tabelle-huelle">
          <table className="tabelle">
            <caption className="nur-screenreader">Protokoll der KI-Aktionen</caption>
            <thead><tr><th scope="col">Zeit</th><th scope="col">Wer</th><th scope="col">KI</th><th scope="col">Was die KI getan hat</th><th scope="col">Status</th></tr></thead>
            <tbody>
              {zeilen.map((p) => (
                <tr key={p.id}>
                  <td className="nb">{datumZeit(p.zeit)}</td>
                  <td>{p.person}</td>
                  <td>{KI_NAME[p.ki]}</td>
                  <td>{p.was}{p.ziel ? <><br /><span className="nb">{p.ziel}</span></> : null}</td>
                  <td>
                    <Status art={STATUS_ART(p.status)}>{STATUS_NAME[p.status] ?? p.status}</Status>
                    {p.rueckgaengig ? <RueckgaengigKnopf id={p.id} was={p.was} /> : null}
                    {p.status === "offen" ? <span className="ss-knoepfe" style={{ marginLeft: 8 }}><button type="button" className="kn" disabled={laeuft === p.id} onClick={() => void entscheide(p.id, true)}>Bestätigen</button><button type="button" className="kn" disabled={laeuft === p.id} onClick={() => void entscheide(p.id, false)}>Ablehnen</button></span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="nb ki-fuss">Jede Aktion einer KI steht hier, auch reines Lesen, egal welcher Anbieter. Einträge werden 12 Monate aufbewahrt.</p>
    </section>
  );
}

// ------------------------------------------------------------------ Tab „Automatik“

const AUTO_NAME = { auto: "Automatisch", fragen: "Fragen", aus: "Aus" } as const;

function RueckgaengigKnopf({ id, was }: { id: string; was: string }) {
  const router = useRouter();
  const toast = useMeldung();
  const [laeuft, setLaeuft] = useState(false);
  async function los() {
    setLaeuft(true);
    const r = await rueckgaengigAktion({ id });
    setLaeuft(false);
    toast(r.ok ? { text: `Zurückgenommen: ${was}` } : { text: r.fehler, art: "fehler" });
    router.refresh();
  }
  return <span style={{ marginLeft: 8 }}><Ladeknopf aria-label={`Rückgängig: ${was}`} laedt={laeuft} ladetext="Nimmt zurück …" onClick={() => void los()}>Rückgängig</Ladeknopf></span>;
}

function AutomatikTab({ daten, beiMeldung, beiFehler }: { daten: KiSeitenDaten } & Rueck) {
  const [laeuft, setLaeuft] = useState<string | null>(null);
  async function setze(werkzeug: string, stufe: "auto" | "fragen" | "aus", name: string) {
    setLaeuft(werkzeug);
    const r = await autoAktion({ werkzeug, stufe });
    setLaeuft(null);
    if (r.ok) beiMeldung(`${name}: ${AUTO_NAME[stufe]}.`); else beiFehler(r.fehler);
  }
  const aktuell = vorgabeErkennen(Object.fromEntries(daten.auto.map((a) => [a.werkzeug, a.stufe])));
  async function vorgabe(v: Vorgabe, name: string) {
    setLaeuft(`vorgabe-${v}`);
    const r = await vorgabeAktion({ vorgabe: v });
    setLaeuft(null);
    if (r.ok) beiMeldung(`Eingestellt: ${name}.`); else beiFehler(r.fehler);
  }
  async function pause(an: boolean) {
    setLaeuft("pause");
    const r = await pauseAktion({ an });
    setLaeuft(null);
    if (r.ok) beiMeldung(an ? "Alle KI-Aktionen sind pausiert." : "Pause aufgehoben."); else beiFehler(r.fehler);
  }
  function zeile(a: KiSeitenDaten["auto"][number]) {
    const optionen = a.nurFragen ? (["fragen", "aus"] as const) : (["auto", "fragen", "aus"] as const);
    return (
      <div key={a.werkzeug} className="zeile ki-zeile">
        <span className="ki-text"><strong>{a.name}</strong><span className="nb ki-info">{a.moeglich ? a.info : "Deine Rolle oder der Owner erlaubt deiner KI hier keine Entwürfe."}</span></span>
        <div role="radiogroup" aria-label={a.name} className="ki-auswahl">
          {optionen.map((st) => <button key={st} type="button" role="radio" aria-checked={a.stufe === st} disabled={!a.moeglich || laeuft === a.werkzeug} className={`ki-seg${a.stufe === st ? " an" : ""}`} onClick={() => void setze(a.werkzeug, st, a.name)}>{AUTO_NAME[st]}</button>)}
        </div>
      </div>
    );
  }
  return (
    <div className="ki-spalten">
      <div className="ki-spalte">
        {daten.pause ? <div role="status" className="meldung fehler-meldung">Alle KI-Aktionen sind pausiert. Lesen geht weiter, Änderungen und Entwürfe werden abgewiesen.</div> : null}
        <section className="flaeche" aria-labelledby="ki-schnell">
          <div className="abschnitt-kopf"><h2 id="ki-schnell" className="ki-h2">Wie selbstständig soll deine KI sein?</h2><span className="nb">{aktuell ? `Jetzt: ${VORGABEN.find((v) => v.id === aktuell)?.name}` : "Jetzt: eigene Auswahl"}</span></div>
          <p className="nb ki-fuss" style={{ paddingTop: 0 }}>Such dir eine Stufe aus, das reicht. Sie ersetzt deine Einzel-Einstellungen. Wichtige Dinge wie Senden, Veröffentlichen und Löschen fragen in jeder Stufe vorher bei dir nach.</p>
          {VORGABEN.map((v) => (
            <div key={v.id} className="zeile ki-zeile">
              <span className="ki-text"><strong>{v.name}</strong><span className="nb ki-info">{v.info}</span></span>
              <Ladeknopf laedt={laeuft === `vorgabe-${v.id}`} ladetext="Stellt ein …" aria-pressed={aktuell === v.id} disabled={aktuell === v.id} onClick={() => void vorgabe(v.id, v.name)}>{aktuell === v.id ? "Eingestellt" : "Wählen"}</Ladeknopf>
            </div>
          ))}
        </section>
        <section className="flaeche" aria-labelledby="ki-auto">
          <details>
            <summary className="abschnitt-kopf"><h2 id="ki-auto" className="ki-h2">Einzeln einstellen</h2></summary>
            <p className="nb ki-fuss" style={{ paddingTop: 0 }}>Automatisch: sofort erledigt, mit „Rückgängig“ im Protokoll. Fragen: ein Entwurf, den du bestätigst. Aus: deine KI darf es nicht. Höchstens 30 automatische Änderungen pro Stunde, danach fragt deine KI wieder.</p>
            {daten.auto.filter((a) => !a.nurFragen && !a.eigenwahl).map((a) => zeile(a))}
          </details>
        </section>
        {daten.auto.some((a) => a.eigenwahl) ? (
          <section className="flaeche" aria-labelledby="ki-eigen">
            <details>
              <summary className="abschnitt-kopf"><h2 id="ki-eigen" className="ki-h2">Nach außen, nur wenn du es einschaltest</h2></summary>
              <p className="nb ki-fuss" style={{ paddingTop: 0 }}>Posten geht nur über das HQ und nur als Owner. Standard ist „Fragen“: ein Entwurf, den du bestätigst. Auf „Automatisch“ stellst du es selbst, keine Voreinstellung tut das. Dann bringt deine KI Posts ohne dein Ja auf den Weg (geplant zum Termin in Buffer).</p>
              {daten.auto.filter((a) => a.eigenwahl).map((a) => zeile(a))}
            </details>
          </section>
        ) : null}
        <section className="flaeche" aria-labelledby="ki-immer">
          <details>
            <summary className="abschnitt-kopf"><h2 id="ki-immer" className="ki-h2">Immer mit Bestätigung</h2></summary>
            <p className="nb ki-fuss" style={{ paddingTop: 0 }}>Senden, veröffentlichen, löschen, einladen, Zugänge und Rechte: Deine KI legt nur einen Entwurf an, der erst nach deiner Bestätigung im HQ ausgeführt wird. „Automatisch“ gibt es dafür nicht. Du kannst jede Aktion auf „Aus“ stellen.</p>
            {daten.auto.filter((a) => a.nurFragen).map((a) => zeile(a))}
          </details>
        </section>
        <Zeitgesteuert />
        {daten.istOwner ? (
          <section className="flaeche" aria-labelledby="ki-pause">
            <div className="abschnitt-kopf"><h2 id="ki-pause" className="ki-h2">Notbremse</h2></div>
            <div className="zeile ki-zeile"><span className="ki-text">Alle KI-Aktionen im HQ pausieren<span className="nb ki-info">Gilt für alle Personen, sofort.</span></span><button type="button" className="kn" disabled={laeuft === "pause"} onClick={() => void pause(!daten.pause)}>{daten.pause ? "Pause aufheben" : "Alles pausieren"}</button></div>
          </section>
        ) : null}
      </div>
    </div>
  );
}

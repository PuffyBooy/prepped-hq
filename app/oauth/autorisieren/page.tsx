import { redirect } from "next/navigation";
import { LoginRahmen } from "@/components/login-rahmen";
import { kiStufen } from "@/lib/ki/einstellungen";
import { anfragePruefen, OAuthFehler, verbindenVerboten } from "@/lib/ki/oauth";
import { FESTE_REGELN, KI_BEREICHE, KI_NAME } from "@/lib/ki/regeln";
import { hatZweitenFaktor, zfaPflichtAn } from "@/lib/rechte";
import { aktuellerZugriff } from "@/lib/sitzung";
import { Zustimmung } from "./zustimmung";

export const metadata = { title: "KI verbinden" };
export const dynamic = "force-dynamic";

type Suche = Record<string, string | string[] | undefined>;
const erstes = (w: string | string[] | undefined) => (Array.isArray(w) ? w[0] : w);

/**
 * Zustimmungsseite des OAuth-Servers: Eine KI will sich mit dem HQ verbinden. Wer nicht angemeldet ist, meldet sich zuerst mit dem
 * HQ-Konto an (Passkey oder Passwort, plus 2FA) und kommt hierher zurück. Gezeigt wird, WER (welche KI) in WESSEN Namen (Name, Rolle)
 * was darf. Fehlerhafte Anfragen (falscher Client, fremde Weiterleitung) werden NIE weitergeleitet, nur hier erklärt.
 */
export default async function Autorisieren({ searchParams }: { searchParams: Promise<Suche> }) {
  const sp = await searchParams;
  const p: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(sp)) p[k] = erstes(v);

  let geprueft;
  try {
    geprueft = await anfragePruefen(p);
  } catch (f) {
    return (
      <LoginRahmen>
        <div className="feld" style={{ gap: 8 }}>
          <h1>KI verbinden</h1>
          <p className="untertitel" role="alert">{f instanceof OAuthFehler ? f.message : "Die Anfrage ist nicht gültig."}</p>
        </div>
      </LoginRahmen>
    );
  }

  const z = await aktuellerZugriff();
  if (!z) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(p)) if (v !== undefined) q.set(k, v);
    redirect(`/anmelden?weiter=${encodeURIComponent(`/oauth/autorisieren?${q.toString()}`)}`);
  }
  if ((await zfaPflichtAn()) && !hatZweitenFaktor(z)) redirect("/konto?pflicht=1");

  const { client, anfrage } = geprueft;
  // Der Name der KI stammt von der KI selbst (Registrierung ist offen): darum zeigen wir immer auch, WOHIN es nach „Erlauben“ weitergeht
  const ziel = new URL(anfrage.redirectUri);
  const zielText = ziel.protocol === "http:" || ziel.protocol === "https:" ? ziel.host : `${ziel.protocol}//${ziel.host}`;
  const verboten = await verbindenVerboten(z, client.ki);
  const stufen = await kiStufen(z);
  const darfListe = KI_BEREICHE.map((b) => ({ name: b.name, stufe: stufen[b.bereich] ?? "keins", b })).filter((x) => x.stufe !== "keins");

  return (
    <LoginRahmen>
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="feld" style={{ gap: 4 }}>
          <h1>KI verbinden</h1>
          <p className="untertitel"><strong>{client.name}</strong> ({KI_NAME[client.ki]}) möchte sich mit Prepped HQ verbinden, als <strong>{z.konto.name}</strong> ({z.konto.rolleName ?? "ohne Rolle"}).</p>
        </div>
        {verboten ? (
          <div role="alert" className="meldung fehler-meldung">{verboten}</div>
        ) : (
          <>
            <section aria-label="Was die KI darf">
              <h2 style={{ font: "600 13px var(--schrift-text), Inter, sans-serif", margin: "0 0 6px" }}>Was die KI darf</h2>
              {darfListe.length === 0 ? (
                <p className="nb" style={{ margin: 0 }}>Mit deiner Rolle darf die KI hier nichts tun.</p>
              ) : (
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {darfListe.map((x) => (
                    <li key={x.b.bereich}>{x.name}: {x.stufe === "entwurf" && x.b.entwurf ? `lesen und Entwürfe anlegen (${x.b.entwurfInfo})` : `lesen (${x.b.lesenInfo})`}</li>
                  ))}
                </ul>
              )}
            </section>
            <section aria-label="Feste Regeln">
              <h2 style={{ font: "600 13px var(--schrift-text), Inter, sans-serif", margin: "0 0 6px" }}>Das gilt immer</h2>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {FESTE_REGELN.slice(0, 4).map((r) => <li key={r}>{r}</li>)}
              </ul>
            </section>
          </>
        )}
        <p className="nb" style={{ margin: 0 }}>Nach „Erlauben“ geht es weiter zu <strong>{zielText}</strong>. Erlaube nur, wenn du diese KI gerade selbst verbinden wolltest.</p>
        <Zustimmung erlaubt={!verboten} felder={{ client_id: anfrage.clientId, redirect_uri: anfrage.redirectUri, response_type: "code", code_challenge: anfrage.challenge, code_challenge_method: "S256", resource: anfrage.ressource ?? undefined, state: anfrage.state ?? undefined }} />
        <p className="nb" style={{ margin: 0 }}>Du kannst die Verbindung jederzeit unter „KI verbinden“ trennen. Sie endet dann sofort.</p>
      </div>
    </LoginRahmen>
  );
}

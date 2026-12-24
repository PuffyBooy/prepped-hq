"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Dialog } from "@/components/dialog";
import { einladenAktion, type EinladungErgebnis } from "./aktionen";
import { EinladungErgebnisAnsicht } from "./einladung-ergebnis";

type Rolle = { id: string; schluessel: string | null; name: string };

/**
 * Einladen: Adresse, Rolle, Bereiche (schränken die Rolle ein), Ablaufdatum (für Externe Pflicht).
 * Die Mail geht nur auf diesen Klick hinaus.
 */
export function EinladenDialog({ offen, beiSchliessen, rollen, bereiche, istOwner, mailMoeglich, githubMoeglich, vorlagen }: { offen: boolean; beiSchliessen: () => void; rollen: Rolle[]; bereiche: string[]; istOwner: boolean; mailMoeglich: boolean; githubMoeglich: boolean; vorlagen: { schluessel: string; name: string }[] }) {
  const router = useRouter();
  const id = useId();
  // Owner entsteht nur per Skript; Admin vergibt nur der Owner
  const waehlbar = rollen.filter((r) => r.schluessel !== "owner" && (r.schluessel !== "admin" || istOwner));
  const [mail, setMail] = useState("");
  const [rolleId, setRolleId] = useState(waehlbar.find((r) => r.schluessel === "lesen")?.id ?? waehlbar[0]?.id ?? "");
  const [auswahl, setAuswahl] = useState<string[]>([]);
  const [bis, setBis] = useState("");
  const [mitAdresse, setMitAdresse] = useState(false);
  const [lokal, setLokal] = useState("");
  const [mitGithub, setMitGithub] = useState(false);
  const [githubName, setGithubName] = useState("");
  const [repo, setRepo] = useState("PuffyBooy/Prepped");
  const [vorlage, setVorlage] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  const [laedt, setLaedt] = useState(false);
  const [ergebnis, setErgebnis] = useState<EinladungErgebnis | null>(null);

  const extern = rollen.find((r) => r.id === rolleId)?.schluessel === "extern";

  function schliessen() {
    setMail("");
    setAuswahl([]);
    setBis("");
    setMitAdresse(false);
    setLokal("");
    setMitGithub(false);
    setGithubName("");
    setVorlage("");
    setFehler(null);
    setErgebnis(null);
    beiSchliessen();
    router.refresh();
  }

  async function absenden(e: React.FormEvent) {
    e.preventDefault();
    setFehler(null);
    setLaedt(true);
    const antwort = await einladenAktion({ mail, rolleId, bereiche: auswahl, bis: bis || undefined, postfachLokal: mitAdresse && lokal.trim() ? lokal.trim() : undefined, einrichtung: mitGithub || vorlage ? { github: mitGithub ? githubName.trim() : undefined, repo, vorlage: vorlage || undefined } : undefined });
    setLaedt(false);
    if (!antwort.ok) {
      setFehler(antwort.fehler);
      return;
    }
    setErgebnis({ link: antwort.link, mailGesendet: antwort.mailGesendet, mail: antwort.mail, gueltigTage: antwort.gueltigTage, adresse: antwort.adresse });
  }

  return (
    <Dialog
      offen={offen}
      beiSchliessen={schliessen}
      titel={ergebnis ? "Person ist eingeladen" : "Person hinzufügen"}
      fuss={
        ergebnis ? (
          <button type="button" className="kn" onClick={schliessen}>
            Fertig
          </button>
        ) : (
          <>
            <button type="button" className="kn" onClick={schliessen}>
              Abbrechen
            </button>
            <button type="submit" form={`${id}-form`} className="kn voll" disabled={laedt}>
              Hinzufügen und Link erstellen
            </button>
          </>
        )
      }
    >
      {ergebnis ? (
        <EinladungErgebnisAnsicht ergebnis={ergebnis} />
      ) : (
        <form id={`${id}-form`} onSubmit={absenden} noValidate style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {fehler ? (
            <div role="alert" className="meldung fehler-meldung">
              {fehler}
            </div>
          ) : null}
          <div className="feld">
            <label htmlFor={`${id}-mail`}>E-Mail</label>
            <input id={`${id}-mail`} className="eing" type="email" placeholder="name@beispiel.at" value={mail} onChange={(e) => setMail(e.target.value)} />
          </div>
          <div className="feld">
            <label htmlFor={`${id}-rolle`}>Rolle</label>
            <select id={`${id}-rolle`} className="eing" value={rolleId} onChange={(e) => setRolleId(e.target.value)}>
              {waehlbar.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
          <div className="feld">
            <label htmlFor={`${id}-bis`}>Zugriff bis{extern ? "" : " (optional)"}</label>
            <input id={`${id}-bis`} className="eing" type="date" value={bis} onChange={(e) => setBis(e.target.value)} required={extern} />
            {extern ? <span className="hinweis">Externe brauchen ein Ablaufdatum. Danach sperrt sich das Konto selbst.</span> : null}
          </div>
          {mailMoeglich ? (
            <div className="feld">
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <input type="checkbox" checked={mitAdresse} onChange={(e) => setMitAdresse(e.target.checked)} />
                Gleich eine Adresse @prepped.at anlegen
              </label>
              {mitAdresse ? (
                <>
                  <label className="nur-screenreader" htmlFor={`${id}-lokal`}>Adresse vor dem @</label>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <input id={`${id}-lokal`} className="eing" placeholder="mia" maxLength={40} value={lokal} onChange={(e) => setLokal(e.target.value)} style={{ maxWidth: 180 }} />
                    <span>@prepped.at</span>
                  </div>
                  <span className="hinweis">Das Postfach entsteht, sobald die Person ihr Konto anlegt. Die Einrichtungs-Mail geht an die Adresse oben.</span>
                </>
              ) : null}
            </div>
          ) : null}
          <div className="feld">
            <label style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <input type="checkbox" checked={mitGithub} onChange={(e) => setMitGithub(e.target.checked)} />
              Auch bei GitHub einladen
            </label>
            {mitGithub ? (
              <>
                <label htmlFor={`${id}-gh`}>GitHub-Benutzername</label>
                <input id={`${id}-gh`} className="eing" placeholder="zB mia-muster" maxLength={39} value={githubName} onChange={(e) => setGithubName(e.target.value)} style={{ maxWidth: 240 }} />
                <label htmlFor={`${id}-repo`}>Repository</label>
                <select id={`${id}-repo`} className="eing" value={repo} onChange={(e) => setRepo(e.target.value)} style={{ maxWidth: 240 }}>
                  <option value="PuffyBooy/Prepped">PuffyBooy/Prepped (App)</option>
                  <option value="PuffyBooy/prepped-hq">PuffyBooy/prepped-hq (HQ)</option>
                </select>
                <span className="hinweis">
                  {githubMoeglich ? "Die Einladung geht raus, sobald die Person ihr HQ-Konto angelegt hat. Sie darf Pull Requests öffnen, die Freigabe bleibt bei dir." : "GITHUB_EINLADUNG_TOKEN ist am Server noch nicht gesetzt. Du bekommst dann einen Hinweis und lädst die Person bei GitHub selbst ein."}
                </span>
              </>
            ) : null}
            <label htmlFor={`${id}-vorlage`}>Start-Aufgabe mit fertigem Claude-Auftrag</label>
            <select id={`${id}-vorlage`} className="eing" value={vorlage} onChange={(e) => setVorlage(e.target.value)} style={{ maxWidth: 320 }}>
              <option value="">Keine</option>
              {vorlagen.map((v) => (
                <option key={v.schluessel} value={v.schluessel}>
                  {v.name}
                </option>
              ))}
            </select>
            {vorlage && !mitGithub ? <span className="hinweis">Die Aufgabe nennt das Repository „{repo}“. Ohne GitHub-Einladung muss die Person dort schon Zugriff haben.</span> : null}
          </div>
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend style={{ fontWeight: 600, marginBottom: 6 }}>Bereiche einschränken (optional)</legend>
            <p className="nb" style={{ margin: "0 0 6px" }}>
              Leer = alles, was die Rolle darf. Mit Auswahl nur diese Bereiche, nie mehr als die Rolle erlaubt.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px" }}>
              {bereiche.map((b) => (
                <label key={b} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <input type="checkbox" checked={auswahl.includes(b)} onChange={(e) => setAuswahl(e.target.checked ? [...auswahl, b] : auswahl.filter((x) => x !== b))} />
                  {b}
                </label>
              ))}
            </div>
          </fieldset>
        </form>
      )}
    </Dialog>
  );
}

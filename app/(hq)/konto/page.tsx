import { Seitenkopf } from "@/components/seitenkopf";
import { Seitenrahmen } from "@/components/seitenrahmen";
import { darf, zfaPflichtAn } from "@/lib/rechte";
import { meineSignaturen } from "@/lib/postfach/adressen";
import { zugriffOderAnmelden } from "@/lib/sitzung";
import { PasskeyBereich } from "./passkey-bereich";
import { SignaturBereich } from "./signatur-bereich";
import { ZfaBereich } from "./zfa-bereich";

export const metadata = { title: "Mein Konto" };
export const dynamic = "force-dynamic";

// Nur die Anmeldung wird verlangt, nicht die 2FA-Pflicht: Hierher führt die Pflicht ja gerade (lib/sitzung.ts).
export default async function MeinKonto({ searchParams }: { searchParams: Promise<{ pflicht?: string }> }) {
  const z = await zugriffOderAnmelden();
  const { pflicht } = await searchParams;
  const pflichtAn = await zfaPflichtAn();
  const habeZweiten = z.konto.zweiFaktorAn || z.konto.passkeys > 0;
  const signaturen = darf(z, "postfach", "lesen") ? await meineSignaturen(z) : [];
  const muss = pflichtAn && !habeZweiten;
  return (
    <Seitenrahmen seite="Mein Konto">
      <Seitenkopf
        titel="Mein Konto"
        satz={muss || pflicht ? "Der Owner verlangt 2FA für alle. Richte sie jetzt ein, dann geht es weiter." : "Sicherheit für dein Team-Konto: 2FA und Passkeys."}
      />
      <div className="inhalt">
        <section className="flaeche" aria-labelledby="konto-daten" style={{ padding: 14 }}>
          <h2 id="konto-daten" style={{ font: "700 14px var(--schrift-titel), 'Inter Tight', sans-serif", marginBottom: 6 }}>
            {z.konto.name}
          </h2>
          <p className="nb" style={{ margin: 0 }}>
            {z.konto.email} · Rolle {z.konto.rolleName ?? "ohne Rolle"}
            {z.konto.bis ? ` · Zugang bis ${new Intl.DateTimeFormat("de-AT", { timeZone: "Europe/Vienna", dateStyle: "medium" }).format(z.konto.bis)}` : ""}
          </p>
        </section>
        {signaturen.length ? <SignaturBereich signaturen={signaturen} /> : null}
        <ZfaBereich aktiv={z.konto.zweiFaktorAn} pflicht={pflichtAn} />
        <PasskeyBereich />
      </div>
    </Seitenrahmen>
  );
}

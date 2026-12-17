/** Eine H1 + ein Satz, der sagt, was gerade wichtig ist (Regel 1 aus entwurf/UEBERSICHT.md). */
export function Seitenkopf({ titel, satz }: { titel: string; satz: string }) {
  return (
    <div className="seitenkopf">
      <h1>{titel}</h1>
      <p>{satz}</p>
    </div>
  );
}

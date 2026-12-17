# .dc.html Format (Design Component) – Regeln

Eine Datei = ein Artboard: `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>…</title>
<script src="./support.js"></script></head><body><x-dc><helmet>…</helmet> MARKUP </x-dc>
<script type="text/x-dc" data-dc-script data-props='{…}'> class Component extends DCLogic { … } </script></body></html>`

## Rules that bite (jede scheitert lautlos)
- `<script src="./support.js"></script>` exakt so lassen.
- Jedes nicht-leere Element schließen, jedes Attribut quoten. Keine selbstschließenden Nicht-void-Tags.
- `<helmet><style>` nur für Seitenbasics, Klassen und a/a:hover; sonst inline `style="…"`.
- `{{hole}}` ist NUR ein gepunkteter Lookup in renderVals() (`{{ user.name }}`, `{{ $index }}`, Literale wie
  `{{ true }}`). NIE ein Ausdruck (`{{ a + b }}`, `{{ !x }}`, `{{ fn() }}` scheitern lautlos). Alles in
  renderVals() berechnen und unter Namen zurückgeben.
- Attribute: `x="literal"` → String; `x="{{ path }}"` → roher Wert (Zahl, Funktion, Bool); `x="a {{p}} b"` →
  interpolierter String. `class`/`for` werden automatisch zu className/htmlFor.
- Events: ganze-Wert-Attribute in JSX-camelCase: `onClick="{{ pick }}"`, `onChange="{{ tippen }}"`,
  `onDragStart`, `onDragOver`, `onDrop`, `onInput`, `onKeyDown` (am Element, NICHT global) – die Funktion kommt aus
  renderVals(). Pro Listeneintrag: in renderVals `items: xs.map(x => ({...x, pick: () => this.setState({picked: x.id})}))`
  und im `<sc-for>` `onClick="{{ item.pick }}"`.
- Kontrollfluss: `<sc-if value="{{ cond }}" hint-placeholder-val="{{ true }}">…</sc-if>` (kein else: zweites
  sc-if mit Gegen-Flag aus renderVals). `<sc-for list="{{ items }}" as="item" hint-placeholder-count="3">` mit
  `{{ item.x }}` und `{{ $index }}`. hint-* IMMER setzen.
- Bedingtes Styling in Schleifen: pro Eintrag in renderVals vorberechnen (z.B. `bg`, `cls`) und binden
  (`style="background: {{item.bg}}"` oder `class="{{item.cls}}"`). Style-Holes nur für Live-/State-Werte.
- Logic-Klasse: klassisches JS, kein TypeScript, kein import/export, `class Component extends DCLogic`.
  this.props, this.state/setState, React-Lifecycle (componentDidMount…), aber KEIN render().
- Inputs: `value="{{entwurf}}" onChange="{{tippen}}"` mit `tippen: (e) => this.setState({entwurf: e.target.value})`.
  Checkbox: `checked="{{a.fertig}}" onChange="{{a.umschalten}}"`. Select: `<select value="{{x}}" onChange="{{f}}"><option value="a">A</option></select>`.
- Overlay-Klick-Schließen: Hintergrund `onClick="{{zu}}"`, Dialog `onClick="{{stopp}}"` mit `stopp: (e) => e.stopPropagation()`.
- Kind-Komponenten: `<dc-import name="Nav" aktiv="chat" hint-size="232px,900px"></dc-import>` (nie selbstschließend).
- Links zwischen Artboards: `<a href="Chat.dc.html">` – den `<a>` selbst als Knopf stylen (kein <button> im <a>).
- Alle UI ist Markup, nie per Script gebaut (kein innerHTML, appendChild, kein eigenes window.X).
- Kein Netzwerk außer Google-Fonts-Link im helmet. Keine Emojis (Icons: inline-SVG mit stroke, aria-hidden).
- Keine `<iframe>`, `<object>`, `<embed>`. Keine globalen keydown-Handler.
- data-props: einfach gequotet `data-props='{"$preview":{"width":1440,"height":1000}}'`. In JSON-Strings: `&amp;` für &, `&#39;` für '.
- Text im Markup: `&amp;` für & schreiben. Umlaute/„“/– direkt als UTF-8 ok.
- Text, den Betrachter selbst umschreiben, steht wörtlich im Markup (nicht als Prop).
- Diagramme (Kästen mit Linien) aus einzelnen platzierten Elementen bauen (absolut positionierte divs +
  dünne Linien-divs), nicht als ein großes <svg>. Kleine Sparklines/Balken als inline-SVG sind ok.
- Seite (PAGE): fluide Wurzel, keine feste px-Breite, max-width-Container, bei Handybreite umbrechen;
  Menü + Inhalt als `flex-wrap: wrap` Reihe, Inhalt `flex: 999 1 560px; min-width: 0`. Menü nie sticky/100vh.
- Barrierefreiheit: Kontrast 4.5:1 auch für kleine graue Texte (var(--mu) ist ok), echte Buttons/Links/Labels,
  kein onClick auf div/span außer dem Overlay-Hintergrund.
- Tabellen: echte `<table>`, eine `<thead>`-Zeile mit `<th scope="col">` (erste Zeile mit width in %), dann
  `<tbody>`; kein colspan/rowspan; `border-collapse: separate; border-spacing: 0`; Linien auf Zellen, eine Seite.
  Wenn gefiltert/sortiert wird, dürfen Zeilen per sc-for kommen. display nie auf table-Teilen setzen,
  Inhalt einer Zelle in ein inneres Element legen.

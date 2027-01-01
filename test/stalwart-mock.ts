/**
 * Nachgebauter Stalwart für Tests (JMAP). Kennt nur, was lib/integrationen/stalwart.ts aufruft. Merkt sich alle Aufrufe und
 * verhält sich so, wie die Dokumentation es beschreibt (stalw.art/docs/ref/…). KEIN Beweis, dass der echte Server so antwortet.
 */
type Methode = [string, Record<string, unknown>, string];
export type Aufgezeichnet = { url: string; authorization: string | null; aufrufe: Methode[] };

export function neuerStalwartMock(opt: { eingang?: Record<string, unknown>[]; konten?: string[]; ablehnen?: number; routen?: { name: string }[] } = {}) {
  const aufrufe: Aufgezeichnet[] = [];
  const domains = [{ id: "d1", name: "prepped.at" }];
  const konten: { id: string; name: string; aliases: Record<string, unknown>; credentials: Record<string, unknown> }[] = [];
  const gesendet: Record<string, unknown>[] = [];
  let naechste = 1;

  const handler = async (url: string, init?: RequestInit): Promise<Response> => {
    const auth = (init?.headers as Record<string, string> | undefined)?.authorization ?? null;
    if (opt.ablehnen) return new Response("no", { status: opt.ablehnen });
    if (url.endsWith("/.well-known/jmap")) {
      return Response.json({ accounts: Object.fromEntries((opt.konten ?? konten.map((k) => k.id)).map((id) => [id, {}])) });
    }
    const body = JSON.parse(String(init?.body)) as { methodCalls: Methode[] };
    aufrufe.push({ url, authorization: auth, aufrufe: body.methodCalls });
    const antworten = body.methodCalls.map(([name, args, tag]): [string, Record<string, unknown>, string] => {
      switch (name) {
        case "x:Domain/get": return [name, { list: domains }, tag];
        case "x:Account/set": {
          const create = args.create as Record<string, Record<string, unknown>> | undefined;
          if (create) {
            const r: Record<string, unknown> = {};
            for (const [k, v] of Object.entries(create)) {
              if (konten.some((x) => x.name === v.name)) return [name, { notCreated: { [k]: { type: "alreadyExists" } } }, tag];
              const id = `acc${naechste++}`;
              konten.push({ id, name: String(v.name), aliases: {}, credentials: {} });
              r[k] = { id };
            }
            return [name, { created: r }, tag];
          }
          const update = args.update as Record<string, Record<string, unknown>>;
          for (const [id, felder] of Object.entries(update)) {
            const k = konten.find((x) => x.id === id);
            if (!k) return [name, { notUpdated: { [id]: { type: "notFound" } } }, tag];
            // Wie der echte Server: Listen sind Objekte mit Positionen als Schlüssel; Arrays lehnt er ab, Pfade ("aliases/1") ändern einen Eintrag
            for (const [feld, wert] of Object.entries(felder)) {
              if (Array.isArray(wert)) return [name, { notUpdated: { [id]: { type: "invalidPatch", description: `Invalid value for object property [${feld}]` } } }, tag];
              const [kopf, schluessel] = feld.split("/");
              if (kopf !== "aliases" && kopf !== "credentials") continue;
              const ziel = k[kopf];
              if (schluessel === undefined) k[kopf] = wert as Record<string, unknown>;
              else if (wert === null) delete ziel[schluessel];
              else ziel[schluessel] = wert;
            }
          }
          return [name, { updated: Object.fromEntries(Object.keys(update).map((i) => [i, null])) }, tag];
        }
        case "x:Account/get": return [name, { list: (args.ids as string[]).map((id) => ({ id, aliases: konten.find((k) => k.id === id)?.aliases ?? {}, credentials: konten.find((k) => k.id === id)?.credentials ?? {} })) }, tag];
        case "x:MtaRoute/get": return [name, { list: opt.routen ?? [] }, tag];
        case "x:MtaRoute/set": return [name, { created: { neu: { id: "route1" } } }, tag];
        case "x:MtaOutboundStrategy/set": return [name, { updated: { singleton: null } }, tag];
        // Wie angenommen beim echten Server: Konten außerhalb der Sitzung des Schlüssels sind nicht lesbar
        case "Mailbox/get": if (opt.konten && !opt.konten.includes(String(args.accountId))) return ["error", { type: "accountNotFound" }, tag]; return [name, { list: [{ id: "mb-in", role: "inbox" }, { id: "mb-dr", role: "drafts" }, { id: "mb-se", role: "sent" }] }, tag];
        case "Email/changes": return [name, { created: (opt.eingang ?? []).map((m) => m.id) }, tag];
        case "Email/query": return [name, { ids: (opt.eingang ?? []).map((m) => m.id) }, tag];
        case "Email/get": return [name, { state: "s2", list: (opt.eingang ?? []).map((m) => ({ mailboxIds: { "mb-in": true }, ...m })) }, tag];
        case "Identity/get": return [name, { list: [] }, tag];
        case "Identity/set": return [name, { created: { neu: { id: "ident1" } } }, tag];
        case "Email/set": gesendet.push((args.create as Record<string, Record<string, unknown>>).mail!); return [name, { created: { mail: { id: "mail-neu" } } }, tag];
        case "EmailSubmission/set": return [name, { created: { senden: { id: "sub1" } } }, tag];
        default: return ["error", { type: "unknownMethod", description: name }, tag];
      }
    });
    return Response.json({ methodResponses: antworten });
  };
  return { handler, aufrufe, konten, gesendet };
}

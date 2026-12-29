import { describe, expect, it } from "vitest";
import { freigegebenerPostAusstellen, GraphqlBuffer, BufferFehler, type PostMedium } from "./buffer";

const env = { BUFFER_TOKEN: "t", BUFFER_ORGANISATION: "org1" } as unknown as NodeJS.ProcessEnv;
const post = (medien: PostMedium[], kanal: "instagram" | "tiktok" = "instagram") => freigegebenerPostAusstellen({ postId: "p", nummer: 1, titel: "T", text: "Text", hashtags: "#a", format: "reel", geplantFuer: new Date("2026-12-23T17:00:00Z"), kanal, medien });
const bild = (n: number): PostMedium => ({ url: `https://team.example/api/social-medien/x${n}`, name: `bild${n}.png`, mime: "image/png", art: "foto" });
const video: PostMedium = { url: "https://team.example/api/social-medien/v", name: "reel.mp4", mime: "video/mp4", art: "video" };

function client(uploadStatus = 200) {
  const aufrufe: { url: string; body: Record<string, unknown> }[] = [];
  let n = 0;
  const http = async (url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    aufrufe.push({ url, body });
    if (url.includes("uploads")) return uploadStatus === 200 ? Response.json({ id: `a${++n}`, status: "ready" }) : new Response("{}", { status: uploadStatus });
    if (String(body.query).includes("channels")) return Response.json({ data: { channels: [{ id: "c1", service: "instagram", name: "ig" }, { id: "c2", service: "tiktok", name: "tt" }] } });
    return Response.json({ data: { createPost: { post: { id: "buf1" } } } });
  };
  return { c: new GraphqlBuffer(env, http), aufrufe };
}
const mutation = (a: { body: Record<string, unknown> }[]) => (a.find((x) => String(x.body.query).includes("createPost"))!.body.variables as { input: Record<string, unknown> }).input;

describe("Buffer: Medien", () => {
  it("Text ohne Medien: keine Hochladung, leere Asset-Liste, automatisches Posten zum festen Termin", async () => {
    const { c, aufrufe } = client();
    expect((await c.planen(post([]))).bufferId).toBe("buf1");
    expect(aufrufe.some((a) => a.url.includes("uploads"))).toBe(false);
    const i = mutation(aufrufe);
    expect(i).toMatchObject({ assets: [], schedulingType: "automatic", mode: "customScheduled", dueAt: "2026-12-23T17:00:00.000Z" });
    expect(i.metadata).toBeUndefined();
  });
  it("Karussell: mehrere Bilder in Reihenfolge, Instagram als Beitrag", async () => {
    const { c, aufrufe } = client();
    await c.planen(post([bild(1), bild(2), bild(3)]));
    const i = mutation(aufrufe);
    expect(i.assets).toEqual([{ image: { id: "a1" } }, { image: { id: "a2" } }, { image: { id: "a3" } }]);
    expect(i.metadata).toEqual({ instagram: { type: "post", shouldShareToFeed: true } });
    const up = aufrufe.filter((a) => a.url.includes("uploads"));
    expect(up).toHaveLength(3);
    expect(up[0]?.body).toMatchObject({ url: bild(1).url, metadata: { filename: "bild1.png", organizationId: "org1" } });
  });
  it("Video: Instagram als Reel; TikTok bekommt keine Instagram-Angaben", async () => {
    const a1 = client(); await a1.c.planen(post([video]));
    expect(mutation(a1.aufrufe)).toMatchObject({ assets: [{ video: { id: "a1" } }], metadata: { instagram: { type: "reel" } } });
    const a2 = client(); await a2.c.planen(post([video], "tiktok"));
    expect(mutation(a2.aufrufe).metadata).toBeUndefined();
  });
  it("Fehler beim Hochladen werden klar gemeldet und nichts wird geplant", async () => {
    for (const status of [202, 422, 502, 403]) {
      const { c, aufrufe } = client(status);
      await expect(c.planen(post([video]))).rejects.toBeInstanceOf(BufferFehler);
      expect(aufrufe.some((a) => String(a.body.query ?? "").includes("createPost"))).toBe(false);
    }
  });
  it("ohne Organisations-ID gehen keine Medien, Text schon", async () => {
    const c = new GraphqlBuffer({ BUFFER_TOKEN: "t" } as unknown as NodeJS.ProcessEnv, async (u, i) => (String(i?.body).includes("channels") ? Response.json({ data: { channels: [{ id: "c1", service: "instagram" }] } }) : Response.json({ data: { createPost: { post: { id: "b" } } } })));
    await expect(c.planen(post([bild(1)]))).rejects.toThrow(/BUFFER_ORGANISATION/);
    await expect(c.planen(post([]))).resolves.toEqual({ bufferId: "b" });
  });
});

describe("Buffer: Zahlen zu veröffentlichten Posts", () => {
  const knoten = (id: string, dienst: string, sentAt: string, metrics: { type: string; value: number }[] | null) => ({ node: { id, text: `Text ${id}`, sentAt, channelService: dienst, metricsUpdatedAt: "2026-12-22T09:00:00Z", metrics } });
  it("liest alle Seiten, ordnet Dienste zu und überspringt unbekannte Kanäle und Posts vor dem Stichtag", async () => {
    const aufrufe: Record<string, unknown>[] = [];
    const http = async (_u: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { variables: Record<string, unknown> };
      aufrufe.push(body.variables);
      if (!body.variables.after) return Response.json({ data: { posts: { edges: [knoten("a", "instagram", "2026-12-21T11:00:00Z", [{ type: "views", value: 21 }, { type: "reactions", value: 3 }]), knoten("b", "mastodon", "2026-12-21T11:00:00Z", null)], pageInfo: { hasNextPage: true, endCursor: "c1" } } } });
      return Response.json({ data: { posts: { edges: [knoten("c", "linkedin", "2026-12-20T06:00:00Z", [{ type: "impressions", value: 4 }]), knoten("d", "tiktok", "2026-10-01T06:00:00Z", null)], pageInfo: { hasNextPage: false, endCursor: null } } } });
    };
    const liste = await new GraphqlBuffer(env, http).gesendetePosts(new Date("2026-12-01T00:00:00Z"));
    expect(liste.map((p) => [p.bufferId, p.kanal, p.zahlen?.aufrufe])).toEqual([["a", "instagram", 21], ["c", "linkedin", 4]]);
    expect(aufrufe).toHaveLength(2);
    expect(aufrufe[0]).toMatchObject({ input: { organizationId: "org1", filter: { status: ["sent"] } } });
  });
  it("fehlt dem Schlüssel das Recht Insights lesen, sagt die Meldung, was zu tun ist", async () => {
    const c = new GraphqlBuffer(env, async () => Response.json({ errors: [{ message: "Missing required scope: insightsRead" }] }));
    await expect(c.gesendetePosts(new Date())).rejects.toThrow(/Insights lesen/);
  });
  it("ohne BUFFER_ORGANISATION: klare Fehlermeldung", async () => {
    const c = new GraphqlBuffer({ BUFFER_TOKEN: "t" } as unknown as NodeJS.ProcessEnv, async () => Response.json({}));
    await expect(c.gesendetePosts(new Date())).rejects.toBeInstanceOf(BufferFehler);
  });
});

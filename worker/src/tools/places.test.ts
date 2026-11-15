import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findNotablePlaces, MAX_WIKI_CALLS } from "./places";

let origin = 0;
/** Unique coordinates per test: results are cached per location. */
const nextLat = () => ++origin;

function fakeWikipedia(opts: { candidates: number; endless?: boolean; failPageviews?: boolean }) {
  const calls = { total: 0, geosearch: 0, pageviews: 0, details: 0 };
  vi.stubGlobal("fetch", async (_url: string, init: { body: URLSearchParams }) => {
    calls.total++;
    const q = init.body;
    const reply = (body: unknown) => new Response(JSON.stringify(body));
    if (q.get("generator") === "geosearch") {
      calls.geosearch++;
      return reply({
        query: {
          pages: Array.from({ length: opts.candidates }, (_, i) => ({
            title: `Place ${i}`, length: i, coordinates: [{ lat: 1, lon: 1, dist: i }],
          })),
        },
      });
    }
    const pages = q.get("titles")!.split("|").map((title) => ({ title }));
    if (q.get("prop") === "pageviews") {
      calls.pageviews++;
      if (opts.failPageviews) return new Response("", { status: 500 });
      return reply({
        query: { pages: pages.map((p) => ({ ...p, pageviews: { a: 100 + Number(p.title.slice(6)) } })) },
        ...(opts.endless ? { continue: { pvipcontinue: "x" } } : {}),
      });
    }
    calls.details++;
    return reply({ query: { pages: pages.map((p) => ({ ...p, extract: "A place." })) } });
  });
  return calls;
}

describe("Places call cap", () => {
  beforeEach(() => void vi.spyOn(console, "warn").mockImplementation(() => {}));
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("stays under Cloudflare's 50 with room for the other agents", () => {
    expect(MAX_WIKI_CALLS).toBe(32);
  });

  it("never exceeds the cap when continuation would run on", async () => {
    const calls = fakeWikipedia({ candidates: 500, endless: true });
    const places = await findNotablePlaces(nextLat(), 0);
    expect(calls.total).toBeLessThanOrEqual(MAX_WIKI_CALLS);
    expect(places.length).toBeGreaterThan(0);
  });

  it("holds on a tiled search of a small town", async () => {
    const calls = fakeWikipedia({ candidates: 500, endless: true });
    await findNotablePlaces(nextLat(), 0, { radiusM: 50000 });
    expect(calls.geosearch).toBe(13);
    expect(calls.total).toBeLessThanOrEqual(MAX_WIKI_CALLS);
  });

  it("still fetches descriptions after ranking uses its share", async () => {
    const calls = fakeWikipedia({ candidates: 500, endless: true });
    const places = await findNotablePlaces(nextLat(), 0);
    expect(calls.details).toBeGreaterThan(0);
    expect(places.every((p) => p.summary === "A place.")).toBe(true);
  });

  it("ranks the longest articles, not the nearest", async () => {
    const calls = fakeWikipedia({ candidates: 500 });
    const places = await findNotablePlaces(nextLat(), 0, { limit: 1, radiusM: 10000 });
    expect(places[0].distanceM).toBe(499);
    expect(calls.pageviews).toBe(4);
  });

  it("ranks everything when the budget is ample", async () => {
    const calls = fakeWikipedia({ candidates: 120 });
    const places = await findNotablePlaces(nextLat(), 0, { limit: 5, radiusM: 10000 });
    expect(places[0].title).toBe("Place 119");
    expect(calls.total).toBe(5);
  });

  it("counts retries and still reports a genuine upstream failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const calls = fakeWikipedia({ candidates: 100, failPageviews: true });
    await expect(findNotablePlaces(nextLat(), 0, { radiusM: 10000 })).rejects.toThrow(/pageview batches failed/);
    expect(calls.total).toBe(5);
  });
});

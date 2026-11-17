import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./destination", () => ({ runDestinationAgent: async () => null }));
vi.mock("./climate", () => ({ runClimateAgent: async () => null }));
vi.mock("./food", () => ({ runFoodAgent: async () => null }));
const curated = vi.hoisted(() => ({ places: [] as any[] }));
vi.mock("./places", () => ({ runPlacesAgent: async () => curated.places }));

import { runPipeline, PipelineEvent } from "../pipeline";
import { runComposer } from "./compose";
import { planRewrite } from "./rewrite";
import { mechanicalChecks } from "./critic";

const place = (title: string, latitude = 0, longitude = 0) =>
  ({ title, latitude, longitude, category: "landmark", why: "", distanceM: 0 }) as any;
const brief = (over = {}) =>
  ({ destination: "Lisbon", destinationCity: "Lisbon", durationDays: 2, travelMonth: null, budget: null,
     partySize: null, pace: "relaxed", interests: [], constraints: [], ...over }) as any;
const base = { name: "Lisbon", country: "Portugal", latitude: 0, longitude: 0 } as any;

/** Plays back replies in order, recording prompts; an Error is thrown. */
function fakeAi(...replies: any[]) {
  const prompts: string[] = [];
  const ai = { run: async (_m: string, o: any) => {
    prompts.push(o.messages[1].content);
    if (replies.length === 0) throw new Error("unexpected model call");
    const r = replies.shift();
    if (r instanceof Error) throw r;
    return { response: r };
  } } as any;
  return { ai, prompts };
}
const text = { days: [{ day: 1, title: "One", order: [], note: "n" }, { day: 2, title: "Two", order: [], note: "n" }] };
const clean = { defects: [] };
const bad = (title: string, severity = "blocking") =>
  ({ defects: [{ severity, day: 1, issue: `${title} is an area.`, place: title }] });

async function run(ai: any, b = brief()) {
  const events: PipelineEvent[] = [];
  const result = await runPipeline(ai, { kind: "brief", brief: b, place: base }, (e) => events.push(e));
  return { result, events };
}
const titles = (r: any) => r.itinerary.days.flatMap((d: any) => d.places.map((p: any) => p.title));

beforeEach(() => {
  curated.places = ["A", "Area", "C", "D", "E"].map((t, i) => place(t, i / 1000));
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("rewrite on a blocking defect", () => {
  it("drops the stop, backfills, tells the composer why and reports approval", async () => {
    const { ai, prompts } = fakeAi(text, bad("Area"), text, clean);
    const { result, events } = await run(ai);
    expect(titles(result).sort()).toEqual(["A", "C", "D", "E"]);
    expect(prompts[2]).toContain("Area is an area.");
    expect(result.critique).toMatchObject({ approved: true, rewrite: { dropped: ["Area"], outcome: "kept" } });
    expect(result.places.map((p) => p.title)).not.toContain("Area");
    expect(events).toContainEqual(expect.objectContaining({ agent: "critic", summary: "approved after rewrite" }));
  });

  it("rewrites at most once and keeps remaining faults marked", async () => {
    const { ai, prompts } = fakeAi(text, bad("Area"), text, bad("C"));
    const { result } = await run(ai);
    expect(prompts).toHaveLength(4);
    expect(result.critique!.approved).toBe(false);
    expect(result.critique!.rewrite!.outcome).toBe("discarded");
    expect(titles(result)).toContain("Area");
  });

  it.each([["clean", clean], ["warnings only", bad("Area", "warning")]])("does nothing when %s", async (_l, verdict) => {
    const { ai, prompts } = fakeAi(text, verdict);
    const { result } = await run(ai);
    expect(prompts).toHaveLength(2);
    expect(result.critique!.rewrite).toBeUndefined();
  });

  it("keeps the marked draft if the rewrite fails", async () => {
    const { result } = await run(fakeAi(text, bad("Area"), new Error("quota")).ai);
    expect(result.critique!.approved).toBe(false);
    expect(titles(result)).toContain("Area");
  });

  it("never reads a failed second review as approval", async () => {
    const { result } = await run(fakeAi(text, bad("Area"), text, new Error("quota")).ai);
    expect(result.critique!.approved).toBe(false);
    expect(result.critique!.rewrite!.outcome).toBe("discarded");
  });

  it("does not trade a bad stop for an empty day", async () => {
    curated.places = [place("A"), place("Area", 0.001)];
    const { result } = await run(fakeAi(text, bad("Area"), text, clean).ai);
    expect(result.critique!.approved).toBe(false);
    expect(result.itinerary!.days).toHaveLength(2);
  });

  it("ignores a fault naming a stop that is not in the plan", async () => {
    const { result } = await run(fakeAi(text, bad("Atlantis"), text, clean).ai);
    expect(result.critique!.defects.every((d) => !d.place)).toBe(true);
    expect(titles(result).sort()).toEqual(["A", "Area", "C", "D"]);
  });

  it("does not attempt a plan with no stops left", () => {
    const only = [place("Area")];
    const itinerary = { days: [{ day: 1, title: "", note: "", places: only, travelKm: 0 }], unscheduledDays: 0 } as any;
    const defects = [{ severity: "blocking", day: 1, issue: "x", place: "Area" }] as any;
    expect(planRewrite(itinerary, { defects, approved: false, judged: true }, only)).toBeNull();
  });
});

describe("planRewrite on rule-check faults", () => {
  const day = (n: number, places: any[], travelKm = 0) => ({ day: n, title: "", note: "", places, travelKm });

  it("drops the outlier from a day that is too spread out", () => {
    const places = [place("A"), place("B", 0.01), place("Far", 1)];
    const itinerary = { days: [day(1, places, 111)], unscheduledDays: 0 } as any;
    const defects = mechanicalChecks(itinerary, brief({ pace: "moderate" }), null);
    expect(planRewrite(itinerary, { defects, approved: false, judged: true }, places)!.dropped).toEqual(["Far"]);
  });

  it("collapses a repeated stop instead of removing the place", () => {
    const a = place("A"), b = place("B");
    const itinerary = { days: [day(1, [a, b]), day(2, [a])], unscheduledDays: 0 } as any;
    const defects = mechanicalChecks(itinerary, brief(), null);
    const plan = planRewrite(itinerary, { defects, approved: false, judged: true }, [a, b, a])!;
    expect(plan.places.map((p) => p.title)).toEqual(["A", "B"]);
    expect(plan.dropped).toEqual([]);
  });
});

describe("spreading places over days", () => {
  it.each([[7, 10, 7], [7, 3, 3], [2, 10, 2]])("%i days with %i places fills %i", async (days, count, filled) => {
    const places = Array.from({ length: count }, (_, i) => place(`P${i}`, i / 1000));
    const it = await runComposer(fakeAi({}).ai, brief({ durationDays: days, pace: "packed" }), base, places, null);
    expect(it!.days).toHaveLength(filled);
    expect(it!.days.every((d) => d.places.length > 0)).toBe(true);
    expect(it!.unscheduledDays).toBe(days - filled);
  });
});

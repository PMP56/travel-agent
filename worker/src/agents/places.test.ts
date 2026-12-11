import { describe, expect, it, vi } from "vitest";

const found = vi.hoisted(() => ({ candidates: [] as any[] }));
vi.mock("../tools/places", () => ({
  findNotablePlaces: async () => found.candidates,
  radiusForPopulation: () => 10000,
}));

import { minimumKept, runPlacesAgent } from "./places";

const brief = { interests: [], constraints: [], pace: null, durationDays: 4 } as any;
const denver = { name: "Denver", country: "United States", latitude: 0, longitude: 0, population: 700000 } as any;

describe("places selection", () => {
  it("requires fewer places when there are few candidates", () => {
    expect([1, 4, 13, 30].map(minimumKept)).toEqual([1, 2, 6, 6]);
  });

  it("sends the minimum to the model, so an empty list is not a valid answer", async () => {
    found.candidates = Array.from({ length: 30 }, (_, i) => ({ title: `Place ${i}`, summary: "", distanceM: 0 }));
    const run = vi.fn(async (_model: string, _options: any) => ({
      response: { keep: [{ index: 3, category: "museum", why: "art" }] },
    }));

    const kept = await runPlacesAgent({ run } as any, brief, denver);

    expect(run.mock.calls[0][1].response_format.json_schema.properties.keep.minItems).toBe(6);
    expect(kept.map((p) => p.title)).toEqual(["Place 3"]);
  });
});

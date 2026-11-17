import { describe, expect, it } from "vitest";
import { readNarratives } from "./narrative";

const day = (n: unknown, title = "Old town") => ({ day: n, title, order: [0], note: "Walk." });

describe("readNarratives", () => {
  it.each([
    ["the schema", { days: [day(1)] }],
    ["a bare array", [day(1)]],
    ["another wrapper key", { itinerary: [day(1)] }],
    ["nested wrappers", { plan: { days: [day(1)] } }],
    ["days keyed by number", { days: { "1": { title: "Old town", order: [0], note: "Walk." } } }],
    ["days keyed by name", { "Day 1": { title: "Old town", order: [0], note: "Walk." } }],
    ["a string day", { days: [day("Day 1")] }],
    ["string indices", { days: [{ ...day(1), order: ["0"] }] }],
    ["no day number", { days: [{ title: "Old town", order: [0], note: "Walk." }] }],
    ["alternative field names", { days: [{ day: 1, theme: "Old town", places: [0], description: "Walk." }] }],
    ["counting from zero", { days: [day(0)] }],
  ])("accepts %s", (_label, raw) => {
    expect(readNarratives(raw, 1).get(1)).toEqual({ title: "Old town", order: [0], note: "Walk." });
  });

  it.each([null, undefined, "text", 4, {}, { days: [] }])("returns nothing for %s", (raw) => {
    expect(readNarratives(raw, 2).size).toBe(0);
  });

  it("does not guess positions when the count is wrong", () => {
    expect(readNarratives({ days: [{ title: "A" }] }, 2).size).toBe(0);
  });

  it("ignores days outside the trip", () => {
    expect([...readNarratives({ days: [day(1), day(9)] }, 2).keys()]).toEqual([1]);
  });
});

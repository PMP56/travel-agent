import { afterEach, expect, it, vi } from "vitest";
import { getDestinationGuide } from "./wikivoyage";

afterEach(() => vi.unstubAllGlobals());

it("shares one guide fetch between callers wanting different lengths", async () => {
  let calls = 0;
  vi.stubGlobal("fetch", async (_u: string, init: { body: URLSearchParams }) => {
    calls++;
    return new Response(JSON.stringify(init.body.get("list") === "search"
      ? { query: { search: [{ title: "Testville" }] } }
      : { query: { pages: [{ title: "Testville", extract: `Intro\n== Eat ==\n${"x".repeat(5000)}` }] } }));
  });
  const [short, long] = await Promise.all([
    getDestinationGuide("Testville"),
    getDestinationGuide("Testville", { maxSectionChars: 4500 }),
  ]);
  expect(calls).toBe(2); // one search, one extract
  expect(short!.sections.Eat).toHaveLength(1200);
  expect(long!.sections.Eat).toHaveLength(4500);
});

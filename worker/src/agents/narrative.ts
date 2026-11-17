/**
 * Reading the composer's answer.
 *
 * JSON Mode does not guarantee the schema, and reading only the exact shape
 * turned any near-miss into a silent "Paris day 1" with no note. This accepts
 * the same content in the nearby shapes a model produces.
 */

export interface Narrative {
  title: string;
  order: number[];
  note: string;
}

const LIST_KEYS = ["days", "itinerary", "plan", "schedule"];

function dayNumberOf(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return Math.round(value);
  if (typeof value === "string") {
    const match = /\d+/.exec(value);
    if (match) return Number(match[0]);
  }
  return null;
}

function firstText(source: any, keys: string[], max: number): string {
  for (const key of keys) {
    const value = source?.[key];
    if (typeof value === "string" && value.trim()) return value.trim().slice(0, max);
  }
  return "";
}

/** A list of day entries, whatever it was wrapped in. */
function dayEntries(raw: any, depth = 0): { entry: any; day: number | null }[] {
  if (!raw || typeof raw !== "object" || depth > 2) return [];

  if (Array.isArray(raw)) {
    return raw
      .filter((e) => e && typeof e === "object")
      .map((entry) => ({ entry, day: dayNumberOf(entry.day ?? entry.dayNumber ?? entry.day_number) }));
  }

  for (const key of LIST_KEYS) {
    const inner = dayEntries(raw[key], depth + 1);
    if (inner.length > 0) return inner;
  }

  // { "1": {...} } or { "Day 1": {...} }
  return Object.entries(raw)
    .filter(([key, v]) => /^(day[\s_-]*)?\d+$/i.test(key) && v && typeof v === "object")
    .map(([key, entry]) => ({ entry, day: dayNumberOf(key) }));
}

export function readNarratives(raw: unknown, dayCount: number): Map<number, Narrative> {
  const entries = dayEntries(raw);
  const out = new Map<number, Narrative>();

  const numbered = entries.filter((e) => e.day !== null);
  // Counting from zero is only unambiguous when day 0 is present.
  const shift = numbered.some((e) => e.day === 0) ? 1 : 0;
  // Position is trusted only when nothing is numbered and the count matches.
  const positional = numbered.length === 0 && entries.length === dayCount;

  entries.forEach(({ entry, day }, i) => {
    const number = positional ? i + 1 : day === null ? null : day + shift;
    if (number === null || number < 1 || number > dayCount || out.has(number)) return;

    const order = entry.order ?? entry.places ?? entry.indices;
    out.set(number, {
      title: firstText(entry, ["title", "theme", "name"], 60),
      order: Array.isArray(order)
        ? order
            .map((n: unknown) => (typeof n === "string" && /^\d+$/.test(n.trim()) ? Number(n) : n))
            .filter((n: unknown): n is number => typeof n === "number")
        : [],
      note: firstText(entry, ["note", "notes", "description"], 220),
    });
  });

  return out;
}

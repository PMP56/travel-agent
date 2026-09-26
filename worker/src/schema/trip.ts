/**
 * The TripBrief is v2's central object: the structured intent behind a request.
 * Every agent reads it; the UI renders it as editable chips; editing one field
 * re-runs only the agents that depend on it.
 */

export interface TripBrief {
  /** As the user said it — shown in the UI. May be a region: "Patagonia". */
  destination: string;
  /**
   * A specific city to anchor geocoding on. Geocoders are city-oriented, so
   * "Patagonia" alone resolves to Patagonia, Arizona. Null when `destination`
   * is already a city.
   */
  destinationCity: string | null;
  durationDays: number | null;
  travelMonth: string | null;
  budget: { amount: number; currency: string } | null;
  partySize: number | null;
  pace: TripPace | null;
  interests: string[];
  constraints: string[];
}

export type TripPace = "relaxed" | "moderate" | "packed";

const PACES: TripPace[] = ["relaxed", "moderate", "packed"];

export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

/**
 * The JSON Schema handed to Workers AI `response_format`.
 *
 * Deliberately FLAT with sentinel values instead of nulls or nested objects:
 * Cloudflare does not guarantee JSON Mode compliance and fails harder on
 * complex schemas, so unknowns come back as "" or 0 and are normalised below.
 */
export const TRIP_BRIEF_JSON_SCHEMA = {
  type: "object",
  properties: {
    destination: { type: "string" },
    destinationCity: { type: "string" },
    durationDays: { type: "number" },
    travelMonth: { type: "string" },
    budgetAmount: { type: "number" },
    budgetCurrency: { type: "string" },
    partySize: { type: "number" },
    pace: { type: "string" },
    interests: { type: "array", items: { type: "string" } },
    constraints: { type: "array", items: { type: "string" } },
  },
  required: [
    "destination", "destinationCity", "durationDays", "travelMonth", "budgetAmount",
    "budgetCurrency", "partySize", "pace", "interests", "constraints",
  ],
} as const;


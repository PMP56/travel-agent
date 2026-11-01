import { runStructured } from "../utils/structured";
import { TripBrief } from "../schema/trip";
import { Itinerary } from "./compose";
import { ClimateGuidance } from "./climate";
import { placesPerDay } from "../tools/cluster";

/**
 * Agent 8 — Critic.
 *
 * Asks one question of a finished itinerary: would a competent human travel
 * agent sign this off?
 *
 * Two passes, split the same way as everywhere else. Arithmetic faults —
 * distance, density, duplicates, empty days — are found in code, because they
 * are facts and a model asked to check them will sometimes agree that 40km is
 * a pleasant stroll. The model is used only for judgement a calculation cannot
 * make: whether an entry is really a place, whether an order makes sense,
 * whether a note contradicts the weather.
 */

/** A day's walking beyond this is not a day out, it is a route march. */
const MAX_COMFORTABLE_DAY_KM = 12;
const MAX_STRENUOUS_DAY_KM = 20;

export type DefectSeverity = "blocking" | "warning";

export interface Defect {
  severity: DefectSeverity;
  day: number | null;
  issue: string;
}

export interface Critique {
  defects: Defect[];
  /** True when nothing blocking was found. */
  approved: boolean;
}

/** Facts, not opinions — these are computed, never asked. */
function mechanicalChecks(
  itinerary: Itinerary,
  brief: TripBrief,
  climate: ClimateGuidance | null
): Defect[] {
  const defects: Defect[] = [];
  const allowance = placesPerDay(brief.pace);

  for (const day of itinerary.days) {
    if (day.travelKm > MAX_STRENUOUS_DAY_KM) {
      defects.push({
        severity: "blocking",
        day: day.day,
        issue: `${day.travelKm}km between stops — not walkable in a day, and the stops are too far apart to be one itinerary.`,
      });
    } else if (day.travelKm > MAX_COMFORTABLE_DAY_KM) {
      defects.push({
        severity: "warning",
        day: day.day,
        issue: `${day.travelKm}km between stops; needs transit rather than walking.`,
      });
    }

    if (day.places.length > allowance + 1) {
      defects.push({
        severity: "warning",
        day: day.day,
        issue: `${day.places.length} stops on a ${brief.pace ?? "moderate"} day (expected about ${allowance}).`,
      });
    }

    if (day.places.length === 0) {
      defects.push({ severity: "blocking", day: day.day, issue: "Day has no places." });
    }
  }

  // A place scheduled twice is always a mistake.
  const seen = new Map<string, number>();
  for (const day of itinerary.days) {
    for (const place of day.places) {
      const first = seen.get(place.title);
      if (first !== undefined) {
        defects.push({
          severity: "blocking",
          day: day.day,
          issue: `${place.title} already appears on day ${first}.`,
        });
      } else {
        seen.set(place.title, day.day);
      }
    }
  }

  if (itinerary.unscheduledDays > 0) {
    defects.push({
      severity: "warning",
      day: null,
      issue: `${itinerary.unscheduledDays} of ${brief.durationDays} days have nothing scheduled — too few places were found for a trip this long.`,
    });
  }

  if (climate && climate.comfortRating <= 2) {
    defects.push({
      severity: "warning",
      day: null,
      issue: `Conditions in ${climate.normals.month} are hard for sightseeing (comfort ${climate.comfortRating}/5); the plan should lean indoors.`,
    });
  }

  return defects;
}

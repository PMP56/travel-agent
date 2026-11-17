import { Itinerary } from "./compose";
import { Critique } from "./critic";
import { CuratedPlace } from "./places";
import { centroidOf, haversineKm } from "../tools/cluster";

/**
 * What to do about a blocking defect — decided in code, so a rewrite can only
 * remove real stops and never add one.
 */

/** Day totals past this are the critic's blocking distance fault. */
const DISTANCE_ISSUE = /km between stops/;

export interface RewritePlan {
  places: CuratedPlace[];
  dropped: string[];
  issues: string[];
}

/** Null when nothing is blocking, or when fixing it would leave no stops. */
export function planRewrite(
  itinerary: Itinerary,
  critique: Critique,
  places: CuratedPlace[]
): RewritePlan | null {
  const blocking = critique.defects.filter((d) => d.severity === "blocking");
  if (blocking.length === 0) return null;

  const drop = new Set<string>();
  for (const defect of blocking) {
    if (defect.place) {
      // A stop listed twice is a duplicate to collapse, not a bad place.
      if (!/already appears/.test(defect.issue)) drop.add(defect.place);
      continue;
    }
    if (DISTANCE_ISSUE.test(defect.issue)) {
      const day = itinerary.days.find((d) => d.day === defect.day);
      if (!day || day.places.length < 2) continue;
      // The stop farthest from the rest of its day is what stretches it.
      const distance = (p: CuratedPlace) =>
        haversineKm(p, centroidOf(day.places.filter((q) => q !== p)));
      const outlier = day.places.reduce((far, p) => (distance(p) > distance(far) ? p : far));
      drop.add(outlier.title);
    }
  }

  const seen = new Set<string>();
  const kept = places.filter((p) => {
    if (drop.has(p.title) || seen.has(p.title)) return false;
    seen.add(p.title);
    return true;
  });
  if (kept.length === 0) return null;

  return { places: kept, dropped: [...drop], issues: blocking.map((d) => d.issue) };
}

/**
 * Keep a rewrite only if it is measurably better. If its model review failed,
 * the original's judged faults were never rechecked, so it cannot count as
 * cleared. A rewrite that empties more days is not an improvement either.
 */
export function isBetter(
  before: { critique: Critique; itinerary: Itinerary },
  after: { critique: Critique; itinerary: Itinerary }
): boolean {
  const count = (c: Critique) => c.defects.filter((d) => d.severity === "blocking").length;
  return (
    (after.critique.judged || !before.critique.judged) &&
    after.itinerary.unscheduledDays <= before.itinerary.unscheduledDays &&
    count(after.critique) < count(before.critique)
  );
}

"""Score live runs on four separate outcomes, from files written by run_parser.py.

  finished    the stream ended with a plan that has an itinerary
  every_day   finished, and every requested day has at least one stop
  critic      finished, the model review ran, and nothing blocking was found
  on_time     finished within the R5 target of 30 s, as timed by the client

Each is counted over ALL requests, so a run that never finished counts against
all four. A finished run is not a full plan: Bangkok on 21 November finished and
passed Critic with one day filled out of seven.

Usage: python3 score_pipeline.py results.json [more.json ...]
"""
import argparse
import json

OUTCOMES = ["finished", "every_day", "critic", "on_time"]


def score(run, target_seconds):
    done = next((e for e in run["events"] if e["e"].get("type") == "complete"), None)
    result = done["e"]["result"] if done else {}
    itinerary = result.get("itinerary") or {}
    critique = result.get("critique") or {}
    days = itinerary.get("days") or []
    # No trip length in the request means there is no number of days to miss.
    wanted = (result.get("brief") or {}).get("durationDays") or len(days)
    seconds = done["t"] / 1000 if done else None

    finished = bool(days)
    return {
        "id": run["id"],
        "destination": (run.get("brief") or {}).get("destination"),
        "days": f"{len(days)}/{wanted}" if finished else "-",
        "seconds": seconds,
        "finished": finished,
        "every_day": finished and len(days) >= wanted and all(d["places"] for d in days),
        "critic": finished and critique.get("approved") is True and critique.get("judged") is not False,
        "on_time": finished and seconds <= target_seconds,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--target-seconds", type=float, default=30, help="R5 target")
    parser.add_argument("files", nargs="+")
    args = parser.parse_args()

    rows = [score(run, args.target_seconds) for f in args.files for run in json.load(open(f))]
    print(f"{'id':>3} {'destination':<14}{'days':>6}{'sec':>7}  " + "  ".join(OUTCOMES))
    for r in rows:
        sec = f"{r['seconds']:.1f}" if r["seconds"] is not None else "-"
        marks = "  ".join(("yes" if r[k] else "no").ljust(len(k)) for k in OUTCOMES)
        print(f"{r['id']:>3} {str(r['destination']):<14}{r['days']:>6}{sec:>7}  {marks}")
    print()
    for k in OUTCOMES:
        print(f"{k:<10} {sum(r[k] for r in rows)}/{len(rows)}")
    print(f"{'all four':<10} {sum(all(r[k] for k in OUTCOMES) for r in rows)}/{len(rows)}")


if __name__ == "__main__":
    main()

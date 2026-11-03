"""Send labeled requests through the deployed /api/v2/stream and record every SSE event.

Each request is a full live plan (intake + specialists), so it costs Workers AI quota:
roughly 900 neurons while Places fails, about 1,450 once the whole pipeline runs.

Usage: python3 run_parser.py <api_base> <first_id> <last_id> <out.json>
Then:  python3 score_parser.py <out.json>
"""
import json
import subprocess
import sys
import time

base, first, last, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
here = __file__.rsplit("/", 1)[0]
labels = [x for x in json.load(open(here + "/parser_labels.json")) if first <= x["id"] <= last]

results = []
for i, item in enumerate(labels):
    if i:
        time.sleep(15)  # the worker allows 5 plans a minute per client
    t0 = time.time()
    events = []
    proc = subprocess.Popen(
        ["curl", "-sN", "--max-time", "120", "-X", "POST", base + "/api/v2/stream",
         "-H", "Content-Type: application/json",
         "--data", json.dumps({"message": item["request"]})],
        stdout=subprocess.PIPE, text=True)
    for line in proc.stdout:
        if line.startswith("data: "):
            events.append({"t": round((time.time() - t0) * 1000), "e": json.loads(line[6:])})
    proc.wait()
    brief = next((e["e"]["brief"] for e in events if e["e"].get("type") == "brief"), None)
    results.append({"id": item["id"], "brief": brief, "events": events})
    status = {e["e"]["agent"]: e["e"]["type"].split(":")[1] for e in events if e["e"].get("agent")}
    print(item["id"], "brief" if brief else "NO BRIEF", status, flush=True)

json.dump(results, open(out, "w"), indent=1)
print("saved", out)

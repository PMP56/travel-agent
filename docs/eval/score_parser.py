"""Score parser output against parser_labels.json. Usage: python3 score_parser.py results.json
results.json: [{"id":..,"brief":{...TripBrief...},"ms":..}, ...] as written by run_parser.py."""
import json,sys,unicodedata
L={x["id"]:x for x in json.load(open(__file__.rsplit("/",1)[0]+"/parser_labels.json"))}
R=json.load(open(sys.argv[1]))
F=["destination","durationDays","travelMonth","budget","partySize","pace"]
def norm(s): return unicodedata.normalize("NFKD",s).encode("ascii","ignore").decode().lower().strip()
def same(f,gold,got):
    if gold is None: return got is None
    if got is None: return False
    if f=="destination": return norm(gold) in norm(got) or norm(got) in norm(gold)
    if f=="budget": return got.get("amount")==gold["amount"] and str(got.get("currency","")).upper()==gold["currency"]
    return got==gold
tot=ok=un=unok=0; rows=[]
for r in R:
    g=L[r["id"]]; b=r.get("brief") or {}
    for f in F:
        good=same(f,g[f],b.get(f)); tot+=1; ok+=good
        if g[f] is None: un+=1; unok+=good
        if not good: rows.append((r["id"],f,g[f],b.get(f)))
print(json.dumps({"requests":len(R),"fields":tot,"field_accuracy":round(ok/tot,3),"unspecified":un,"unspecified_left_blank":round(unok/un,3) if un else None,"errors":rows},indent=1,default=str))

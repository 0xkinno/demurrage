#!/usr/bin/env python3
"""Reading a Jupiter custody account and append decoded fields to a JSONL file (probe Q3)."""
import json, sys, time, base64, struct, urllib.request
CUSTODY = sys.argv[1]; OUT = sys.argv[2]; N = int(sys.argv[3]); GAP = float(sys.argv[4])
RPC = "https://api.mainnet-beta.solana.com"
OFF = {"assets": 214, "funding": 262, "jump": 352}
def get():
    body = json.dumps({"jsonrpc":"2.0","id":1,"method":"getAccountInfo","params":[CUSTODY,{"encoding":"base64"}]}).encode()
    r = json.load(urllib.request.urlopen(urllib.request.Request(RPC, body, {"Content-Type":"application/json"}), timeout=30))["result"]
    d = base64.b64decode(r["value"]["data"][0])
    fo, owned, locked = struct.unpack_from("<QQQ", d, OFF["assets"])
    cum = int.from_bytes(d[OFF["funding"]:OFF["funding"]+16], "little")
    last = struct.unpack_from("<q", d, OFF["funding"]+16)[0]
    mn, mx, tg, tu = struct.unpack_from("<QQQQ", d, OFF["jump"])
    return {"t": time.time(), "slot": r["context"]["slot"], "cum": cum, "last_update": last, "owned": owned, "locked": locked, "min": mn, "max": mx, "target": tg, "tutil": tu}
with open(OUT, "a") as f:
    for _ in range(N):
        try: f.write(json.dumps(get()) + "\n"); f.flush()
        except Exception as e: f.write(json.dumps({"err": str(e), "t": time.time()}) + "\n")
        time.sleep(GAP)

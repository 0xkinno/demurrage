#!/usr/bin/env python3
"""Probe Q2: our accrued borrow fee (size * (I_now - snapshot) / 1e9) vs Jupiter's own API figure."""
import json,base64,struct,time,urllib.request,sys
A="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
def b58(b):
    pad=len(b)-len(b.lstrip(b"\0")); n=int.from_bytes(b,"big"); out=""
    while n: n,r=divmod(n,58); out=A[r]+out
    return "1"*pad+out
def get(url):
    return json.load(urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":"probe"}),timeout=30))
def rpc(m,p):
    r=urllib.request.Request("https://api.mainnet-beta.solana.com",json.dumps({"jsonrpc":"2.0","id":1,"method":m,"params":p}).encode(),{"Content-Type":"application/json"})
    return json.load(urllib.request.urlopen(r,timeout=60))["result"]
def custody(key):
    d=base64.b64decode(rpc("getAccountInfo",[key,{"encoding":"base64"}])["value"]["data"][0])
    owned,locked=struct.unpack_from("<QQ",d,222); cum=int.from_bytes(d[262:278],"little"); last=struct.unpack_from("<q",d,278)[0]
    mn,mx,tg,tu=struct.unpack_from("<QQQQ",d,352); return dict(owned=owned,locked=locked,cum=cum,last=last,mn=mn,mx=mx,tg=tg,tu=tu)
def idx(c,now):
    u=c["locked"]*10**9//c["owned"]; t=c["tu"]
    r=(c["mn"]*10**9+(c["tg"]-c["mn"])*u*10**9//t) if u<=t else (c["tg"]*10**9+(c["mx"]-c["tg"])*(u-t)*10**9//(10**9-t))
    return c["cum"]+r*max(0,now-c["last"])//(10_000*31_536_000)
ps=json.load(open("fixtures/accounts/live_positions.json")); rows=[]
for p in ps:
    d=base64.b64decode(p["data"]); owner=b58(d[8:40]); col=b58(d[104:136]); size=struct.unpack_from("<Q",d,161)[0]; snap=int.from_bytes(d[185:201],"little")
    api=[x for x in get(f"https://perps-api.jup.ag/v1/positions?walletAddress={owner}")["dataList"] if x["positionPubkey"]==p["pubkey"]]
    if not api: continue
    now=int(time.time()); c=custody(col); i=idx(c,now)
    ours=size*(i-snap)//10**9  # size is 1e6 USD, result in 1e6 USD
    theirs=int(api[0]["borrowFees"]); rows.append((p["pubkey"],size/1e6,ours,theirs))
    print(p["pubkey"][:8],"size",size/1e6,"ours(1e6)",ours,"api(1e6)",theirs,"diff",ours-theirs,"diff_bps_of_size",(ours-theirs)/size*1e4 if size else 0)
json.dump(rows,open("data/golden_probe.json","w"))

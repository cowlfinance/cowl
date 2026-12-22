#!/usr/bin/env python3
"""Puts $COWL live on cowl.pw, from the CA and the buy link, in one command.

  python3 golive.py 0xCA https://buy-link       the token launched: check it on-chain, wire the site, deploy, check cowl.pw
  python3 golive.py --staking 0xSTAKING         staking for it is deployed: check it points at the CA, wire it, deploy
  python3 golive.py --reset                     back to "launches soon" (no CA, no buy link, no staking)
  add --no-deploy to only write cowl/js/config.js (to look at it locally first)
  add --force to go on although the token's symbol is not COWL or its decimals are not 18

It never signs or sends a transaction, and never needs a key: it only reads the chain and deploys the site.
"""
import json
import pathlib
import re
import subprocess
import sys
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent
SITE = ROOT / "cowl"
CFG = SITE / "js" / "config.js"
RECORD = ROOT / "launch" / "live.json"
CHAIN_ID = 4663
RPCS = ["https://robinhood.drpc.org", "https://robinhood-rpc.publicnode.com"]
EXPLORER = "https://robinhoodchain.blockscout.com"
LOCK = "0xded1d1e9ae71777b7f5bffb53b01a984959c333d"
ADDR = re.compile(r"0x[0-9a-fA-F]{40}")
T0 = time.time()


def say(msg):
    print(f"[{time.time() - T0:5.1f}s] {msg}", flush=True)


def stop(msg):
    print(f"\nSTOPPED: {msg}\nNothing was deployed.", file=sys.stderr)
    sys.exit(1)


def rpc(method, params):
    last = None
    for url in RPCS:
        try:
            body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}).encode()
            req = urllib.request.Request(url, body, {"content-type": "application/json", "user-agent": "cowl-golive"})
            with urllib.request.urlopen(req, timeout=15) as r:
                j = json.load(r)
            if "error" in j:
                raise RuntimeError(j["error"])
            return j["result"]
        except Exception as e:  # try the next RPC
            last = e
    raise RuntimeError(f"{method} failed on every RPC: {last}")


def call(to, selector):
    return rpc("eth_call", [{"to": to, "data": selector}, "latest"])


def as_text(hexdata):
    b = bytes.fromhex(hexdata[2:])
    if len(b) >= 64 and int.from_bytes(b[:32], "big") == 32:  # ABI string
        n = int.from_bytes(b[32:64], "big")
        return b[64 : 64 + n].decode("utf-8", "replace")
    return b[:32].rstrip(b"\0").decode("utf-8", "replace")  # bytes32 tokens


def as_int(hexdata):
    return int(hexdata, 16) if hexdata not in ("0x", "") else 0


def as_addr(hexdata):
    return "0x" + hexdata[-40:].lower() if len(hexdata) >= 42 else ""


def set_line(src, key, value):
    """Sets `key: '...'` in config.js, leaving its comment; the key must occur once."""
    pat = re.compile(rf"(\b{key}: )'[^']*'")
    hits = pat.findall(src)
    if len(hits) != 1:
        stop(f"config.js has {len(hits)} '{key}:' lines, expected 1")
    return pat.sub(lambda m: f"{m.group(1)}'{value}'", src, count=1)


def section(src, start, end):
    a = src.index(start)
    b = src.index(end, a)
    return a, b


def write_config(**vals):
    src = CFG.read_text()
    backup = ROOT / "launch" / "config.before-golive.js"
    backup.parent.mkdir(exist_ok=True)
    backup.write_text(src)
    a, b = section(src, "  contracts: {", "\n  },")
    contracts = src[a:b]
    for k in ("COWL", "staking"):
        if k in vals:
            contracts = set_line(contracts, k, vals[k])
    src = src[:a] + contracts + src[b:]
    if "buy" in vals:
        src = set_line(src, "buy", vals["buy"])
    CFG.write_text(src)
    check = subprocess.run(["node", "--check", str(CFG)], capture_output=True, text=True)
    if check.returncode:
        CFG.write_text(backup.read_text())
        stop("config.js did not parse after the change, so it was put back: " + check.stderr)
    say("cowl/js/config.js: " + ", ".join(f"{k} = {v or '(empty)'}" for k, v in vals.items()))


def current(key):
    # read it from the contracts section only: testRun also has a COWL line (the pre-launch test token)
    src = CFG.read_text()
    a, b = section(src, "  contracts: {", "\n  },")
    m = re.search(rf"\b{key}: '([^']*)'", src[a:b])
    return m.group(1) if m else ""


def deploy(expect):
    say("deploying cowl.pw (vercel --prod) …")
    p = subprocess.run(["vercel", "deploy", "--prod", "--yes"], cwd=SITE, capture_output=True, text=True, timeout=240)
    out = (p.stdout + p.stderr).strip()
    urls = re.findall(r"https://[a-z0-9-]+\.vercel\.app", out)
    if p.returncode:
        print(out[-1500:], file=sys.stderr)
        stop("vercel deploy failed (config.js is already written: run again to retry)")
    say("deployed " + (urls[-1] if urls else "") + ", checking cowl.pw serves it …")
    for i in range(12):
        try:
            u = f"https://cowl.pw/js/config.js?t={int(time.time())}"
            with urllib.request.urlopen(urllib.request.Request(u, headers={"cache-control": "no-cache", "user-agent": "cowl-golive"}), timeout=10) as r:
                live = r.read().decode()
            if all(v in live for v in expect):
                say("cowl.pw is live with it")
                return True
        except Exception as e:
            if i == 11:
                say(f"could not read cowl.pw from here ({e})")
        time.sleep(3)
    say("cowl.pw did not show the change yet: open https://cowl.pw and reload")
    return False


def check_token(ca, force):
    if rpc("eth_chainId", []) != hex(CHAIN_ID):
        stop("the RPC is not Robinhood Chain")
    if len(rpc("eth_getCode", [ca, "latest"])) <= 2:
        stop(f"no contract at {ca} on Robinhood Chain: is this the right CA, and is it on chain {CHAIN_ID}?")
    name, symbol = as_text(call(ca, "0x06fdde03")), as_text(call(ca, "0x95d89b41"))
    decimals, supply = as_int(call(ca, "0x313ce567")), as_int(call(ca, "0x18160ddd"))
    say(f"token: {name} ({symbol}), {decimals} decimals, supply {supply / 10**decimals:,.0f}")
    try:
        o = as_addr(call(ca, "0x8da5cb5b"))
        say("owner(): " + ("none (zero address)" if int(o, 16) == 0 else o))
    except Exception:
        say("owner(): the token has none")
    if symbol.strip().lstrip("$").upper() != "COWL" and not force:
        stop(f"the token's symbol is '{symbol}', not COWL. If that is right, run again with --force")
    if decimals != 18 and not force:
        stop(f"the token has {decimals} decimals; the site reads amounts as 18. Run again with --force only if you are sure")
    return {"name": name, "symbol": symbol, "decimals": decimals, "supply": str(supply)}


def check_buy(link):
    u = urllib.parse.urlparse(link)
    if u.scheme != "https" or not u.netloc or any(c in link for c in "'\"\\<> "):
        stop("the buy link must be a plain https:// link")
    host = u.netloc.lower()
    say("buy link: " + link + ("" if host.endswith("ponsfamily.com") else f"   (note: on {host}, not ponsfamily.com)"))


def main(argv):
    flags = {a for a in argv if a.startswith("--")}
    args = [a for a in argv if not a.startswith("--")]
    no_deploy, force = "--no-deploy" in flags, "--force" in flags

    if "--reset" in flags:
        write_config(COWL="", staking="", buy="")
        RECORD.unlink(missing_ok=True)
        if not no_deploy:
            deploy(["COWL: ''"])
        return

    if "--staking" in flags:
        if len(args) != 1 or not ADDR.fullmatch(args[0]):
            stop("usage: golive.py --staking 0xSTAKING")
        st, ca = args[0].lower(), current("COWL").lower()
        if not ca:
            stop("set the token first: golive.py 0xCA https://buy-link")
        if len(rpc("eth_getCode", [st, "latest"])) <= 2:
            stop(f"no contract at {st}")
        got = as_addr(call(st, "0x72f702f3")), as_addr(call(st, "0xd1af0c7d"))
        if got != (ca, ca):
            stop(f"that staking contract stakes {got[0]} and pays {got[1]}, not the $COWL CA {ca}")
        say(f"staking {st} stakes and pays $COWL, owner {as_addr(call(st, '0x8da5cb5b'))}")
        write_config(staking=st)
        rec = json.loads(RECORD.read_text()) if RECORD.exists() else {}
        rec.update(staking=st, stakingAt=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()))
        RECORD.write_text(json.dumps(rec, indent=2) + "\n")
        if not no_deploy:
            deploy([st])
        f = ROOT / "contracts" / "deploy" / f"launch-{ca}.json"
        if f.exists():
            say("publishing the staking source on Sourcify …")
            subprocess.run(["./verify.sh", f"deploy/{f.name}"], cwd=ROOT / "contracts")
        say("done")
        return

    if len(args) != 2:
        stop(__doc__)
    ca, link = args
    if not ADDR.fullmatch(ca):
        stop(f"'{ca}' is not an 0x address")
    ca = ca.lower()
    check_buy(link)
    info = check_token(ca, force)
    write_config(COWL=ca, buy=link)
    RECORD.write_text(json.dumps({"ca": ca, "buy": link, **info, "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}, indent=2) + "\n")
    if not no_deploy:
        deploy([ca, link])
    say("done. $COWL is wired " + ("in cowl/js/config.js (not deployed: --no-deploy)" if no_deploy else "on cowl.pw") + ":")
    print(f"""
  token     {EXPLORER}/token/{ca}
  buy       {link}

  Staking for it, when you want it (one transaction from your own wallet):
    1. open  http://127.0.0.1:8766/?token={ca}&lock={LOCK}
       (start the page with: cd contracts/deploy && python3 serve.py)
    2. connect your wallet, deploy CowlStaking, then fund rewards on the same page
    3. tell Claude the staking address, or run:  python3 golive.py --staking 0xSTAKING
""")


if __name__ == "__main__":
    main(sys.argv[1:])

"""Writes the addresses in deploy/deployed.json into ../cowl/js/config.js.

Run:  python3 wire_site.py
Then redeploy the site (vercel deploy --prod in ../cowl).
"""
import json
import pathlib
import re

here = pathlib.Path(__file__).parent
out = json.loads((here / "deploy" / "deployed.json").read_text())["out"]
cfg = here.parent / "cowl" / "js" / "config.js"
src = cfg.read_text()
for key in ("COWL", "staking", "lock", "governor", "vesting"):
    if key not in out:
        continue
    addr = out[key]["address"]
    assert re.fullmatch(r"0x[0-9a-fA-F]{40}", addr), addr
    src, n = re.subn(rf"(\n    {key}: )'[^']*'", rf"\g<1>'{addr}'", src, count=1)
    assert n == 1, f"no {key} line in config.js"
    print(f"{key:9} {addr}")
cfg.write_text(src)
print("config.js updated")

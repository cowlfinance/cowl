"""Writes deploy/artifacts.js (the bytecode the wallet deploy page sends) from forge's out/.

Run after `forge build`:  python3 build_artifacts.py
"""
import json
import pathlib

here = pathlib.Path(__file__).parent
names = ["Cowl", "CowlStaking", "CowlLock", "CowlGovernor", "CowlVesting"]
art = {n: {"bytecode": json.loads((here / "out" / f"{n}.sol" / f"{n}.json").read_text())["bytecode"]["object"]} for n in names}
(here / "deploy" / "artifacts.js").write_text(
    "/* generated from out/ by forge build (solc 0.8.30, cancun, 200 runs). Do not edit. */\n"
    "window.ARTIFACTS = " + json.dumps(art) + ";\n"
)
print("artifacts.js:", ", ".join(f"{n} {len(a['bytecode']) // 2 - 1} bytes" for n, a in art.items()))

"""Runs the scripts written by export_cases.mjs with pysamos and compares every particle with the page's engine.

    PYTHONPATH=<samos>/python python tests/compare_with_pysamos.py <folder> [number of processes]

Both use the same random numbers, so the paths have to agree and not only their statistics.
"""

import json
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

TOLERANCE = 1e-6          # rounding errors grow with time, because particles that collide move apart exponentially


def compare(script):
    name, folder = script.stem, script.parent
    env = dict(os.environ, OMP_NUM_THREADS="1", PYTHONDONTWRITEBYTECODE="1")
    run = subprocess.run([sys.executable, script.name], cwd=folder, env=env, capture_output=True, text=True)
    if run.returncode:
        return name, False, "the script failed: " + (run.stderr.strip().splitlines() or ["?"])[-1]
    page, samos, start = (json.loads((folder / f"{name}{end}.json").read_text()) for end in ("-page", "-end", ""))
    box = np.array(page["box"]["lengths"]) if page["box"]["periodic"] else np.full(3, np.inf)
    get = lambda c, key: np.array([p[key] for p in c["particles"]], dtype=float)

    def path(c):
        return get(c, "r") + np.where(np.isfinite(box), box, 0) * get(c, "image")

    r = np.abs(path(page) - path(samos)).max()
    # Vicsek particles go along their velocity. SAMoS leaves their directors alone, and the page lets them show the velocity.
    direction = "v" if "'vicsek'" in script.read_text() else "n"
    n = np.abs(get(page, direction) - get(samos, direction)).max()
    moved = np.sqrt(((path(page) - path(start)) ** 2).sum(axis=1).mean())
    snapshots = len(list(folder.glob(f"{name}_*.vt*")))
    ok = r < TOLERANCE and n < TOLERANCE and moved > 1e-3 and snapshots > 0
    return name, ok, f"largest difference of positions {r:.1e}, {dict(n='directors', v='velocities')[direction]} {n:.1e}; particles moved {moved:.2f}; {snapshots} snapshots"


if __name__ == "__main__":
    scripts = [s for s in sorted(Path(sys.argv[1]).glob("*.py"))]
    with ThreadPoolExecutor(int(sys.argv[2]) if len(sys.argv) > 2 else 4) as pool:
        results = list(pool.map(compare, scripts))
    for name, ok, text in results:
        print(f"{'ok    ' if ok else 'FAILED'} {name:24s} {text}")
    failed = sum(not ok for _, ok, _ in results)
    print(f"{len(results)} scripts, {failed} failed")
    sys.exit(1 if failed or not results else 0)

# Energy of two overlapping particles as a function of the height of the box. It must not depend on it.
# Run with: PYTHONPATH=<SAMoS>/python python3 tools/check_samos_cells.py
import os, tempfile
import numpy as np, samos
os.chdir(tempfile.mkdtemp())
msg = samos.Messenger("m.msg")
cut = 2.0 + 0.5                       # cutoff + pad: the smallest size of a cell
print("exact energy: 1.25")
for side in ("z", "x"):
    for L in (4.0, 5.5, 7.0, 7.6, 10.0, 20.0):
        box = (20.0, 20.0, L) if side == "z" else (L, 20.0, 20.0)
        c = samos.Configuration(box=box, periodic=True)
        d = np.array([1.5, 0.0, 0.0] if side == "x" else [0.0, 0.0, 1.5])
        c.add_particles(np.array([0.1, 0.1, 0.1]) + np.array([-0.5 * d, 0.5 * d]))     # on both sides of the middle, where two cells meet
        c.write("c.json")
        s = samos.System("c.json", messenger=msg)
        nl = samos.NeighbourList(s, rcut=2.0, pad=0.5)
        p = samos.Potential(s)
        p.add_pair("soft", nl, k=10.0, use_particle_radii=True)
        s.reset_forces(); p.compute()
        how = f"{int(L / cut)} cells" if L > 2 * cut else "all pairs"
        print(f"L{side} = {L:5.1f}  {how:10s} energy = {p.pair_energy('soft'):.4f}")

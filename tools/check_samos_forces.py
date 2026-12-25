# Run with: PYTHONPATH=<SAMoS>/python python3 tools/check_samos_forces.py
# Compares SAMoS forces and torques with minus the numerical derivative of the SAMoS energy.
import tempfile, os
import numpy as np, samos
os.chdir(tempfile.mkdtemp())
msg = samos.Messenger("m.msg")
def make(r, angle=0.0, types=(1, 1), bond=False):
    c = samos.Configuration(box=(40., 40., 40.), periodic=True)
    c.add_particles(np.array([[0, 0, 0], [r, 0, 0]], float), type=np.array(types),
                    n=np.array([[1., 0, 0], [np.cos(angle), np.sin(angle), 0]]))
    if bond: c.add_bonds(np.array([[0, 1]]))
    c.write("c.json")
    s = samos.System("c.json", messenger=msg)
    return s, samos.NeighbourList(s, rcut=6.0, pad=0.5)
def fe(r, name, kw, kind="pair", pair=None):
    s, nl = make(r, bond=kind == "bond")
    p = samos.Potential(s)
    if kind == "bond":
        p.add_bond(name, **kw); energy = p.bond_energy
    else:
        p.add_pair(name, nl, **kw); energy = p.pair_energy
        if pair: p.set_pair_params(name, **pair)
    s.reset_forces(); p.compute()
    return float(energy(name)), float(np.asarray(s.forces)[1, 0])
def test(label, r, *a, **k):
    h = 1e-5
    num = -(fe(r + h, *a, **k)[0] - fe(r - h, *a, **k)[0]) / (2 * h)
    got = fe(r, *a, **k)[1]
    print(f"{label:44s} r={r:<5} force={got:12.6f}  -dE/dr={num:12.6f}  ratio={got/num if num else float('nan'):.4f}")
for sg in (1.0, 2.0, 0.5):
    test(f"lj sigma={sg}", 1.05 * sg, "lj", dict(epsilon=1.0, sigma=sg, rcut=3.0 * sg))
    test(f"lj WCA sigma={sg}", 1.05 * sg, "lj", dict(epsilon=1.0, sigma=sg, WCA=True, shifted=True))
for sg in (1.0, 2.0):
    test(f"coulomb alpha=1 sigma={sg}", 1.05 * sg, "coulomb", dict(alpha=1.0, sigma=sg))
    test(f"coulomb alpha=-1 sigma={sg}", 1.05 * sg, "coulomb", dict(alpha=-1.0, sigma=sg))
test("bare_coulomb alpha=2", 1.5, "bare_coulomb", dict(alpha=2.0))
test("soft k=10 a=1 (default a)", 1.5, "soft", dict(k=10.0, a=1.0))
test("soft pair a=2", 1.5, "soft", dict(k=10.0), pair=dict(type_1=1, type_2=1, k=10.0, a=2.0))
test("soft use_particle_radii", 1.5, "soft", dict(k=10.0, use_particle_radii=True))
test("harmonic bond", 1.3, "harmonic", dict(k=30.0, l_eq=1.0), kind="bond")
for kw in (dict(k=30.0, r0=1.5), dict(k=30.0, l_eq=1.0)):
    try: test(f"fene {kw}", 1.3, "fene", kw, kind="bond")
    except Exception as e: print("fene", kw, "->", type(e).__name__, e)
r, r0, k = 1.3, 1.5, 30.0
print(f"   FENE formula at r={r}: energy {-0.5*k*r0**2*np.log(1-(r/r0)**2):.5f}, force {-k*r/(1-(r/r0)**2):.5f};  SAMoS gives", fe(r, "fene", dict(k=k, r0=r0), kind="bond"))
print("-- pair aligners: torque on particle 0, with and without pair parameters")
for name in ("polar", "nematic"):
    for pair in (None, dict(type_1=1, type_2=1, J=1.0, rcut=2.0)):
        s, nl = make(1.0, angle=0.4)
        al = samos.Aligner(s); al.add_pair(name, nl, J=1.0, rcut=2.0)
        if pair: al.set_pair_params(name, **pair)
        s.reset_torques(); al.compute()
        print(f"{name:8s} pair params {'set  ' if pair else 'unset'} tau_z = {np.asarray(s.torques)[0, 2]:.6f}   J sin(a) = {np.sin(.4):.6f}  J sin(2a) = {np.sin(.8):.6f}")
print("-- constraint tolerance")
s, nl = make(1.0); con = samos.Constrainer(s)
for tol in (1e-8, 1):
    try: con.add("sphere", r=10, tol=tol); print("tol =", tol, "accepted")
    except Exception as e: print("tol =", tol, "->", type(e).__name__, e)

# Corrections to SAMoS

Found while testing the engine against theory. They are nine commits of 25 December 2026 on the branch `pysamos` of SAMoS, from 90d4340 to bac7162. Versions up to 1ad6f34 do not have them. WebSAMoS uses bac7162.

| Commit | What was wrong | Affects |
|---|---|---|
| 90d4340 | Forces of `lj`, `ljrod` and the short-range part of `coulomb` were too large by σ² compared with the gradient of the energy | Models with σ ≠ 1 |
| 9aa17f5 | The name `fene` created harmonic bonds. The FENE force had the wrong sign, and bonds longer than r₀ gave NaN | All FENE bonds |
| 734bcfe | Nematic alignment set with `set_pair_params` was half as strong as the same J in `add_pair` | Nematic alignment set per pair of types |
| 5c61832 | A constraint tolerance such as 1e-8 could not be read | Constraints with `tol` |
| bb09e30 | Pairs were counted twice if the box had two cells along a side. Particles on the upper edge went into a cell that does not exist | Box sides between 2 and 3 times (rcut + pad) |
| fa223d4 | New: the constraint `saddle`, z = (x² − y²)/2R with a reflecting rim, and `tests/test_forces.py` | |
| 1887b54 | The energy of self-propulsion was never set, so the total energy could contain any number | Energies of active systems |
| 09f805b | On a cylinder, crossings of the box were not counted and normals not updated | Unwrapped positions and normals on cylinders |
| bac7162 | FIRE did not stop at minima on curved surfaces, because the force normal to the surface entered the power | `fire` on curved surfaces |

The export says which of these a model needs. This list is tested: of 55 exported models, exactly the 19 with such a remark differ in the uncorrected version.

## Not changed

`ajnematic` with `normalise`: the torque is divided by |v| once, although it contains the velocity twice. It therefore still grows with the speed. The comment in the code also mentions a factor of 2 that the code does not have. This may be intended.

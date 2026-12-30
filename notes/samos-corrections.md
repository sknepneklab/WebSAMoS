# Corrections to SAMoS

Found while testing the engine against theory. They are nine commits of 25 December 2026 on the branch `pysamos` of SAMoS, from 90d4340 to bac7162. Versions up to 1ad6f34 do not have them. WebSAMoS uses 6be72d2, which also has the later corrections below.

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

The export says which of these a model needs. This list is tested: of 55 exported models without rods, exactly the 19 with such a remark differ in the uncorrected version. Of the six with rods, exactly the two with rods of different lengths differ between bac7162 and c70a381.

## Corrections found with rods

Three later commits of the same day on `pysamos`.

| Commit | What was wrong | Affects |
|---|---|---|
| 2bbec41 | If two rods are parallel, `rod` and `ljrod` looked for the closest points from the end of the first rod. If this end is past the end of a shorter second rod, the distance came out too long, and a force was missing | Parallel rods of different lengths |
| 0fb0dea | `langevin` computes the potential a second time in each step, and torques of rods were then counted twice | Rods with `langevin` and `brownian_align` |
| c70a381 | The comments in `ajnematic` gave other formulas than the code. The torque is (**n**·**v**)(**n** × **v**)/τ, and with `normalise` this is divided by \|**v**\| once | Comments only |

## A correction found with the Vicsek model

A commit of 30 December 2026 on `pysamos`.

| Commit | What was wrong | Affects |
|---|---|---|
| 6be72d2 | `saddle` reflects particles beyond the rim and puts them back on it. There they are beyond the rim, or not, by a rounding error. `vicsek` applies the constraint before it moves a particle too, so the last digit decided if its velocity was reflected once more. Particles now count as beyond the rim only if they are further out than a rounding error | `vicsek` on the saddle: the same run gave other paths on another computer. Over 200 seeds the mean distance from the middle and the circling are the same as before. Slightly more particles lie on the rim: 4.8 % instead of 4.7 % for *η* = 0.2, and 2.6 % instead of 2.4 % for 0.4 |

## Not changed

- `fire` does not bring rods to rest (see [how it works](how-it-works.md)).
- `brownian_rod` with `positional_noise` draws a random number of its own for x, y and z of the noise along the rod. The diffusion then depends on the direction of the rod in the box: along a rod at 45° it is half of what it should be, and across it too large. WebSAMoS does not use this integrator.

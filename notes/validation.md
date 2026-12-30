# How it was tested

`tools/test_all.sh` runs everything below.

## The engine (`engine/tests`)

Forces against numerical gradients of the energy, torques, random numbers against GSL, constraints, neighbours against slow searches, distances between rods against a slow search and against the energy in SAMoS, clusters, a wall that must not move or be counted, a rounding error at the rim of the saddle that must not change a path, single steps of the Vicsek model and its noise, and errors that must not destroy the state. 3771 checks, run natively and as WebAssembly.

## Physics (`tests/physics.mjs`)

Results that are known exactly:

- mean-square displacement and memory of free active particles, polar and nematic, in the plane and in space
- diffusion on a sphere, and an even spread over a torus
- straight lines on curved surfaces: great circles and helices
- temperature and memory of the velocity with NVT, in a liquid and on surfaces
- energy conservation of velocity Verlet: the error shrinks by four if the time step is halved
- FIRE: the known energy of 12 charges on a sphere (49.165253), and no forces left in dense systems
- height under gravity, alignment of two particles, alignment with the own velocity
- rods in thermal equilibrium: the same mean energy as in an independent Monte Carlo simulation, which fails if the rotation has the wrong noise. The difference shrinks with the time step: 2.3 % at 0.00125, 0.8 % at 0.0005, 0.6 % at 0.00025, with errors of 0.2 to 0.4 %
- statistics of chains, pair distribution of a dilute gas
- the Vicsek model: the same mean order as in a separate program that shares no code with SAMoS, for five strengths of the noise. The means differ by less than 0.001 for *η* = 0.1, 0.3 and 0.7, and by 0.006 and 0.02 near the limit of order, where the order varies slowly
- particles stay on every surface

The curvatures of all surfaces, for 16 shapes with 400 places each, are compared with textbook formulas (all but the gyroid; they agree to 3e-6 or better) and with how much the normal turns between points close by. The integral of the Gaussian curvature gives the Euler number: 2 for the sphere, the ellipsoid and the peanut, 0 for the torus, and −8 for the gyroid in a cubic box.

One test there is about the picture: the triangles of all surfaces come out complete and from back to front, for six directions each.

## Examples (`tests/examples.mjs`)

Presses every button in every guide, and checks what the guides say, for instance that particles that turn rarely form clusters and those that turn often do not, that a swarm on a sphere leaves the poles empty, or that the charges on a sphere have 12 more fives than sevens.

What the guides say about curvature was measured too:

- 400 charges on a torus (3 seeds): 92 % of the fives sit on the outside, where the curvature is positive, against 63 % of the sixes and 46 % of the sevens. On an ellipsoid three times as long as wide, the curvature at the fives is 3.4 times that at the sixes (2 seeds).
- Active nematic: about 1 % of the particles have no common axis with their neighbours. The curvature at these places is 3.7 times the mean on the ellipsoid and 2.4 times on the peanut. On the torus no such places are left after a time of 60.

The Vicsek examples were set up from measurements over several seeds:

- Order goes from 0.98 (*η* = 0.05) to 0.03 (0.7). At *η* = 0.3 it depends on the density: 0.14 for a packing fraction of 0.1, and 0.80 for 0.8.
- Bands (*η* = 0.4) formed for 8 of 8 seeds, after 350 to 1600 steps. The densest strip has about three times the mean density. The slope in front of a band is 1.3 times steeper than the one behind it.
- On the torus the rotation is 0.97 for 6 of 6 seeds, and the points cover 29 % of the surface. With soft repulsion they cover 68 %.
- The bands that Ginelli and others found **along** the axis for nematic alignment did not appear in boxes of this size (up to 4000 particles), and the guide says so.

Active jamming is compared with Henkes, Fily and Marchetti (2011), with their numbers: 1000 particles in a round box, *v*₀ = 0.025 radii per *τ*, *µk* = 10, *σ* = 0.1.

- The displacement stays small at packing fractions of 0.86 and 0.95 and grows without end at 0.6 and 0.8. The paper finds the change near 0.842.
- At 0.95 the packing swings with a frequency of 0.25 (mean of 8 packings, 0.20 to 0.28). In 7 of them it lies among the 8 softest vibrations, and in one it is 10 % below the softest. `tests/modes.mjs` finds these vibrations from the contacts at rest, without any dynamics. These 8 of 2000 modes hold 76 % of the motion on average (47 to 85 %).
- As in the paper, the frequency does not depend on *v*₀: it is the same within 10 % for a push 2.5 and 10 times weaker. The weakest one needs a time of about 3000 to settle.
- With 300 particles the frequency is 1.60 ± 0.08 times higher than with 1000 (8 packings each). The line *N*^−0.3 in the paper gives 1.44, so the change with size is a little stronger here.

## Against pysamos (`tests/export_cases.mjs`, `tests/compare_with_pysamos.py`)

87 models, among them all examples, all spaces, all integrators and all forces, are exported as the page does it and run in pysamos for 400 steps. Both use the same random numbers, so the paths themselves are compared. They agree to about 1e-10 diameters or better, with one exception. **Travelling bands** and the Vicsek model on the **gyroid** are compared for 100 steps. Rounding errors grow by a constant factor per step there, because the directions of neighbours often nearly cancel. The difference is 1e-14 after one step, 2e-8 after 100 (bands), and of the size of the box after 300.

The Vicsek model on the **saddle** needs the last of the [corrections to SAMoS](samos-corrections.md). Without it the two differ by 21 diameters after 400 steps, and with it by 1.5e-13.

## By hand

The page was tried in the built-in browser of the Claude desktop app: all examples, tools, exports, light and dark, and the width of a phone. On four surfaces, putting the triangles into a random order did not change a single pixel of the picture; before they were sorted, it changed 23 000 to 164 000 of them. It has not been tried in Safari, Firefox or on a real phone.

# How it was tested

`tools/test_all.sh` runs everything below.

## The engine (`engine/tests`)

Forces against numerical gradients of the energy, torques, random numbers against GSL, constraints, neighbours against slow searches, distances between rods against a slow search and against the energy in SAMoS, clusters, and errors that must not destroy the state. 3624 checks, run natively and as WebAssembly.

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
- particles stay on every surface

## Examples (`tests/examples.mjs`)

Presses every button in every guide, and checks what the guides say, for instance that particles that turn rarely form clusters and those that turn often do not, that a swarm on a sphere leaves the poles empty, or that the charges on a sphere have 12 more fives than sevens.

## Against pysamos (`tests/export_cases.mjs`, `tests/compare_with_pysamos.py`)

61 models, among them all examples, all spaces, all integrators and all forces, are exported as the page does it and run in pysamos for 400 steps. Both use the same random numbers, so the paths themselves are compared. They agree to about 1e-10 diameters or better.

## By hand

The page was tried in the built-in browser of the Claude desktop app: all examples, tools, exports, light and dark, and the width of a phone. It has not been tried in Safari, Firefox or on a real phone.

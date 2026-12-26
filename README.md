# WebSAMoS

Active particles in the plane, in space and on curved surfaces, simulated in the browser. The engine is [SAMoS](https://github.com/sknepneklab/SAMoS) (Soft Active Matter on Surfaces, by Rastko Sknepnek, Silke Henkes and others), compiled to WebAssembly. The page is called **SAMoS Explorer**.

**Try it:** <https://sknepneklab.github.io/WebSAMoS/>. The simulation runs in your browser; nothing has to be installed.

## What it does

- **Spaces:** a flat periodic box, a flat round box with a wall, a three-dimensional periodic box, a box between two walls, and nine surfaces: sphere, ellipsoid, torus, saddle, hourglass, cylinder, bump, peanut and gyroid.
- **Particles:** round ones of one or two types, chains, and in the plane rods.
- **Activity:** polar or nematic self-propulsion, separately for two types of particles.
- **Alignment:** polar or nematic, with neighbours or with the particle's own velocity.
- **Forces:** soft repulsion, WCA, Lennard-Jones, Coulomb, gravity, and chains with harmonic or FENE bonds and bending stiffness.
- **Motion:** Brownian dynamics, NVT (velocity Verlet with a Langevin thermostat), and the FIRE minimiser.
- **Picture:** in three dimensions, with transparency, arrows for directors and velocities (one, the other, or both at once), slices, labels, paths, particles that can be hidden or followed, and colours for direction, speed, force, neighbours, order, clusters and more. Pictures can be saved at three times the size of the screen.
- **Analysis:** order, clusters, displacement, energy, temperature, pair distribution and histograms.
- **Export:** a JSON file and a Python script that go on in pysamos, tables of all particles, and the settings.
- **Examples** with a guide: phase separation, active and passive mixtures, active polymers, active nematics, active rods, self-alignment, active jamming, a flock in space, a swarm on a sphere, all surfaces, a crystal on a sphere, sedimentation, and droplets and salt.

The active vertex model of SAMoS is not included.

## Running the page on your own computer

```bash
python3 -m http.server -d docs 8000
```

Then open <http://localhost:8000>. Any web server will do, but opening `docs/index.html` as a file does not work, because browsers do not load modules that way. The compiled engine is part of the repository, so this needs no build.

## Layout

| Folder | Contents |
|---|---|
| `engine/samos` | Sources copied from SAMoS, unchanged. `VERSION` says from which commit |
| `engine/shims` | Small replacements for GSL (random numbers) and for the messenger |
| `engine/src` | What the page needs on top of SAMoS: setting up a model, measuring, and stopping cleanly if a run goes wrong |
| `engine/bindings` | The JavaScript interface |
| `engine/tests` | Tests of the engine, run natively and as WebAssembly |
| `docs` | The page, as GitHub Pages serves it: plain JavaScript modules, no framework, no library and no build step |
| `tests` | Tests of the physics, of the examples, and against pysamos |
| `tools` | Scripts to build, to test, and to copy a newer SAMoS |
| `notes` | [How it works](notes/how-it-works.md), [how it was tested](notes/validation.md), [corrections to SAMoS](notes/samos-corrections.md) |

## Building and testing

You need CMake 3.16, a C++17 compiler and Emscripten. Nothing else: the engine uses neither CGAL nor GSL. With Emscripten activated (`source emsdk_env.sh`), this compiles the engine and puts it into `docs/engine`:

```bash
tools/build_web.sh
```

This builds everything and runs all tests. With the folder of the Python module of SAMoS it also compares the two, particle by particle:

```bash
tools/test_all.sh <SAMoS>/python
```

To use a newer version of SAMoS:

```bash
tools/update_samos.sh <SAMoS>
```

## Licence

GNU General Public License, version 3, like SAMoS. See [LICENSE](LICENSE). The engine contains [JSON for Modern C++](https://github.com/nlohmann/json) (MIT licence).

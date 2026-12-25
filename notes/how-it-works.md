# How it works

## One list of calls

The page keeps all settings in a *scene* (`docs/js/scene.js`). `docs/js/model.js` turns it into a list of calls such as

    { object: 'pair', name: 'soft', params: { k: 10, use_particle_radii: true } }

The engine carries out this list with the classes of SAMoS. The Python export prints the same list as calls of pysamos. The two cannot describe different models, because there is only one description.

## The engine

`engine/samos` holds unchanged files of SAMoS. `engine/shims` replaces two things:

- **GSL.** SAMoS uses it for random numbers only. `rng.cpp` gives the same numbers as GSL's Mersenne twister and its Gaussian generator, so a run can be compared with pysamos particle by particle.
- **The messenger**, which writes files. Here it turns errors into exceptions.

`engine/src/engine.cpp` adds what the page needs. Before each block of steps it saves the particles. If a step was too long, a bond broke or a number became infinite, the old state comes back and the page says why.

## Units

Lengths are in diameters of a particle of type 1. The size of the box or surface follows from the number of particles and the packing fraction.

## What SAMoS does, and what follows for the page

- With Brownian dynamics a free particle has the speed `mobility × force`; with NVT it is `force / friction`.
- `langevin` in SAMoS uses the BAOAB scheme. Without friction it is velocity Verlet.
- The constant `nu` of `brownian_align` is twice the rotational diffusion constant.
- In three dimensions SAMoS turns particles only together with Brownian motion. With NVT in space the page therefore leaves out activity and alignment.
- The Coulomb force of SAMoS acts between all pairs (nearest images only, no Ewald sum) and contains a short-range repulsion.
- FENE bonds together with WCA need a time step of about 0.0001.
- `Simulation.run(n)` makes n + 1 steps. The exported scripts allow for that.

## Rods

A rod is a disc of radius *a* moved along a line in the direction **n**. SAMoS calls the length *l* of this line `length`; the page gives the length with both round ends, *l* + 2*a*, in units of the width. Two rods act on each other where their lines are closest, so forces also turn them (`rod` for soft repulsion, `ljrod` for WCA and Lennard-Jones). The packing fraction counts the area π*a*² + 2*al* for each rod.

- There are rods in the plane only, and not together with chains.
- They move with `brownian_pos` and turn with `brownian_align`, like all other particles. The mobility is the same in all directions. For turning it is 12 *μ*/*L*², with *L* the whole length, as if every part of the rod had the same friction.
- NVT and FIRE are left out. `langevin` gives no inertia to turning, so that hard rods that collide at high speed turn far in a single step. `fire` does turn rods, but it neither counts the torques in the power nor stops the rotation when the energy goes up, and so it does not reach a minimum.
- The noise of the rotation is set by hand. In thermal equilibrium it is *T* × 12 *μ*/*L*²; the page shows this value if there is a temperature.

## Measures

- **Clusters:** particles closer than a contact distance: 1 (they overlap) for soft repulsion, 1.12 for WCA, 1.3 for Lennard-Jones and 1.15 otherwise, times the sum of their radii.
- **Neighbours** on surfaces: two particles closer than 1.7 times the sum of their radii with an empty circle through both, whose centre is at most half that sum away from the middle between them. In a dense layer these are the edges of the Delaunay triangulation, so on a sphere the sum of 6 − (number of neighbours) is 12. In space: closer than 1.4 times the sum of the radii.
- For **rods**, clusters and neighbours use the shortest distance between the lines. Neighbours are closer than 1.4 times the sum of the radii.
- **Rotation as one:** |⟨**r** × **n** / |**r**|⟩|. For an even swirl on a sphere it is π/4.
- **Displacement** uses positions without the periodic wrapping.
- **Pair distribution** on surfaces uses straight distances through space.

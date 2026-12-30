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

## The Vicsek model

This is `integrator_vicsek` with `pair_vicsek_aligner` of SAMoS. In each step a particle takes the direction of the sum of all velocities within the range, its own included. SAMoS multiplies it by *v*₀, adds *μ* **F** if there are forces, turns the result by an angle drawn evenly from ±π*η*√Δ*t*, and moves the particle.

- With Δ*t* = 1 and no forces this is the model of 1995. Its noise is the whole width of the interval, 2π times the *η* of SAMoS. One detail differs: in the paper particles move in their old direction and then turn, in SAMoS they turn first. Near the limit of order this makes the order weaker (0.30 instead of 0.47 in one of the tests).
- The heading is the velocity. SAMoS neither uses nor changes the directors of these particles. The page sets them to the direction of the velocity after each block of steps, so that colours, arrows and order show the heading.
- Particles without a velocity would never move. Those that are new to the model start with *v*₀ along their director.
- In three dimensions the integrator has no noise, because SAMoS turns velocities around the normal of a surface. The page therefore offers it in the plane and on surfaces only. It is left out for rods.
- With forces the time step must be short. Particles then look at their neighbours very often, and *η* has to be larger for the same effect.
- The examples *Turning little by little* and *Traffic both ways* do not use this integrator. They are Brownian particles with polar or nematic torques between neighbours, without any forces.

## Rods

A rod is a disc of radius *a* moved along a line in the direction **n**. SAMoS calls the length *l* of this line `length`; the page gives the length with both round ends, *l* + 2*a*, in units of the width. Two rods act on each other where their lines are closest, so forces also turn them (`rod` for soft repulsion, `ljrod` for WCA and Lennard-Jones). The packing fraction counts the area π*a*² + 2*al* for each rod.

- There are rods in the plane only, and not together with chains.
- They move with `brownian_pos` and turn with `brownian_align`, like all other particles. The mobility is the same in all directions. For turning it is 12 *μ*/*L*², with *L* the whole length, as if every part of the rod had the same friction.
- NVT and FIRE are left out. `langevin` gives no inertia to turning, so that hard rods that collide at high speed turn far in a single step. `fire` does turn rods, but it neither counts the torques in the power nor stops the rotation when the energy goes up, and so it does not reach a minimum.
- The noise of the rotation is set by hand. In thermal equilibrium it is *T* × 12 *μ*/*L*²; the page shows this value if there is a temperature.

## The round box

The wall is a row of glued discs of diameter 1, as in Henkes, Fily and Marchetti, [Phys. Rev. E 84, 040301 (2011)](https://doi.org/10.1103/PhysRevE.84.040301). Their inner edges lie on the circle that holds the area for the packing fraction.

- In SAMoS these are particles of a type of their own. All others form the group `mobile`, and the integrators act on this group only. The wall repels everything and takes no part in attraction, charges, activity or alignment.
- The wall counts in the energy and in the forces on the other particles, but not in averages, order, clusters or neighbours.
- If a particle gets through the wall, the run stops and the page says so.
- The model of the paper turns a particle in proportion to the angle between its director and its velocity. `ajpolar` in SAMoS uses the sine of this angle.

## Transparent surfaces

A transparent surface has to be drawn from back to front, because what is drawn later covers what is there already. `docs/js/view/order.js` sorts its triangles by their depth. The order changes only when the view turns, not when it moves or zooms.

## Curvature

`curvatureAt` in `docs/js/surfaces.js` finds the mean curvature *H* and the Gaussian curvature *K* from the first and second derivatives of the equation *g* = 0 of a surface, which are taken as differences. The worker does this once for each corner of the mesh, and the page turns the numbers into colours.

- Lengths are in particle diameters, so *H* is in 1/diameter and *K* in 1/diameter². They change with the number of particles, because the surface grows with it.
- *H* is positive where the surface bulges outwards. The saddle and the bump have no outside, and upwards counts there. The two sides of the gyroid are alike, so its sign has no meaning.
- Zero always has the colour in the middle, and both signs have the same scale.
- If less than 5 % of the area is curved more than twice as much as the rest, as at the top of the bump, the scale leaves this part out. The numbers at its ends then have the signs ≤ and ≥.
- The gyroid of SAMoS is a level set of sines and cosines, as usual. It is close to the minimal surface but not the same: *H* is not quite zero. Its scale follows from *K*, so that such small values look small.
- The surface has violet and orange, which no other scale uses, so that fives (blue) and sevens (red) can be seen on it.

## Arrows

Particles can be drawn as arrows instead of balls. The examples around the Vicsek model start that way, because Vicsek's particles are points and have nothing but a place and a direction. Choosing the Vicsek model on the Dynamics tab does the same, and the Display tab has the choice. The arrow has its middle at the place of the particle. It is 1.4 diameters long, but not longer than the mean distance between particles, and never shorter than 9 pixels. Its length has no other meaning. Particles that move both ways are bars without a head.

On balls, directors have arrows of a fixed length. An arrow one diameter long for a velocity stands for the speed of a particle that is alone, as in the paper, or for more if many particles are much faster. The Display tab says for how much, and the length can be changed.

## Measures

- **Clusters:** particles closer than a contact distance: 1 (they overlap) for soft repulsion, 1.12 for WCA, 1.3 for Lennard-Jones and 1.15 otherwise, times the sum of their radii.
- **Neighbours** on surfaces: two particles closer than 1.7 times the sum of their radii with an empty circle through both, whose centre is at most half that sum away from the middle between them. In a dense layer these are the edges of the Delaunay triangulation, so on a sphere the sum of 6 − (number of neighbours) is 12. In space: closer than 1.4 times the sum of the radii.
- For **rods**, clusters and neighbours use the shortest distance between the lines. Neighbours are closer than 1.4 times the sum of the radii.
- **Rotation as one:** |⟨**r** × **n** / |**r**|⟩|. For an even swirl on a sphere it is π/4.
- **Displacement** uses positions without the periodic wrapping.
- **Pair distribution** on surfaces uses straight distances through space.

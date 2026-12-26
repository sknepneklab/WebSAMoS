// One simulation: the engine together with the scene it carries out. Used by the worker, and by the tests without a page.

import { CONTACT, configuration, layout, modelCalls, place, problem, relaxation, startVelocities } from './model.js';
import { hasRods, touching } from './scene.js';

const refuse = (reason) => { if (reason) throw new Error(reason); };

export class Simulation {
  /** Engine is the class from the WebAssembly module. */
  constructor(Engine) {
    this.engine = new Engine();
    this.changes = 0;
  }

  /** Make the system of a scene. If that fails, the old one stays. */
  create(scene) {
    const plan = layout(scene);
    refuse(problem(scene, plan));
    const fresh = new this.engine.constructor();
    try {
      const at = place(plan);
      const rods = hasRods(scene), swollen = rods ? CONTACT : 1;                                // the force that pushes rods apart ends at their contact
      refuse(fresh.create(JSON.stringify(configuration(plan, at, swollen))));
      fresh.setRods(rods);
      this.#pushApart(fresh, scene, plan, swollen);
      const config = JSON.parse(fresh.configuration('{}'));
      config.particles.slice(0, plan.N).forEach((p, i) => {
        p.radius = plan.particles[i].radius;
        if (!rods) p.n = at.direction(p.r, at.directors[i]);                                    // as they were, but along the surface at the new place
      });
      startVelocities(plan, config);
      refuse(fresh.create(JSON.stringify(config)));
      refuse(fresh.setup(modelCalls(scene, plan.constraint), scene.dynamics.dt));
      fresh.setTouching(touching(scene));
    } catch (error) {
      fresh.delete();
      throw error;
    }
    this.engine.delete();
    Object.assign(this, { engine: fresh, plan, scene, changes: 0, last: null });
  }

  /** Move particles apart that lie on each other. Strong repulsion would throw them across the system. */
  #pushApart(engine, scene, plan, swollen) {
    const { pair, coulomb } = scene.forces, chains = scene.chains.length > 1;
    if (pair === 'none' && coulomb === 0 && !chains) return;
    const { dt, calls } = relaxation(scene, plan.constraint);
    refuse(engine.setup(calls, dt));
    const rods = hasRods(scene);
    if (pair === 'soft' && !chains && !rods) {             // these may overlap; only the worst is evened out
      engine.run(plan.wall ? 3000 : 300);                    // a dense packing in a box should not settle for long after the start
      return;
    }
    const enough = (pair === 'soft' && rods ? 0.8 : scene.system.spread > 0 ? 0.97 : 0.985) / swollen;       // no rods may cross
    let closest = 0;
    for (let i = 0; i < 80 && closest < enough; i++) {
      engine.run(100);
      closest = engine.status().closest;
    }
    if (closest * swollen < 0.9 && pair !== 'soft' && !(pair === 'none' && coulomb === 0))
      throw new Error('The particles are packed too densely for a start at random. Lower the packing fraction, choose soft repulsion, or start in order.');
  }

  /** Change the model and keep the particles where they are. */
  apply(scene) {
    refuse(problem(scene, this.plan));
    if (this.engine.status().steps > 0) this.changes++;    // new random numbers, or every change would repeat the same noise
    refuse(this.engine.setup(this.calls(scene), scene.dynamics.dt));
    this.engine.setTouching(touching(scene));
    this.scene = scene;
  }

  /** Has the minimiser found a minimum? SAMoS stops moving the particles then. */
  finished() {
    if (this.scene.dynamics.integrator !== 'fire') return false;
    const now = this.engine.positions(), same = this.last?.length === now.length && this.last.every((x, i) => x === now[i]);
    this.last = now.slice();
    return same || this.engine.status().maxForce < 1e-10;
  }

  calls(scene = this.scene) { return modelCalls(scene, this.plan.constraint, this.changes); }
}

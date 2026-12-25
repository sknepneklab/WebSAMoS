// Shared by the tests: the engine from the page, and a way to run scenes without a page.

import createWebSAMoS from '../docs/engine/websamos.mjs';
import { readScene } from '../docs/js/scene.js';
import { Simulation } from '../docs/js/simulation.js';

export const { Engine } = await createWebSAMoS();
export const scene = (parts) => readScene({ format: 'websamos-scene', version: 1, ...parts });

export function simulate(parts) {
  const simulation = new Simulation(Engine);
  simulation.create(scene(parts));
  return simulation;
}

/** Make steps and insist that they are made. */
export function advance({ engine }, steps) {
  for (let left = steps; left > 0; left -= 5000) {
    const n = Math.min(left, 5000);
    if (engine.run(n) < n) throw new Error(engine.message());
  }
}

let failed = 0;
export function close(what, value, expected, tolerance) {
  const ok = Math.abs(value - expected) <= tolerance;
  if (!ok) failed++;
  console.log(`    ${ok ? 'ok    ' : 'FAILED'} ${what}: ${value.toPrecision(5)}, expected ${expected.toPrecision(5)} ± ${tolerance.toPrecision(2)}`);
}
export function check(what, ok) {
  if (!ok) failed++;
  console.log(`    ${ok ? 'ok    ' : 'FAILED'} ${what}`);
}

/** Run the tests whose name contains one of the words on the command line, or all. */
export function runTests(tests) {
  const words = process.argv.slice(2), chosen = Object.entries(tests).filter(([name]) => !words.length || words.some((w) => name.includes(w)));
  for (const [name, test] of chosen) {
    console.log(name);
    const start = performance.now();
    try { test(); } catch (error) { failed++; console.log(`    FAILED with ${error.stack}`); }
    console.log(`    (${((performance.now() - start) / 1000).toFixed(1)} s)`);
  }
  console.log(failed ? `${failed} checks FAILED` : `all checks passed in ${chosen.length} tests`);
  process.exit(failed || !chosen.length ? 1 : 0);
}
export const mean = (list) => { let s = 0; for (const x of list) s += x; return s / list.length; };
export const rows = (flat) => Array.from({ length: flat.length / 3 }, (_, i) => [flat[3 * i], flat[3 * i + 1], flat[3 * i + 2]]);
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// The softest vibrations of a packing of soft discs, found from its contacts alone, without any dynamics.

const { hypot, sqrt } = Math;

/** Contacts of discs at the places r with the given radii, and what the energy k (Ri + Rj - d)^2 / 2 of each does when they move */
function contacts(r, radii, moving, k) {
  const list = [];
  for (let i = 0; i < moving; i++) for (let j = i + 1; j < r.length; j++) {
    const x = r[j][0] - r[i][0], y = r[j][1] - r[i][1], d = hypot(x, y), touch = radii[i] + radii[j];
    if (d >= touch) continue;
    const e = [x / d, y / d], press = (k * (touch - d)) / d;               // stiff along the line between the two, and a little unstable across it
    list.push({ i, j, xx: k * e[0] ** 2 - press * e[1] ** 2, xy: (k + press) * e[0] * e[1], yy: k * e[1] ** 2 - press * e[0] ** 2 });
  }
  return list;
}

/** The `count` softest modes: [{ frequency: square root of the stiffness, mode }]. Particles without contacts are left out. */
export function softest(r, radii, moving, k, count, steps = 12000) {
  const list = contacts(r, radii, moving, k), held = new Uint8Array(moving), found = [];
  for (const { i, j } of list) { held[i] = 1; if (j < moving) held[j] = 1; }
  const force = (u, out) => {
    out.fill(0);
    for (const { i, j, xx, xy, yy } of list) {
      const free = j < moving, x = u[2 * i] - (free ? u[2 * j] : 0), y = u[2 * i + 1] - (free ? u[2 * j + 1] : 0), fx = xx * x + xy * y, fy = xy * x + yy * y;
      out[2 * i] += fx; out[2 * i + 1] += fy;
      if (free) { out[2 * j] -= fx; out[2 * j + 1] -= fy; }
    }
  };
  const tidy = (u) => {                                                    // at a right angle to the modes that are known, and of length 1
    for (const { mode } of found) { let c = 0; for (let a = 0; a < u.length; a++) c += u[a] * mode[a]; for (let a = 0; a < u.length; a++) u[a] -= c * mode[a]; }
    let s = 0;
    for (const x of u) s += x * x;
    s = sqrt(s);
    for (let a = 0; a < u.length; a++) u[a] /= s;
    return s;
  };
  // The stiffest mode first; then every step takes away the more of a mode the stiffer it is.
  const w = new Float64Array(2 * moving), random = (() => { let s = 1; return () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5; }; })();
  const start = () => Float64Array.from({ length: 2 * moving }, (_, a) => (held[a >> 1] ? random() : 0));
  let u = start(), top = 0;
  for (let n = 0; n < 300; n++) { tidy(u); force(u, w); top = 0; for (let a = 0; a < u.length; a++) top += w[a] * u[a]; u.set(w); }
  top *= 1.05;
  while (found.length < count) {
    // Chebyshev polynomials do this much faster than single steps: they are small between `low` and `top`, and large below.
    u = start(); tidy(u);
    let value = 0;
    const low = 0.02 * top, mid = (top + low) / 2, half = (top - low) / 2, degree = 60;
    for (let n = 0; n < steps / degree; n++) {
      let before = u.slice(), now = new Float64Array(u.length);
      force(before, w);
      for (let a = 0; a < u.length; a++) now[a] = (w[a] - mid * before[a]) / half;
      for (let m = 2; m <= degree; m++) {
        force(now, w);
        for (let a = 0; a < u.length; a++) before[a] = (2 * (w[a] - mid * now[a])) / half - before[a];
        [before, now] = [now, before];
      }
      u = now;
      tidy(u);
    }
    force(u, w);
    for (let a = 0; a < u.length; a++) value += w[a] * u[a];
    found.push({ frequency: sqrt(Math.max(0, value)), mode: u });
  }
  return found;
}

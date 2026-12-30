// The order in which the triangles of a transparent surface are drawn: the far ones first, so that near ones cover them.

const STEPS = 65536;                               // depths are sorted in steps of 1/65536 of the size of the surface

/** Three times the middle of each triangle, and how far from the origin these points are at most */
export function middles({ positions, triangles }) {
  const sums = new Float32Array(triangles.length);
  let reach = 0;
  for (let t = 0; t < sums.length; t += 3) {
    for (let k = 0; k < 3; k++) sums[t + k] = positions[3 * triangles[t] + k] + positions[3 * triangles[t + 1] + k] + positions[3 * triangles[t + 2] + k];
    reach = Math.max(reach, Math.hypot(sums[t], sums[t + 1], sums[t + 2]));
  }
  return { sums, reach };
}

/**
 * The triangles from back to front, for a viewer in the direction [x, y, z] of length 1. Along every line of sight things that are
 * nearer lie further in this direction, also in perspective. So the order changes only when the view turns.
 */
export function backToFront(triangles, { sums, reach }, [x, y, z], sorted = new Uint32Array(triangles.length)) {
  const n = triangles.length / 3, key = new Uint16Array(n), start = new Uint32Array(STEPS + 1), scale = (STEPS - 1) / (2 * reach || 1);
  for (let t = 0; t < n; t++) {
    key[t] = scale * (x * sums[3 * t] + y * sums[3 * t + 1] + z * sums[3 * t + 2] + reach);         // rounded down
    start[key[t] + 1]++;
  }
  for (let i = 0; i < STEPS; i++) start[i + 1] += start[i];
  for (let t = 0; t < n; t++) {
    const to = 3 * start[key[t]]++;
    for (let k = 0; k < 3; k++) sorted[to + k] = triangles[3 * t + k];
  }
  return sorted;
}

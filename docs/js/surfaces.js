// The surfaces particles can live on. Each one is described at a size of 1 and scaled up to hold the particles.
//
// All of them are constraints of SAMoS, given by an equation g(x, y, z) = 0. Here they also need a mesh, for the
// picture and for spreading particles evenly at the start.

const { PI, cos, sin, sqrt, exp, hypot } = Math;
const TURN = 2 * PI;

/** A mesh from a function of u and v, both from 0 to 1. at returns [x, y, z]. */
function sheet(nu, nv, at) {
  const positions = [], grid = [], triangles = [];
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j <= nv; j++) {
      positions.push(...at(i / nu, j / nv));
      grid.push(i / nu, j / nv);
    }
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j, b = a + nv + 1;
      triangles.push(a, b, a + 1, a + 1, b, b + 1);
    }
  return { positions, triangles, grid };
}

/** The surface g = 0 inside a periodic cube from -1/2 to 1/2, found by cutting small tetrahedra. */
function levelSet(n, g) {
  const positions = [], triangles = [], known = new Map(), m = n + 1;
  const at = (i) => i / n - 0.5, value = new Float64Array(m ** 3);
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) for (let k = 0; k < m; k++) value[(i * m + j) * m + k] = g(at(i), at(j), at(k)) || 1e-12;
  const cut = (a, b) => {
    const key = a < b ? a * m ** 3 + b : b * m ** 3 + a;
    if (known.has(key)) return known.get(key);
    const f = value[a] / (value[a] - value[b]), p = (c) => [at(Math.floor(c / (m * m))), at(Math.floor(c / m) % m), at(c % m)];
    const [pa, pb] = [p(a), p(b)];
    positions.push(...pa.map((x, c) => x + f * (pb[c] - x)));
    known.set(key, positions.length / 3 - 1);
    return positions.length / 3 - 1;
  };
  const paths = [[1, 2, 4], [1, 4, 2], [2, 1, 4], [2, 4, 1], [4, 1, 2], [4, 2, 1]];           // six tetrahedra around one diagonal
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
    const corner = (bits) => ((i + (bits >> 2)) * m + j + ((bits >> 1) & 1)) * m + k + (bits & 1);
    for (const [a, b] of paths) {
      const all = [corner(0), corner(a), corner(a | b), corner(7)], low = all.filter((c) => value[c] < 0), high = all.filter((c) => value[c] >= 0);
      if (low.length === 1 || high.length === 1) {
        const [one, three] = low.length === 1 ? [low[0], high] : [high[0], low];
        triangles.push(...three.map((c) => cut(one, c)));
      } else if (low.length === 2) {
        const [p, q, r, s] = [cut(low[0], high[0]), cut(low[0], high[1]), cut(low[1], high[1]), cut(low[1], high[0])];
        triangles.push(p, q, r, p, r, s);
      }
    }
  }
  return { positions, triangles };
}

const slider = (key, label, min, max, step, hint) => ({ key, label, min, max, step, hint });
const LENGTH = slider('length', 'Length / radius', 1, 12, 0.1);

/*
 * shape     the numbers that set the form, all of them ratios
 * value     g(x, y, z); its zero is the surface
 * constraint(s, k)  name and parameters in SAMoS for the size k
 * extent    half the size of a box around it, before the margin is added
 * inside    for a surface with a rim: is a point within it?
 * lines     how many lines are drawn on it along u and v
 * wrap      sides along which it goes on through the periodic boundary
 * open      it has no outside, and g grows downwards
 */
export const SURFACES = {
  sphere: {
    label: 'Sphere', lines: [12, 24], shape: [],
    value: () => (x, y, z) => x * x + y * y + z * z - 1,
    mesh: () => sheet(48, 96, (u, v) => [sin(PI * u) * cos(TURN * v), sin(PI * u) * sin(TURN * v), cos(PI * u)]),
    constraint: (s, k) => ['sphere', { r: k }],
    extent: () => [1, 1, 1],
    size: (s, k) => [['Radius', k]],
  },
  ellipsoid: {
    label: 'Ellipsoid', lines: [12, 24], shape: [slider('axisY', 'Axis <i>b</i> / <i>a</i>', 0.4, 2.5, 0.05), slider('axisZ', 'Axis <i>c</i> / <i>a</i>', 0.4, 3, 0.05)],
    value: ({ axisY: b, axisZ: c }) => (x, y, z) => x * x + (y * y) / (b * b) + (z * z) / (c * c) - 1,
    mesh: ({ axisY: b, axisZ: c }) => sheet(64, 96, (u, v) => [sin(PI * u) * cos(TURN * v), b * sin(PI * u) * sin(TURN * v), c * cos(PI * u)]),
    constraint: (s, k) => ['ellipsoid', { a: k, b: k * s.axisY, c: k * s.axisZ }],
    extent: ({ axisY, axisZ }) => [1, axisY, axisZ],
    size: (s, k) => [['Half axes', k, k * s.axisY, k * s.axisZ]],
  },
  torus: {
    label: 'Torus', lines: [36, 12], shape: [slider('tube', 'Thin / wide radius', 0.15, 0.8, 0.01)],
    value: ({ tube }) => (x, y, z) => (1 - hypot(x, y)) ** 2 + z * z - tube * tube,
    mesh: ({ tube: a }) => sheet(128, 56, (u, v) => [(1 + a * cos(TURN * v)) * cos(TURN * u), (1 + a * cos(TURN * v)) * sin(TURN * u), a * sin(TURN * v)]),
    constraint: (s, k) => ['torus', { c: k, a: k * s.tube }],
    extent: ({ tube }) => [1 + tube, 1 + tube, tube],
    size: (s, k) => [['Radii', k, k * s.tube]],
  },
  saddle: {
    label: 'Saddle', lines: [8, 24], open: true, shape: [slider('bend', 'Bending', 0.1, 1.8, 0.05, 'Radius of the rim divided by the radius of curvature in the middle.')],
    value: ({ bend }) => (x, y, z) => 0.5 * bend * (x * x - y * y) - z,
    mesh: ({ bend }) => sheet(40, 128, (u, v) => {
      const x = u * cos(TURN * v), y = u * sin(TURN * v);
      return [x, y, 0.5 * bend * (x * x - y * y)];
    }),
    inside: (x, y) => hypot(x, y) <= 1,
    constraint: (s, k) => ['saddle', { R: k / s.bend, rim: k }],
    extent: ({ bend }) => [1, 1, bend / 2 + 0.05],
    size: (s, k) => [['Rim', k], ['Radius of curvature', k / s.bend]],
  },
  hourglass: {
    label: 'Hourglass', lines: [16, 20], wrap: [false, false, true],
    shape: [slider('waist', 'Depth of the waist', 0, 0.8, 0.01), slider('waists', 'Number of waists', 1, 4, 1), LENGTH],
    value: ({ waist, waists, length }) => (x, y, z) => x * x + y * y - (1 + waist * sin((TURN * waists * z) / length)) ** 2,
    mesh: ({ waist, waists, length }) => sheet(96, 80, (u, v) => {
      const z = (u - 0.5) * length, r = 1 + waist * sin((TURN * waists * z) / length);
      return [r * cos(TURN * v), r * sin(TURN * v), z];
    }),
    constraint: (s, k) => ['hourglass', { R: k, A: k * s.waist, n: s.waists }],
    extent: ({ waist, length }) => [1 + waist, 1 + waist, length / 2],
    size: (s, k) => [['Radius at the waist', k * (1 - s.waist)], ['Widest radius', k * (1 + s.waist)], ['Length', k * s.length]],
  },
  cylinder: {
    label: 'Cylinder', lines: [16, 20], wrap: [false, false, true], shape: [LENGTH],
    value: () => (x, y) => x * x + y * y - 1,
    mesh: ({ length }) => sheet(48, 80, (u, v) => [cos(TURN * v), sin(TURN * v), (u - 0.5) * length]),
    constraint: (s, k) => ['cylinder', { r: k }],
    extent: ({ length }) => [1, 1, length / 2],
    size: (s, k) => [['Radius', k], ['Length', k * s.length]],
  },
  bump: {
    label: 'Bump', lines: [20, 20], open: true, wrap: [true, true, false],
    shape: [slider('height', 'Height / box side', 0, 0.8, 0.01), slider('width', 'Width / box side', 0.05, 0.17, 0.01)],
    value: ({ height, width }) => (x, y, z) => height * exp(-(x * x + y * y) / (2 * width * width)) - z,
    mesh: ({ height, width }) => sheet(96, 96, (u, v) => [u - 0.5, v - 0.5, height * exp(-((u - 0.5) ** 2 + (v - 0.5) ** 2) / (2 * width * width))]),
    constraint: (s, k) => ['gaussian_bump', { A: k * s.height, a: sqrt(2) * k * s.width, b: sqrt(2) * k * s.width }],      // exp(-x^2/a^2 - y^2/b^2)
    extent: ({ height }) => [0.5, 0.5, height],
    size: (s, k) => [['Height', k * s.height], ['Box side', k]],
  },
  peanut: {
    label: 'Peanut', lines: [20, 16], shape: [slider('neck', 'Thickness of the neck', 1.02, 2, 0.01)],
    value: ({ neck: b }) => (x, y, z) => 1 - b ** 4 - 2 * (x * x - y * y - z * z) + (x * x + y * y + z * z) ** 2,
    mesh: ({ neck: b }) => sheet(96, 72, (u, v) => {
      const x = -sqrt(1 + b * b) * cos(PI * u), r = sqrt(Math.max(0, sqrt(4 * x * x + b ** 4) - 1 - x * x));
      return [x, r * cos(TURN * v), r * sin(TURN * v)];
    }),
    constraint: (s, k) => ['peanut', { a: k, b: k * s.neck }],
    extent: ({ neck: b }) => [sqrt(1 + b * b), b, b],
    size: (s, k) => [['Length', 2 * k * sqrt(1 + s.neck ** 2)], ['Radius of the neck', k * sqrt(s.neck ** 2 - 1)]],
  },
  gyroid: {
    label: 'Gyroid', lines: [0, 0], wrap: [true, true, true], shape: [],
    value: () => (x, y, z) => cos(TURN * z) * sin(TURN * x) + cos(TURN * x) * sin(TURN * y) + cos(TURN * y) * sin(TURN * z),
    mesh() { return levelSet(36, this.value()); },
    constraint: () => ['gyroid', {}],
    extent: () => [0.5, 0.5, 0.5],
    size: (s, k) => [['Box side', k]],
  },
};

/** Direction in which g grows, by small differences. */
export function gradient(g, [x, y, z]) {
  const e = 1e-5;
  return [(g(x + e, y, z) - g(x - e, y, z)) / (2 * e), (g(x, y + e, z) - g(x, y - e, z)) / (2 * e), (g(x, y, z + e) - g(x, y, z - e)) / (2 * e)];
}

/** Move a point that is close to the surface onto it. */
export function project(g, point) {
  let p = point;
  for (let i = 0; i < 20; i++) {
    const value = g(...p);
    if (Math.abs(value) < 1e-13) break;
    const d = gradient(g, p), square = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
    if (square < 1e-20) break;
    p = p.map((x, c) => x - (value * d[c]) / square);
  }
  return p;
}

/** Mesh of a surface at size 1, with the sums of triangle areas needed to pick points evenly. */
export function unitSurface(name, shape) {
  const surface = SURFACES[name], { positions, triangles, grid } = surface.mesh(shape), value = surface.value(shape);
  const sums = new Float64Array(triangles.length / 3);
  let area = 0;
  for (let t = 0; t < sums.length; t++) {
    const [a, b, c] = [0, 1, 2].map((k) => positions.slice(3 * triangles[3 * t + k], 3 * triangles[3 * t + k] + 3));
    const u = b.map((x, k) => x - a[k]), v = c.map((x, k) => x - a[k]);
    area += 0.5 * hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
    sums[t] = area;
  }
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    const d = gradient(value, positions.slice(i, i + 3)), size = hypot(...d) || 1;
    normals.set(d.map((x) => x / size), i);
  }
  return { positions, triangles, grid, normals, sums, area, value };
}

/**
 * The mean and the Gaussian curvature of the surface g = 0 at one of its points, from the first and second derivatives of g.
 * The mean curvature is positive if the surface bulges to the side where g grows.
 */
export function curvatureAt(g, [x, y, z]) {
  const e = 1e-4, middle = g(x, y, z), at = [g(x + e, y, z), g(x - e, y, z), g(x, y + e, z), g(x, y - e, z), g(x, y, z + e), g(x, y, z - e)];
  const [a, b, c] = [0, 2, 4].map((i) => (at[i] - at[i + 1]) / (2 * e)), [aa, bb, cc] = [0, 2, 4].map((i) => (at[i] + at[i + 1] - 2 * middle) / (e * e));
  const mixed = (h) => (h(e, e) + h(-e, -e) - h(e, -e) - h(-e, e)) / (4 * e * e);
  const ab = mixed((s, t) => g(x + s, y + t, z)), ac = mixed((s, t) => g(x + s, y, z + t)), bc = mixed((s, t) => g(x, y + s, z + t));
  const square = a * a + b * b + c * c, along = a * a * aa + b * b * bb + c * c * cc + 2 * (a * b * ab + a * c * ac + b * c * bc);
  return {
    mean: (square * (aa + bb + cc) - along) / (2 * square ** 1.5),
    gauss: (a * a * (bb * cc - bc * bc) + b * b * (aa * cc - ac * ac) + c * c * (aa * bb - ab * ab)
      + 2 * (a * b * (ac * bc - ab * cc) + a * c * (ab * bc - ac * bb) + b * c * (ab * ac - aa * bc))) / (square * square),
  };
}

/**
 * Both curvatures at all corners of the mesh, at size 1. reach: the colours go from -reach to reach. Where a small part of the
 * surface is curved much more than the rest, reach leaves it out (beyond), or nothing else could be seen. even: the same everywhere.
 */
export function curvatures(name, { value, positions, triangles, sums, area }) {
  const n = positions.length / 3, share = new Float64Array(n), side = SURFACES[name].open ? -1 : 1, out = {};
  for (let t = 0; t < triangles.length; t++) {
    const k = Math.floor(t / 3);
    share[triangles[t]] += (sums[k] - (k ? sums[k - 1] : 0)) / (3 * area);
  }
  for (const key of ['gauss', 'mean']) out[key] = { values: new Float32Array(n) };
  for (let i = 0; i < n; i++) {
    const { gauss, mean } = curvatureAt(value, project(value, positions.slice(3 * i, 3 * i + 3)));
    out.gauss.values[i] = gauss;
    out.mean.values[i] = side * mean;
  }
  for (const one of Object.values(out)) {
    const size = one.values.map(Math.abs), order = Uint32Array.from(size, (_, i) => i).sort((i, j) => size[i] - size[j]);
    let sum = 0, k = 0;
    while (k < n - 1 && (sum += share[order[k]]) < 0.95) k++;
    one.most = size[order[n - 1]];
    one.reach = one.most > 2 * size[order[k]] ? size[order[k]] : one.most;
  }
  // One of the two can be zero, or nearly so, as on the cylinder and the gyroid. Its scale then follows from the other one.
  const typical = 0.2 * Math.max(out.mean.reach, sqrt(out.gauss.reach));
  out.mean.reach = Math.max(out.mean.reach, typical) || 1;
  out.gauss.reach = Math.max(out.gauss.reach, typical ** 2) || 1;
  for (const one of Object.values(out)) {
    const [low, high] = one.values.reduce(([a, b], x) => [Math.min(a, x), Math.max(b, x)], [Infinity, -Infinity]);
    one.beyond = one.most > 1.001 * one.reach;
    one.even = high - low < 1e-3 * one.reach;
  }
  return out;
}

/** A point drawn evenly from the surface. */
export function pointOn(unit, random) {
  const target = random.next() * unit.area;
  let low = 0, high = unit.sums.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (unit.sums[middle] < target) low = middle + 1;
    else high = middle;
  }
  let u = random.next(), v = random.next();
  if (u + v > 1) [u, v] = [1 - u, 1 - v];
  const [a, b, c] = [0, 1, 2].map((k) => 3 * unit.triangles[3 * low + k]), p = unit.positions;
  return project(unit.value, [0, 1, 2].map((k) => p[a + k] + u * (p[b + k] - p[a + k]) + v * (p[c + k] - p[a + k])));
}

// Where the picture is seen from.
//
// The view has its own axes: x to the right, y up and z towards the viewer, with the target at the origin. For a picture
// in perspective the eye is at (0, 0, distance).

const { sin, cos, tan, hypot, max, min, PI } = Math;
const ANGLE = (28 * PI) / 180;                     // from the bottom to the top of the picture

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = hypot(...a); return a.map((x) => x / l); };

export const VIEWS = {
  top: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  front: [1, 0, 0, 0, 0, 1, 0, -1, 0],
  side: [0, 1, 0, 0, 0, 1, 1, 0, 0],
};
/** From above and a little to the side */
VIEWS.slanted = (() => {
  const back = unit([0.42, -0.86, 0.5]), right = unit(cross([0, 0, 1], back)), up = cross(back, right);
  return [...right, ...up, ...back];
})();

export class Camera {
  constructor() {
    this.width = this.height = 1;
    this.scale = this.fitted = 1;                  // pixels per unit of length at the target
    this.target = [0, 0, 0];
    this.axes = [...VIEWS.top];                    // right, up and back in the coordinates of the system, one after the other
    this.perspective = true;
    this.following = true;                         // fit the system to the window whenever one of them changes
  }

  resize(width, height) {
    this.width = max(1, width);
    this.height = max(1, height);
  }

  get distance() { return this.height / 2 / (this.scale * tan(ANGLE / 2)); }

  /** Coordinates of a point in the view */
  toView(x, y, z) {
    const a = this.axes, t = this.target, dx = x - t[0], dy = y - t[1], dz = z - t[2];
    return [a[0] * dx + a[1] * dy + a[2] * dz, a[3] * dx + a[4] * dy + a[5] * dz, a[6] * dx + a[7] * dy + a[8] * dz];
  }

  /** Place on screen, how near it is, and pixels per unit of length there. The last one is 0 behind the eye. */
  toScreen(x, y, z) {
    const v = this.toView(x, y, z), w = this.perspective ? 1 - v[2] / this.distance : 1, s = w > 0.02 ? this.scale / w : 0;
    return [this.width / 2 + v[0] * s, this.height / 2 - v[1] * s, v[2], s];
  }

  /** The point in the plane through the target that is seen at a place on screen */
  toPlane(sx, sy) {
    const x = (sx - this.width / 2) / this.scale, y = (this.height / 2 - sy) / this.scale, a = this.axes;
    return this.target.map((t, k) => t + x * a[k] + y * a[3 + k]);
  }

  /** Turn the system like a ball under the pointer. */
  rotate(dx, dy) {
    const angle = hypot(dx, dy) * (PI / max(300, min(this.width, this.height)));
    if (angle === 0) return;
    const l = hypot(dx, dy), n = [dy / l, dx / l, 0], c = cos(angle), s = sin(angle);        // in the view
    const turn = (v) => {
      const d = (n[0] * v[0] + n[1] * v[1]) * (1 - c), k = cross(n, v);
      return v.map((x, i) => x * c + k[i] * s + n[i] * d);
    };
    this.#columns(turn);
  }

  /** Turn around the vertical axis of the system. */
  spin(angle) {
    const c = cos(angle), s = sin(angle), a = this.axes;
    for (let r = 0; r < 9; r += 3) [a[r], a[r + 1]] = [a[r] * c + a[r + 1] * s, a[r + 1] * c - a[r] * s];
  }

  #columns(turn) {
    const a = this.axes;
    for (let k = 0; k < 3; k++) [a[k], a[3 + k], a[6 + k]] = turn([a[k], a[3 + k], a[6 + k]]);
    const back = unit(a.slice(6)), right = unit(cross(a.slice(3, 6), back));                 // rounding errors must not add up
    this.axes = [...right, ...cross(back, right), ...back];
  }

  pan(dx, dy) {
    this.following = false;
    const a = this.axes;
    this.target = this.target.map((t, k) => t - (dx * a[k] - dy * a[3 + k]) / this.scale);
  }

  /** Zoom so that what lies under the pointer stays there. */
  zoomAt(sx, sy, factor) {
    const scale = max(this.fitted / 20, min(this.fitted * 400, this.scale * factor)), before = this.toPlane(sx, sy);
    this.scale = scale;
    const after = this.toPlane(sx, sy);
    this.target = this.target.map((t, k) => t + before[k] - after[k]);
    this.following = false;
  }

  /** Show all points, given as [x, y, z, x, y, z, ...]. right, bottom: pixels there that are covered by something else. */
  fit(points, margin, { right = 0, bottom = 0 } = {}) {
    this.target = [0, 0, 0];
    const width = max(50, this.width - right), height = max(50, this.height - bottom);
    for (let i = 0; i < 12; i++) {                 // in perspective the size of the picture depends on the scale, so step by step
      let x = 0, y = 0;
      for (let k = 0; k < points.length; k += 3) {
        const p = this.toScreen(points[k], points[k + 1], points[k + 2]);
        x = max(x, Math.abs(p[0] - this.width / 2));
        y = max(y, Math.abs(p[1] - this.height / 2));
        if (p[3] === 0) x = 10 * this.width;
      }
      const factor = min(((0.5 - margin) * width) / max(1e-9, x), ((0.5 - margin) * height) / max(1e-9, y));
      this.scale *= factor;
      if (Math.abs(factor - 1) < 1e-3) break;
    }
    this.fitted = this.scale;
    const x = right / 2 / this.scale, y = bottom / 2 / this.scale;
    this.target = this.target.map((t, k) => t + x * this.axes[k] - y * this.axes[3 + k]);
    this.following = true;
  }
}

// The paths of particles: their last positions, in a ring that is written over again and again.

export const MOST_POINTS = 150000;             // for all paths together, so that drawing stays fast

export class Trails {
  constructor() { this.clear(); }

  clear() {
    this.ids = [];
    this.key = '';
    this.memory = 0;
    this.count = this.head = 0;                 // filled places, and the place to be written next
    this.data = new Float32Array(0);
  }

  /** Remember these particles, each over this many frames. What is known of them stays. */
  watch(ids, memory) {
    memory = Math.max(2, Math.min(memory, Math.floor(MOST_POINTS / Math.max(1, ids.length))));
    const key = `${ids.length}|${memory}|${ids.length < 5000 ? ids.join() : 'all'}`;
    if (key === this.key) return;
    const old = { ...this }, place = new Map(old.ids.map((id, k) => [id, k])), keep = Math.min(old.count, memory);
    this.key = key;
    this.ids = ids;
    this.memory = memory;
    this.data = new Float32Array(3 * memory * ids.length).fill(NaN);
    for (let t = 0; t < keep; t++) {
      const from = (old.head - keep + t + old.memory) % old.memory;
      ids.forEach((id, k) => {
        const p = place.get(id);
        if (p !== undefined) this.data.set(old.data.subarray(3 * (from * old.ids.length + p), 3 * (from * old.ids.length + p) + 3), 3 * (t * ids.length + k));
      });
    }
    this.count = keep;
    this.head = keep % memory;
  }

  add(positions) {
    const n = this.ids.length;
    if (!n) return;
    for (let k = 0; k < n; k++) for (let c = 0; c < 3; c++) this.data[3 * (this.head * n + k) + c] = positions[3 * this.ids[k] + c];
    this.head = (this.head + 1) % this.memory;
    this.count = Math.min(this.memory, this.count + 1);
  }

  /** Pieces of line for the painter. colourOf(id) is packed, or null to leave a particle out. Pieces across the boundary are skipped. */
  lines(into, colourOf, box, wrap) {
    const n = this.ids.length, pieces = n * Math.max(0, this.count - 1), half = box.map((l, k) => (wrap[k] ? l / 2 : Infinity)), d = this.data;
    if (!(into.colour?.length >= pieces)) Object.assign(into, { a: new Float32Array(6 * pieces), b: new Float32Array(6 * pieces), colour: new Uint32Array(2 * pieces) });
    const colours = this.ids.map(colourOf);
    let m = 0;
    for (let t = 1; t < this.count; t++) {
      const now = (this.head - this.count + t + this.memory) % this.memory, before = (now + this.memory - 1) % this.memory;
      const alpha = Math.round(255 * (0.12 + (0.88 * t) / (this.count - 1)));
      for (let k = 0; k < n; k++) {
        const a = 3 * (before * n + k), b = 3 * (now * n + k);
        if (colours[k] === null || !(Math.abs(d[b] - d[a]) < half[0] && Math.abs(d[b + 1] - d[a + 1]) < half[1] && Math.abs(d[b + 2] - d[a + 2]) < half[2])) continue;
        for (let c = 0; c < 3; c++) {
          into.a[3 * m + c] = d[a + c];
          into.b[3 * m + c] = d[b + c];
        }
        into.colour[m++] = ((colours[k] & 0xffffff) | (alpha << 24)) >>> 0;
      }
    }
    into.n = m;
    return into;
  }
}

// Draws particles, bonds, paths, arrows and surfaces with WebGL 2.
//
// Particles are not made of triangles. Each one is a square that faces the viewer, and the fragment shader finds where
// the ray through a pixel meets the ball. This also gives the right depth where balls overlap.

import { backToFront, middles } from './order.js';

// Shared by all vertex shaders. depth: how a distance becomes a depth; eye: distance of the eye, or 0 without perspective.
const VIEW = `#version 300 es
precision highp float;
uniform mat3 axes; uniform vec3 target, shift; uniform vec2 zoom, depth, size; uniform float eye;
vec3 toView(vec3 p) { return axes * (p + shift - target); }
float nearness(vec3 v) { return eye > 0.0 ? 1.0 - v.z / eye : 1.0; }
vec4 project(vec3 v) { float w = nearness(v); return vec4(v.xy * zoom, eye > 0.0 ? depth.x * w + depth.y : depth.y - depth.x * v.z, w); }
vec3 towards(vec3 v) { return eye > 0.0 ? normalize(vec3(0.0, 0.0, eye) - v) : vec3(0.0, 0.0, 1.0); }
const vec4 NOWHERE = vec4(2.0, 2.0, 2.0, 1.0);
`;
// Shared by all fragment shaders. fog: how strong, and the distance over which it grows; fade: for periodic copies.
const LIGHT = `#version 300 es
precision highp float;
uniform vec3 paper; uniform vec2 fog; uniform vec2 depth; uniform float eye, fade; uniform bool smoothEdges;
out vec4 result;
float depthOf(vec3 v) { return 0.5 + 0.5 * (eye > 0.0 ? depth.x + depth.y / (1.0 - v.z / eye) : depth.y - depth.x * v.z); }
vec3 distant(vec3 colour, float z) { return mix(colour, paper, 1.0 - (1.0 - fade) * (1.0 - fog.x * clamp(-z / fog.y, 0.0, 1.0))); }
vec3 shade(vec3 colour, vec3 n) {
  const vec3 lamp = vec3(-0.322, 0.507, 0.799);
  float light = 0.5 + 0.5 * dot(n, lamp), shine = pow(max(0.0, 2.0 * dot(n, lamp) * n.z - lamp.z), 24.0);
  return colour * mix(0.42, 1.08, light) + 0.16 * shine;
}
void put(vec3 colour, float cover, float opacity) {
  if (!smoothEdges) cover = step(0.5, cover);
  if (cover <= 0.0) discard;
  result = opacity < 1.0 ? vec4(colour, 1.0) * cover * opacity : vec4(colour, cover);
}
`;

const BALL_VERTEX = `${VIEW}
in vec2 corner; in vec4 ball; in vec4 colour; in vec3 way;
flat out vec4 v_ball; flat out vec4 v_colour; flat out vec3 v_way; out vec3 v_at;
void main() {
  vec3 c = toView(ball.xyz); float r = ball.w, s = r;
  vec3 right = vec3(1.0, 0.0, 0.0), up = vec3(0.0, 1.0, 0.0);
  if (eye > 0.0) {
    vec3 from = vec3(0.0, 0.0, eye) - c; float l = length(from);
    if (from.z < 0.02 * eye || l < 1.05 * r) { gl_Position = NOWHERE; return; }
    from /= l;
    right = normalize(cross(vec3(0.0, 1.0, 0.0), from)); up = cross(from, right);
    s = r * l / sqrt(l * l - r * r);
  }
  s += 3.0 * nearness(c) / (zoom.y * size.y);          // one and a half pixels more, for smooth edges
  v_at = c + s * (corner.x * right + corner.y * up);
  v_ball = vec4(c, r); v_colour = colour; v_way = axes * way;
  gl_Position = project(v_at);
}`;
const BALL_FRAGMENT = `${LIGHT}
flat in vec4 v_ball; flat in vec4 v_colour; flat in vec3 v_way; in vec3 v_at;
uniform int mark;                                       // 0: none, 1: one end, 2: both ends
void main() {
  vec3 dir = eye > 0.0 ? normalize(v_at - vec3(0.0, 0.0, eye)) : vec3(0.0, 0.0, -1.0);
  vec3 from = v_at - v_ball.xyz; from -= dot(from, dir) * dir;        // where the ray is closest to the centre
  float r = v_ball.w, h = length(from), cover = clamp((r - h) / max(1e-6, fwidth(h)) + 0.5, 0.0, 1.0);
  if (cover <= 0.0) discard;
  vec3 out_ = from - sqrt(max(0.0, r * r - h * h)) * dir, n = out_ / max(r, h);
  vec3 colour = v_colour.rgb;
  if (mark > 0) {
    float along = dot(n, v_way); if (mark == 2) along = abs(along);
    float edge = max(1e-4, fwidth(along)), light = dot(colour, vec3(0.299, 0.587, 0.114));
    colour = mix(colour, light > 0.68 ? vec3(0.13, 0.15, 0.2) : vec3(1.0, 0.99, 0.96), 0.85 * smoothstep(-edge, edge, along - 0.72));
  }
  colour = shade(colour, n) * (1.0 - 0.3 * smoothstep(0.8, 1.0, h / r));
  vec3 v = v_ball.xyz + out_;
  gl_FragDepth = depthOf(v);
  put(distant(colour, v.z), cover, v_colour.a);
}`;

// A particle in the form of a rod: a ball moved along a line. Rods live in the plane, which is drawn without perspective,
// so all rays go straight down and only the direction of the rod matters. half_: half the length of the line.
const CAPSULE_VERTEX = `${VIEW}
in vec2 corner; in vec4 ball; in vec4 colour; in vec3 way; in float half_;
flat out vec4 v_ball; flat out vec4 v_colour; flat out vec4 v_way; out vec2 v_at;
void main() {
  vec3 c = toView(ball.xyz), u = axes * way; float flat_ = length(u.xy);
  vec2 along = flat_ > 1e-4 ? u.xy / flat_ : vec2(1.0, 0.0);
  float s = ball.w + 3.0 / (zoom.y * size.y);          // one and a half pixels more, for smooth edges
  v_at = corner.x * (half_ * flat_ + s) * along + corner.y * s * vec2(-along.y, along.x);
  v_ball = vec4(c, ball.w); v_colour = colour; v_way = vec4(u, half_);
  gl_Position = project(c + vec3(v_at, 0.0));
}`;
const CAPSULE_FRAGMENT = `${LIGHT}
flat in vec4 v_ball; flat in vec4 v_colour; flat in vec4 v_way; in vec2 v_at;
uniform int mark;                                       // 0: none, 1: one end, 2: both ends
void main() {
  vec3 u = v_way.xyz; float r = v_ball.w, l = v_way.w, flat2 = dot(u.xy, u.xy);
  float near = flat2 > 1e-6 ? clamp(dot(v_at, u.xy) / flat2, -l, l) : 0.0, h = length(v_at - near * u.xy);
  float cover = clamp((r - h) / max(1e-6, fwidth(h)) + 0.5, 0.0, 1.0);
  if (cover <= 0.0) discard;
  float s = u.z < 0.0 ? -l : l;                         // the ball at the place s of the line is the one that is seen
  if (flat2 > 1e-6) {                                   // where the ray enters the endless cylinder around the line
    float across = dot(v_at, vec2(-u.y, u.x)) / sqrt(flat2), up = sqrt(max(0.0, r * r - across * across) / flat2);
    s = clamp(dot(v_at, u.xy) + up * u.z, -l, l);
  }
  vec2 off = v_at - s * u.xy; float d = length(off);
  vec3 n = vec3(off, sqrt(max(0.0, r * r - d * d))) / max(r, d), at = s * u + r * n;
  vec3 colour = v_colour.rgb;
  if (mark > 0) {
    float along = dot(at, u); if (mark == 2) along = abs(along);
    float edge = max(1e-4 * r, fwidth(along)), light = dot(colour, vec3(0.299, 0.587, 0.114));
    colour = mix(colour, light > 0.68 ? vec3(0.13, 0.15, 0.2) : vec3(1.0, 0.99, 0.96), 0.85 * smoothstep(-edge, edge, along - l - 0.05 * r));
  }
  colour = shade(colour, n) * (1.0 - 0.3 * smoothstep(0.8, 1.0, h / r));
  vec3 v = v_ball.xyz + at;
  gl_FragDepth = depthOf(v);
  put(distant(colour, v.z), cover, v_colour.a);
}`;

// A line between two points with a width in pixels
const LINE_VERTEX = `${VIEW}
in vec2 corner; in vec3 a, b; in vec4 colour; uniform float width, lift;
out vec2 v_line; flat out vec2 v_shape; flat out vec4 v_colour; out vec3 v_at;
void main() {
  vec3 p = toView(a), q = toView(b); p += lift * towards(p); q += lift * towards(q);
  if (nearness(p) < 0.02 || nearness(q) < 0.02) { gl_Position = NOWHERE; return; }
  vec4 A = project(p), B = project(q);
  vec2 s = 0.5 * size * A.xy / A.w, e = 0.5 * size * B.xy / B.w, along = e - s; float len = length(along);
  along = len > 1e-4 ? along / len : vec2(1.0, 0.0);
  float reach = 0.5 * width + 1.0; bool end = corner.x > 0.0;
  v_line = vec2(corner.x * (0.5 * len + reach), corner.y * reach);
  vec2 at = 0.5 * (s + e) + v_line.x * along + v_line.y * vec2(-along.y, along.x);
  vec4 P = end ? B : A;
  gl_Position = vec4(2.0 * at / size * P.w, P.z, P.w);
  v_shape = vec2(0.5 * len, 0.5 * width); v_colour = colour; v_at = end ? q : p;
}`;
const LINE_FRAGMENT = `${LIGHT}
in vec2 v_line; flat in vec2 v_shape; flat in vec4 v_colour; in vec3 v_at;
void main() {
  float d = length(vec2(max(abs(v_line.x) - v_shape.x, 0.0), v_line.y)) - v_shape.y;
  put(mix(paper, distant(v_colour.rgb, v_at.z), v_colour.a), clamp(0.5 - d, 0.0, 1.0), 1.0);
}`;

// A round rod between two points: a band that faces the viewer
const ROD_VERTEX = `${VIEW}
in vec2 corner; in vec3 a, b; in vec4 colour; uniform float radius;
out vec3 v_at; out float v_s; flat out vec3 v_side, v_front; flat out vec4 v_colour;
void main() {
  vec3 p = toView(a), q = toView(b), front = towards(0.5 * (p + q)), side = cross(q - p, front); float l = length(side);
  if (l < 1e-6 || nearness(p) < 0.02 || nearness(q) < 0.02) { gl_Position = NOWHERE; return; }
  v_side = side / l; v_front = normalize(cross(v_side, q - p)); v_s = corner.y; v_colour = colour;
  v_at = (corner.x > 0.0 ? q : p) + radius * corner.y * v_side;
  gl_Position = project(v_at);
}`;
const ROD_FRAGMENT = `${LIGHT}
in vec3 v_at; in float v_s; flat in vec3 v_side, v_front; flat in vec4 v_colour; uniform float radius;
void main() {
  float s = clamp(v_s, -1.0, 1.0), up = sqrt(1.0 - s * s); vec3 v = v_at + radius * up * v_front;
  gl_FragDepth = depthOf(v);
  put(distant(shade(v_colour.rgb * 0.92, v_side * s + v_front * up), v.z), 1.0, v_colour.a);
}`;

// How far a place is from the edge of a flat arrow that begins at 0 and goes along x. It is negative inside.
const ARROW_EDGE = `
float arrowEdge(vec2 place, float l, float head) {
  float tip = min(head * 1.5, 0.7 * l), y = abs(place.y), x = place.x, start = l - tip;
  float shaft = max(y - 0.24 * head, max(-x, x - start - 0.2 * tip));
  vec2 slope = normalize(vec2(0.62 * head, tip));
  return min(shaft, max(start - x, dot(vec2(x - start, y - 0.62 * head), slope)));
}
`;

// A flat arrow that faces the viewer, with a rim in the colour of the background
const ARROW_VERTEX = `${VIEW}
in vec2 corner; in vec3 a, b; uniform float lift, head;
out vec2 v_place; flat out float v_length; out vec3 v_at;
void main() {
  vec3 p = toView(a), q = toView(b), front = towards(0.5 * (p + q)); p += lift * front; q += lift * front;
  vec3 along = q - p, side = cross(along, front); float l = length(along), m = length(side);
  if (l < 1e-6 || nearness(p) < 0.02 || nearness(q) < 0.02) { gl_Position = NOWHERE; return; }
  along /= l; side = m < 1e-6 ? vec3(1.0, 0.0, 0.0) : side / m;
  float wide = 1.4 * head, x = corner.x > 0.0 ? l + 0.5 * head : -0.5 * head;
  v_place = vec2(x, corner.y * wide); v_length = l;
  v_at = p + along * x + side * v_place.y;
  gl_Position = project(v_at);
}`;
const ARROW_FRAGMENT = `${LIGHT}${ARROW_EDGE}in vec2 v_place; flat in float v_length; in vec3 v_at; uniform vec3 ink; uniform float head;
void main() {
  float d = arrowEdge(v_place, v_length, head), w = max(1e-6, length(fwidth(v_place)) * 0.7);
  put(distant(mix(paper, ink, clamp(0.5 - d / w, 0.0, 1.0)), v_at.z), clamp(0.5 - (d - 0.16 * head) / w, 0.0, 1.0), 1.0);
}`;

// A particle in the form of such an arrow, with its middle at the place of the particle. ball.w: size of the head;
// half_: half the length. Particles that go both ways are bars without a head.
const DART_VERTEX = `${VIEW}
in vec2 corner; in vec4 ball; in vec4 colour; in vec3 way; in float half_; uniform float lift;
out vec2 v_place; flat out vec2 v_form; flat out vec4 v_colour; out vec3 v_at;
void main() {
  vec3 c = toView(ball.xyz), along = axes * way, front = towards(c); c += lift * front;
  float l = length(along), head = ball.w;
  if (l < 1e-6 || nearness(c + half_ * along) < 0.02 || nearness(c - half_ * along) < 0.02) { gl_Position = NOWHERE; return; }
  along /= l;
  vec3 side = cross(along, front); float m = length(side); side = m < 1e-6 ? vec3(1.0, 0.0, 0.0) : side / m;
  vec2 at = corner * vec2(half_ + 0.5 * head, 1.4 * head);
  v_place = at + vec2(half_, 0.0); v_form = vec2(2.0 * half_, head); v_colour = colour;
  v_at = c + at.x * along + at.y * side;
  gl_Position = project(v_at);
}`;
const DART_FRAGMENT = `${LIGHT}${ARROW_EDGE}
in vec2 v_place; flat in vec2 v_form; flat in vec4 v_colour; in vec3 v_at; uniform int mark;
void main() {
  float l = v_form.x, head = v_form.y, w = max(1e-6, length(fwidth(v_place)) * 0.7);
  float d = mark == 2 ? max(abs(v_place.y) - 0.3 * head, abs(v_place.x - 0.5 * l) - 0.5 * l) : arrowEdge(v_place, l, head);
  put(distant(mix(paper, v_colour.rgb, clamp(0.5 - d / w, 0.0, 1.0)), v_at.z), clamp(0.5 - (d - 0.16 * head) / w, 0.0, 1.0), v_colour.a);
}`;

const SHEET_VERTEX = `${VIEW}
in vec3 position, normal; in vec2 grid; in vec4 paint; uniform float scale;
out vec3 v_at, v_normal, v_place, v_paint; out vec2 v_grid;
void main() {
  v_place = position * scale; v_at = toView(v_place); v_normal = axes * normal; v_grid = grid; v_paint = paint.rgb;
  gl_Position = project(v_at);
}`;
const SHEET_FRAGMENT = `${LIGHT}
in vec3 v_at, v_normal, v_place, v_paint; in vec2 v_grid;
uniform vec3 tint, line, low, high; uniform vec2 lines; uniform float opacity; uniform bool painted;
void main() {
  if (any(lessThan(v_place, low)) || any(greaterThan(v_place, high))) discard;
  vec3 front = eye > 0.0 ? normalize(vec3(0.0, 0.0, eye) - v_at) : vec3(0.0, 0.0, 1.0), n = normalize(v_normal);
  float facing = dot(n, front); n = facing < 0.0 ? -n : n; facing = abs(facing);
  vec3 colour = painted ? mix(v_paint, shade(v_paint, n), 0.6) : shade(tint, n); float a = opacity * (1.0 + 1.2 * pow(1.0 - facing, 2.0));
  if (lines.x > 0.0) {
    vec2 g = v_grid * lines, d = abs(fract(g - 0.5) - 0.5) / max(vec2(1e-6), fwidth(g));
    float on = (1.0 - min(1.0, min(d.x, d.y) / 1.1)) * min(1.0, 0.35 / max(fwidth(g).x, fwidth(g).y));
    colour = mix(colour, line, 0.45 * on); a = mix(a, max(a, 0.6), 0.55 * on * min(1.0, 4.0 * opacity));
  }
  a = min(a, 1.0);
  result = vec4(distant(colour, v_at.z), 1.0) * a;
}`;

const SHARED = ['axes', 'target', 'shift', 'zoom', 'depth', 'size', 'eye', 'paper', 'fog', 'fade', 'smoothEdges'];
const CORNERS = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);

export class Painter {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, premultipliedAlpha: true, preserveDrawingBuffer: true });
    if (!gl) throw new Error('This page needs WebGL 2, which this browser does not offer.');
    this.gl = gl;
    this.#prepare();
    canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => {
      this.#prepare();
      this.onrestore?.();
    });
  }

  #prepare() {
    const gl = this.gl;
    this.samples = gl.getParameter(gl.SAMPLES);
    const instanced = (vertex, fragment, uniforms, attributes) => {
      const part = this.#program(vertex, fragment, uniforms);
      part.vao = gl.createVertexArray();
      gl.bindVertexArray(part.vao);
      this.#attribute(part, 'corner', 2, gl.FLOAT, 0);
      gl.bufferData(gl.ARRAY_BUFFER, CORNERS, gl.STATIC_DRAW);
      part.buffers = attributes.map(([name, size, bytes]) => this.#attribute(part, name, size, bytes ? gl.UNSIGNED_BYTE : gl.FLOAT, 1));
      return part;
    };
    this.balls = instanced(BALL_VERTEX, BALL_FRAGMENT, ['mark'], [['ball', 4], ['colour', 4, true], ['way', 3]]);
    this.capsules = instanced(CAPSULE_VERTEX, CAPSULE_FRAGMENT, ['mark'], [['ball', 4], ['colour', 4, true], ['way', 3], ['half_', 1]]);
    this.darts = instanced(DART_VERTEX, DART_FRAGMENT, ['mark', 'lift'], [['ball', 4], ['colour', 4, true], ['way', 3], ['half_', 1]]);
    this.lines = instanced(LINE_VERTEX, LINE_FRAGMENT, ['width', 'lift'], [['a', 3], ['b', 3], ['colour', 4, true]]);
    this.rods = instanced(ROD_VERTEX, ROD_FRAGMENT, ['radius'], [['a', 3], ['b', 3], ['colour', 4, true]]);
    this.arrows = instanced(ARROW_VERTEX, ARROW_FRAGMENT, ['lift', 'head', 'ink'], [['a', 3], ['b', 3]]);
    this.sheet = this.#program(SHEET_VERTEX, SHEET_FRAGMENT, ['scale', 'tint', 'line', 'low', 'high', 'lines', 'opacity', 'painted']);
    this.sheet.vao = gl.createVertexArray();
    gl.bindVertexArray(this.sheet.vao);
    this.sheet.buffers = [['position', 3], ['normal', 3], ['grid', 2], ['paint', 4, true]].map(([name, size, bytes]) => this.#attribute(this.sheet, name, size, bytes ? gl.UNSIGNED_BYTE : gl.FLOAT, 0));
    this.sheet.triangles = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.sheet.triangles);
    gl.bindVertexArray(null);
    this.sheet.count = 0;
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  #attribute(part, name, size, type, divisor) {
    const gl = this.gl, buffer = gl.createBuffer(), at = gl.getAttribLocation(part.program, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    if (at < 0) return buffer;
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, type, type === gl.UNSIGNED_BYTE, 0, 0);
    gl.vertexAttribDivisor(at, divisor);
    return buffer;
  }

  #program(vertex, fragment, uniforms) {
    const gl = this.gl, program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(program));
    return { program, at: Object.fromEntries([...SHARED, ...uniforms].map((name) => [name, gl.getUniformLocation(program, name)])) };
  }

  /** The surface the particles live on: { positions, normals, grid, triangles } at size 1, or null. */
  setSheet(mesh) {
    const gl = this.gl;
    this.sheet.count = mesh ? mesh.triangles.length : 0;
    if (!mesh) return;
    gl.bindVertexArray(this.sheet.vao);
    const n = mesh.positions.length / 3;
    [mesh.positions, mesh.normals, mesh.grid ?? new Float32Array(2 * n), new Uint32Array(n)].forEach((data, i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.sheet.buffers[i]);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.sheet.triangles);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.triangles, gl.DYNAMIC_DRAW);
    gl.bindVertexArray(null);
    Object.assign(this.sheet, { mesh: mesh.triangles, middles: middles(mesh), sorted: new Uint32Array(mesh.triangles.length), seenFrom: null, painted: false });
  }

  /** Give each corner of the surface a colour of its own, or none if the surface has one colour. */
  paintSheet(colours) {
    const gl = this.gl;
    this.sheet.painted = !!colours;
    if (!colours) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sheet.buffers[3]);
    gl.bufferData(gl.ARRAY_BUFFER, colours, gl.STATIC_DRAW);
  }

  /** What is transparent has to be drawn from back to front. This is needed again only when the view has turned. */
  #sortSheet() {
    const { sheet, gl } = this, a = this.common.axes, back = [a[2], a[5], a[8]];
    if (sheet.seenFrom?.every((x, i) => x === back[i])) return;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sheet.triangles);
    gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, backToFront(sheet.mesh, sheet.middles, back, sheet.sorted));
    sheet.seenFrom = back;
  }

  /** Clear the picture and set what is the same for all parts. reach: distance from the target within which everything lies. */
  begin({ camera, paper, fog, reach }) {
    const gl = this.gl, w = this.canvas.width, h = this.canvas.height;
    gl.viewport(0, 0, w, h);
    gl.clearColor(...paper, 1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const eye = camera.perspective ? camera.distance : 0, near = eye ? Math.max(-reach, -0.98 * eye) : -reach, far = reach;
    let depth = [2 / (far - near), -(far + near) / (far - near)];
    if (eye) {                                            // depth = A + B / w has to be -1 at the near end and 1 at the far end
      const wn = 1 + near / eye, wf = 1 + far / eye, b = 2 / (1 / wf - 1 / wn);
      depth = [-1 - b / wn, b];
    }
    const a = camera.axes;
    this.common = {
      axes: new Float32Array([a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]]), target: camera.target, eye, depth, paper, fog, size: [w, h],
      zoom: [(2 * camera.scale) / camera.width, (2 * camera.scale) / camera.height],
    };
  }

  #use(part) {
    const gl = this.gl, c = this.common, at = part.at;
    gl.useProgram(part.program);
    gl.bindVertexArray(part.vao);
    gl.uniformMatrix3fv(at.axes, false, c.axes);
    gl.uniform3fv(at.target, c.target);
    gl.uniform3f(at.shift, 0, 0, 0);
    gl.uniform2fv(at.zoom, c.zoom);
    gl.uniform2fv(at.depth, c.depth);
    gl.uniform2fv(at.size, c.size);
    gl.uniform1f(at.eye, c.eye);
    gl.uniform3fv(at.paper, c.paper);
    gl.uniform2fv(at.fog, c.fog);
    gl.uniform1f(at.fade, 0);
    gl.uniform1i(at.smoothEdges, this.samples > 1 ? 1 : 0);
  }

  /** Draw n copies of a part, once for each place in copies: [{ x, y, fade }]. */
  #instances(part, data, n, copies, blend = false) {
    if (!n) return;
    const gl = this.gl;
    data.forEach((array, i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, part.buffers[i]);
      gl.bufferData(gl.ARRAY_BUFFER, array, gl.STREAM_DRAW);
    });
    gl[blend ? 'enable' : 'disable'](gl.BLEND);
    gl[blend ? 'disable' : 'enable'](gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.depthMask(!blend);
    if (blend) gl.uniform1i(part.at.smoothEdges, 1);
    for (const copy of copies) {
      gl.uniform3f(part.at.shift, copy.x, copy.y, 0);
      gl.uniform1f(part.at.fade, copy.fade);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    }
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  }

  /** clear: some are transparent, and they come in order from the back to the front. */
  drawBalls({ ball, colour, way, n }, { mark, copies, clear = false }) {
    this.#use(this.balls);
    this.gl.uniform1i(this.balls.at.mark, mark);
    this.#instances(this.balls, [ball.subarray(0, 4 * n), colour.subarray(0, n), way.subarray(0, 3 * n)], n, copies, clear);
  }

  /** Particles that are rods. half: half the distance between the centres of their two round ends. */
  drawCapsules({ ball, colour, way, half, n }, { mark, copies, clear = false }) {
    this.#use(this.capsules);
    this.gl.uniform1i(this.capsules.at.mark, mark);
    this.#instances(this.capsules, [ball.subarray(0, 4 * n), colour.subarray(0, n), way.subarray(0, 3 * n), half.subarray(0, n)], n, copies, clear);
  }

  /** Particles that are arrows. ball: also the size of the head; half: half the length; mark: 2 for bars without a head. */
  drawDarts({ ball, colour, way, half, n }, { mark, lift, copies, clear = false }) {
    this.#use(this.darts);
    this.gl.uniform1i(this.darts.at.mark, mark);
    this.gl.uniform1f(this.darts.at.lift, lift);
    this.#instances(this.darts, [ball.subarray(0, 4 * n), colour.subarray(0, n), way.subarray(0, 3 * n), half.subarray(0, n)], n, copies, clear);
  }

  drawLines({ a, b, colour, n }, { width, lift = 0, copies }) {
    this.#use(this.lines);
    this.gl.uniform1f(this.lines.at.width, width);
    this.gl.uniform1f(this.lines.at.lift, lift);
    this.#instances(this.lines, [a.subarray(0, 3 * n), b.subarray(0, 3 * n), colour.subarray(0, n)], n, copies);
  }

  drawRods({ a, b, colour, n }, { radius, copies, clear = false }) {
    this.#use(this.rods);
    this.gl.uniform1f(this.rods.at.radius, radius);
    this.#instances(this.rods, [a.subarray(0, 3 * n), b.subarray(0, 3 * n), colour.subarray(0, n)], n, copies, clear);
  }

  drawArrows({ a, b, n }, { head, lift, ink, copies }) {
    if (!n) return;
    this.#use(this.arrows);
    this.gl.uniform1f(this.arrows.at.head, head);
    this.gl.uniform1f(this.arrows.at.lift, lift);
    this.gl.uniform3fv(this.arrows.at.ink, ink);
    this.#instances(this.arrows, [a.subarray(0, 3 * n), b.subarray(0, 3 * n)], n, copies);
  }

  drawSheet({ scale, tint, line, opacity, lines, low, high }) {
    if (!this.sheet.count || opacity <= 0) return;
    const gl = this.gl, at = this.sheet.at, solid = opacity >= 0.99;
    this.#use(this.sheet);
    if (!solid) this.#sortSheet();
    gl.uniform1f(at.scale, scale);
    gl.uniform3fv(at.tint, tint);
    gl.uniform3fv(at.line, line);
    gl.uniform2fv(at.lines, lines);
    gl.uniform3fv(at.low, low);
    gl.uniform3fv(at.high, high);
    gl.uniform1f(at.opacity, opacity);
    gl.uniform1i(at.painted, this.sheet.painted ? 1 : 0);
    gl.enable(gl.BLEND);
    gl.depthMask(solid);
    gl.drawElements(gl.TRIANGLES, this.sheet.count, gl.UNSIGNED_INT, 0);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
}

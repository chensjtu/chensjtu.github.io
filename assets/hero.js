// Four research directions drawn as one cloud of fine points, each with a motion of its own: a picture
// of a jet becomes voxels, a mesh and a textured model, four photographs become one tree whose parts are then told apart, a machine's
// hand wakes a dead block into a cube and solves it, and rooms are laid one after another without end. Behind them
// lies a planet's horizon at sunrise, and its light swells at every change.
// As the reader scrolls, the cloud falls onto that horizon and rises from it as a
// great ring, which turns behind every section and draws in around the world that gathers again,
// in a galaxy, at the element named by data-end. The ring gives way to the pointer.
// Dependency-free WebGL. Markup:
//   <canvas data-hero data-points="assets/hero-points.bin" data-start=".hero" data-end=".site-footer"
//           data-focus-x=".72" data-focus-y=".52" data-focus-x-mobile=".5" data-focus-y-mobile=".3"></canvas>
// Emits  document "hero:shape" {index, key} when the cloud takes a new form.
// Accepts document "hero:goto" {index}.
// Adds class "hero-fallback" to <html> when it cannot run.

const KEYS = ['object', 'embodied', 'world', 'scene'];
const CUBE = 1;
const WORLD = 2;
const SCENE = 3;
const PLANET = 5;   // held only by the ring at the end of the page
const HORIZON = 4;  // never held: the ground the points settle on
const LIMB = 3.2;   // its radius, in half widths of the page
const RING = 24000;  // points in the ring that keeps the reader company
// The ring is the closing world's own, and it is there from the start. The cover leaves the
// ground; the page then steps back from the ring at one steady pace, until at its end the whole
// of it can be seen, with the world inside. Only the distance changes: the ring keeps its tilt and
// the light its place, so everything it does on the page follows from that.
const PITCH = 0.30, ROLL = -0.36, SUN = 2.5; // the light falls from the lower left
const TURN = 0.25; // how far the ring turns in one screen of reading
const RISE = 0.22, RISE_UPRIGHT = 0.62, RIM = 0.95; // how far it rises at the end; the ring's size against the world's
const START = [0.95, 0.80, 2.1, 0.52]; // middle across and down, size in half widths, nearness
const START_UPRIGHT = [1.05, 0.24, 1.9, 0.50];
function stepBack(left, W, H, upright, home) {
  const [x, y, wide, near] = upright ? START_UPRIGHT : START;
  const last = home.unit * RIM, first = wide * Math.max(W / 2, H * 0.40);
  const size = last * Math.pow(first / last, left), close = (size - last) / (first - last);
  return { x: home.x + (x * W - home.x) * close, y: home.y + (y * H - home.y) * close, size, near: 0.30 + (near - 0.30) * close };
}


const COVER = 0, SKY = 1, END = 2;
// The four are shown once, in the order of their names, as one take: each leaves on its own last gesture.
// Choosing one ends the tour. Ages in seconds of their own (TEMPO); the cube leaves when it is thrown up.
const FIRST = 0;
const TOUR = [{ age: 9.7, form: SCENE }, { age: 10.9, form: CUBE }, { toss: 0.30, form: WORLD }];
const MORE = 28000; // further points that only thicken a form: the picture and the mesh, the photographs, the rooms
const MAX_PIXELS = 3.6e6;
const MORPH = 2.0, SETTLE = 2.7; // from one form to the next, and to the planet at the end
const INTRO = 1.9;
// How fast each form works, against the seconds written in this file; the swaying and the drifting keep to real time.
const TEMPO = [1.4, 1.2, 1.3, 1.35]; // in the order of KEYS
const VIEW = 5; // camera distance
const STARS = 480;
const GALAXY = 7600;
const SPIN = 0.034;  // rad/s
const WIND = 1.9;    // how tightly the arms are wound

// The forms: size, place, resting yaw, sway amplitude and period or spin (rad/s), pitch, roll.
const HELD = [
  { scale: 0.74, at: [0.04, 0.12, 0.0], yaw: 0.44, sway: 0.30, period: 26, spin: 0, pitch: 0.15, roll: 0, radius: 0.3 },
  { scale: 0.68, at: [0.005, -0.185, 0.0], yaw: 0.5, sway: 0, period: 1, spin: 0.13, pitch: 0.42, roll: -0.2, radius: 0.24 },
  { scale: 0.86, at: [0.06, 0.12, 0.0], yaw: -0.66, sway: 0.05, period: 40, spin: 0, pitch: 0.68, roll: 0, radius: 0.43 },
  { scale: 1.12, at: [0.03, -0.47, 0.0], yaw: 0.30, sway: 0.62, period: 22, spin: 0, pitch: 0.15, roll: 0, radius: 0.30 },
];

HELD[PLANET] = { scale: 0.62, at: [-0.02, 0.28, 0.22], yaw: 0.6, sway: 0, period: 1, spin: 0.075, pitch: 0.25, roll: -0.36, radius: 0.43 };

// The jet is made from a picture: the picture stands, lies down, gives its points to voxels, and these are drawn to the
// mesh, which then takes its texture. When each begins, in seconds; every step runs from the tail up to the nose.
const MAKE = { lie: 3.0, lift: 3.4, mesh: 5.5, paint: 7.0, done: 9.0, rest: 17.4, again: 2.2, undo: 2.6 };
// The voxels are turned a little, so that each shows the reader three sides.
const AXES = [[0.9131, 0.0000, -0.4078], [0.0890, 0.9759, 0.1993], [0.3979, -0.2182, 0.8911]];
const VOXEL = 0.094, SHEET = 0.86, FOOT = -0.86; // a voxel's side, half the picture's, and where it lies
// Left standing, the work is undone and done again.
function workAt(age) {
  if (age < MAKE.rest) return Math.min(age, MAKE.done);
  const x = (age - MAKE.rest) % (MAKE.undo + MAKE.rest - MAKE.again), v = clamp01(x / MAKE.undo);
  return x < MAKE.undo ? MAKE.done + (MAKE.again - MAKE.done) * v * v * (3 - 2 * v) : Math.min(MAKE.again + x - MAKE.undo, MAKE.done);
}
// The four photographs round the tree: place, and how far each is turned to it. The tree was seen from a quarter turn further on each time.
const PHOTOS = [[-0.83, 0.50, 0.10, 0.62], [-0.42, 1.10, -0.40, 0.26], [0.42, 1.10, -0.40, -0.26], [0.83, 0.50, 0.10, -0.62]];
const FRAME = [0.25, 0.265], PRINT = 0.50, SEEN = 0.35; // half a frame, the tree's size on it, the first camera
const GATHER = 2.7; // when the points leave the photographs
// Rooms: three across and five deep, each this wide.
const CELL = 0.50, DEEP = 5, FLOW = 0.070 / TEMPO[WORLD];

// The hand as it was modelled: finger roots, spread, bone lengths and how far each joint is bent.
const FINGERS = [
  { base: [0.158, 0.268, -0.02], yaw: 0.14, bones: [0.225, 0.150, 0.125], bend: [0.42, 0.42, 0.34] },
  { base: [0.052, 0.290, -0.02], yaw: 0.03, bones: [0.250, 0.165, 0.130], bend: [0.36, 0.44, 0.36] },
  { base: [-0.056, 0.280, -0.02], yaw: -0.07, bones: [0.235, 0.158, 0.126], bend: [0.40, 0.46, 0.38] },
  { base: [-0.160, 0.245, -0.02], yaw: -0.20, bones: [0.190, 0.125, 0.110], bend: [0.50, 0.50, 0.42] },
];
const THUMB = [[0.205, -0.110, 0], [0.330, -0.030, 0.085], [0.415, 0.075, 0.215], [0.425, 0.165, 0.325]];
const HAND = { scale: 1.12, at: [0.16, -0.62, 0], roll: 0.42, yaw: 0.55, pitch: -1.02 };
// How much further each joint closes for each thing held: the four fingers' three joints, then the thumb's.
const GRIP = [
  { finger: [-0.16, -0.12, -0.10], thumb: [-0.10, -0.10, -0.05] },
  { finger: [0.20, 0.26, 0.24], thumb: [0.10, 0.16, 0.16] },
  { finger: [0, 0, 0], thumb: [0, 0, 0] },
];
// The bonsai's parts, as its points are numbered: 0-4 the pads of leaves, 5 the trunk, 6 the pot.
// A touch at one point spreads through a part, and then through the larger thing it belongs to.
const LOOK = [
  { lo: 3, hi: 3, tap: [0.04, 0.63, 0.10], hue: 1, from: 0, to: 0.36, time: 1.0, rest: 0.1 },
  { lo: 0, hi: 4, tap: [0.04, 0.63, 0.10], hue: 1, from: 0.18, to: 0.86, time: 1.5, rest: 0.5, fade: 0.7 },
  { lo: 5, hi: 5, tap: [0.04, 0.20, 0.05], hue: -1, from: 0, to: 0.62, time: 1.2, rest: 0.5, fade: 0.7 },
  { lo: 6, hi: 6, tap: [0.12, 0.02, 0.18], hue: 1, from: 0, to: 0.72, time: 1.2, rest: 0.5, fade: 0.7 },
];

const MOTION = `
vec3 drift(vec3 p, vec3 r, float t) {
  vec3 q = p * 1.7 + r * 0.9;
  return vec3(
    sin(q.y * 1.9 + t * 0.31) + 0.5 * sin(q.z * 3.1 - t * 0.23),
    sin(q.z * 1.7 + t * 0.27) + 0.5 * sin(q.x * 2.9 + t * 0.19),
    sin(q.x * 2.1 - t * 0.29) + 0.5 * sin(q.y * 3.3 + t * 0.21));
}`;

// By night light gathers points; by day shadow gathers ink, like a stipple engraving.
const SHADE = `
uniform vec2 uView, uFocus;
uniform float uUnit, uTime, uSize, uGone, uDay;
uniform mediump float uDepthPass;
varying vec4 vColor;
varying float vSoft;
const float VIEW = ${VIEW.toFixed(1)};
vec4 place(vec3 p, float k) {
  vec2 px = uFocus + vec2(p.x, -p.y) * uUnit * k;
  return vec4(px.x / uView.x * 2.0 - 1.0, 1.0 - px.y / uView.y * 2.0, -p.z * 0.3, 1.0);
}
void hide() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; vColor = vec4(0.0); vSoft = 0.0; }
// x: tone, y: warmth, z: how squarely the surface faces the reader.
vec3 lit(vec3 p, vec3 n, float surface, float edge) {
  vec3 V = normalize(vec3(-p.xy, VIEW - p.z));
  float k = max(dot(n, vec3(0.500, 0.571, 0.651)), 0.0);
  float b = max(dot(n, vec3(0.512, 0.256, -0.820)), 0.0);
  float ndv = dot(n, V);
  float r = pow(1.0 - clamp(ndv, 0.0, 1.0), 2.4);
  float tone = (0.12 + 0.95 * pow(k, 1.25) + 0.62 * r * (0.35 + b)) * surface + 0.55 * edge * (0.25 + 0.75 * k);
  return vec3(tone, clamp(0.75 * smoothstep(0.55, 1.0, k) + 0.8 * r * b, 0.0, 1.0), ndv);
}
// Tone decides how many points are drawn, how strong they are and how large.
// hue: 1 is the warm sticker colour, -1 the cool one.
// A close wash under the points gives a form its body. The hand and the jet are cool;
// only what the hand holds, and the light behind, are warm.
float cubic = 0.0, face = 0.0; // set for points of the cube, and of its stickers
void wash(float tone, float warm, float hue, float metal, float strength, float k) {
  float shade = 1.0 - smoothstep(0.10, 0.85, tone), lit = smoothstep(0.35, 1.0, tone);
  vec3 steel = mix(vec3(0.925, 0.945, 0.975), vec3(0.50, 0.59, 0.72), shade);
  float sun = warm;
  vec3 stone = mix(mix(vec3(0.965, 0.955, 0.955), vec3(0.97, 0.74, 0.55), sun), vec3(0.48, 0.57, 0.71), shade * (1.0 - 0.6 * sun));
  vec3 night = mix(vec3(0.30, 0.42, 0.66), mix(vec3(0.70, 0.79, 0.93), vec3(0.96, 0.74, 0.56), warm), max(lit, warm));
  float a = mix(0.030 + 0.110 * lit, mix(0.20, 0.26, metal), uDay);
  vec3 colour = mix(night, mix(stone, steel, metal), uDay);
  // The cube: clean white, orange and blue in a dark frame.
  vec3 paint = hue > 0.5 ? mix(vec3(0.96, 0.52, 0.20), vec3(0.97, 0.61, 0.34), uDay) : hue < -0.5 ? mix(vec3(0.24, 0.48, 0.90), vec3(0.38, 0.59, 0.90), uDay) : mix(vec3(0.80, 0.85, 0.93), vec3(0.985, 0.988, 0.995), uDay);
  paint *= mix(0.45 + 0.55 * lit, 1.0 - 0.17 * shade, uDay);
  vec3 frame = mix(vec3(0.05, 0.07, 0.11), vec3(0.27, 0.33, 0.43), uDay);
  colour = mix(colour, mix(frame, paint, face), cubic);
  a = mix(a, mix(0.20, 0.48, uDay), cubic);
  vColor = vec4(colour, a * strength);
  if (vColor.a < 0.004) { hide(); return; }
  gl_Position.z -= 0.006;
  gl_PointSize = uSize * mix(3.6, 2.7, cubic) * k;
  vSoft = 1.0;
}
void ink(float tone, float warm, float hue, float pick, float strength, float grow, float k) {
  tone -= 0.38 * abs(hue) * uDay;
  warm *= 1.0 - abs(hue);
  float night = clamp(tone, 0.0, 1.0), day = clamp(1.04 - 0.95 * tone, 0.0, 1.0);
  float g = mix(night, day, uDay);
  float want = mix(0.18 + 0.86 * pow(night, 0.8), 0.12 + 0.92 * pow(day, 1.15), uDay);
  float alpha = mix(0.22 + night, 0.40 + 0.56 * day, uDay) * smoothstep(pick - 0.07, pick + 0.07, want) * strength;
  float bright = smoothstep(0.08, 0.42, night);
  vec3 dark = mix(mix(vec3(0.60, 0.72, 0.88), vec3(0.94, 0.955, 0.975), bright), vec3(0.96, 0.72, 0.54), 0.62 * warm);
  vec3 light = mix(vec3(0.10, 0.15, 0.23), vec3(0.76, 0.38, 0.16), clamp(warm * 1.1, 0.0, 0.85));
  dark = mix(dark, hue > 0.0 ? vec3(0.97, 0.62, 0.36) : vec3(0.40, 0.64, 0.97), 0.85 * abs(hue));
  light = mix(light, hue > 0.0 ? vec3(0.76, 0.34, 0.10) : vec3(0.12, 0.35, 0.66), 0.9 * abs(hue));
  float s = uSize * k * grow * mix(0.62 + 0.50 * g, 0.60 + 0.42 * g, uDay);
  float drawn = max(s, 1.4);
  alpha = min(alpha, 1.0) * (s * s) / (drawn * drawn);
  if (alpha < 0.01) { hide(); return; }
  gl_PointSize = drawn + 1.0;
  vSoft = 1.0 / drawn;
  vColor = vec4(mix(dark, light, uDay), alpha);
}
// Points leave one by one as the reader scrolls away.
float leaving(float r) { return smoothstep(r * 0.45, 0.55 + r * 0.45, uGone); }
vec3 blown(vec3 p, vec4 r, float leave) {
  return (drift(p * 0.6, r.xyz, uTime) * 0.35 + (r.yzw - 0.5) * vec3(3.4, 2.2, 1.6)) * leave * leave;
}`;

const HAND_VS = `
precision highp float;
attribute vec3 aAt, aNormal;
attribute vec3 aMade; // surface, edge, part
attribute vec4 aRand;
uniform vec4 uPart[48];
uniform vec4 uHeld;   // centre and radius of what is held
uniform float uCome, uGlow, uAway, uRings;
uniform vec2 uSide;
${MOTION}
${SHADE}
void main() {
  int i = int(aMade.z + 0.5) * 3;
  vec4 a = vec4(aAt, 1.0);
  vec4 r0 = uPart[i], r1 = uPart[i + 1], r2 = uPart[i + 2];
  vec3 p = vec3(dot(r0, a), dot(r1, a), dot(r2, a));
  vec3 n = normalize(vec3(dot(r0.xyz, aNormal), dot(r1.xyz, aNormal), dot(r2.xyz, aNormal)));

  // The arm gathers out of dust, first from the elbow, and stays loose there.
  float arm = smoothstep(-1.36, -0.72, aAt.y);
  float come = clamp((uCome - 0.45 * (0.6 * clamp((aAt.y + 1.4) / 2.1, 0.0, 1.0) + 0.4 * aRand.x)) / 0.55, 0.0, 1.0);
  come = 1.0 - pow(1.0 - come, 3.0);
  p += drift(p, aRand.xyz, uTime * 1.6) * (1.0 - come) * (0.12 + 0.6 * aRand.y);
  p += drift(p, aRand.xyz, uTime) * (1.0 - arm) * (1.0 - arm) * aRand.y * 0.22;
  // Only the cube needs the hand. Elsewhere its points are dust, or lie down as rings around the jet.
  float go = clamp((uAway - 0.42 * (0.55 * clamp(0.5 - 0.5 * p.y, 0.0, 1.0) + 0.45 * aRand.w)) / 0.58, 0.0, 1.0);
  go = go * go * (3.0 - 2.0 * go) * uRings;
  float low = uAway * uAway * (3.0 - 2.0 * uAway);
  p += vec3(0.85, -1.45, 0.0) * low * (1.0 - uRings);
  float lane = floor(aRand.x * 7.0);
  float rr = 0.44 + 0.105 * lane + 0.006 * (aRand.w - 0.5);
  float th = aRand.y * 6.2831853 + uTime * (0.16 - 0.012 * lane) * (mod(lane, 2.0) < 0.5 ? 1.0 : -1.0);
  vec3 ring = vec3(0.06 + cos(th) * rr * 1.25, -0.60 - 0.30 * sin(th) * rr, 0.95 * sin(th) * rr);
  p = mix(p, ring, go) + drift(p, aRand.xyz, uTime * 1.6) * sin(3.14159265 * go) * (0.05 + 0.32 * aRand.y);
  float leave = leaving(aRand.x);
  vec3 q = p + blown(p, aRand, leave);

  float k = VIEW / (VIEW - q.z);
  gl_Position = place(q, k);
  float settled = come * (1.0 - smoothstep(0.0, 0.35, leave)) * (1.0 - smoothstep(0.0, 0.12, go));
  if (uDepthPass > 0.5) {
    gl_Position.z += 0.012;
    gl_PointSize = uSize * 2.4 * k * settled * step(0.3, arm) * (1.0 - smoothstep(0.02, 0.22, uGone));
    vColor = vec4(0.0);
    vSoft = 0.0;
    if (gl_PointSize < 1.0 || leave > 0.02) hide();
    return;
  }
  vec3 s = lit(p, n, aMade.x, aMade.y);
  if (s.z < -0.02 && settled > 0.98) { hide(); return; }
  // What is held throws its own light on the palm by night, and a shadow by day.
  vec3 to = uHeld.xyz - p;
  float far = max(dot(to, to), 0.0001);
  float glow = uGlow * max(dot(n, to) / sqrt(far), 0.0) * min(uHeld.w * uHeld.w / far, 1.3);
  s.x += glow * mix(0.34, -0.40, uDay) * aMade.x;
  s.y = clamp(s.y * 0.35 + glow * 0.75, 0.0, 1.0) * (1.0 - uDay);
  float strength = smoothstep(-0.02, 0.14, s.z) * (0.25 + 0.75 * come) * smoothstep(0.0, 0.3, come + 0.1) * smoothstep(aRand.w * 0.8, aRand.w * 0.8 + 0.2, arm);
  // Only some of the points are needed for the rings; each ring breaks into arcs of light.
  float arc = 0.25 + 0.75 * smoothstep(-0.2, 0.9, sin(th * (1.0 + mod(lane, 3.0)) + lane * 2.1));
  float few = step(aRand.z, 0.30 * (0.5 + 0.055 * lane));
  float laid = few * arc * (1.0 - 0.09 * lane) * smoothstep(-1.5, 0.4, q.z) * (1.0 - smoothstep(0.30, 0.62, -q.x) * step(0.5, -uSide.x));
  float flying = sin(3.14159265 * go);
  strength = mix(strength, max(laid, 0.5 * flying * flying), smoothstep(0.0, 0.3, go));
  strength *= 1.0 - smoothstep(0.50, 0.95, low) * (1.0 - uRings);
  if (uDepthPass < -0.5) { wash(s.x, s.y, 0.0, 1.0, strength * settled * settled, k); return; }
  s.x = mix(s.x, mix(0.62, 0.30, uDay), go);
  s.y = mix(s.y, 0.35 * step(5.0, lane), go);
  ink(s.x, s.y, 0.0, aRand.z * (1.0 - go), strength * (1.0 - smoothstep(0.35, 1.0, leave)), 1.0 - 0.18 * go, k);
}`;

const HELD_VS = `
precision highp float;
const float LIMB = ${LIMB.toFixed(1)};
attribute vec3 aFrom, aTo, aFromN, aToN;
attribute vec4 aMade; // surface and edge, before and after
attribute vec4 aRand;
attribute vec3 aCube; // for the cube: which of its pieces, and the sticker's hue; for the bonsai: which part
uniform mat3 uFromR, uToR;
uniform vec3 uFromAt, uToAt;
uniform float uT, uIntro, uCubeFrom, uCubeTo, uFigureFrom, uFigureTo, uSceneFrom, uSceneTo, uGround, uBack, uQuiet;
uniform float uRoomsFrom, uRoomsTo, uExtra, uMore, uWake, uPhoto, uShare, uLeave;
uniform vec2 uApart, uAge, uCut, uFlow; // of the form that goes and the one that comes
uniform vec4 uMask; // first and last part picked out, how far it has spread, and its hue
uniform vec3 uTap;
uniform vec4 uPiece[27]; // how far each piece has been turned, as quaternions
uniform vec4 uPhotos[4];
float hot = 0.0;
vec2 block = vec2(0.0); // how far a point is part of a voxel, and the shade of its side
float paint = 1.0, sheet = 0.0; // how far the jet has its colours; and whether a point is printed on the picture
float grown(float x) { x = clamp(x, 0.0, 1.0); return x * x * (3.0 - 2.0 * x); }
// A place on the picture of the jet, which stands first and then lies under it.
vec3 onSheet(vec3 p, float lie) {
  float a = 1.45 * lie, y = (p.y - 0.10) * mix(0.64, 0.80, lie);
  return vec3(p.x * mix(0.64, 0.80, lie), y * cos(a) + mix(0.12, ${(FOOT).toFixed(4)}, lie), -y * sin(a)) + 0.05 * p.z * vec3(0.0, sin(a), cos(a));
}
float cellHash(float c, float r) { return fract(c * 0.379 + r * 0.6180 + 0.17); }
// A form's own motion, in its own space. Returns how much a point glows and how far it is there.
vec2 live(inout vec3 p, inout vec3 n, float figure, float rooms, float age, float cut, float flow) {
  vec2 o = vec2(0.0, 1.0);
  if (figure > 0.5) {
    float lie = grown((cut - ${(MAKE.lie).toFixed(4)}) / 1.2), kind = uExtra > 0.5 ? aCube.z : -1.0;
    if (kind > -0.5 && kind < 1.5) {
      // The picture and its frame.
      p = onSheet(p, lie);
      n = vec3(0.0, sin(1.45 * lie), cos(1.45 * lie));
      sheet = 1.0;
      o.y = mix(1.0, 0.86, lie);
    } else {
      mat3 axes = mat3(${AXES.flat().map((c) => c.toFixed(4)).join(', ')});
      vec3 cell = floor(p * axes / ${(VOXEL).toFixed(4)}), mid = axes * ((cell + 0.5) * ${(VOXEL).toFixed(4)});
      float up = (mid.y + 0.68) / 1.56, q = fract(dot(cell, vec3(0.379, 0.618, 0.247)));
      float lift = grown((cut - ${(MAKE.lift).toFixed(4)} - 0.80 * up - 0.25 * q) / 0.85);
      float drawn = grown((cut - ${(MAKE.mesh).toFixed(4)} - 1.05 * up - 0.05 * aRand.x) / 0.35);
      float dyed = grown((cut - ${(MAKE.paint).toFixed(4)} - 1.0 * up - 0.05 * aRand.x) / 0.30);
      // Its place on the voxel: one of the three sides turned to the reader, half of the points on the edges.
      float f = fract(aRand.x * 5.13 + aRand.y * 2.71), u = fract(aRand.x * 17.3 + aRand.z * 3.1) - 0.5, v = fract(aRand.y * 13.7 + aRand.w * 5.3) - 0.5;
      float edge = fract(aRand.z * 7.7 + aRand.w * 2.3) * (kind > 0.0 ? 0.5 : 6.0);
      if (edge < 0.25) u = u < 0.0 ? -0.5 : 0.5; else if (edge < 0.5) v = v < 0.0 ? -0.5 : 0.5;
      vec3 off = axes * (f < 0.38 ? vec3(u, v, 0.5) : f < 0.66 ? vec3(u, 0.5, v) : vec3(-0.5, u, v));
      vec3 on = axes * (f < 0.38 ? vec3(0.0, 0.0, 1.0) : f < 0.66 ? vec3(0.0, 1.0, 0.0) : vec3(-1.0, 0.0, 0.0));
      vec3 skin = kind > 0.0 ? p + 0.008 * n : p;
      p = mix(mix(onSheet(p, lie), mid + off * ${(VOXEL * 0.90).toFixed(4)}, lift), skin, drawn);
      n = normalize(mix(mix(n, on, lift), n, drawn) + 0.0001);
      paint = max(1.0 - lift, dyed);
      block = vec2(lift * (1.0 - drawn), f < 0.38 ? 0.66 : f < 0.66 ? 0.98 : 0.34);
      o.x = max(0.62 * 4.0 * drawn * (1.0 - drawn), 0.45 * 4.0 * dyed * (1.0 - dyed)) * step(0.35, aRand.y);
      o.y = kind > 0.0 ? smoothstep(0.6, 1.0, lift) * (1.0 - dyed) * mix(aRand.z < 0.85 ? 0.70 : 0.0, 0.72, drawn) : 1.0;
    }
  }
  if (rooms > 0.5) {
    const float L = ${(CELL).toFixed(4)} * ${(DEEP).toFixed(4)};
    float col = floor(p.x / ${(CELL).toFixed(4)} + 1.5), row = floor(p.z / ${(CELL).toFixed(4)}), dz = p.z - (row + 0.5) * ${(CELL).toFixed(4)};
    float at = mod((row + 0.5) * ${(CELL).toFixed(4)} + flow, L), q = cellHash(col, row);
    float grow = smoothstep(0.0, 1.0, clamp((at - 0.30 * q) / 0.50, 0.0, 1.0)) * (1.0 - smoothstep(L - 0.62 + 0.24 * q, L - 0.16 + 0.10 * q, at));
    grow *= smoothstep(0.0, 0.7, (age - 0.2) * 1.05 - length(vec2((col - 1.0) * ${(CELL).toFixed(4)}, at - 0.5 * L)));
    p.z = at + dz - 0.5 * L;
    float mine = clamp((grow - 0.45 * aRand.x) / 0.55, 0.0, 1.0);
    p.y = p.y * mine + (1.0 - mine) * (0.05 + 0.42 * aRand.y * aRand.y);
    p.xz += (aRand.zw - 0.5) * 0.24 * (1.0 - mine);
    // A small light walks from door to door, and the walls it passes catch it.
    vec3 lamp = vec3(0.0, 0.085, 0.10), to = lamp - p;
    float f = dot(to, to);
    if (uExtra > 0.5 && aRand.w > 0.988) {
      float a = aRand.x * 6.2832, b = aRand.y * 2.0 - 1.0;
      n = vec3(cos(a) * sqrt(1.0 - b * b), b, sin(a) * sqrt(1.0 - b * b));
      p = lamp + 0.030 * n;
      o = vec2(1.0, smoothstep(2.0, 3.0, age));
    } else {
      o.y = mine;
      o.x = 0.95 * exp(-f / 0.070) * (0.35 + 0.65 * max(dot(n, normalize(to)), 0.0)) * smoothstep(2.0, 3.0, age);
      // The room being laid is where the model is working.
      o.x = max(o.x, 0.85 * step(at, 0.5 * L) * smoothstep(0.25, 0.7, mine) * (1.0 - smoothstep(0.80, 1.0, grow)));
    }
    if (uExtra > 2.5) p.y *= uShare;
    p.y -= 0.10 * dot(p.xz, p.xz);
  }
  return o;
}
// The photograph a point of the tree starts on, the one that sees it best, and how far it is on its way.
// Some hollows no camera saw are filled last.
vec4 photo(vec3 p, vec3 n, float age, out float there) {
  float best = -9.0, k = 0.0;
  for (int i = 0; i < 4; i++) {
    float a = ${(SEEN).toFixed(4)} + 1.5708 * float(i), d = dot(n.xz, vec2(sin(a), cos(a))) + 0.5 * fract(aRand.x * 7.0 * (float(i) + 1.3));
    if (d > best) { best = d; k = float(i); }
  }
  float a = ${(SEEN).toFixed(4)} + 1.5708 * k;
  vec4 f = k < 0.5 ? uPhotos[0] : k < 1.5 ? uPhotos[1] : k < 2.5 ? uPhotos[2] : uPhotos[3];
  float x = (p.x * cos(a) - p.z * sin(a)) * ${(PRINT).toFixed(4)}, y = (p.y - 0.30) * ${(PRINT).toFixed(4)};
  float go = clamp((age - ${(GATHER).toFixed(4)} - 0.42 * k - 0.9 * aRand.y) / 1.25, 0.0, 1.0);
  float hollow = step(0.30, sin(p.x * 9.0 + 1.1) * sin(p.y * 8.0 + 0.4) + 0.5 * sin(p.z * 11.0)) * step(0.15, aRand.z);
  there = mix(1.0, smoothstep(0.0, 1.0, (age - ${(GATHER).toFixed(4)} - 2.6 - 0.7 * p.y - 0.4 * aRand.y) / 0.5), hollow);
  hot = max(hot, hollow * there * (1.0 - smoothstep(0.6, 1.6, age - ${(GATHER).toFixed(4)} - 2.6 - 0.7 * p.y - 0.4 * aRand.y)));
  if (hollow > 0.5) go = 1.0;
  return vec4(f.xyz + vec3(x * cos(f.w), y, -x * sin(f.w)), go * go * (3.0 - 2.0 * go));
}
vec3 turned(vec3 v, vec4 q, float on) { return v + on * 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
${MOTION}
${SHADE}
void main() {
  vec4 piece = uPiece[int(aCube.x + 0.5)];
  vec3 pa = turned(aFrom, piece, uCubeFrom), pb = turned(aTo, piece, uCubeTo), ma = turned(aFromN, piece, uCubeFrom), mb = turned(aToN, piece, uCubeTo);
  vec2 oa = live(pa, ma, uFigureFrom, uRoomsFrom, uAge.x, uCut.x, uFlow.x), ob = live(pb, mb, uFigureTo, uRoomsTo, uAge.y, uCut.y, uFlow.y);
  // The cube wakes from one corner to the other.
  float corner = dot(mix(pa, pb, step(0.5, uCubeTo)), vec3(0.62, 0.62, 0.48)) / 0.50 + 0.10 * (aRand.x - 0.5);
  float awake = 1.0 - smoothstep(uWake - 0.08, uWake, corner), waking = exp(-pow((corner - uWake + 0.10) / 0.13, 2.0));
  // It opens into its twenty-seven pieces before they become anything else, and shuts out of them.
  float id = floor(aCube.x + 0.5);
  vec3 home = turned(vec3(mod(id, 3.0) - 1.0, mod(floor(id / 3.0), 3.0) - 1.0, floor(id / 9.0) - 1.0), piece, 1.0);
  pa += home * uApart.x;
  pb += home * uApart.y;
  vec3 a = uFromR * pa + uFromAt, b = uToR * pb + uToAt;
  float flatA = 0.0, flatB = 0.0, there;
  if (uSceneFrom > 0.5) { vec4 f = photo(aFrom, aFromN, uAge.x, there); a = mix(uFromAt + f.xyz * uPhoto, a, f.w); flatA = 1.0 - f.w; oa.y = there; }
  if (uSceneTo > 0.5) { vec4 f = photo(aTo, aToN, uAge.y, there); b = mix(uToAt + f.xyz * uPhoto, b, f.w); flatB = 1.0 - f.w; ob.y = there; }
  if (uExtra > 1.5 && uExtra < 2.5) {
    // A photograph opens from its middle, and is drawn into the tree when it goes.
    vec4 f = aCube.x < 0.5 ? uPhotos[0] : aCube.x < 1.5 ? uPhotos[1] : aCube.x < 2.5 ? uPhotos[2] : uPhotos[3];
    vec3 at = mix(vec3(0.0, 0.62, 0.0), f.xyz, mix(1.0, uShare, uLeave));
    a = b = uToAt + (at + (aTo - f.xyz) * mix(mix(0.80, 0.25, uLeave), 1.0, uShare)) * uPhoto;
    ob.y = 1.0;
    hot = 0.0;
  }
  // The light arrives from the upper right, and so does the change.
  float sweep = clamp(0.5 - 0.55 * (a.x + a.y - uFromAt.x - uFromAt.y), 0.0, 1.0);
  float delay = 0.36 * (0.86 * sweep + 0.14 * aRand.x);
  float e = clamp((uT - delay) / 0.64, 0.0, 1.0);
  e = e * e * e * (e * (e * 6.0 - 15.0) + 10.0);
  float air = sin(3.14159265 * e);
  // Each point swings round to its place on a bow, beside its neighbours; only a few stray like dust.
  float loose = 0.012 + 0.20 * pow(aRand.y, 7.0);
  a += uFromR * vec3(-0.69, 0.72, -0.04) * uFigureFrom * (1.0 - step(0.5, uExtra)) * 1.1 * uT * uT;
  vec3 way = b - a;
  vec3 p = mix(a, b, e) + (vec3(way.z, 0.0, -way.x) * 0.30 + vec3(0.0, 0.07, 0.0)) * air * (1.0 - uGround) + drift(mix(a, b, 0.5), aRand.xyz, uTime * 1.6) * loose * air;
  float leave = leaving(aRand.x);
  p += blown(p, aRand, leave);

  vec3 na = uFromR * ma, nb = uToR * mb;
  float la = step(0.0001, dot(na, na)), lb = step(0.0001, dot(nb, nb));
  float solid = mix(la, lb, e);
  vec3 n = mix(na / max(length(na), 0.0001), nb / max(length(nb), 0.0001), e);
  n /= max(length(n), 0.001);

  // On a photograph a point keeps its shade but has no side.
  float print = max(mix(flatA, flatB, e), max(sheet, step(1.5, uExtra) * step(uExtra, 2.5)));
  vec2 own = mix(oa, ob, e);
  float rooms = mix(uRoomsFrom, uRoomsTo, e);

  float k = VIEW / (VIEW - p.z);
  gl_Position = place(p, k);
  gl_Position.z += uBack;
  // A cloud caught in flight carries in the length of its normals how loose each point was.
  float caught = clamp((length(aFromN) - 1.05) / 0.95, 0.0, 1.0);
  float faint = clamp((length(aFromN) - 2.05) / 0.95, 0.0, 1.0) * (1.0 - e); // and, beyond that, how little of it was there
  float settled = (1.0 - 0.72 * smoothstep(0.10, 0.95, air)) * (1.0 - uIntro * (1.0 - e)) * (1.0 - caught * (1.0 - e)) * (1.0 - smoothstep(0.0, 0.35, leave));
  if (uDepthPass > 0.5) {
    // Invisible, slightly recessed sprites make the near side hide the far side.
    gl_Position.z += 0.012;
    gl_PointSize = uSize * (2.2 + 1.1 * mix(uFigureFrom, uFigureTo, e)) * k * smoothstep(0.62, 0.98, settled) * solid * step(0.97, own.y) * step(print, 0.02) * step(0.98, uMore);
    vColor = vec4(0.0);
    vSoft = 0.0;
    if (gl_PointSize < 1.0 || leave > 0.02) hide();
    return;
  }
  vec2 made = mix(aMade.xy, aMade.zw, e);
  made.x = mix(0.80, made.x, paint);
  vec3 s = lit(p, n, made.x, made.y * (1.0 - mix(uFigureFrom, uFigureTo, e) * (1.0 - step(0.5, uExtra))));
  if (sheet > 0.5 || (uExtra > 1.5 && uExtra < 2.5)) s = vec3(made.x, 0.0, 1.0);
  else s.z = mix(s.z, 1.0, print);
  // By day a drawing needs its outlines in ink: the frames, the mesh, the tops of the walls.
  float outline = max(step(90.0, aCube.z) * step(1.5, uExtra) * step(uExtra, 2.5), max(rooms, step(0.5, uExtra) * step(uExtra, 1.5)) * smoothstep(0.35, 0.6, made.y));
  s.x = mix(s.x, 0.16, uDay * outline);
  s.x = mix(s.x, block.y, block.x * (1.0 - step(0.5, uExtra)));
  float whole = settled * solid;
  // The cube's stickers stay readable on the side away from the light.
  float cube = mix(uCubeFrom, uCubeTo, e) * whole;
  // Until it is touched the cube is one grey thing.
  s = mix(s, lit(p, n, 0.80, 0.0), cube * (1.0 - awake));
  made.x = mix(made.x, 0.8, cube * (1.0 - awake));
  s.x += 0.30 * smoothstep(0.35, 0.6, made.x) * cube * (1.0 - uDay);
  float figure = mix(uFigureFrom, uFigureTo, e);
  // The part being picked out, from the touch outward, with a brighter front.
  float scene = mix(mix(uSceneFrom, uSceneTo, e), 1.0, step(1.5, uExtra) * step(uExtra, 2.5)) * whole;
  float far = distance(mix(aFrom, aTo, step(0.5, uSceneTo) * step(uExtra, 0.5)), uTap) + 0.03 * (aRand.x - 0.5);
  float picked = scene * step(uMask.x - 0.5, aCube.z) * step(aCube.z, uMask.y + 0.5) * (1.0 - smoothstep(uMask.z - 0.05, uMask.z, far));
  float front = picked * smoothstep(uMask.z - 0.14, uMask.z - 0.05, far) * abs(uMask.w);
  s.x += front * mix(0.45, -0.25, uDay);
  s.y *= 1.0 - scene * mix(0.55, 1.0, uDay);
  picked *= uMask.w;
  hot = max(max(hot * scene, own.x * whole * step(0.02, own.x)), waking * cube * step(-1.0, uWake) * step(uWake, 1.15));
  picked = mix(picked, 1.0, clamp(hot, 0.0, 1.0));
  s.x += hot * mix(0.45, -0.05, uDay);
  s.y *= 1.0 - figure * mix(0.6, 1.0, uDay);
  // The world is warm only on the side turned to the sun, whatever its hills do.
  vec3 away_ = normalize(p - mix(uFromAt, uToAt, e) + vec3(0.0001));
  float world = (1.0 - figure) * (1.0 - cube) * (1.0 - scene) * (1.0 - rooms);
  s.y *= 1.0 - rooms * mix(0.7, 1.0, uDay);
  s.y *= mix(1.0, smoothstep(0.30, 0.85, dot(away_, vec3(0.500, 0.571, 0.651))), world);
  s.y *= 1.0 - cube;
  cubic = max(cube * awake, mix(0.72, 0.55, rooms) * abs(picked));
  face = max(smoothstep(0.35, 0.6, made.x), step(0.001, abs(picked)));
  float hue = mix(aCube.y * cube * awake, picked, step(0.001, abs(picked)));
  // The jet keeps its blue and white; its edge value says which.
  float livery = figure * whole * mix(smoothstep(0.4, 0.9, made.y), aCube.x * sheet, step(0.5, uExtra)) * paint * (1.0 - clamp(hot, 0.0, 1.0));
  hue = mix(hue, -0.9, livery);
  s.x += livery * mix(0.16, 0.10, uDay);
  // In flight, and in the ring, a point is a small star of its own.
  float tone = mix(mix(0.30 + 0.35 * aRand.z, 0.62 - 0.24 * uDay, (1.0 - solid) * settled), s.x, whole);
  float warm = mix(0.35 * step(0.8, aRand.w), s.y, whole);
  float strength = mix(mix(0.62, 0.85, settled), smoothstep(-0.02, 0.14, s.z), whole);
  strength *= mix(1.0, smoothstep(0.0, 0.35, uT), uIntro) * (1.0 - smoothstep(0.35, 1.0, leave));
  strength *= mix(1.0, mix(0.14, 1.0, own.y) * smoothstep(0.0, 0.06, own.y + 0.5 * rooms), settled) * (1.0 - 0.86 * faint) * uMore * mix(1.0, 0.80, print);
  if (uExtra > 0.5 && uExtra < 1.5) strength *= 1.0 - 0.45 * uDay * step(1.5, aCube.z) * (1.0 - block.x);
  // The ground runs out into the page.
  float deep = clamp(1.0 - (LIMB - length(aTo.xy)) / 0.36, 0.0, 1.0);
  strength *= mix(1.0, pow(deep, mix(1.1, 1.9, uDay)), uGround * e);
  // Thinner under the words on the cover.
  strength *= 1.0 - uQuiet * uGround * e * smoothstep(0.16, -0.30, gl_Position.x);
  if (uDepthPass < -0.5) { wash(s.x, s.y, hue, max(max(figure, scene), cube * (1.0 - awake)), strength * solid * smoothstep(0.62, 0.98, settled) * smoothstep(0.7, 1.0, own.y) * (1.0 - 0.7 * print), k); return; }
  ink(tone, warm, hue, aRand.z * mix(0.6, 1.0, whole), strength, mix(0.86, 1.0, settled), k);
}`;

const STAR_VS = `
precision highp float;
attribute vec4 aStar; // x, y in 0..1, depth 0..1, magnitude
attribute vec2 aTint; // warmth, phase
uniform vec2 uView, uShift;
uniform float uTime, uDpr, uFade, uScroll, uDay;
uniform vec4 uRoom[12];
uniform vec2 uRoomBy[12];
varying vec4 vColor;
varying float vSoft;
// Between words a star reads as a stray dot, so it goes out behind text.
float open(vec2 px) {
  float o = 1.0;
  for (int i = 0; i < 12; i++) {
    vec2 d = max(abs(px - uRoom[i].xy) - uRoom[i].zw, 0.0);
    o *= 1.0 - step(0.01, uRoomBy[i].x) * 0.88 * (1.0 - smoothstep(0.0, 16.0 * uDpr, length(d)));
  }
  return o;
}
void main() {
  float z = aStar.z, m = aStar.w;
  vec2 p = fract(aStar.xy + vec2(-uTime * 0.0006 * (0.3 + z), -uScroll * (0.03 + 0.16 * z * z))) * uView;
  p += uShift * (0.15 + 0.7 * z);
  float s = uDpr * (0.85 + 1.35 * m * m);
  float a = (0.10 + 0.72 * m * m) * (0.76 + 0.24 * sin(uTime * (0.5 + 1.4 * z) + aTint.y * 40.0));
  gl_Position = vec4(p.x / uView.x * 2.0 - 1.0, 1.0 - p.y / uView.y * 2.0, 0.99, 1.0);
  a *= open(p);
  gl_PointSize = s + 1.0;
  vSoft = 1.0 / s;
  vec3 col = mix(vec3(0.70, 0.79, 0.90), vec3(0.91, 0.925, 0.949), smoothstep(0.0, 0.6, aTint.x));
  col = mix(col, vec3(0.941, 0.80, 0.70), smoothstep(0.88, 1.0, aTint.x));
  col = mix(col, mix(vec3(0.17, 0.30, 0.48), vec3(0.63, 0.30, 0.09), smoothstep(0.88, 1.0, aTint.x)), uDay);
  vColor = vec4(col, a * uFade * mix(1.0, 0.42, uDay));
}`;

// The galaxy lies in a tilted plane through whatever is shown, so it passes behind and in front of it.
const DISC = `
uniform vec2 uView, uFocus, uSide;
uniform vec3 uCore;
uniform vec2 uLie;       // pitch and roll
uniform float uUnit, uTime, uDay, uFade, uWave;
const float NEAR = 0.11; // a gentler perspective than the forms, or its near edge would fill the page
float wave(float r) { float d = (r - 0.3 - uWave * 1.25) / (0.16 + 0.10 * uWave); return exp(-d * d) * exp(-uWave * 0.55); }
// Quieter where the text stands: to the left, or below on an upright screen.
float veil(vec2 px) { return 1.0 - 0.66 * smoothstep(0.35, 1.5, dot(px - uFocus, uSide) / uUnit); }`;

const GALAXY_VS = `
precision highp float;
attribute vec4 aStar; // radius, angle, height, magnitude
attribute vec2 aTint;
uniform float uDpr;
uniform mediump float uDepthPass;
varying vec4 vColor;
varying float vSoft;
${DISC}
void main() {
  float r = aStar.x, th = aStar.y + uTime * ${SPIN.toFixed(3)};
  float cp = cos(uLie.x), sp = sin(uLie.x), cr = cos(uLie.y), sr = sin(uLie.y);
  vec3 l = vec3(cos(th) * r, aStar.z, sin(th) * r);
  l = vec3(l.x, cp * l.y - sp * l.z, sp * l.y + cp * l.z);
  vec3 p = vec3(cr * l.x - sr * l.y, sr * l.x + cr * l.y, l.z);
  float k = 1.0 / (1.0 - NEAR * p.z);
  vec2 px = uFocus + vec2(p.x * k + uCore.x, -p.y * k - uCore.y) * uUnit;
  float m = aStar.w, w = wave(r);
  float a = (0.16 + 0.80 * m * m) * (0.80 + 0.20 * sin(uTime * (0.6 + aTint.x) + aTint.y * 40.0));
  a = (a + 0.85 * w) * smoothstep(0.62, 0.95, r) * (1.0 - smoothstep(3.6, 5.2, r)) * veil(px) * uFade;
  float s = uDpr * (0.95 + 1.15 * m * m + 0.5 * w) * mix(0.85, 1.35, clamp(k - 0.6, 0.0, 1.0));
  gl_Position = vec4(px.x / uView.x * 2.0 - 1.0, 1.0 - px.y / uView.y * 2.0, clamp(-(p.z + uCore.z) * 0.3, -0.98, 0.98), 1.0);
  float drawn = max(s, 1.3);
  gl_PointSize = drawn + 1.0;
  vSoft = 1.0 / drawn;
  float warm = clamp(smoothstep(2.2, 0.6, r) * 0.55 + smoothstep(0.86, 1.0, aTint.x) * 0.6 + 0.5 * w, 0.0, 1.0);
  vec3 night = mix(mix(vec3(0.62, 0.75, 0.95), vec3(0.92, 0.94, 0.97), m), vec3(0.97, 0.76, 0.58), warm);
  vec3 day = mix(vec3(0.17, 0.30, 0.50), vec3(0.70, 0.34, 0.12), warm);
  vColor = vec4(mix(night, day, uDay), clamp(a * mix(1.0, 0.72, uDay), 0.0, 1.0) * s * s / (drawn * drawn));
}`;

// The galaxy's own light, worked out on a small picture and enlarged.
const QUAD_VS = `
attribute vec2 aAt;
varying vec2 vAt;
void main() { vAt = aAt * 0.5 + 0.5; gl_Position = vec4(aAt, 0.99, 1.0); }`;

const LIGHT_FS = `
precision highp float;
varying vec2 vAt;
${DISC}
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}
float cloud(vec2 p) { return 0.52 * noise(p) + 0.27 * noise(p * 2.1 + 7.0) + 0.14 * noise(p * 4.3 + 3.0) + 0.07 * noise(p * 8.7); }
void main() {
  vec2 px = vec2(vAt.x, 1.0 - vAt.y) * uView;
  vec2 q = vec2(px.x - uFocus.x, uFocus.y - px.y) / uUnit - uCore.xy;
  float cr = cos(uLie.y), sr = sin(uLie.y), cp = cos(uLie.x), sp = sin(uLie.x);
  q = vec2(cr * q.x + sr * q.y, -sr * q.x + cr * q.y);
  // From the page back onto the tilted plane.
  float z = q.y / min(NEAR * cp * q.y - sp, -0.04);
  float x = q.x * (1.0 - NEAR * cp * z);
  float r = length(vec2(x, z)), turn = uTime * ${SPIN.toFixed(3)};
  float th = atan(z, x) - turn;
  vec2 fixedAt = r * vec2(cos(th), sin(th));
  vec2 warp = vec2(cloud(fixedAt * 1.1 + uTime * 0.02), cloud(fixedAt * 1.1 + 19.0 - uTime * 0.016)) - 0.5;
  float n = cloud(fixedAt * 1.7 + warp * 2.4);
  float phase = th - ${WIND.toFixed(1)} * log(max(r, 0.05) / 0.5) + warp.x * 0.9;
  float arms = pow(0.5 + 0.5 * cos(2.0 * phase), 1.6);
  float disc = exp(-r * 0.62) * (0.16 + 1.25 * arms) * smoothstep(0.24, 0.72, n) * smoothstep(0.1, 0.9, r);
  float centre = 0.30 * exp(-dot(q, q) * 1.5);
  float w = wave(r) * 0.40 * (0.45 + n);
  float light = (disc * 1.15 + centre + w) * veil(px) * uFade;
  float warm = clamp(exp(-r * 0.85) * 1.25 + centre + w * 0.6, 0.0, 1.0);
  vec3 night = mix(vec3(0.34, 0.52, 0.86), vec3(0.95, 0.64, 0.42), warm);
  vec3 day = warm < 0.5 ? mix(vec3(0.42, 0.62, 0.92), vec3(0.97, 0.80, 0.78), warm * 2.0) : mix(vec3(0.97, 0.80, 0.78), vec3(0.98, 0.62, 0.36), warm * 2.0 - 1.0);
  gl_FragColor = vec4(mix(night, day, uDay), clamp(light * mix(1.55, 1.75, uDay), 0.0, 1.0));
}`;

const SPREAD_FS = `
precision highp float;
varying vec2 vAt;
uniform sampler2D uLight;
uniform float uShare;
void main() {
  vec4 c = texture2D(uLight, vAt);
  // A grain finer than one step of colour keeps the dark from showing bands.
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  float a = c.a * 0.30 + grain / 160.0 * step(0.004, c.a);
  a = max(a, 0.0) * uShare;
  gl_FragColor = vec4(c.rgb * a, a);
}`;

// The ring itself: fine bands and gaps, bright toward the sun and lost in the dark on the far side.
const BAND_FS = `
precision highp float;
varying vec2 vAt;
uniform vec2 uView, uAt;
uniform vec3 uLie; // pitch, roll, and how near the lens is
uniform float uSize, uDay, uFade, uTime, uTurn, uSun, uReach, uStir;
uniform vec2 uPointer;

// Pictures and running text stand in the ring's way: its light fades out before it reaches them.
uniform vec4 uRoom[12];
uniform vec2 uRoomBy[12]; // how much light is taken, and how softly
float open(vec2 px) {
  float o = 1.0;
  for (int i = 0; i < 12; i++) {
    vec2 d = max(abs(px - uRoom[i].xy) - uRoom[i].zw, 0.0);
    float s = clamp(length(d) / uRoomBy[i].y, 0.0, 1.0);
    o *= 1.0 - uRoomBy[i].x * (1.0 - s * s * (3.0 - 2.0 * s));
  }
  return o;
}
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float noise(float x) { float i = floor(x), f = x - i; f = f * f * (3.0 - 2.0 * f); return mix(hash(i), hash(i + 1.0), f); }
void main() {
  vec2 px = vec2(vAt.x, 1.0 - vAt.y) * uView;
  vec2 q = vec2(px.x - uAt.x, uAt.y - px.y) / uSize;
  float cr = cos(uLie.y), sr = sin(uLie.y), cp = cos(uLie.x), sp = sin(uLie.x);
  q = vec2(cr * q.x + sr * q.y, -sr * q.x + cr * q.y);
  // From the page back onto the plane of the ring, whichever side of it the reader is on.
  float den = uLie.z * cp * q.y - sp;
  if (den * sp >= 0.0) { gl_FragColor = vec4(0.0); return; }
  float b = q.y / den, k = -sp / den;
  float a = q.x * k, r = length(vec2(a, b));
  // Bands finer than a pixel melt into their mean.
  float grainy = k / (uSize * mix(1.0, max(abs(sp), 0.004), abs(b) / max(r, 0.001)));
  float soft = min(grainy, 0.10);
  float f1 = 26.0, f2 = 74.0, f3 = 210.0;
  float n = 0.5 + (noise(r * f1) - 0.5) * 0.9 + (noise(r * f2 + 9.0) - 0.5) * 0.75 * (1.0 - smoothstep(0.3, 1.0, grainy * f2)) + (noise(r * f3 + 40.0) - 0.5) * 0.5 * (1.0 - smoothstep(0.3, 1.0, grainy * f3));
  float body = smoothstep(0.76 - soft, 0.86 + soft, r) * (1.0 - smoothstep(1.24 - soft, 1.30 + soft, r));
  float gap = 1.0 - 0.92 * smoothstep(0.016, 0.008, abs(r - 1.085)) - 0.6 * smoothstep(0.007, 0.003, abs(r - 1.215));
  float outer = 0.55 + 0.45 * smoothstep(0.80, 1.05, r);
  float th = atan(b, a), toSun = 0.5 + 0.5 * cos(th - uSun);
  float lit = 0.22 + 0.78 * pow(toSun, 2.0), hot = pow(toSun, 7.0);
  // Clumps in the bands, trailing a little, show that the ring is turning.
  float w = th - uTurn - uTime * 0.016, clump = 0.80 + 0.26 * sin(w * 2.0 + r * 7.0) + 0.16 * sin(w * 5.0 + r * 19.0);
  n *= clump;
  float band = body * gap * outer * clamp(n, 0.0, 1.3);
  float glow = exp(-abs(r - 1.05) * 4.2) * (0.10 * lit + 0.26 * hot);
  float alpha = band * (0.34 * lit + 0.20 * hot) + glow * 0.55;
  vec2 off = px - uPointer;
  alpha += band * 0.20 * uStir * exp(-dot(off, off) / (uReach * uReach * 2.2));
  alpha *= 1.28;
  alpha *= mix(1.0, 0.95, uDay) * smoothstep(0.06, 0.34, k) * open(px);
  float warm = clamp(hot * 1.15 + 0.10 * lit, 0.0, 1.0);
  vec3 night = mix(vec3(0.42, 0.56, 0.86), vec3(0.98, 0.70, 0.48), warm);
  vec3 day = warm < 0.5 ? mix(vec3(0.50, 0.66, 0.92), vec3(0.95, 0.78, 0.76), warm * 2.0) : mix(vec3(0.95, 0.78, 0.76), vec3(0.98, 0.64, 0.38), warm * 2.0 - 1.0);
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  alpha = max(alpha * uFade + grain / 160.0 * step(0.004, alpha), 0.0);
  gl_FragColor = vec4(mix(night, day, uDay) * alpha, alpha);
}`;

const RING_VS = `
precision highp float;
attribute vec4 aRand;
uniform vec2 uView, uAt, uPointer;
uniform float uSize, uTime, uDpr, uDay, uFade, uTurn, uReach, uStir, uSun;
uniform vec3 uLie;
uniform mediump float uDepthPass;
varying vec4 vColor;
varying float vSoft;

// Pictures and running text stand in the ring's way: its light fades out before it reaches them.
uniform vec4 uRoom[12];
uniform vec2 uRoomBy[12]; // how much light is taken, and how softly
float open(vec2 px) {
  float o = 1.0;
  for (int i = 0; i < 12; i++) {
    vec2 d = max(abs(px - uRoom[i].xy) - uRoom[i].zw, 0.0);
    float s = clamp(length(d) / uRoomBy[i].y, 0.0, 1.0);
    o *= 1.0 - uRoomBy[i].x * (1.0 - s * s * (3.0 - 2.0 * s));
  }
  return o;
}
void main() {
  float lane = floor(aRand.x * 11.0), loose = step(0.93, aRand.w);
  float m = fract(aRand.z * 7.31 + aRand.w * 3.7);
  m = m * m * m;
  float r = 0.84 + 0.036 * lane + 0.012 * (fract(aRand.x * 11.0) - 0.5);
  r = mix(r, 0.66 + 0.80 * aRand.z, loose);
  float at = aRand.y * 6.2831853;
  float th = at + uTime * (0.022 - 0.0011 * lane) + uTurn * (1.0 - 0.05 * lane);
  vec3 l = vec3(cos(th) * r, (aRand.z - 0.5) * (0.010 + 0.10 * loose), sin(th) * r);
  vec3 l0 = l;
  float cp = cos(uLie.x), sp = sin(uLie.x), cr = cos(uLie.y), sr = sin(uLie.y);
  l = vec3(l.x, cp * l.y - sp * l.z, sp * l.y + cp * l.z);
  vec3 p = vec3(cr * l.x - sr * l.y, sr * l.x + cr * l.y, l.z);
  float deep = 1.0 - uLie.z * p.z, k = 1.0 / max(deep, 0.05);
  vec2 px = uAt + vec2(p.x, -p.y) * uSize * k;
  // Points near the pointer step aside and light up.
  vec2 off = px - uPointer;
  float near = exp(-dot(off, off) / (uReach * uReach)) * uStir;
  px += off / (length(off) + 1.0) * near * uReach * 0.42;
  // Each lane breaks into arcs of light, and the side toward the sun is warm.
  float toSun = 0.5 + 0.5 * cos(atan(l0.z, l0.x) - uSun);
  float arc = (0.40 + 0.60 * smoothstep(-0.35, 0.95, sin(at * (1.0 + mod(lane, 3.0)) + lane * 2.1))) * (0.14 + 0.86 * toSun * toSun);
  float bright = (0.20 + 0.80 * m) * mix(arc, 0.45, loose) * (0.55 + 0.45 * smoothstep(-0.8, 0.6, p.z));
  float warm = smoothstep(0.72, 0.97, toSun) * step(0.25, aRand.w);
  float s = uDpr * (0.95 + 1.25 * m + 0.9 * near) * clamp(k, 0.75, 1.9);
  float a = clamp(bright * mix(0.80, 0.62, uDay) + 0.75 * near, 0.0, 1.0) * uFade * open(px) * open(px);
  vec3 night = mix(vec3(0.62, 0.75, 0.95), vec3(0.98, 0.72, 0.50), warm);
  vec3 day = mix(vec3(0.20, 0.36, 0.60), vec3(0.78, 0.38, 0.14), warm);
  a *= smoothstep(0.06, 0.34, deep);
  gl_Position = vec4(px.x / uView.x * 2.0 - 1.0, 1.0 - px.y / uView.y * 2.0, 0.98, 1.0);
  float drawn = max(s, 1.3);
  gl_PointSize = drawn + 1.0;
  vSoft = 1.0 / drawn;
  vColor = vec4(mix(night, day, uDay), a * s * s / (drawn * drawn));
}`;

// The air above the horizon, brightest where the sun is about to rise.
const AIR_FS = `
precision highp float;
varying vec2 vAt;
uniform vec2 uView, uAt;   // centre of the planet, in pixels
uniform float uRad, uHalf, uSun, uDay, uFade, uQuiet;
void main() {
  vec2 px = vec2(vAt.x, 1.0 - vAt.y) * uView;
  float d = (length(px - uAt) - uRad) / uHalf;
  float x = (px.x - uSun) / uHalf;
  float sun = exp(-x * x * 3.2), wide = exp(-x * x * 0.7);
  float up = max(d, 0.0);
  // The bright line ends before the words on the cover; the glow of the sky fades more slowly.
  float line = 1.0 - uQuiet * smoothstep(0.56, 0.32, vAt.x), sky = 1.0 - 0.8 * uQuiet * smoothstep(0.80, 0.0, vAt.x);
  float a = d > 0.0 ? exp(-up * 46.0) * (0.20 + 0.62 * sun) * line + (exp(-up * 9.0) * (0.10 * wide + 0.26 * sun) + exp(-up * 2.6) * 0.10 * wide) * sky : exp(d * 70.0) * (0.20 + 0.62 * sun) * line + exp(d * 7.0) * 0.12 * wide * sky;
  float warm = clamp(sun * (0.35 + 0.9 * exp(-up * 7.0)), 0.0, 1.0);
  vec3 night = mix(vec3(0.36, 0.55, 0.92), vec3(0.98, 0.68, 0.45), warm);
  vec3 day = warm < 0.5 ? mix(vec3(0.42, 0.62, 0.92), vec3(0.97, 0.80, 0.78), warm * 2.0) : mix(vec3(0.97, 0.80, 0.78), vec3(0.98, 0.62, 0.36), warm * 2.0 - 1.0);
  a = clamp(a, 0.0, 1.0) * mix(0.62, 0.78, uDay);
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  a = max(a + grain / 160.0 * step(0.004, a), 0.0) * uFade;
  gl_FragColor = vec4(mix(night, day, uDay) * a, a);
}`;

const FS = `
precision mediump float;
varying vec4 vColor;
varying float vSoft;
uniform float uDepthPass;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (uDepthPass > 0.5) {
    if (r > 1.0) discard;
    gl_FragColor = vec4(0.0);
    return;
  }
  float a = vColor.a * (uDepthPass < -0.5 ? max(1.0 - r * r, 0.0) : 1.0 - smoothstep(max(0.25, 0.75 - vSoft), 1.0, r));
  if (a < 0.002) discard;
  gl_FragColor = vec4(vColor.rgb * a, a);
}`;

function fallback() {
  document.documentElement.classList.add('hero-fallback');
  document.querySelectorAll('[data-form]').forEach((button) => { button.disabled = true; button.removeAttribute('aria-pressed'); });
}

function randomiser(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Layout: "CYH1", points in the hand, points in each thing held, unit; then one block for the
// hand and one each for the jet, the cube, the planet that closes the page, and the tree. A block is positions, octahedral normals, surface, edge
// and, for the hand, the rigid part each point belongs to. Then the cube's pieces
// and hues, and the bonsai's parts. Last, the jet's light mesh: vertices and edges, how many and which, and normals.
function parsePoints(buffer) {
  const v = new DataView(buffer);
  if (buffer.byteLength < 16 || v.getUint32(0, true) !== 0x31485943) throw new Error('hero: bad data');
  const hand = v.getUint32(4, true), count = v.getUint32(8, true), unit = v.getFloat32(12, true) / 32767;
  if (buffer.byteLength < 20 + hand * 11 + KEYS.length * count * 10 + count * 3) throw new Error('hero: short data');
  let o = 16;
  const block = (n, parts) => {
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), made = new Float32Array(n * (parts ? 3 : 2));
    const step = parts ? 3 : 2;
    const at = new Int16Array(buffer, o, n * 3), oct = new Int8Array(buffer, o + n * 6, n * 2), rest = new Uint8Array(buffer, o + n * 8, n * step);
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 3; c++) pos[i * 3 + c] = at[i * 3 + c] * unit;
      if (oct[i * 2] !== -128) {
        let x = oct[i * 2] / 127, y = oct[i * 2 + 1] / 127;
        const z = 1 - Math.abs(x) - Math.abs(y);
        if (z < 0) { const h = x; x = (1 - Math.abs(y)) * (x < 0 ? -1 : 1); y = (1 - Math.abs(h)) * (y < 0 ? -1 : 1); }
        const l = Math.hypot(x, y, z);
        nor[i * 3] = x / l; nor[i * 3 + 1] = y / l; nor[i * 3 + 2] = z / l;
      }
      made[i * step] = rest[i] / 255 * 1.3;
      made[i * step + 1] = rest[n + i] / 255;
      if (parts) made[i * step + 2] = rest[2 * n + i];
    }
    o += n * (8 + step);
    return { pos, nor, made, count: n };
  };
  const data = { hand: block(hand, true), count, shapes: KEYS.map(() => block(count, false)), cube: new Float32Array(count * 3) };
  const piece = new Uint8Array(buffer, o, count), hue = new Int8Array(buffer, o + count, count), part = new Uint8Array(buffer, o + 2 * count, count);
  for (let i = 0; i < count; i++) data.cube.set([piece[i], hue[i] / 127, part[i]], i * 3);
  o += 3 * count;
  const [corners, lines] = new Uint16Array(buffer, o, 2);
  data.wire = {
    at: Float32Array.from(new Int16Array(buffer, o + 4, corners * 3), (x) => x * unit),
    edges: new Uint16Array(buffer, o + 4 + corners * 6, lines * 2),
    out: Float32Array.from(new Int8Array(buffer, o + 4 + corners * 6 + lines * 4, corners * 3), (x) => x / 127),
  };
  return data;
}

/* ---------- Small matrices: 3 x 3, column-major ---------- */

// Rz(roll) * Rx(pitch) * Ry(yaw).
function rotation(yaw, pitch, roll, size = 1) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cx = Math.cos(pitch), sx = Math.sin(pitch);
  const cz = Math.cos(roll), sz = Math.sin(roll);
  const r1 = [sx * sy, cx, -sx * cy];
  return new Float32Array([
    cz * cy - sz * r1[0], sz * cy + cz * r1[0], -cx * sy,
    -sz * r1[1], cz * r1[1], sx,
    cz * sy - sz * r1[2], sz * sy + cz * r1[2], cx * cy,
  ]).map((x) => x * size);
}
const apply = (m, a) => [
  m[0] * a[0] + m[3] * a[1] + m[6] * a[2],
  m[1] * a[0] + m[4] * a[1] + m[7] * a[2],
  m[2] * a[0] + m[5] * a[1] + m[8] * a[2]];
const times = (a, b) => { const o = []; for (let c = 0; c < 3; c++) o.push(...apply(a, [b[c * 3], b[c * 3 + 1], b[c * 3 + 2]])); return o; };
const plus = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unitOf = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
function about([x, y, z], angle) {
  const c = Math.cos(angle), s = Math.sin(angle), d = 1 - c;
  return [c + x * x * d, y * x * d + z * s, z * x * d - y * s, x * y * d - z * s, c + y * y * d, z * y * d + x * s, x * z * d + y * s, y * z * d - x * s, c + z * z * d];
}

const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const ORIGIN = [0, 0, 0];

// Each digit as a chain of hinges {at, axis}, in the order the parts are numbered in the data.
const CHAINS = FINGERS.map(({ base, yaw, bones, bend }) => {
  const axis = [Math.cos(yaw), -Math.sin(yaw), 0];
  let at = base, angle = 0;
  return bones.map((length, j) => {
    const hinge = { at, axis };
    angle += bend[j];
    at = plus(at, [Math.sin(yaw) * Math.cos(angle) * length, Math.cos(yaw) * Math.cos(angle) * length, Math.sin(angle) * length]);
    return hinge;
  });
}).concat([[0, 1, 2].map((j) => ({ at: THUMB[j], axis: unitOf(cross(minus(THUMB[j + 1], THUMB[j]), [-0.7, 0.35, 0.6])) }))]);

/* ---------- The cube: three moves from solved, and the hand makes them ---------- */

const HOMES = Array.from({ length: 27 }, (_, i) => [i % 3 - 1, Math.floor(i / 3) % 3 - 1, Math.floor(i / 9) - 1]);
const spun = ([x, y, z, w], v) => {
  const c = cross([x, y, z], v).map((e, i) => e + w * v[i]), d = cross([x, y, z], c);
  return v.map((e, i) => e + 2 * d[i]);
};
const after = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
// Which part of the bonsai is picked out now, for the shader.
function gaze() {
  const mask = new Float32Array([0, 0, -1, 0]);
  let step = 0, clock = -0.5;
  const show = (k, x) => {
    const e = x * x * (3 - 2 * x);
    mask.set([k.lo, k.hi, k.from + (k.to - k.from) * e, k.hue]);
  };
  const api = {
    mask, tap: LOOK[0].tap,
    // A still page shows the crown already picked out.
    ready(still) { step = still ? 1 : 0; clock = 0; api.tap = LOOK[step].tap; if (still) show(LOOK[1], 1); else mask[3] = 0; },
    run(dt) {
      clock += dt;
      const k = LOOK[step], fade = k.fade || 0;
      if (clock < 0) { mask[3] = 0; return; }
      api.tap = k.tap;
      show(k, clamp01(clock / k.time));
      if (fade) mask[3] *= 1 - clamp01((clock - k.time - k.rest) / fade);
      if (clock < k.time + k.rest + fade) return;
      step = (step + 1) % LOOK.length;
      clock = step ? 0 : -0.5;
    },
  };
  return api;
}

// The cube's day, in seconds: the acts overlap, so that it never stands and waits.
const PACE = 0.78;
const DAY = { wake: [0.1, 1.5], solve: 1.0, toss: 1.25, sleep: 1.5, asleep: 1.3 };

function puzzle(rand) {
  let pieces, script, step = 0, clock = 0;
  const now = new Float32Array(108);
  const inLayer = (q, move) => Math.round(spun(q, HOMES[pieces.indexOf(q)])[move.axis]) === move.side;
  const quarter = (move, part) => {
    const half = move.way * part * Math.PI / 4, q = [0, 0, 0, Math.cos(half)];
    q[move.axis] = Math.sin(half);
    return q;
  };
  const make = (move) => { const q = quarter(move, 1), hit = pieces.map((p) => inLayer(p, move)); pieces = pieces.map((p, i) => (hit[i] ? after(q, p) : p)); };
  // One move for each of the three sides that face the reader, in any order.
  const scramble = () => [0, 1, 2].map((axis) => ({ axis, side: 1, way: rand() < 0.5 ? -1 : 1, order: rand() })).sort((a, b) => a.order - b.order);
  const undo = (list) => list.slice().reverse().map((move) => ({ ...move, way: -move.way }));
  const fresh = () => { pieces = HOMES.map(() => [0, 0, 0, 1]); };
  const show = (part) => {
    const move = script[step], q = move && quarter(move, part);
    pieces.forEach((p, i) => now.set(move && inLayer(p, move) ? after(q, p) : p, i * 4));
  };
  const api = {
    now, step: 0, push: 0, wake: -1.3, toss: 0,
    // A dead block, mixed inside. A still page shows it caught in the middle of a move.
    ready(still) {
      fresh();
      const list = scramble();
      list.forEach(make);
      script = undo(list);
      step = clock = 0;
      api.push = api.toss = 0;
      api.wake = still ? 1.4 : -1.3;
      if (still) { make(script[step++]); show(0.45); } else show(0);
    },
    // Touched, it wakes; the hand is already solving it, throws it up out of the last turn, and catches it.
    run(dt) {
      clock += dt;
      const glide = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
      const n = script.length, solved = DAY.solve + n * PACE, caught = solved + DAY.toss, sleep = caught + DAY.sleep;
      api.wake = clock < sleep ? -1.2 + 2.6 * glide((clock - DAY.wake[0]) / DAY.wake[1]) : 1.4 - 2.6 * glide((clock - sleep) / DAY.asleep);
      // The three turns are one gesture: it gathers speed, runs through them and slows.
      const x = clamp01((clock - DAY.solve) / (n * PACE)), at = n * (0.45 * x + 0.55 * glide(x)), whole = Math.min(n, Math.floor(at + 1e-6));
      while (step < whole) make(script[step++]);
      const part = step < n ? at - step : 0;
      api.push = Math.sin(Math.PI * part);
      api.step = step;
      show(0.3 * part + 0.7 * glide(part));
      api.toss = clock > solved ? clamp01((clock - solved) / DAY.toss) % 1 : 0;
      if (clock > sleep + DAY.asleep + 0.2) api.ready(false);
    },
    // Left in the air, it comes to rest at the top of its flight.
    hang(dt) { if (api.toss > 0.14 && api.toss < 0.49) api.toss += (0.49 - api.toss) * (1 - Math.exp(-dt * 4.6)); },
  };
  return api;
}

// The cap of a great sphere, measured in half widths of the page: thick with points along the
// limb, with land and sea behind it, and running out into the dark below.
function horizon(count, rand) {
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), made = new Float32Array(count * 2);
  const hash = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
  const noise = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
  };
  const land = (x, y) => 0.55 * noise(x, y) + 0.28 * noise(x * 2.3 + 9, y * 2.3) + 0.17 * noise(x * 5.1, y * 5.1 + 4);
  for (let i = 0; i < count; i++) {
    const th = (rand() - 0.5) * 1.02;
    let d, phi, ground, keep = 0;
    do {
      d = rand() < 0.24 ? 0.012 * rand() * rand() : 0.40 * Math.pow(rand(), 1.5);
      phi = Math.acos(1 - d / LIMB);
      ground = clamp01((land(th * 15 + 40, phi * 13) - 0.40) / 0.16);
    } while (rand() > 0.34 + 0.66 * ground && ++keep < 4);
    const r = LIMB - d + 0.004 * ground * rand();
    pos[i * 3] = Math.sin(th) * r;
    pos[i * 3 + 1] = Math.cos(th) * r;
    pos[i * 3 + 2] = d * 0.25;
    const out = r / LIMB;
    nor[i * 3] = Math.sin(th) * out; nor[i * 3 + 1] = Math.cos(th) * out; nor[i * 3 + 2] = Math.sqrt(Math.max(0, 1 - out * out));
    const fall = Math.pow(1 - d / 0.41, 2.2);
    made[i * 2] = fall * (0.42 + 0.72 * ground);
    made[i * 2 + 1] = 0.5 * Math.exp(-d * 60);
  }
  return { pos, nor, made, count };
}

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

// Numbers the points of a form by halving it left and right, down and up, back and front, over and over. Points with the
// same number then lie in the same part of every form, and a change between two forms moves whole regions together.
function neighbours(at, count) {
  const order = new Uint32Array(count).map((_, i) => i), stack = [[0, count, 0]];
  while (stack.length) {
    const [lo, hi, axis] = stack.pop();
    if (hi - lo < 3) continue;
    const mid = (lo + hi) >> 1, key = (i) => at[order[i] * 3 + axis];
    for (let l = lo, r = hi - 1; l < r;) {
      const pivot = key((l + r) >> 1);
      let i = l, j = r;
      while (i <= j) {
        while (key(i) < pivot) i++;
        while (key(j) > pivot) j--;
        if (i <= j) { const h = order[i]; order[i++] = order[j]; order[j--] = h; }
      }
      if (mid <= j) r = j; else if (mid >= i) l = i; else break;
    }
    stack.push([lo, mid, (axis + 1) % 3], [mid, hi, (axis + 1) % 3]);
  }
  return order;
}
function renumber(list, order, size) {
  const out = new Float32Array(list.length);
  order.forEach((k, i) => { for (let c = 0; c < size; c++) out[i * size + c] = list[k * size + c]; });
  return out;
}

// Points spread evenly over flat pieces {o, a, b, n, tone, w}, in no order.
function strew(faces, count, rand) {
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), made = new Float32Array(count * 2);
  let total = 0;
  const upto = faces.map((f) => (total += f.w)), order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)), h = order[i]; order[i] = order[j]; order[j] = h; }
  for (let i = 0, f = 0; i < count; i++) {
    const at = (i + rand()) / count * total, j = order[i];
    while (upto[f] < at && f < faces.length - 1) f++;
    const { o, a, b, n, tone, edge = 0, ball } = faces[f], u = rand(), v = rand();
    if (ball) {
      const h = 2 * u - 1, r = Math.sqrt(1 - h * h), d = [r * Math.cos(v * 6.2832), h, r * Math.sin(v * 6.2832)];
      for (let c = 0; c < 3; c++) { pos[j * 3 + c] = o[c] + d[c] * ball; nor[j * 3 + c] = d[c]; }
    } else for (let c = 0; c < 3; c++) { pos[j * 3 + c] = o[c] + u * a[c] + v * b[c]; nor[j * 3 + c] = n[c]; }
    made[j * 2] = tone; made[j * 2 + 1] = edge;
  }
  return { pos, nor, made, count };
}
const flat = (o, a, b, n, tone, k = 1, edge = 0) => ({ o, a, b, n, tone, edge, w: Math.hypot(...cross(a, b)) * k });

// The picture the jet is made from, in its frame, and the lines of its mesh.
function sheetAndMesh(jet, wire, rand) {
  const line = 1500, print = 8500, cols = 120;
  const pos = new Float32Array(MORE * 3), nor = new Float32Array(MORE * 3), made = new Float32Array(MORE * 2), part = new Float32Array(MORE * 3);
  const near = new Float32Array(cols * cols).fill(-9), cell = (i) => Math.floor((jet.pos[i * 3] / 2 + 0.5) * cols) + cols * Math.floor(((jet.pos[i * 3 + 1] - 0.1) / 2 + 0.5) * cols);
  for (let i = 0; i < jet.count; i++) near[cell(i)] = Math.max(near[cell(i)], jet.pos[i * 3 + 2]);
  const seen = [];
  for (let i = 0; i < jet.count; i++) {
    const c = cell(i);
    if (jet.nor[i * 3 + 2] > 0.02 && Math.max(near[c], near[c - 1], near[c + 1], near[c - cols], near[c + cols]) - jet.pos[i * 3 + 2] < 0.08) seen.push(i);
  }
  const { at, out, edges } = wire, upto = [];
  let total = 0;
  for (let k = 0; k < edges.length; k += 2) upto.push(total += Math.hypot(...[0, 1, 2].map((c) => at[edges[k] * 3 + c] - at[edges[k + 1] * 3 + c])));
  for (let i = 0, k = 0; i < MORE; i++) {
    if (i < line) {
      const q = (i + 0.5) / line * 4, side = Math.floor(q), w = (q - side) * 2 - 1;
      pos.set([(side === 0 ? w : side === 1 ? 1 : side === 2 ? -w : -1) * SHEET, 0.1 + (side === 0 ? 1 : side === 1 ? -w : side === 2 ? -1 : w) * SHEET, 0], i * 3);
      nor[i * 3 + 2] = 1;
      made.set([0.95, 1], i * 2);
      part[i * 3 + 2] = 1;
    } else if (i < line + print) {
      const j = seen[Math.floor((i - line + rand()) / print * seen.length) % seen.length], n = jet.nor.subarray(j * 3, j * 3 + 3), blue = jet.made[j * 2 + 1] > 0.5;
      pos.set([jet.pos[j * 3], jet.pos[j * 3 + 1], 0], i * 3);
      nor[i * 3 + 2] = 1;
      made[i * 2] = (0.16 + 0.85 * Math.pow(Math.max(0, n[0] * 0.5 + n[1] * 0.571 + n[2] * 0.651), 1.25)) * jet.made[j * 2];
      part[i * 3] = blue ? 1 : 0;
    } else {
      const want = (i - line - print + rand()) / (MORE - line - print) * total, w = rand();
      while (upto[k] < want && k < upto.length - 1) k++;
      for (let c = 0; c < 3; c++) {
        pos[i * 3 + c] = at[edges[k * 2] * 3 + c] * w + at[edges[k * 2 + 1] * 3 + c] * (1 - w);
        nor[i * 3 + c] = out[edges[k * 2] * 3 + c] * w + out[edges[k * 2 + 1] * 3 + c] * (1 - w);
      }
      made.set([0.95, 1], i * 2);
      part[i * 3 + 2] = 2;
    }
  }
  return { pos, nor, made, count: MORE, part };
}

// What each camera saw of the tree, printed on its photograph, in a thin frame.
function prints(tree, parts, rand) {
  const each = MORE / 4, line = 1100, count = tree.count, cols = 110, rows = 110;
  const pos = new Float32Array(MORE * 3), nor = new Float32Array(MORE * 3), made = new Float32Array(MORE * 2);
  const first = new Float32Array(MORE * 3), part = new Float32Array(MORE * 3);
  PHOTOS.forEach(([cx, cy, cz, yaw], k) => {
    const a = SEEN + k * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), near = new Float32Array(cols * rows).fill(-9), seen = [];
    const see = (i) => {
      const x = tree.pos[i * 3], y = tree.pos[i * 3 + 1], z = tree.pos[i * 3 + 2];
      return [x * ca - z * sa, y, x * sa + z * ca, Math.floor(((x * ca - z * sa) / 1.1 + 0.5) * cols) + cols * Math.floor((y + 0.15) * rows)];
    };
    for (let i = 0; i < count; i++) { const [, , d, cell] = see(i); if (d > near[cell]) near[cell] = d; }
    for (let i = 0; i < count; i++) {
      const [, , d, cell] = see(i), n = [tree.nor[i * 3], tree.nor[i * 3 + 1], tree.nor[i * 3 + 2]];
      if (n[0] * sa + n[2] * ca > 0.02 && Math.max(near[cell], near[cell - 1] || -9, near[cell + 1] || -9, near[cell - cols] || -9, near[cell + cols] || -9) - d < 0.05) seen.push(i);
    }
    for (let j = 0; j < each; j++) {
      const o = k * each + j;
      let u, v;
      if (j < line) {
        const q = (j + 0.5) / line * 4, side = Math.floor(q), w = (q - side) * 2 - 1;
        u = (side === 0 ? w : side === 1 ? 1 : side === 2 ? -w : -1) * FRAME[0];
        v = (side === 0 ? 1 : side === 1 ? -w : side === 2 ? -1 : w) * FRAME[1];
        made[o * 2] = 0.95;
        part[o * 3 + 2] = 99;
      } else {
        const i = seen[Math.floor((j - line + rand()) / (each - line) * seen.length) % seen.length], [x, y] = see(i);
        const n = [tree.nor[i * 3] * ca - tree.nor[i * 3 + 2] * sa, tree.nor[i * 3 + 1], tree.nor[i * 3] * sa + tree.nor[i * 3 + 2] * ca];
        u = x * PRINT + 0.002 * (rand() - 0.5);
        v = (y - 0.30) * PRINT + 0.002 * (rand() - 0.5);
        made[o * 2] = (0.16 + 0.85 * Math.pow(Math.max(0, n[0] * 0.5 + n[1] * 0.571 + n[2] * 0.651), 1.25)) * tree.made[i * 2];
        part[o * 3 + 2] = parts[i * 3 + 2];
        for (let c = 0; c < 3; c++) first[o * 3 + c] = tree.pos[i * 3 + c];
      }
      pos.set([cx + u * Math.cos(yaw), cy + v, cz - u * Math.sin(yaw)], o * 3);
      nor[o * 3 + 2] = 1;
      part[o * 3] = k;
    }
  });
  return { pos, nor, made, count: MORE, first, part };
}

// Rooms with doorways and a few things in them. The middle row has a door in every wall, for the light to walk through.
function plan(rand) {
  const H = 0.20, T = 0.028, faces = [];
  const block = (x0, y0, z0, x1, y1, z1, tone, k = 1, top = 2.0, edge = 0.25) => {
    const X = [x1 - x0, 0, 0], Y = [0, y1 - y0, 0], Z = [0, 0, z1 - z0];
    faces.push(flat([x0, y1, z0], X, Z, [0, 1, 0], tone * 1.12, k * top, edge), flat([x0, y0, z1], X, Y, [0, 0, 1], tone, k), flat([x0, y0, z0], X, Y, [0, 0, -1], tone, k * 0.5), flat([x0, y0, z0], Z, Y, [-1, 0, 0], tone, k), flat([x1, y0, z0], Z, Y, [1, 0, 0], tone, k));
  };
  const ball = (x, y, z, r) => faces.push({ o: [x, y, z], ball: r, tone: 0.95, w: 12.57 * r * r });
  // Each thing is given the corner of a free patch 0.17 wide and deep.
  const things = [
    (x, z) => { block(x, 0, z, x + 0.13, 0.045, z + 0.17, 0.85); block(x + 0.012, 0.045, z + 0.008, x + 0.118, 0.062, z + 0.045, 1.1); block(x, 0, z - 0.012, x + 0.13, 0.085, z, 0.8); },
    (x, z) => { block(x + 0.03, 0.058, z + 0.04, x + 0.14, 0.066, z + 0.13, 1.1); for (const [a, b] of [[0.035, 0.045], [0.13, 0.045], [0.035, 0.12], [0.13, 0.12]]) block(x + a, 0, z + b, x + a + 0.007, 0.058, z + b + 0.007, 0.8); block(x + 0.065, 0, z + 0.005, x + 0.105, 0.036, z + 0.032, 0.8); block(x + 0.065, 0, z + 0.14, x + 0.105, 0.036, z + 0.167, 0.8); },
    (x, z) => { block(x, 0, z + 0.05, x + 0.17, 0.036, z + 0.12, 0.9); block(x, 0.036, z + 0.035, x + 0.17, 0.080, z + 0.055, 0.9); block(x, 0.036, z + 0.055, x + 0.016, 0.056, z + 0.12, 0.9); block(x + 0.154, 0.036, z + 0.055, x + 0.17, 0.056, z + 0.12, 0.9); },
    (x, z) => { block(x + 0.06, 0, z + 0.06, x + 0.095, 0.035, z + 0.095, 0.8); ball(x + 0.078, 0.078, z + 0.078, 0.038); ball(x + 0.060, 0.105, z + 0.090, 0.026); ball(x + 0.096, 0.112, z + 0.070, 0.028); },
    (x, z) => { for (let k = 0; k < 4; k++) block(x + 0.01 + k * 0.032, 0, z + 0.03, x + 0.042 + k * 0.032, 0.03 + k * 0.032, z + 0.11, 0.95); },
    (x, z) => { block(x, 0, z, x + 0.045, 0.15, z + 0.14, 0.8); },
  ];
  let kind = 0;
  for (let j = 0; j < DEEP; j++) for (let i = 0; i < 3; i++) {
    const x = (i - 1.5) * CELL, z = j * CELL, e = 0.0015;
    faces.push(flat([x, 0, z], [CELL, 0, 0], [0, 0, CELL], [0, 1, 0], 0.40 + 0.16 * rand(), 0.55));
    const wall = (along, door) => {
      const put = (u, v) => (along ? block(x + u + e, 0, z + e, x + v - e, H, z + T, 1, 1, 3.4, 0.7) : block(x + e, 0, z + u + e, x + T, H, z + v - e, 1, 1, 3.4, 0.7));
      if (door === null) put(0, CELL); else { put(0, door - 0.065); put(door + 0.065, CELL); }
    };
    if (i === 1) wall(true, CELL / 2); else if (rand() < 0.80) wall(true, rand() < 0.5 ? null : 0.16 + 0.18 * rand());
    if (rand() < 0.78) wall(false, rand() < 0.4 ? null : 0.16 + 0.18 * rand());
    const spots = i === 1 ? [[0.035, 0.05], [0.31, 0.27]] : [[0.05, 0.06], [0.28, 0.28], [0.28, 0.05]];
    for (const [u, v] of spots) if (rand() < 0.72) { things[(kind++ * 5 + 1) % things.length](x + u, z + v); }
  }
  return faces;
}

function start(canvas, data) {
  const { hand, count, shapes, cube: read } = data;
  let cube = read;
  const numbers = new Float32Array(count * 3);
  const rand = randomiser(20260);
  shapes[PLANET] = shapes[WORLD];
  const faces = plan(randomiser(8));
  shapes[WORLD] = strew(faces, count, randomiser(9));
  const more = { [FIRST]: sheetAndMesh(shapes[FIRST], data.wire, randomiser(10)), [SCENE]: prints(shapes[SCENE], cube, randomiser(11)), [WORLD]: strew(faces, MORE, randomiser(12)) };
  shapes[HORIZON] = horizon(count, randomiser(77));
  shapes.forEach((shape, index) => {
    // As the reader sees it.
    const p = HELD[index === PLANET ? PLANET : index], turn = index === HORIZON ? IDENTITY : rotation(p.yaw, p.pitch, p.roll), seen = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) seen.set(apply(turn, [shape.pos[i * 3], shape.pos[i * 3 + 1], shape.pos[i * 3 + 2]]), i * 3);
    const order = neighbours(seen, count);
    shapes[index] = { pos: renumber(shape.pos, order, 3), nor: renumber(shape.nor, order, 3), made: renumber(shape.made, order, 2), count };
    if (index !== CUBE && index !== SCENE) return;
    const own = renumber(cube, order, 3);
    for (let i = 0; i < count; i++) { if (index === CUBE) { numbers[i * 3] = own[i * 3]; numbers[i * 3 + 1] = own[i * 3 + 1]; } else numbers[i * 3 + 2] = own[i * 3 + 2]; }
  });

  cube = numbers;

  const chance = (n) => { const r = new Float32Array(n * 4); for (let i = 0; i < r.length; i++) r[i] = rand(); return r; };
  const rnd = chance(count), rndHand = chance(hand.count);

  // Star dust the first thing settles out of.
  const cloud = { pos: new Float32Array(count * 3), nor: new Float32Array(count * 3), made: new Float32Array(count * 2) };
  for (let i = 0; i < count; i++) {
    const p = shapes[PLANET].pos, c = HELD[PLANET];
    const th = rand() * 6.2832, r = 0.4 + 1.9 * Math.sqrt(rand()), h = (rand() + rand() + rand() - 1.5) * 0.8;
    cloud.pos[i * 3] = c.at[0] + Math.cos(th) * r * 1.1 + p[i * 3] * 0.3;
    cloud.pos[i * 3 + 1] = c.at[1] + h + Math.cos(th) * r * 0.42 + p[i * 3 + 1] * 0.3;
    cloud.pos[i * 3 + 2] = Math.sin(th) * r * 0.8 - 0.3;
    cloud.made[i * 2] = 0.4;
  }
  cloud.pos = renumber(cloud.pos, neighbours(cloud.pos, count), 3);

  const starData = new Float32Array(STARS * 6);
  for (let i = 0; i < STARS; i++) starData.set([rand(), rand(), rand(), Math.pow(rand(), 3.2), rand(), rand()], i * 6);
  // Two arms, and a third of the stars strewn between them.
  const galaxyData = new Float32Array(GALAXY * 6);
  const bell = () => rand() + rand() + rand() - 1.5;
  for (let i = 0; i < GALAXY; i++) {
    const r = 0.62 + 4.5 * Math.pow(rand(), 1.15), strewn = rand() < 0.34;
    const th = strewn ? rand() * 6.2832 : (rand() < 0.5 ? 0 : Math.PI) + WIND * Math.log(r / 0.5) + bell() * 0.62;
    galaxyData.set([r, th, bell() * 0.07 * (1 + r * 0.4), Math.pow(rand(), 2.6), rand(), rand()], i * 6);
  }

  const game = puzzle(rand);
  game.ready(false);
  const eye = gaze();
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  const paused = () => document.documentElement.classList.contains('motion-paused');
  const day = () => (document.documentElement.dataset.theme === 'light' ? 1 : 0);
  let still = media.matches || paused();
  let tour = TOUR.slice(), kept = 0, quality = 1, slow = 0;

  let gl = null, holding = null, arm = null, stars = null, galaxy = null, light = null, spread = null, air = null, ring = null, band = null, small = null, buf = null, lost = false;
  let W = 1, H = 1, dpr = 1, unit = 1, fx = 0, fy = 0;

  let from = cloud, fromPose = null; // fromPose null means already in view space
  const thick = { [FIRST]: 0, [SCENE]: 0, [WORLD]: 0 };
  let current = FIRST;
  let t = 0;            // morph progress 0..1
  let length = INTRO;
  let intro = true;
  let clock = 0;        // animation time, only advances while running
  const ages = [0, 0, 0, 0, 0, 0]; // how long each form has been at work; it stands still while the form is away
  let wave = 0;         // seconds since the last wave of light set out
  let come = 0;         // how much of the hand has gathered, 0..1
  const grip = CHAINS.map((_, d) => (d < 4 ? GRIP[CUBE].finger : GRIP[CUBE].thumb).slice());
  let raf = 0, last = 0, visible = true, drawnAt = -1;
  let px = 0, py = 0, tx = 0, ty = 0, hovering = false, stirred = 0, skip = false;
  let gone = 0, scroll = 0, upright = false;
  let stage = COVER, atEnd = false, shown = true; // in the hand, on their way to the ground, or at the end
  let company = 0, arriving = 0, stir = 0; // the ring: strength, how near the end
  let drift = null, road = { from: 0, length: 1, tall: 0 }, view = null; // the scroll as the ring feels it, with some weight
  const PICTURES = '.tile-media, .stage-frame', TEXT = '.hero h1, .hero-lede, .hero-role, .footer-line, .footer-invite, .portrait, .recruitment-callout, .about-text, .path, .news-lead, .news-list, .work, .band-head, #misc p, .pubs, #service > div';
  const room = new Float32Array(48), roomBy = new Float32Array(24);
  let keepers = [];
  const limb = { x: 0, y: 0, r: 1, half: 1 };      // the planet behind the cover, in pixels
  const holds = () => (current === HORIZON ? kept : current);
  const hero = canvas.dataset.start ? document.querySelector(canvas.dataset.start) : null;
  const end = canvas.dataset.end ? document.querySelector(canvas.dataset.end) : null;

  function program(vs, fs) {
    const make = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
        throw new Error('hero: ' + gl.getShaderInfoLog(s));
      }
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, make(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, make(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw new Error('hero: ' + gl.getProgramInfoLog(p));
    }
    const a = {}, u = {};
    const na = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES) || 0;
    const nu = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
    for (let i = 0; i < na; i++) { const n = gl.getActiveAttrib(p, i).name; a[n] = gl.getAttribLocation(p, n); }
    for (let i = 0; i < nu; i++) { const n = gl.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n); }
    return { p, a, u };
  }

  function upload(name, array) {
    if (!buf[name]) buf[name] = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf[name]);
    gl.bufferData(gl.ARRAY_BUFFER, array, gl.STATIC_DRAW);
  }

  function uploadMorph() {
    if (!gl || lost) return;
    const to = shapes[current];
    upload('aFrom', from.pos);
    upload('aFromN', from.nor);
    upload('aTo', to.pos);
    upload('aToN', to.nor);
    const s = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      s[i * 4] = from.made[i * 2]; s[i * 4 + 1] = from.made[i * 2 + 1];
      s[i * 4 + 2] = to.made[i * 2]; s[i * 4 + 3] = to.made[i * 2 + 1];
    }
    upload('aMade', s);
  }

  function setup() {
    gl = gl || canvas.getContext('webgl', {
      alpha: true, premultipliedAlpha: true, antialias: false, depth: true, stencil: false, powerPreference: 'low-power',
    });
    if (!gl) return false;
    holding = program(HELD_VS, FS);
    arm = program(HAND_VS, FS);
    stars = program(STAR_VS, FS);
    galaxy = program(GALAXY_VS, FS);
    light = program(QUAD_VS, LIGHT_FS);
    spread = program(QUAD_VS, SPREAD_FS);
    air = program(QUAD_VS, AIR_FS);
    ring = program(RING_VS, FS);
    band = program(QUAD_VS, BAND_FS);
    small = null;
    buf = {};
    upload('aRand', rnd);
    upload('aCube', cube);
    upload('ground', shapes[HORIZON].pos);
    upload('groundN', shapes[HORIZON].nor);
    const twice = new Float32Array(count * 4), once = shapes[HORIZON].made;
    for (let i = 0; i < count; i++) twice.set([once[i * 2], once[i * 2 + 1], once[i * 2], once[i * 2 + 1]], i * 4);
    upload('groundMade', twice);
    upload('handAt', hand.pos);
    upload('handNormal', hand.nor);
    upload('handMade', hand.made);
    upload('handRand', rndHand);
    upload('stars', starData);
    upload('galaxy', galaxyData);
    upload('quad', new Float32Array([-1, -1, 3, -1, -1, 3]));
    for (const [index, set] of Object.entries(more)) {
      const both = new Float32Array(MORE * 4);
      for (let i = 0; i < MORE; i++) both.set([set.made[i * 2], set.made[i * 2 + 1], set.made[i * 2], set.made[i * 2 + 1]], i * 4);
      upload('more' + index, set.pos);
      upload('moreN' + index, set.nor);
      upload('moreMade' + index, both);
      upload('moreFirst' + index, set.first || set.pos);
      if (set.part) upload('morePart' + index, set.part);
    }
    uploadMorph();
    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthFunc(gl.LEQUAL);
    return true;
  }

  function number(name, fallbackValue) {
    const v = parseFloat(canvas.dataset[name]);
    return Number.isFinite(v) ? v : fallbackValue;
  }

  function layout() {
    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    if (!cw || !ch) return false;
    dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / (cw * ch))) * quality;
    W = Math.max(1, Math.round(cw * dpr));
    H = Math.max(1, Math.round(ch * dpr));
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    place();
    return true;
  }

  // Where the reader is decides where the form sits and how far it has come apart.
  function place() {
    const vh = canvas.clientHeight || 1, vw = canvas.clientWidth || 1;
    const small = upright = vw <= 720 || vw / vh <= 0.95;
    scroll = window.scrollY / vh;
    const heroH = hero ? hero.offsetHeight : vh;
    const span = Math.min(vh, heroH);
    const base = Math.min(H * (small ? 0.285 : 0.389), W * (small ? 0.48 : 0.243));
    let arrive = 0, box = null;
    follow(vh, span);
    if (end) {
      box = end.getBoundingClientRect();
      const tall = Math.min(box.height, vh);
      arrive = clamp01((vh - box.top - tall * 0.26) / (tall * 0.68));
    }
    if (arrive > 0 && window.scrollY > heroH) {
      const g = 1 - arrive;
      arriving = arrive;
      gone = g * g;
      // The world gathers inside the ring that has been there all along, and the two move as one.
      fx = view.x;
      fy = view.y;
      unit = view.size / RIM;
      enter(END);
      shown = gone < 1;
      return;
    }
    arriving = 0;
    gone = clamp01(window.scrollY / (span * 0.8));
    fx = W * (small ? number('focusXMobile', 0.5) : number('focusX', 0.7));
    fy = H * (small ? number('focusYMobile', 0.34) : number('focusY', 0.5)) - window.scrollY * dpr * 0.85;
    unit = base * number('scale', 1);
    shown = gone < 1;
    // The points have come down by the time the cover is nearly gone.
    const settle = clamp01((window.scrollY / span - 0.02) / 0.62);
    limb.half = Math.max(W / 2, H * 0.42);
    limb.r = LIMB * limb.half;
    limb.x = W * 0.66;
    limb.y = ((small ? 0.43 : 0.70) * vh - window.scrollY) * dpr + limb.r;
    shown = gone < 1 || limb.y - limb.r + limb.half * 0.6 > 0;
    enter(settle > 0 ? SKY : COVER);
    if (stage === SKY) t = still ? (settle > 0.5 ? 1 : 0) : settle;
  }

  // What stands in the ring's way, and how far it is from the cover to the end of the page.
  function survey() {
    const vh = canvas.clientHeight || 1;
    const shade = [[PICTURES, 1, 170], [TEXT, 0.70, 150], ['.orbit', 1, 150], ['.misc-carousel', 0.86, 150]];
    keepers = shade.flatMap(([what, by, soft]) => Array.from(document.querySelectorAll(what), (el) => ({ el, by, soft })));
    const top = (el) => el.getBoundingClientRect().top + window.scrollY;
    const from = (hero ? top(hero) + hero.offsetHeight : vh) / vh - 0.5;
    const tall = end ? end.offsetHeight : 0, last = end ? top(end) + tall : document.body.scrollHeight;
    road = { from, length: Math.max(1, last / vh - 1 - from), tall };
  }
  function clear() {
    const vh = canvas.clientHeight || 1;
    let n = 0;
    for (const { el, by, soft } of keepers) {
      if (n === 12) break;
      const b = el.getBoundingClientRect();
      if (!b.width || b.bottom < -soft || b.top > vh + soft) continue;
      room.set([(b.left + b.right) / 2 * dpr, (b.top + b.bottom) / 2 * dpr, b.width / 2 * dpr, b.height / 2 * dpr], n * 4);
      roomBy.set([by, soft * dpr], n * 2);
      n++;
    }
    for (; n < 12; n++) roomBy.set([0, 1], n * 2);
  }
  // Where the closing world rests once the page has come to its end.
  function berth() {
    const vh = canvas.clientHeight || 1;
    return {
      x: W * (upright ? 0.5 : 0.72),
      y: (vh - road.tall * (upright ? 0.73 : 0.5)) * dpr,
      unit: Math.min(H * (upright ? 0.26 : 0.38), W * (upright ? 0.30 : 0.25)),
    };
  }
  function follow(vh, span) {
    if (still || drift === null) drift = scroll;
    company = clamp01((drift * vh / span - 0.42) / 0.55);
    const far = clamp01((drift - road.from) / road.length), home = berth();
    view = stepBack(1 - far, W, H, upright, home);
    // Over the last screen it rises a little with the page.
    view.y += (upright ? RISE_UPRIGHT : RISE) * H * (1 - Math.exp(-2.2 * road.length * (1 - far)));
  }

  // The cover's thing is kept while the points are elsewhere, and taken up again on return.
  function enter(next) {
    if (next === stage) return;
    if (stage === COVER) {
      kept = current;
      if (t < 1) { from = bake(); fromPose = null; } else { from = shapes[current]; fromPose = current; }
    } else if (next === SKY) { from = shapes[kept]; fromPose = kept; }
    stage = next;
    atEnd = next === END;
    intro = false;
    if (next === SKY) { current = HORIZON; t = 0; uploadMorph(); }
    else if (next === END) morphTo(PLANET, true);
    else { current = kept; from = shapes[kept]; fromPose = kept; t = 1; uploadMorph(); announce(); }
  }

  // The hand turns a little with time and with the pointer, and carries what it holds.
  function handPose() {
    const sway = Math.sin(clock * 0.37);
    return times(rotation(0, 0, HAND.roll + sway * 0.018), times(rotation(HAND.yaw + px * 0.09 + Math.sin(clock * 0.29) * 0.035, 0, 0), rotation(0, HAND.pitch + py * 0.05, 0)));
  }
  const REST = times(rotation(0, 0, HAND.roll), times(rotation(HAND.yaw, 0, 0), rotation(0, HAND.pitch, 0)));
  const back = (m, a) => [m[0] * a[0] + m[1] * a[1] + m[2] * a[2], m[3] * a[0] + m[4] * a[1] + m[5] * a[2], m[6] * a[0] + m[7] * a[1] + m[8] * a[2]];
  let palm = REST;

  // On an upright screen, or beside the text on a narrow one, the photographs and the rooms draw in a little.
  const snug = (index) => (!upright && canvas.clientWidth >= 1280 ? 1 : index === SCENE ? (upright ? 0.86 : 0.80) : index === WORLD ? 0.88 : 1);

  function poseOf(index) {
    if (index === HORIZON) {
      return { turn: rotation(0, 0, Math.sin(clock * 0.05) * 0.03, limb.half / unit), at: [(limb.x - fx) / unit, (fy - limb.y) / unit, 0] };
    }
    const p = HELD[index], s = index === PLANET ? clock : ages[index] / TEMPO[index];
    const yaw = p.yaw + p.spin * s - p.sway * Math.cos((s / p.period) * Math.PI * 2);
    if (atEnd) return { turn: rotation(yaw + px * 0.10, p.pitch + py * 0.06, p.roll), at: ORIGIN };
    if (index !== CUBE) return { turn: rotation(yaw + px * 0.12, p.pitch + py * 0.05, p.roll, p.scale * snug(index)), at: plus(p.at, [0, index === 0 ? 0 : Math.sin(clock * 0.8) * 0.006, 0]) };
    const at = plus(HAND.at, apply(palm, back(REST, minus(p.at, HAND.at))));
    // Thrown up, it turns once and obeys gravity until the hand gives way under it.
    const fly = clamp01((game.toss - 0.14) / 0.70), dip = Math.sin(Math.PI * clamp01(game.toss / 0.14)) + 0.8 * Math.sin(Math.PI * clamp01((game.toss - 0.84) / 0.16));
    at[1] += Math.sin(clock * 0.8) * 0.004 + 2.5 * fly * (1 - fly) - 0.035 * dip;
    // Every push on a layer rocks the whole cube a little.
    const push = 0.07 * game.push * (game.step % 2 ? 1 : -1) + Math.PI * 2 * fly;
    return { turn: rotation(yaw + push + px * 0.10, p.pitch + py * 0.06 + 0.035 * game.push * (game.step % 2 ? 1 : -1), p.roll, p.scale), at };
  }

  // One 3 x 4 matrix per rigid part: palm and arm, then three bones for each digit.
  const parts = new Float32Array(192);
  function bend() {
    const write = (i, m, t) => {
      for (let r = 0; r < 3; r++) parts.set([m[r], m[r + 3], m[r + 6], t[r]], i * 12 + r * 4);
    };
    const whole = palm.map((x) => x * HAND.scale);
    write(0, whole, HAND.at);
    const open = t < 1 && !intro ? Math.sin(Math.PI * t) : 0;
    CHAINS.forEach((chain, d) => {
      let m = whole, at = HAND.at.slice();
      chain.forEach((hinge, j) => {
        let angle = grip[d][j] - open * (d < 4 ? 0.14 : 0.10) + Math.sin(clock * 0.7 + d * 0.8 + j * 0.4) * 0.018;
        // One digit flicks the layer round while the others hold on or make way.
        if (current === CUBE) angle -= (j === 0 ? 0.24 : 0.12) * Math.sin(Math.PI * clamp01((game.toss - 0.06) / 0.90));
        if (current === CUBE) angle += (d === [0, 4, 1, 2, 4, 3][game.step % 6] ? (j === 0 ? 0.24 : 0.12) : -0.05) * game.push * turning;
        const turn = times(m, about(hinge.axis, angle));
        at = plus(at, minus(apply(m, hinge.at), apply(turn, hinge.at)));
        m = turn;
        write(1 + d * 3 + j, m, at);
      });
    });
  }
  let turning = 0;
  let away = 1, rings = 1; // 1 while a form stands without the hand; and while rings lie round the jet
  const core = HELD[PLANET].at.slice(); // where the galaxy turns, and how it lies
  const lie = [0.33, -0.36];
  function reach(ease, step = 0) {
    const has = holds(), want = GRIP[CUBE];
    grip.forEach((digit, d) => digit.forEach((x, j) => { digit[j] = x + ((d < 4 ? want.finger : want.thumb)[j] - x) * ease; }));
    away = ease === 1 ? (has === CUBE ? 0 : 1) : clamp01(away + (has === CUBE ? -1 : 1) * step / 2.0);
    rings += ((has === 0 ? 1 : 0) - rings) * ease;
    const level = has === 0 && !atEnd, middle = atEnd ? ORIGIN : level ? [0.10, -0.50, 0] : HELD[has].at;
    middle.forEach((x, i) => { core[i] += (x - core[i]) * ease * 0.6; });
    lie[0] += ((level ? 0.30 : 0.33) - lie[0]) * ease * 0.6;
    lie[1] += ((level ? -0.10 : -0.36) - lie[1]) * ease * 0.6;
    turning += ((current === CUBE && t > 0.8 ? 1 : 0) - turning) * ease;
  }

  function attribute(prog, name, buffer, size, stride = 0, offset = 0) {
    const loc = prog.a[name];
    if (loc === undefined || loc < 0) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset);
  }

  function clearAttributes(prog) {
    for (const n in prog.a) gl.disableVertexAttribArray(prog.a[n]);
  }

  function draw() {
    if (!gl || lost) return;
    gl.viewport(0, 0, W, H);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const shiftX = -px * 9 * dpr, shiftY = -py * 6 * dpr;

    gl.disable(gl.DEPTH_TEST);
    if (shown) { if (atEnd) drawLight(shiftX, shiftY); gl.depthMask(true); drawForm(shiftX, shiftY); }
    else gl.enable(gl.DEPTH_TEST), gl.depthMask(false);

    if (atEnd && gone < 1) {
      gl.useProgram(galaxy.p);
      attribute(galaxy, 'aStar', buf.galaxy, 4, 24, 0);
      attribute(galaxy, 'aTint', buf.galaxy, 2, 24, 16);
      disc(galaxy, W, H, 1, shiftX, shiftY);
      gl.uniform1f(galaxy.u.uDepthPass, 0);
      gl.uniform1f(galaxy.u.uDpr, dpr);
      gl.drawArrays(gl.POINTS, 0, GALAXY);
      clearAttributes(galaxy);
    }

    clear();
    drawRing(shiftX, shiftY);

    // Stars last: the depth buffer keeps them behind the form.
    gl.useProgram(stars.p);
    attribute(stars, 'aStar', buf.stars, 4, 24, 0);
    attribute(stars, 'aTint', buf.stars, 2, 24, 16);
    gl.uniform1f(stars.u.uDepthPass, 0);
    gl.uniform4fv(stars.u.uRoom, room);
    gl.uniform2fv(stars.u.uRoomBy, roomBy);
    gl.uniform1f(stars.u.uDay, day());
    gl.uniform2f(stars.u.uView, W, H);
    gl.uniform2f(stars.u.uShift, shiftX, shiftY);
    gl.uniform1f(stars.u.uTime, clock);
    gl.uniform1f(stars.u.uScroll, scroll);
    gl.uniform1f(stars.u.uDpr, dpr);
    gl.uniform1f(stars.u.uFade, (still ? 1 : clamp01(clock / 1.6)) * (1 - 0.35 * gone));
    gl.drawArrays(gl.POINTS, 0, STARS);
    clearAttributes(stars);
  }

  function disc(prog, w, h, ratio, shiftX, shiftY) {
    const u = prog.u;
    gl.uniform2f(u.uView, w, h);
    gl.uniform2f(u.uFocus, (fx + shiftX * 0.3) * ratio, (fy + shiftY * 0.3) * ratio);
    gl.uniform2f(u.uSide, upright ? 0 : -1, upright ? 1 : 0);
    gl.uniform3f(u.uCore, core[0], core[1], core[2]);
    gl.uniform2f(u.uLie, lie[0] + py * 0.05, lie[1] + px * 0.03);
    gl.uniform1f(u.uUnit, unit * ratio);
    gl.uniform1f(u.uTime, clock);
    gl.uniform1f(u.uDay, day());
    gl.uniform1f(u.uWave, still ? 9 : intro ? 9 : wave);
    gl.uniform1f(u.uFade, (still ? 1 : clamp01(clock / 2.4)) * (1 - gone) * (1 - gone));
  }

  // The soft light needs no detail, so it is drawn at a sixth of the size.
  function drawLight(shiftX, shiftY) {
    const ratio = 1 / (6 * dpr), w = Math.max(2, Math.round(W * ratio)), h = Math.max(2, Math.round(H * ratio));
    if (!small || small.w !== w || small.h !== h) {
      if (small) { gl.deleteTexture(small.texture); gl.deleteFramebuffer(small.frame); }
      small = { w, h, texture: gl.createTexture(), frame: gl.createFramebuffer() };
      gl.bindTexture(gl.TEXTURE_2D, small.texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, small.frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, small.texture, 0);
    }
    gl.depthMask(false);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, small.frame);
    gl.viewport(0, 0, w, h);
    gl.useProgram(light.p);
    attribute(light, 'aAt', buf.quad, 2);
    disc(light, w, h, ratio, shiftX, shiftY);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    clearAttributes(light);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.enable(gl.BLEND);
  }

  // The forms stand in front of it; the little that passes keeps their edges soft.
  function spreadLight() {
    gl.useProgram(spread.p);
    gl.bindTexture(gl.TEXTURE_2D, small.texture);
    attribute(spread, 'aAt', buf.quad, 2);
    gl.uniform1i(spread.u.uLight, 0);
    const through = 0.05;
    gl.disable(gl.DEPTH_TEST);
    gl.uniform1f(spread.u.uShare, through);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
    gl.uniform1f(spread.u.uShare, 1 - through);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    clearAttributes(spread);
  }

  function drawRing(shiftX, shiftY) {
    const strength = company * (upright ? 0.62 : 1) * (1 - clamp01((arriving - 0.62) / 0.38));
    if (strength < 0.01) return;
    // Left alone, the reader still floats a little.
    const float = (rate, by) => (still ? 0 : by * Math.sin(clock * rate));
    const { x, y, size, near } = view, turn = still ? 0 : drift * TURN;
    const lay = (prog) => {
      gl.useProgram(prog.p);
      gl.uniform2f(prog.u.uView, W, H);
      gl.uniform2f(prog.u.uAt, x + float(0.17, 0.006) * W + shiftX, y + float(0.23, 0.008) * H + shiftY);
      gl.uniform1f(prog.u.uSize, size);
      gl.uniform3f(prog.u.uLie, PITCH + py * 0.03 + float(0.19, 0.008), ROLL + px * 0.02, near);
      gl.uniform1f(prog.u.uSun, SUN);
      gl.uniform1f(prog.u.uTurn, turn);
      gl.uniform1f(prog.u.uTime, clock);
      gl.uniform1f(prog.u.uDay, day());
      gl.uniform1f(prog.u.uFade, strength);
      gl.uniform2f(prog.u.uPointer, (px * 0.5 + 0.5) * W, (py * 0.5 + 0.5) * H);
      gl.uniform1f(prog.u.uReach, 130 * dpr);
      gl.uniform1f(prog.u.uStir, stir);
      gl.uniform4fv(prog.u.uRoom, room);
      gl.uniform2fv(prog.u.uRoomBy, roomBy);
    };
    gl.disable(gl.DEPTH_TEST);
    lay(band);
    attribute(band, 'aAt', buf.quad, 2);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    clearAttributes(band);
    gl.enable(gl.DEPTH_TEST);
    lay(ring);
    attribute(ring, 'aRand', buf.aRand, 4);
    gl.uniform1f(ring.u.uDepthPass, 0);
    gl.uniform1f(ring.u.uDpr, dpr);
    gl.drawArrays(gl.POINTS, 0, Math.min(RING, count));
    clearAttributes(ring);
  }

  function drawAir(shiftX, shiftY) {
    gl.useProgram(air.p);
    attribute(air, 'aAt', buf.quad, 2);
    gl.uniform2f(air.u.uView, W, H);
    gl.uniform2f(air.u.uAt, limb.x + shiftX * 0.3, limb.y + shiftY * 0.3);
    gl.uniform1f(air.u.uRad, limb.r);
    gl.uniform1f(air.u.uHalf, limb.half);
    gl.uniform1f(air.u.uSun, W * 0.80);
    gl.uniform1f(air.u.uDay, day());
    gl.uniform1f(air.u.uQuiet, upright ? 0 : 0.85);
    // It swells a little whenever the hand takes up something new.
    const swell = still || intro ? 0 : 0.30 * Math.exp(-wave * 0.9) * (1 - Math.exp(-wave * 5));
    gl.uniform1f(air.u.uFade, (still ? 1 : clamp01(clock / 2.4)) * (0.80 + swell));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    clearAttributes(air);
  }

  // The ground itself, behind everything the hand does.
  function drawGround(shiftX, shiftY) {
    const u = common(holding, shiftX, shiftY), pose = poseOf(HORIZON);
    gl.uniform1f(u.uGone, 0);
    for (const name of ['uFromR', 'uToR']) gl.uniformMatrix3fv(u[name], false, pose.turn);
    for (const name of ['uFromAt', 'uToAt']) gl.uniform3fv(u[name], pose.at);
    for (const name of ['uIntro', 'uCubeFrom', 'uCubeTo', 'uFigureFrom', 'uFigureTo', 'uSceneFrom', 'uSceneTo', 'uRoomsFrom', 'uRoomsTo', 'uExtra']) gl.uniform1f(u[name], 0);
    gl.uniform1f(u.uMore, 1);
    gl.uniform1f(u.uT, 1);
    gl.uniform2f(u.uApart, 0, 0);
    gl.uniform1f(u.uGround, still ? 1 : clamp01(clock / 1.6));
    gl.uniform1f(u.uBack, 0.7);
    gl.uniform1f(u.uQuiet, (upright ? 0.55 : 0.94));
    gl.uniform4fv(u.uPiece, game.now);
    const list = [['aFrom', 'ground', 3], ['aTo', 'ground', 3], ['aFromN', 'groundN', 3], ['aToN', 'groundN', 3], ['aMade', 'groundMade', 4], ['aRand', 'aRand', 4]];
    for (const [name, source, size] of list) attribute(holding, name, buf[source], size);
    for (const pass of [-1, 0]) { gl.uniform1f(u.uDepthPass, pass); gl.drawArrays(gl.POINTS, 0, count); }
    clearAttributes(holding);
  }

  function common(prog, shiftX, shiftY) {
    const u = prog.u;
    gl.useProgram(prog.p);
    gl.uniform2f(u.uView, W, H);
    gl.uniform2f(u.uFocus, fx + shiftX * 0.3, fy + shiftY * 0.3);
    gl.uniform1f(u.uUnit, unit);
    gl.uniform1f(u.uTime, clock);
    gl.uniform1f(u.uGone, gone);
    gl.uniform1f(u.uDay, day());
    gl.uniform1f(u.uSize, (atEnd ? 1.18 : 1) * Math.min(2.9 * dpr, Math.max(1.25 * dpr, unit * 0.0057)));
    return u;
  }

  const apart = () => {
    const open = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
    return [t < 1 && fromPose === CUBE ? 0.60 * open(t / 0.66) : 0, t < 1 && current === CUBE ? 0.30 * (1 - open((t - 0.58) / 0.42)) : 0];
  };
  // The photographs hang in the air, not quite still.
  const hung = () => PHOTOS.map(([x, y, z, yaw], k) => [x, y + 0.014 * Math.sin(clock * 0.62 + k * 1.7), z, yaw + 0.045 * Math.sin(clock * 0.41 + k * 1.1)]);
  // What the shader must know of the form that goes and the one that comes. A still page shows each at its most telling.
  const STILL = [6.25, 0, 9.0, 30];
  const ageOf = (index) => (still && index < KEYS.length ? STILL[index] : ages[index] || 0);
  function tell(u, one, two) {
    gl.uniform1f(u.uFigureFrom, one === 0 ? 1 : 0);
    gl.uniform1f(u.uFigureTo, two === 0 ? 1 : 0);
    gl.uniform1f(u.uSceneFrom, one === SCENE ? 1 : 0);
    gl.uniform1f(u.uSceneTo, two === SCENE ? 1 : 0);
    gl.uniform1f(u.uRoomsFrom, one === WORLD ? 1 : 0);
    gl.uniform1f(u.uRoomsTo, two === WORLD ? 1 : 0);
    gl.uniform2f(u.uAge, ageOf(one), ageOf(two));
    gl.uniform2f(u.uCut, workAt(ageOf(0)), workAt(ageOf(0)));
    gl.uniform2f(u.uFlow, ageOf(WORLD) * FLOW, ageOf(WORLD) * FLOW);
    gl.uniform1f(u.uWake, game.wake);
    gl.uniform4fv(u.uPhotos, hung().flat());
    gl.uniform2fv(u.uApart, apart());
    gl.uniform1f(u.uPhoto, snug(SCENE));
    gl.uniform4fv(u.uMask, eye.mask);
    gl.uniform3fv(u.uTap, eye.tap);
    gl.uniform4fv(u.uPiece, game.now);
  }
  // The further points of a form come once it stands and go as soon as it leaves.
  function thicken(index, share, shiftX, shiftY) {
    const u = common(holding, shiftX, shiftY), pose = poseOf(index), scene = index === SCENE;
    tell(u, scene ? -1 : index, scene ? -1 : index);
    for (const name of ['uFromR', 'uToR']) gl.uniformMatrix3fv(u[name], false, pose.turn);
    for (const name of ['uFromAt', 'uToAt']) gl.uniform3fv(u[name], pose.at);
    for (const name of ['uIntro', 'uCubeFrom', 'uCubeTo', 'uGround', 'uBack', 'uQuiet']) gl.uniform1f(u[name], 0);
    gl.uniform1f(u.uT, 1);
    gl.uniform1f(u.uExtra, scene ? 2 : index === WORLD ? 3 : 1);
    const s = share * share * (3 - 2 * share);
    gl.uniform2f(u.uApart, 0, 0);
    gl.uniform1f(u.uShare, s);
    gl.uniform1f(u.uLeave, index === current && stage === COVER ? 0 : 1);
    gl.uniform1f(u.uMore, index === SCENE && index !== current ? Math.max(0, share * 1.6 - 0.6) : clamp01(share * 1.8));
  }

  function drawForm(shiftX, shiftY) {
    palm = handPose();
    const a = fromPose === null ? { turn: IDENTITY, at: ORIGIN } : poseOf(fromPose), b = poseOf(current);
    const passes = [];

    if (!atEnd && gone < 1) {
      bend();
      const u = common(arm, shiftX, shiftY);
      gl.uniform4fv(u.uPart, parts);
      const has = stage === SKY ? poseOf(kept) : b, before = HELD[fromPose === null ? holds() : fromPose], after = HELD[holds()];
      gl.uniform4f(u.uHeld, has.at[0], has.at[1], has.at[2], before.radius + (after.radius - before.radius) * t);
      gl.uniform1f(u.uAway, away);
      gl.uniform1f(u.uRings, rings);
      gl.uniform2f(u.uSide, upright ? 0 : -1, upright ? 1 : 0);
      gl.uniform1f(u.uGlow, (1 - away) * (intro ? t * t : 1) * (stage === SKY ? 1 - t : 1) * 0.55);
      gl.uniform1f(u.uCome, come);
      passes.push([arm, hand.count, [['aAt', 'handAt', 3], ['aNormal', 'handNormal', 3], ['aMade', 'handMade', 3], ['aRand', 'handRand', 4]]]);
    }

    // The ground borrows this program in between, so it is told again what it draws.
    const setHeld = () => {
      const u = common(holding, shiftX, shiftY);
      if (stage === SKY) gl.uniform1f(u.uGone, 0);
      gl.uniformMatrix3fv(u.uFromR, false, a.turn);
      gl.uniformMatrix3fv(u.uToR, false, b.turn);
      gl.uniform3fv(u.uFromAt, a.at);
      gl.uniform3fv(u.uToAt, b.at);
      gl.uniform1f(u.uT, t);
      gl.uniform1f(u.uIntro, intro ? 1 : 0);
      gl.uniform1f(u.uCubeFrom, fromPose === CUBE ? 1 : 0);
      gl.uniform1f(u.uCubeTo, current === CUBE ? 1 : 0);
      tell(u, fromPose, current);
      gl.uniform1f(u.uExtra, 0);
      gl.uniform1f(u.uMore, 1);
      gl.uniform1f(u.uGround, current === HORIZON ? 1 : 0);
      gl.uniform1f(u.uBack, 0);
      gl.uniform1f(u.uQuiet, upright ? 0.55 : 0.94);
    };
    setHeld();
    passes.push([holding, count, [['aFrom', 'aFrom', 3], ['aTo', 'aTo', 3], ['aFromN', 'aFromN', 3], ['aToN', 'aToN', 3], ['aMade', 'aMade', 4], ['aRand', 'aRand', 4], ['aCube', 'aCube', 3]]]);

    const extra = still && stage === COVER && !atEnd ? [[current, 1]] : Object.keys(more).map((index) => [+index, thick[index]]);
    // First everything's near side, then the points that show.
    const spread = ([name, source, size], prog) => attribute(prog, name, buf[source], size);
    const run = (depth) => {
      for (const [prog, n, list] of passes) {
        if (prog === holding) setHeld(); else gl.useProgram(prog.p);
        gl.uniform1f(prog.u.uDepthPass, depth);
        for (const item of list) spread(item, prog);
        gl.drawArrays(gl.POINTS, 0, n);
        clearAttributes(prog);
      }
      for (const [index, share] of extra) {
        if (!more[index] || share < 0.01) continue;
        thicken(index, share, shiftX, shiftY);
        gl.uniform1f(holding.u.uDepthPass, depth);
        for (const item of [['aFrom', 'moreFirst' + index, 3], ['aTo', 'more' + index, 3], ['aFromN', 'moreN' + index, 3], ['aToN', 'moreN' + index, 3], ['aMade', 'moreMade' + index, 4], ['aRand', 'handRand', 4]]) spread(item, holding);
        if (more[index].part) spread(['aCube', 'morePart' + index, 3], holding);
        gl.drawArrays(gl.POINTS, 0, MORE);
        clearAttributes(holding);
      }
    };
    gl.enable(gl.DEPTH_TEST);
    gl.colorMask(false, false, false, false);
    run(1);
    gl.colorMask(true, true, true, true);
    gl.depthMask(false);
    if (atEnd) spreadLight();
    else { drawAir(shiftX, shiftY); drawGround(shiftX, shiftY); }
    run(-1);
    run(0);
  }

  // Where the points of a form are at this moment of its own motion. Mirrors live() and photo() in the vertex shader.
  function stand(index, source) {
    if (index !== 0 && index !== WORLD && index !== SCENE) return source;
    const out = { pos: source.pos.slice(), nor: source.nor.slice(), own: new Float32Array(count).fill(1) }, age = ageOf(index), fract = (x) => x - Math.floor(x);
    const mix = (a, b, x) => a + (b - a) * x, step3 = (a, b, x) => { x = clamp01((x - a) / (b - a)); return x * x * (3 - 2 * x); };
    const work = workAt(age), L = CELL * DEEP, flow = age * FLOW;
    const pose = poseOf(index), size = snug(SCENE), photos = hung();
    for (let i = 0; i < count; i++) {
      const j = i * 3, r = i * 4, [r0, r1, r2, r3] = [rnd[r], rnd[r + 1], rnd[r + 2], rnd[r + 3]];
      let [x, y, z] = [out.pos[j], out.pos[j + 1], out.pos[j + 2]];
      if (index === 0) {
        const lie = step3(0, 1.2, work - MAKE.lie), a = 1.45 * lie, k = mix(0.64, 0.80, lie), h = (y - 0.10) * k;
        const out3 = (g) => [0, 1, 2].map((c) => AXES[0][c] * g[0] + AXES[1][c] * g[1] + AXES[2][c] * g[2]);
        const cell = AXES.map((w) => Math.floor((w[0] * x + w[1] * y + w[2] * z) / VOXEL)), mid = out3(cell.map((c) => (c + 0.5) * VOXEL)), up = (mid[1] + 0.68) / 1.56;
        const lift = step3(0, 0.85, work - MAKE.lift - 0.80 * up - 0.25 * fract(cell[0] * 0.379 + cell[1] * 0.618 + cell[2] * 0.247));
        const drawn = step3(0, 0.35, work - MAKE.mesh - 1.05 * up - 0.05 * r0);
        const f = fract(r0 * 5.13 + r1 * 2.71), edge = 6 * fract(r2 * 7.7 + r3 * 2.3);
        let u = fract(r0 * 17.3 + r2 * 3.1) - 0.5, v = fract(r1 * 13.7 + r3 * 5.3) - 0.5;
        if (edge < 0.25) u = u < 0 ? -0.5 : 0.5; else if (edge < 0.5) v = v < 0 ? -0.5 : 0.5;
        const off = out3(f < 0.38 ? [u, v, 0.5] : f < 0.66 ? [u, 0.5, v] : [-0.5, u, v]), n = out3(f < 0.38 ? [0, 0, 1] : f < 0.66 ? [0, 1, 0] : [-1, 0, 0]);
        const flatly = [x * k, h * Math.cos(a) + mix(0.12, FOOT, lie) + 0.05 * z * Math.sin(a), -h * Math.sin(a) + 0.05 * z * Math.cos(a)];
        [x, y, z] = [x, y, z].map((q, c) => mix(mix(flatly[c], mid[c] + off[c] * VOXEL * 0.90, lift), q, drawn));
        for (let c = 0; c < 3; c++) out.nor[j + c] = mix(mix(out.nor[j + c], n[c], lift), out.nor[j + c], drawn);
      } else if (index === WORLD) {
        const col = Math.floor(x / CELL + 1.5), row = Math.floor(z / CELL), dz = z - (row + 0.5) * CELL;
        const at = ((row + 0.5) * CELL + flow) % L, q = fract(col * 0.379 + row * 0.6180 + 0.17);
        let grow = step3(0, 1, (at - 0.30 * q) / 0.50) * (1 - step3(L - 0.62 + 0.24 * q, L - 0.16 + 0.10 * q, at));
        grow *= step3(0, 0.7, (age - 0.2) * 1.05 - Math.hypot((col - 1) * CELL, at - 0.5 * L));
        const mine = clamp01((grow - 0.45 * r0) / 0.55);
        out.own[i] = mine;
        z = at + dz - 0.5 * L + (r3 - 0.5) * 0.24 * (1 - mine);
        x += (r2 - 0.5) * 0.24 * (1 - mine);
        y = y * mine + (1 - mine) * (0.05 + 0.42 * r1 * r1) - 0.10 * (x * x + z * z);
      } else {
        let best = -9, k = 0;
        for (let c = 0; c < 4; c++) { const a = SEEN + 1.5708 * c, d = out.nor[j] * Math.sin(a) + out.nor[j + 2] * Math.cos(a) + 0.5 * fract(r0 * 7 * (c + 1.3)); if (d > best) { best = d; k = c; } }
        const a = SEEN + 1.5708 * k, [cx, cy, cz, yaw] = photos[k], u = (x * Math.cos(a) - z * Math.sin(a)) * PRINT;
        const hollow = Math.sin(x * 9 + 1.1) * Math.sin(y * 8 + 0.4) + 0.5 * Math.sin(z * 11) >= 0.30 && r2 >= 0.15;
        if (hollow) out.own[i] = step3(0, 1, (age - GATHER - 2.6 - 0.7 * y - 0.4 * r1) / 0.5);
        const go = hollow ? 1 : step3(0, 1, (age - GATHER - 0.42 * k - 0.9 * r1) / 1.25);
        // From the page back into the tree's own space, which bake() will leave again.
        const on = back(pose.turn, [(cx + u * Math.cos(yaw)) * size, (cy + (y - 0.30) * PRINT) * size, (cz - u * Math.sin(yaw)) * size]).map((c) => c / (HELD[SCENE].scale * size) ** 2);
        [x, y, z] = [mix(on[0], x, go), mix(on[1], y, go), mix(on[2], z, go)];
      }
      out.pos.set([x, y, z], j);
    }
    return out;
  }

  // Freeze a morph in flight as the new starting cloud. Mirrors the vertex shader.
  function bake() {
    const A = fromPose === null ? { turn: IDENTITY, at: ORIGIN } : poseOf(fromPose), B = poseOf(current);
    const to = shapes[current];
    const out = { pos: new Float32Array(count * 3), nor: new Float32Array(count * 3), made: new Float32Array(count * 2) };
    const mul = (m, v, i, o) => {
      const x = v[i], y = v[i + 1], z = v[i + 2];
      o[0] = m[0] * x + m[3] * y + m[6] * z;
      o[1] = m[1] * x + m[4] * y + m[7] * z;
      o[2] = m[2] * x + m[5] * y + m[8] * z;
    };
    const a = [0, 0, 0], b = [0, 0, 0], na = [0, 0, 0], nb = [0, 0, 0];
    const T = clock * 1.6;
    // The cube is frozen with its layers as they stand.
    const [parted, parting] = apart();
    const settle = (source, spread) => {
      const still = { pos: source.pos.slice(), nor: source.nor.slice() };
      for (let i = 0; i < count; i++) {
        const q = game.now.subarray(cube[i * 3] * 4, cube[i * 3] * 4 + 4);
        const home = spun(q, HOMES[cube[i * 3]]);
        for (const list of [still.pos, still.nor]) list.set(spun(q, [list[i * 3], list[i * 3 + 1], list[i * 3 + 2]]).map((x, c) => (list === still.pos ? x + home[c] * spread : x)), i * 3);
      }
      return still;
    };
    const first = fromPose === CUBE ? settle(from, parted) : stand(fromPose, from), last = current === CUBE ? settle(to, parting) : stand(current, to);
    for (let i = 0; i < count; i++) {
      const j = i * 3, r = i * 4;
      mul(A.turn, first.pos, j, a); mul(B.turn, last.pos, j, b);
      const sweep = clamp01(0.5 - 0.55 * (a[0] + a[1]));
      for (let c = 0; c < 3; c++) { a[c] += A.at[c]; b[c] += B.at[c]; }
      mul(A.turn, first.nor, j, na); mul(B.turn, last.nor, j, nb);
      const la = Math.hypot(...na) || 1, lb = Math.hypot(...nb) || 1;
      let e = clamp01((t - 0.36 * (0.86 * sweep + 0.14 * rnd[r])) / 0.64);
      e = e * e * e * (e * (e * 6 - 15) + 10);
      const y = rnd[r + 1];
      const air = Math.sin(Math.PI * e), amp = (0.012 + 0.20 * y ** 7) * air, bow = current === HORIZON ? 0 : air;
      const qx = (a[0] + b[0]) * 0.85 + rnd[r] * 0.9;
      const qy = (a[1] + b[1]) * 0.85 + rnd[r + 1] * 0.9;
      const qz = (a[2] + b[2]) * 0.85 + rnd[r + 2] * 0.9;
      const d0 = Math.sin(qy * 1.9 + T * 0.31) + 0.5 * Math.sin(qz * 3.1 - T * 0.23);
      const d1 = Math.sin(qz * 1.7 + T * 0.27) + 0.5 * Math.sin(qx * 2.9 + T * 0.19);
      const d2 = Math.sin(qx * 2.1 - T * 0.29) + 0.5 * Math.sin(qy * 3.3 + T * 0.21);
      out.pos[j] = a[0] + (b[0] - a[0]) * e + d0 * amp + (b[2] - a[2]) * 0.30 * bow;
      out.pos[j + 1] = a[1] + (b[1] - a[1]) * e + d1 * amp + 0.07 * bow;
      out.pos[j + 2] = a[2] + (b[2] - a[2]) * e + d2 * amp - (b[0] - a[0]) * 0.30 * bow;
      for (let c = 0; c < 3; c++) out.nor[j + c] = na[c] / la * (1 - e) + nb[c] / lb * e;
      const full = Math.hypot(out.nor[j], out.nor[j + 1], out.nor[j + 2]);
      if (full > 0.001) {
        const before = fromPose === null ? Math.hypot(first.nor[j], first.nor[j + 1], first.nor[j + 2]) : 1;
        const x = clamp01((Math.sin(Math.PI * e) - 0.10) / 0.85), was = clamp01((before - 1.05) / 0.95), dim = clamp01((before - 2.05) / 0.95);
        const settled = (1 - 0.72 * x * x * (3 - 2 * x)) * (intro ? e : 1) * (1 - was * (1 - e)), there = (first.own ? first.own[i] : 1) * (1 - e) + (last.own ? last.own[i] : 1) * e;
        const faint = Math.max(settled * (1 - there), dim * (1 - e)), long = faint > 0.02 ? 2.05 + 0.95 * faint : settled > 0.999 ? 1 : 2 - 0.95 * settled;
        for (let c = 0; c < 3; c++) out.nor[j + c] *= long / full;
      }
      for (let c = 0; c < 2; c++) out.made[i * 2 + c] = from.made[i * 2 + c] * (1 - e) + to.made[i * 2 + c] * e;
    }
    return out;
  }

  function announce() {
    document.dispatchEvent(new CustomEvent('hero:shape', { detail: { index: holds(), key: KEYS[holds()] } }));
  }

  function morphTo(index, now) {
    if (stage === SKY) {
      // Chosen while the points are already on their way down.
      kept = fromPose = index;
      from = shapes[index];
      ages[index] = 0;
      if (index === CUBE) game.ready(still);
      if (index === SCENE) eye.ready(still);
      uploadMorph();
      announce();
      return;
    }
    const fresh = index === CUBE && fromPose !== CUBE && current !== CUBE;
    if (still || now) {
      current = index;
      from = shapes[index];
      fromPose = index;
      t = 1;
      intro = false;
      come = 1;
      ages[index] = 0;
      reach(1);
    } else {
      if (t < 1) { from = bake(); fromPose = null; }
      else { from = shapes[current]; fromPose = current; }
      current = index;
      ages[index] = 0;
      t = 0;
      length = index < KEYS.length ? MORPH : SETTLE;
      intro = false;
    }
    if (fresh) game.ready(still);
    if (index === SCENE) eye.ready(still);
    uploadMorph();
    announce();
  }

  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    clock += dt;
    const ease = 1 - Math.exp(-dt * 2.6);
    px += (tx - px) * ease;
    py += (ty - py) * ease;
    stir += ((hovering ? 1 : 0) - stir) * ease;
    if (drift !== null) drift += (window.scrollY / (canvas.clientHeight || 1) - drift) * (1 - Math.exp(-dt * 3.4));
    if (come < 1) come = Math.min(1, come + dt / INTRO);
    reach(1 - Math.exp(-dt * 3.2), dt);
    wave += dt;
    if (current === CUBE && t > 0.80 && gone < 1 && stage === COVER) game.run(dt * TEMPO[CUBE]);
    else if (fromPose === CUBE && t < 1 && stage === COVER) game.hang(dt);
    if (current < KEYS.length && gone < 1 && stage === COVER) ages[current] += dt * TEMPO[current];
    // What leaves goes on moving as it goes.
    if (fromPose !== null && fromPose < KEYS.length && fromPose !== current && t < 1 && stage === COVER) ages[fromPose] += dt * TEMPO[fromPose];
    // The further points come when their form nearly stands, and leave at an even pace whatever interrupts them.
    for (const index of Object.keys(more)) {
      const here = stage === COVER && current === +index && gone < 1, want = here && t > (+index === FIRST ? 0.42 : 0.62) ? 1 : 0;
      thick[index] += Math.max(-dt / (+index === SCENE ? 1.0 : 0.7), Math.min(dt / 0.8, want - thick[index]));
    }
    if (current === SCENE && t === 1 && gone < 1 && ages[SCENE] > GATHER + 3.4) eye.run(dt * TEMPO[SCENE]);
    if (stage === SKY) {
      wave = 0;
    } else if (t < 1) {
      t = Math.min(1, t + dt / length);
      if (t === 1) { intro = false; wave = 0; }
    } else if (wave > 9) {
      wave = 0;
    }
    if (t === 1 && gone < 0.5 && stage === COVER && tour.length) {
      const { age, toss, form } = tour[0];
      if (age ? ages[current] >= age : game.toss >= toss) { tour.shift(); morphTo(form); }
    }
    place();
    const behind = drift !== null && Math.abs(scroll - drift) > 0.002;
    const rest = !shown && company < 0.01 && !behind && Math.abs(scroll - drawnAt) < 0.0005;
    // While nobody scrolls or points, the ring only drifts, and every other frame will do.
    if (behind || Math.abs(scroll - drawnAt) > 0.0005) stirred = now;
    skip = !shown && now - stirred > 1600 && !skip;
    if (!rest) {
      if (!skip) { draw(); drawnAt = scroll; }
      pace(dt);
      schedule();
    }
  }

  // A machine that cannot keep up gets a coarser canvas instead of a stutter.
  function pace(dt) {
    const held30 = dt > 0.031 && dt < 0.036;
    slow = dt > 0.024 && !held30 ? slow + 1 : Math.max(0, slow - 2);
    if (slow < 45 || quality < 0.6) return;
    slow = 0;
    quality *= 0.75;
    layout();
    draw(); // resizing empties the canvas, and an empty frame is a flash
  }

  function schedule() {
    if (raf || still || lost || !visible || document.hidden) return;
    raf = requestAnimationFrame(frame);
  }

  function wake() {
    if (still) { draw(); return; }
    if (raf) return;
    last = performance.now();
    schedule();
  }

  function sleep() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  if (!setup()) { fallback(); return; }
  survey();
  layout();

  document.addEventListener('hero:goto', (ev) => {
    const index = ev.detail && Number(ev.detail.index);
    if (!Number.isInteger(index) || index < 0 || index >= KEYS.length) return;
    tour = [];
    if (index === holds()) return;
    morphTo(index);
    if (still) draw();
  });

  window.addEventListener('pointermove', (ev) => {
    if (still || ev.pointerType === 'touch') return;
    tx = (ev.clientX / window.innerWidth) * 2 - 1;
    ty = (ev.clientY / window.innerHeight) * 2 - 1;
    stirred = performance.now();
    if (!hovering) { hovering = true; px = tx; py = ty; }
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { tx = 0; ty = 0; hovering = false; });

  const relayout = () => { survey(); if (layout()) draw(); };
  if ('ResizeObserver' in window) {
    new ResizeObserver(relayout).observe(canvas);
    // Opening a folded list moves everything below it.
    new ResizeObserver(() => { survey(); if (still) { place(); draw(); } }).observe(document.body);
  }
  window.addEventListener('resize', relayout, { passive: true });
  window.addEventListener('scroll', () => { if (still) { place(); draw(); } else wake(); }, { passive: true });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].isIntersecting;
      if (visible) wake(); else sleep();
    }).observe(canvas);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) sleep(); else wake(); });

  const onMotion = () => {
    still = media.matches || paused();
    if (still) { sleep(); px = py = tx = ty = 0; t = 1; come = 1; intro = false; reach(1); place(); draw(); } else wake();
  };
  if (media.addEventListener) media.addEventListener('change', onMotion);
  document.addEventListener('motion:change', onMotion);
  document.addEventListener('theme:change', draw);

  canvas.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); lost = true; sleep(); canvas.style.visibility = 'hidden'; });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    canvas.style.visibility = '';
    try { setup(); layout(); wake(); } catch (err) { lost = true; fallback(); }
  });

  if (still) { morphTo(FIRST); place(); draw(); } else { announce(); wake(); }
}

async function init() {
  const canvas = document.querySelector('canvas[data-hero]');
  if (!canvas) return;
  try {
    if (!window.WebGLRenderingContext) throw new Error('hero: no WebGL');
    const url = new URL(canvas.dataset.points || 'assets/hero-points.bin', document.baseURI);
    const res = await fetch(url);
    if (!res.ok) throw new Error('hero: ' + res.status);
    start(canvas, parsePoints(await res.arrayBuffer()));
  } catch (err) {
    fallback();
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
else init();

// The news trace: when the light on the line comes to an item, its dot opens into a small drawing that acts the
// item out once. A mouse over the item plays it again. Which drawing: data-act on the item. The three newest have
// larger ones, twice the scale.
const still = window.matchMedia('(prefers-reduced-motion: reduce)');
const quiet = () => still.matches || document.documentElement.classList.contains('motion-paused');
const SIZE = 42, LARGE = 96, TAU = Math.PI * 2;
const clamp = (x) => Math.max(0, Math.min(1, x));
const part = (t, a, b) => { const x = clamp((t - a) / (b - a)); return 1 - (1 - x) ** 3; };            // arrives softly
const swing = (t, a, b) => { const x = clamp((t - a) / (b - a)); return x * x * (3 - 2 * x); };
const mix = (a, b, x) => a + (b - a) * x;

/* ---------- A pen ---------- */

let ink, warm, paper;
const colours = () => {
  const style = getComputedStyle(document.documentElement);
  [ink, warm, paper] = ['--limb', '--sunrise', '--orbit'].map((name) => style.getPropertyValue(name).trim());
};
function pen(g) {
  const path = (points, open) => { g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (!open) g.closePath(); };
  const lay = (shade, colour) => { g.fillStyle = paper; g.fill(); if (shade) { const a = g.globalAlpha; g.globalAlpha = a * shade; g.fillStyle = colour || ink; g.fill(); g.globalAlpha = a; } };
  const line = (colour) => { g.strokeStyle = colour || ink; g.stroke(); };
  const p = {
    g, lay, line,
    face(points, shade, colour) { path(points); lay(shade, colour); line(colour); },
    trail(points, colour) { path(points, true); line(colour); },
    round(x, y, rx, ry, turn, shade, colour, bare) { g.beginPath(); g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), turn || 0, 0, TAU); if (shade !== undefined) lay(shade, colour); if (!bare) line(colour); },
    dot(x, y, r, colour) { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); g.fillStyle = colour || ink; g.fill(); },
    fade(a, draw) { const was = g.globalAlpha; g.globalAlpha = was * clamp(a); if (a > 0.01) draw(); g.globalAlpha = was; },
  };
  // Seen from above a corner, like the blocks in the papers.
  p.iso = (u, ox = 0, oy = 0) => {
    const at = (x, y, z) => [ox + (x - y) * 0.866 * u, oy + (x + y) * 0.5 * u - z * u];
    return {
      at,
      box(x, y, z, w, d, h, colour, tones = [0.10, 0.52, 0.28]) {
        p.face([at(x, y + d, z), at(x + w, y + d, z), at(x + w, y + d, z + h), at(x, y + d, z + h)], tones[1], colour);
        p.face([at(x + w, y, z), at(x + w, y + d, z), at(x + w, y + d, z + h), at(x + w, y, z + h)], tones[2], colour);
        p.face([at(x, y, z + h), at(x + w, y, z + h), at(x + w, y + d, z + h), at(x, y + d, z + h)], tones[0], colour);
      },
    };
  };
  p.star = (x, y, r, turn = 0) => { const s = []; for (let i = 0; i < 10; i++) { const a = turn - Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.44 : r; s.push([x + q * Math.cos(a), y + q * Math.sin(a)]); } return s; };
  return p;
}

/* ---------- The acts: t runs from 0 to 1, and 1 is how it stays ---------- */

const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
const ACTS = {
  // A world grows block by block.
  grow(p, t) {
    const s = p.iso(6.4, 0, 2.5), order = [[1, 1], [1, 2], [2, 1], [2, 2], [0, 1], [1, 0], [0, 2], [2, 0], [0, 0]], tall = [1.2, 0.5, 0.8, 0.35, 1.7, 1.45, 0.9, 1.1, 2.1];
    order.map(([x, y], i) => ({ x, y, i })).sort((a, b) => a.x + a.y - b.x - b.y).forEach(({ x, y, i }) => {
      const k = part(t, i * 0.085, i * 0.085 + 0.32);
      if (k > 0) p.fade(k * 2, () => s.box(x - 1.46, y - 1.46, 0, 0.92, 0.92, tall[i] * k, i === 3 ? warm : ink));
    });
  },
  // A bare form takes its texture.
  texture(p, t) {
    const { g } = p, R = 15, edge = mix(R + 1, -R - 1, swing(t, 0.2, 0.95));
    p.round(0, 0, R, R, 0, 0);
    [-0.62, -0.2, 0.26, 0.7].forEach((h) => { const w = R * Math.sqrt(1 - h * h); g.beginPath(); g.ellipse(0, h * R, w, w * 0.26, 0, 0, Math.PI); p.line(); });
    [0.34, 0.8].forEach((k) => p.round(0, 0, R * k, R, 0));
    g.save();
    g.beginPath(); g.rect(-R - 2, edge, 2 * R + 4, 2 * R + 4); g.clip();
    p.round(0, 0, R, R, 0, 0.16);
    g.beginPath(); g.arc(0, 0, R, 0, TAU); g.clip();
    [[-0.62, -0.2, ink, 0.75], [0.26, 0.7, warm, 0.9]].forEach(([a, b, colour, shade]) => {
      const wa = R * Math.sqrt(1 - a * a), wb = R * Math.sqrt(1 - b * b);
      g.beginPath(); g.ellipse(0, a * R, wa, wa * 0.26, 0, Math.PI, 0, true); g.lineTo(wb, b * R); g.ellipse(0, b * R, wb, wb * 0.26, 0, 0, Math.PI); g.closePath();
      p.lay(shade, colour);
    });
    g.restore();
    p.round(0, 0, R, R, 0);
    if (edge > -R && edge < R) { const w = Math.sqrt(R * R - edge * edge); p.trail([[-w, edge], [w, edge]], warm); }
  },
  // One part is taken out of the whole.
  carve(p, t) {
    const s = p.iso(6.6, -2, 4), k = swing(t, 0.2, 0.85);
    for (let z = 0; z < 2; z++) for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) if (!(x === 1 && y === 1 && z === 1)) s.box(x - 1, y - 1, z, 1, 1, 1);
    s.box(0.95 * k, -0.25 * k, 1 + 0.75 * k, 1, 1, 1, k > 0.02 ? warm : ink);
  },
  // Pixels, and people who like them.
  pixels(p, t) {
    let i = 0;
    HEART.forEach((row, y) => [...row].forEach((c, x) => {
      if (c === '.') return;
      const late = (i++ * 7 % 27) / 27 * 0.6, k = part(t, late, late + 0.3), r = 2.0 * k, cx = (x - 3) * 4.9, cy = (y - 2.4) * 4.9 - 7 * (1 - k);
      if (k > 0) p.fade(k * 1.5, () => { p.g.beginPath(); p.g.rect(cx - r, cy - r, 2 * r, 2 * r); p.g.fillStyle = (x * 3 + y * 5) % 7 === 0 ? warm : ink; p.g.fill(); });
    }));
  },
  // A model rises out of the phone.
  phone(p, t) {
    const s = p.iso(6.2, 0, 5.5), k = part(t, 0.25, 0.85), r = 0.72 * k;
    s.box(-1.15, -1.75, 0, 2.3, 3.5, 0.3);
    p.face([s.at(-0.9, -1.45, 0.3), s.at(0.9, -1.45, 0.3), s.at(0.9, 1.45, 0.3), s.at(-0.9, 1.45, 0.3)], 0.3 * k);
    if (k > 0.02) { p.fade(k, () => [[-r, r], [r, r], [r, -r]].forEach(([x, y]) => { p.g.setLineDash([1.2, 1.8]); p.trail([s.at(x, y, 0.3), s.at(x, y, 0.3 + 1.1 * k)]); p.g.setLineDash([]); })); s.box(-r, -r, 0.3 + 1.1 * k, 2 * r, 2 * r, 2 * r, warm); }
  },
  // Two views snap into one body.
  snap(p, t) {
    const s = p.iso(7, 0, 3.5), k = swing(t, 0.15, 0.6) ** 2, gap = 0.95 * (1 - k), hit = swing(t, 0.6, 0.72) * (1 - swing(t, 0.8, 1));
    s.box(-0.8 - gap, -0.95, 0, 0.8, 1.9, 1.9);
    s.box(gap, -0.95, 0, 0.8, 1.9, 1.9, warm);
    p.fade(hit, () => [-2.2, -1.57, -0.94].forEach((a) => { const d = 13 + 3 * hit; p.trail([[Math.cos(a) * d, Math.sin(a) * d], [Math.cos(a) * (d + 3.5), Math.sin(a) * (d + 3.5)]], warm); }));
  },
  // One solid world becomes things that can be picked up.
  loosen(p, t) {
    const s = p.iso(6.2, 0, 3), hop = (a) => 1.25 * Math.sin(Math.PI * clamp((t - a) / 0.34)), on = (a) => t > a + 0.12;
    s.box(-1.6, -1.6, -0.3, 3.2, 3.2, 0.3);
    s.box(-1.2, -1.2, hop(0.1), 1.0, 1.0, 1.7, on(0.1) ? ink : undefined, on(0.1) ? [0.10, 0.52, 0.28] : [0, 0, 0]);
    s.box(0.25, -1.15, hop(0.34), 0.9, 0.9, 0.8, on(0.34) ? warm : undefined, on(0.34) ? [0.10, 0.52, 0.28] : [0, 0, 0]);
    s.box(-1.15, 0.2, hop(0.58), 1.7, 0.85, 0.55, undefined, on(0.58) ? [0.10, 0.52, 0.28] : [0, 0, 0]);
  },
  // Words and a picture land on one object.
  join(p, t) {
    const s = p.iso(8.2, 0, 3.6), k = 1 - swing(t, 0.1, 0.7), far = 0.95 * k;
    s.box(-0.85, -0.85, 0, 1.7, 1.7, 1.7, ink, [0.10, 0, 0]);
    const l = (x, z) => s.at(x, 0.85 + far, z), r = (y, z) => s.at(0.85 + far, y, z);
    p.face([l(-0.85, 0), l(0.85, 0), l(0.85, 1.7), l(-0.85, 1.7)], 0.12);
    [[1.3, 0.55], [0.85, 0.3], [0.4, 0.45]].forEach(([z, e]) => p.trail([l(-0.55, z), l(e, z)]));
    p.face([r(-0.85, 0), r(0.85, 0), r(0.85, 1.7), r(-0.85, 1.7)], 0.12, warm);
    p.face([r(0.85, 0), r(0.35, 0.8), r(0.05, 0.4), r(-0.35, 1.0), r(-0.85, 0)], 0.75, warm);
  },
  // Shape and surface, one and the same.
  unite(p, t) {
    const { g } = p, R = 14, d = 7 * (1 - swing(t, 0.1, 0.75));
    const half = (side, draw) => { g.save(); g.translate(side * d, 0); g.beginPath(); g.rect(side < 0 ? -R - 2 : 0, -R - 2, R + 2, 2 * R + 4); g.clip(); draw(); g.restore(); };
    half(-1, () => { p.round(0, 0, R, R, 0, 0); [0.36, 0.76].forEach((k) => p.round(0, 0, R * k, R)); [-0.5, 0, 0.5].forEach((h) => { const w = R * Math.sqrt(1 - h * h); p.trail([[-w, h * R], [0, h * R]]); }); });
    half(1, () => { p.round(0, 0, R, R, 0, 0.8, warm); p.dot(5.4, -5.6, 2.3, paper); });
    p.fade(d / 7 + 0.35, () => { p.trail([[-d, -R], [-d, R]]); p.trail([[d, -R], [d, R]], warm); });
  },
  // Pictures light up along a wall.
  gallery(p, t) {
    [[-13, 8, 15], [0, 10, 21], [13, 8, 15]].forEach(([x, w, h], i) => {
      const k = swing(t, 0.1 + i * 0.22, 0.45 + i * 0.22), c = i === 1 ? warm : ink;
      p.face([[x - w / 2, -h / 2], [x + w / 2, -h / 2], [x + w / 2, h / 2], [x - w / 2, h / 2]], 0.22 * k, c);
      p.fade(k, () => p.iso(i === 1 ? 3 : 2.3, x, 2).box(-0.75, -0.75, 0, 1.5, 1.5, 1.5 * k, c));
    });
  },
  // Said out loud.
  speak(p, t) {
    const { g } = p;
    g.beginPath(); g.roundRect(-4.2, -14, 8.4, 15, 4.2); p.lay(0.5); p.line();
    p.trail([[-4, -8.5], [4, -8.5]]); p.trail([[-4, -5], [4, -5]]);
    g.beginPath(); g.arc(0, -3.2, 8, 0.15, Math.PI - 0.15); p.line();
    p.trail([[0, 4.8], [0, 13]]); p.trail([[-5, 13], [5, 13]]);
    [12, 16.5].forEach((r, i) => { const k = part(t, 0.15 + i * 0.25, 0.5 + i * 0.25); p.fade(k, () => [0, Math.PI].forEach((a) => { g.beginPath(); g.arc(0, -6, r, a - 0.55 * k, a + 0.55 * k); p.line(warm); })); });
  },
  // Three papers at once.
  papers(p, t) {
    const { g } = p, k = swing(t, 0.1, 0.8);
    [-1, 0, 1].forEach((i) => {
      g.save(); g.translate(0, 15); g.rotate(i * 0.42 * k); g.translate(0, -15);
      p.face([[-7, -13], [7, -13], [7, 9], [-7, 9]], 0.10, i === 1 ? warm : ink);
      [[-8.5, 3.5], [-5, 4.5], [-1.5, 2.5]].forEach(([y, e]) => p.trail([[-4.5, y], [e, y]], i === 1 ? warm : ink));
      g.restore();
    });
  },
  star(p, t, small) {
    const { g } = p, r = small ? 13 : 14.5, k = swing(t, 0.45, 0.85), s = p.star(small ? 0 : -2, small ? 1 : 2.5, r, 0.5 * (1 - part(t, 0, 0.8)));
    p.face(s, 0); g.save(); g.beginPath(); g.rect(-20, mix(18, -16, k), 40, 40); g.clip(); p.face(s, 0.8, warm); g.restore();
    if (!small) p.fade(part(t, 0.65, 1), () => p.face(p.star(13, -11.5, 5.5 * part(t, 0.65, 1)), 0.6));
  },
  // A page turns.
  book(p, t) {
    const page = (a, shade, colour) => { const x = 15 * Math.cos(a), l = 5 * Math.sin(a); p.face([[0, -8], [x, -11 - l], [x, 8 - l], [0, 11]], shade, colour); if (Math.abs(x) > 6) [0, 4, 8].forEach((y) => p.trail([[x * 0.25, -4.6 + y - l * 0.25], [x * 0.78, -6.4 + y - l * 0.78]], colour)); };
    page(0, 0.12); page(Math.PI, 0.3);
    page(Math.PI * swing(t, 0.15, 0.85), 0.16, warm);
  },
  // Loose splats settle into an object.
  splat(p, t) {
    [[0, 13, 5.5, 1.8, 0], [-3.6, 8.5, 3.6, 4.6, -0.5], [3.6, 8.5, 3.6, 4.6, 0.5], [0, -8.5, 2.8, 4.6, 0], [-4.6, -2.6, 3.4, 4.4, 0.75], [0, 2.6, 8.6, 6.2, 0], [4.6, -2.6, 3.4, 4.4, -0.75], [0, -13, 4.8, 1.7, 0]].forEach(([x, y, a, b, turn], i) => {
      const k = swing(t, i * 0.04, 0.55 + i * 0.05), w = i * 2.4;
      p.fade(0.35 + 0.65 * k, () => p.round(mix(16 * Math.cos(w), x, k), mix(15 * Math.sin(w), y, k), mix(2.2, a, k), mix(2.2, b, k), mix(w, turn, k), i === 5 ? 0.75 : 0.22, i === 5 ? warm : ink));
    });
  },
  // A small camera goes down the vessel.
  tunnel(p, t) {
    const at = (k) => [mix(-3, 6, k ** 0.8), mix(3, -5, k ** 0.8), mix(16, 2.6, k ** 0.75)], k = swing(t, 0.05, 0.95);
    for (let i = 0; i < 6; i++) { const [x, y, r] = at(i / 5); p.round(x, y, r, r * 0.94, 0, 0.05 + 0.11 * i); }
    const trail = []; for (let i = 0; i <= 14; i++) { const [x, y, r] = at(k * i / 14); trail.push([x - r * 0.5 * Math.cos(i / 5), y + r * 0.5 * Math.sin(1.4 - i / 7)]); }
    p.trail(trail, warm); p.dot(...trail[14], mix(2.6, 1.5, k), warm);
  },
  // Three planes close into one corner, and a point is read off all of them.
  planes(p, t) {
    const s = p.iso(8.4, 0, 1.5), d = 0.16 + 0.9 * (1 - swing(t, 0.1, 0.6)), q = 0.95, k = part(t, 0.6, 1), [x, y, z] = [0.15, 0.3, 0.35];
    const sheet = (f, shade, colour) => { p.face([f(-q, -q), f(q, -q), f(q, q), f(-q, q)], shade, colour); p.trail([f(0, -q), f(0, q)], colour); p.trail([f(-q, 0), f(q, 0)], colour); };
    sheet((a, b) => s.at(a, -q - d, b), 0.34);
    sheet((a, b) => s.at(-q - d, a, b), 0.14);
    sheet((a, b) => s.at(a, b, -q - d), 0.08);
    p.fade(k, () => { [[x, -q - d, z], [-q - d, y, z], [x, y, -q - d]].forEach((e) => { p.trail([s.at(x, y, z), s.at(...e)], warm); p.dot(...s.at(...e), 1.2, warm); }); });
    p.dot(...s.at(x, y, z), 2.4 * k, warm);
  },
  // Hung round a neck.
  medal(p, t) {
    const { g } = p, a = 0.55 * Math.cos(t * 11) * (1 - t) ** 1.6;
    g.save(); g.translate(0, -17); g.rotate(a); g.translate(0, 17);
    p.face([[-9, -17], [-3.5, -17], [2.5, -2], [-3, -2]], 0.2); p.face([[9, -17], [3.5, -17], [-2.5, -2], [3, -2]], 0.5);
    p.round(0, 6.5, 10, 10, 0, 0.25, warm); p.round(0, 6.5, 7.4, 7.4, 0, undefined, warm); p.face(p.star(0, 6.8, 5), 0.9, warm);
    g.restore();
  },

  /* The three newest */

  // SUPRA-Tex lays the texture on, SCULPT takes the parts out.
  parts(p, t) {
    const s = p.iso(8.6, 0, 7.5), k = swing(t, 0.06, 0.46), e = swing(t, 0.52, 0.92), a = -1.75, b = 1.75, x = mix(a, b, k), w = 0.78;
    const band = (y0, z0, y1, z1, shade, colour, to = x) => { if (to > a + 0.02) p.face([s.at(a, y0, z0), s.at(to, y0, z0), s.at(to, y1, z1), s.at(a, y1, z1)], shade, colour); };
    const wheel = (cx) => {
      const ring = (r, y) => Array.from({ length: 28 }, (_, i) => s.at(cx + r * Math.cos(i / 28 * TAU), y, 0.36 + r * Math.sin(i / 28 * TAU)));
      const y = w + 0.75 * e, lit = x > cx;
      if (e > 0.02) { p.g.setLineDash([1, 1.6]); p.trail([s.at(cx, w, 0.36), s.at(cx, y, 0.36)]); p.g.setLineDash([]); }
      p.face(ring(0.40, y + 0.02), lit ? 0.62 : 0); p.face(ring(0.17, y + 0.02), lit ? 0.9 : 0, lit ? warm : ink);
    };
    s.box(a, -w, 0.36, b - a, 2 * w, 0.72, ink, [0, 0, 0]);
    band(w, 0.36, w, 1.08, 0.5); band(w, 0.60, w, 0.82, 0.9, warm); band(-w, 1.08, w, 1.08, 0.14); band(-0.24, 1.08, 0.24, 1.08, 0.9, warm);
    if (k === 1) p.face([s.at(b, -w, 0.36), s.at(b, w, 0.36), s.at(b, w, 1.08), s.at(b, -w, 1.08)], 0.3);
    wheel(-1.0); wheel(1.0);
    const z = 1.08 + 0.85 * e, on = x > 0.5;
    if (e > 0.02) { p.g.setLineDash([1, 1.6]); [[-0.95, 0.62], [0.65, 0.62], [0.65, -0.62]].forEach(([u, v]) => p.trail([s.at(u, v, 1.08), s.at(u, v, z)])); p.g.setLineDash([]); }
    s.box(-0.95, -0.62, z, 1.6, 1.24, 0.62, ink, on ? [0.10, 0.42, 0.24] : [0, 0, 0]);
    if (on) { p.face([s.at(-0.95, -0.24, z + 0.62), s.at(0.65, -0.24, z + 0.62), s.at(0.65, 0.24, z + 0.62), s.at(-0.95, 0.24, z + 0.62)], 0.9, warm); p.face([s.at(-0.75, 0.62, z + 0.14), s.at(-0.22, 0.62, z + 0.14), s.at(-0.22, 0.62, z + 0.48), s.at(-0.75, 0.62, z + 0.48)], 0); p.face([s.at(-0.06, 0.62, z + 0.14), s.at(0.47, 0.62, z + 0.14), s.at(0.47, 0.62, z + 0.48), s.at(-0.06, 0.62, z + 0.48)], 0); }
  },
  // Soft tissue gives way under an instrument, and follows it.
  press(p, t) {
    const s = p.iso(12.4, 0, 3), N = 10, deep = 0.78 * swing(t, 0.10, 0.34) + 0.10 * Math.sin(Math.max(0, t - 0.34) * 26) * Math.exp(-Math.max(0, t - 0.34) * 6);
    const go = swing(t, 0.36, 0.86), cx = mix(-0.42, 0.28, go), cy = mix(0.30, -0.05, go) + 0.22 * Math.sin(go * Math.PI);
    const z = (x, y) => { const r = ((x - cx) ** 2 + (y - cy) ** 2) / 0.10; return deep * (-Math.exp(-r) + 0.20 * Math.exp(-((Math.sqrt(r) - 2) ** 2) * 1.4)) + 0.05 * Math.sin(x * 3 + 1) * Math.cos(y * 2.6); };
    const v = (i) => -1 + 2 * i / N;
    for (let d = 0; d <= 2 * N - 2; d++) for (let i = Math.max(0, d - N + 1); i <= Math.min(N - 1, d); i++) {
      const j = d - i, [a, b, c, e] = [v(i), v(j), v(i + 1), v(j + 1)], q = Math.exp(-(((a + c) / 2 - cx) ** 2 + ((b + e) / 2 - cy) ** 2) / 0.12) * Math.min(1, deep * 1.4);
      p.face([s.at(a, b, z(a, b)), s.at(c, b, z(c, b)), s.at(c, e, z(c, e)), s.at(a, e, z(a, e))], q > 0.12 ? 0.15 + 0.75 * q : 0.13, q > 0.12 ? warm : ink);
    }
    const lift = 0.9 * (1 - swing(t, 0, 0.12)), [x, y] = s.at(cx, cy, z(cx, cy) + 0.07 + lift), { g } = p;
    g.save(); g.translate(x, y); g.rotate(0.42);
    p.fade(swing(t, 0, 0.08), () => { g.beginPath(); g.roundRect(-1.1, -30, 2.2, 26.5, 0.8); p.lay(0.35); p.line(); g.beginPath(); g.roundRect(-0.8, -4.2, 1.6, 4.4, 0.8); p.lay(0.95); p.line(); });
    g.restore();
  },
  // A thousand points, no more and no less, make one star.
  thousand(p, t) {
    const { g } = p;
    THOUSAND.forEach(([x, y, x0, y0, late, r, lit]) => {
      const k = swing(t, late * 0.38, 0.55 + late * 0.42), turn = 1.5 * (1 - k), c = Math.cos(turn), n = Math.sin(turn), u = mix(x0, x, k), v = mix(y0, y, k);
      p.fade(clamp(t * 6) * (0.4 + 0.6 * k), () => { g.fillStyle = lit ? warm : ink; g.fillRect(u * c - v * n - r, u * n + v * c - r, 2 * r, 2 * r); });
    });
  },
};
const THOUSAND = (() => {
  let seed = 7;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647, points = [], R = 20;
  const corner = (i) => { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? R * 0.46 : R; return [q * Math.cos(a), q * Math.sin(a) + 1.5]; };
  while (points.length < 1000) {
    const i = Math.floor(rand() * 10), a = corner(i), b = corner(i + 1), rim = points.length < 330, s = rand(), d = rim ? 1 : Math.sqrt(rand());
    if (!rim && rand() > (0.35 + 0.65 * d)) continue;
    const x = mix(a[0], b[0], s) * d, y = (mix(a[1], b[1], s) - 1.5) * d + 1.5, w = rand() * TAU, far = 6 + 18 * Math.sqrt(rand());
    points.push([x, y, far * Math.cos(w), far * Math.sin(w) * 0.9, rand(), rim ? 0.36 : 0.24 + 0.16 * rand(), rand() < 0.42]);
  }
  return points;
})();
const SECONDS = { parts: 2.6, press: 2.8, thousand: 2.2,  grow: 1.8, pixels: 1.6, tunnel: 1.9, medal: 2.0, loosen: 1.7 };

/* ---------- The line ---------- */

document.querySelectorAll('.news-lead, .news-list').forEach((list) => {
  const large = list.classList.contains('news-lead'), size = large ? LARGE : SIZE;
  const items = Array.from(list.querySelectorAll('p[data-act]'), (el) => ({ el, name: el.dataset.act.split(' ')[0], less: / small$/.test(el.dataset.act), t: 0, from: 0, open: false }));
  let raf = 0, queued = false, free = 0;
  const running = new Set();

  function draw(item) {
    const { canvas } = item, scale = Math.min(3, Math.max(2, window.devicePixelRatio || 1)), g = canvas.getContext('2d');
    if (canvas.width !== size * scale) canvas.width = canvas.height = size * scale;
    const zoom = scale * (large ? 2 : 1);
    g.setTransform(zoom, 0, 0, zoom, size * scale / 2, size * scale / 2);
    g.clearRect(-size, -size, 2 * size, 2 * size);
    g.globalAlpha = 1;
    g.lineWidth = large ? 0.55 : 1;
    g.lineJoin = g.lineCap = 'round';
    ACTS[item.name](pen(g), item.t, item.less);
  }
  function tick(now) {
    raf = 0;
    running.forEach((item) => {
      if (now < item.from) return;
      if (!item.open) { item.open = true; item.el.classList.add('acted'); }
      item.t = clamp((now - item.from) / 1000 / (SECONDS[item.name] || 1.4));
      draw(item);
      if (item.t === 1) running.delete(item);
    });
    if (running.size) raf = requestAnimationFrame(tick);
  }
  function play(item, delay = 0) {
    if (!item.canvas) {
      item.canvas = document.createElement('canvas');
      item.canvas.className = 'news-act';
      item.canvas.setAttribute('aria-hidden', 'true');
      item.el.prepend(item.canvas);
    }
    if (quiet()) { item.t = 1; item.open = true; draw(item); item.el.classList.add('acted'); return; }
    item.from = performance.now() + delay;
    running.add(item);
    if (!raf) raf = requestAnimationFrame(tick);
  }
  // On the line, the same height at which assets/scene.js lets it light up. Several at once go one after another.
  function look() {
    queued = false;
    const line = window.innerHeight * (large ? 0.78 : 0.62), now = performance.now();
    items.forEach((item) => {
      if (item.canvas || !item.el.offsetParent || item.el.getBoundingClientRect().top + 14 > line) return;
      free = Math.max(now + 60, free);
      play(item, free - now);
      free += large ? 420 : 170;
    });
  }
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(look); } };
  colours();
  window.addEventListener('scroll', later, { passive: true });
  new ResizeObserver(later).observe(list);
  document.addEventListener('theme:change', () => { colours(); items.forEach((item) => { if (item.canvas && item.open) draw(item); }); });
  items.forEach((item) => item.el.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse' && item.open && !running.has(item) && !quiet()) play(item);
  }));
});

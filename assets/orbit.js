// The publication list drawn as a ring system. Every paper is one line of the ring, every year a
// band of them, from the first year inside to this year outside. Going round, the directions follow
// one another in the order in which the work reached them, so the papers wind outward to today.
// The whole of it turns slowly, stars, directions and years together, the way time goes; going back
// in time turns it back. A star's tail is as long as its way over the last moment.
// Everything is read from the list on the page:
//   <p data-paper="Short name" data-thread="generation" data-also="worlds" data-lead> ... </p>
// so a paper added to the list appears here too. Choosing a direction also narrows the list to it.

const NS = 'http://www.w3.org/2000/svg';
const make = (name, parent, attributes = {}) => {
  const node = document.createElementNS(NS, name);
  for (const key in attributes) node.setAttribute(key, attributes[key]);
  parent.append(node);
  return node;
};
const clamp = (x) => Math.min(1, Math.max(0, x));
const soft = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };

const SEAM = 0.27;            // half the opening on the right, where the years stand
const LINE = 0.014, GAP = 0.082, INNER = 0.24; // between lines, between years, and the first line
const LIGHT = 2.3;            // the page's light falls from the lower left
const LAG = 2.2;              // how many years the drawing of one year takes
const YEAR = 0.13;            // how far a year of time turns the ring, in radians
const DRIFT = Math.PI * 2 / 240; // the turning at rest: once round in four minutes
const FULL = Math.PI * 2, SPAN = FULL - 2 * SEAM, ROUND = FULL / SPAN;
const PARTS = 200;            // pieces of a line, each with its own light
const DISTANCE = 5, ROLL = 0.24;

function orbit(root) {
  const buttons = Array.from(root.querySelectorAll('[data-filter]'));
  const card = root.querySelector('.orbit-card'), title = card.querySelector('a'), about = card.querySelector('p');
  const list = document.querySelector('.pubs');
  const chart = root.querySelector('.orbit-chart');

  const papers = Array.from(list.querySelectorAll('[data-paper]')).map((row) => {
    const link = row.querySelector('a');
    const years = row.textContent.match(/\b20\d\d\b/g);
    const venue = Array.from(row.querySelectorAll('em')).map((em) => em.textContent.trim()).filter((x) => !/^\(/.test(x))[0];
    return {
      row, href: link.href, title: link.textContent.replace(/\.\s*$/, ''), name: row.dataset.paper,
      thread: row.dataset.thread, also: row.dataset.also, lead: 'lead' in row.dataset,
      year: Number(years[years.length - 1]), venue: venue || 'arXiv',
      glow: 0, dim: 0, hold: 0, pace: 0, lean: 0, goal: 0, // chosen direction, any other direction, this very paper
    };
  }).filter((paper) => buttons.some((button) => button.dataset.filter === paper.thread));
  if (!papers.length) { root.hidden = true; return; }
  const within = (paper, name) => paper.thread === name || paper.also === name;
  // What the reader has asked for: a direction, a year, or both.
  const asked = (paper) => (!filter || within(paper, filter)) && (!pointed || paper.year === pointed);
  const first = Math.min(...papers.map((p) => p.year)), last = Math.max(...papers.map((p) => p.year));
  const END = last - first + LAG;

  let turn = 0, spin = 0, speed = 0, pace = 0; // how the ring lies, its own turning, and how fast it goes

  // ---- Where everything lies: `at` runs from 0 to 1 round the ring, from the seam back to it.
  const mean = (all) => all.reduce((sum, p) => sum + p.year, 0) / all.length;
  const sectors = buttons.map((button) => ({ button, name: button.dataset.filter, label: button.textContent, own: papers.filter((p) => p.thread === button.dataset.filter) }))
    .filter((sector) => sector.own.length)
    .sort((a, b) => mean(a.own) - mean(b.own) || Math.min(...a.own.map((p) => p.year)) - Math.min(...b.own.map((p) => p.year)));
  // The more papers, the wider the sector. In it, they stand in the order in which they came.
  const weight = (sector) => 3 + sector.own.length, whole = sectors.reduce((sum, s) => sum + weight(s), 0);
  let start = 0;
  for (const sector of sectors) {
    sector.from = start;
    sector.to = start += weight(sector) / whole;
    sector.own.slice().reverse().sort((a, b) => a.year - b.year).forEach((paper, i, all) => {
      paper.sector = sector;
      paper.at = sector.from + (sector.to - sector.from) * (i + 0.5) / all.length;
    });
  }
  const bands = [];
  let radius = INNER;
  for (let year = first; year <= last; year++) {
    const own = papers.filter((p) => p.year === year).sort((a, b) => a.at - b.at);
    own.forEach((paper, i) => { paper.radius = radius + i * LINE; });
    const wide = Math.max(0, own.length - 1) * LINE;
    bands.push({ year, middle: radius + wide / 2 });
    radius += wide + GAP;
  }
  const RIM = radius - GAP;
  const angle = (at) => turn - SEAM - at * SPAN;

  // ---- The drawing: lines on a canvas, stars and names above it.
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
  chart.append(canvas);
  const svg = make('svg', chart, { 'aria-hidden': 'true' });
  const defs = make('defs', svg);
  for (const [id, colour] of [['glow-warm', 'var(--sunrise)'], ['glow-cool', 'var(--limb)']]) {
    const glow = make('radialGradient', defs, { id });
    make('stop', glow, { offset: 0, style: `stop-color:${colour}`, 'stop-opacity': 0.55 });
    make('stop', glow, { offset: 0.35, style: `stop-color:${colour}`, 'stop-opacity': 0.18 });
    make('stop', glow, { offset: 1, style: `stop-color:${colour}`, 'stop-opacity': 0 });
  }
  bands.forEach((band) => { band.text = make('text', svg, { class: 'year' }); band.text.textContent = band.year; });
  bands.forEach((band) => {
    const ask = (year) => { if (pointed === year || drag.on) return; pointed = year; name(); wake(); };
    band.text.addEventListener('pointerenter', (event) => { if (event.pointerType !== 'touch' && moved(event)) ask(band.year); });
    band.text.addEventListener('pointerleave', () => ask(null));
    band.text.addEventListener('click', () => { if (drag.touch && !drag.moved) ask(pointed === band.year ? null : band.year); });
  });
  sectors.forEach((sector) => {
    sector.text = make('text', svg, { class: 'thread-name' });
    sector.text.textContent = sector.label;
    sector.text.addEventListener('click', () => { if (!drag.moved) sector.button.click(); });
  });
  papers.forEach((paper) => {
    // A real link, so that it opens in a new tab the way any other link does.
    paper.link = make('a', svg, { class: 'star' + (paper.lead ? ' lead' : ''), href: paper.href, tabindex: -1, draggable: 'false' });
    paper.reach = make('circle', paper.link, { class: 'reach', r: 17 });
    paper.halo = make('circle', paper.link, { class: 'halo' });
    paper.dot = make('circle', paper.link, { class: 'dot' });
    paper.text = make('text', paper.link);
    paper.text.textContent = paper.name;
  });

  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  let W = 1, H = 1, scale = 1, cx = 0, cy = 0, small = false, sin = 0, cos = 1, dpr = 1, ink = null;
  let now = 0, told = false, seen = false, telling = null; // the year reached, and the way there
  let filter = null, picked = null, raf = 0, before = 0;
  const hand = { x: 0, y: 0, tx: 0, ty: 0, near: 0, on: false }; // the pointer on the ring, with a little weight
  let pointed = null; // the year pointed at
  const drag = { on: false, id: -1, x: 0, y: 0, moved: false };
  let facing = null;            // on the way to show a chosen direction
  let stay = 0, over = false, coast = false; // still until then; the pointer is on something; let go in motion
  const real = { x: -1, y: -1 }; // where the pointer last was: what turns under a still one does not count
  const moved = (event) => event.clientX !== real.x || event.clientY !== real.y;
  const shades = [], ring = Array.from({ length: PARTS + 1 }, (_, i) => -i * FULL / PARTS);

  const flat = (r, a) => {
    const x = r * Math.cos(a), z = r * Math.sin(a), k = DISTANCE / (DISTANCE - z * cos), y = z * sin;
    return [(x * Math.cos(ROLL) - y * Math.sin(ROLL)) * k, (x * Math.sin(ROLL) + y * Math.cos(ROLL)) * k, k];
  };
  const project = (r, a) => { const p = flat(r, a); return { x: cx + p[0] * scale, y: cy + p[1] * scale, k: p[2] }; };

  function colours() {
    const style = getComputedStyle(root), probe = document.createElement('canvas').getContext('2d');
    const read = (name) => {
      probe.fillStyle = style.getPropertyValue(name).trim();
      const hex = probe.fillStyle;
      return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    };
    const light = document.documentElement.dataset.theme === 'light';
    ink = { limb: read('--limb'), sunrise: read('--sunrise'), pale: read('--moonlight'), more: light ? 1.3 : 1 };
    // The light only makes a line paler. Orange is kept for first-author work.
    for (let i = 0; i < PARTS; i++) {
      const lit = 0.5 + 0.5 * Math.cos(ring[i] - FULL / PARTS / 2 - LIGHT), hot = 0.55 * Math.pow(lit, 4);
      shades[i] = { alpha: (0.15 + 0.34 * lit * lit) * ink.more, colour: `rgb(${ink.limb.map((c, j) => Math.round(c + (ink.pale[j] - c) * hot)).join(' ')})` };
    }
  }

  function layout() {
    W = chart.clientWidth || 1;
    H = chart.clientHeight || 1;
    small = W < 640;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    // A narrow screen looks down more steeply, so the rings stay open.
    const pitch = small ? 0.96 : 0.56;
    sin = Math.sin(pitch);
    cos = Math.cos(pitch);
    const edge = Array.from({ length: 72 }, (_, i) => flat(RIM, i / 72 * Math.PI * 2));
    const x0 = Math.min(...edge.map((p) => p[0])), x1 = Math.max(...edge.map((p) => p[0]));
    const y0 = Math.min(...edge.map((p) => p[1])), y1 = Math.max(...edge.map((p) => p[1]));
    scale = Math.min((W - (small ? 62 : Math.min(236, W * 0.2))) / (x1 - x0), (H - (small ? 60 : 72)) / (y1 - y0));
    cx = W / 2 - (x0 + x1) / 2 * scale;
    cy = H / 2 - (y0 + y1) / 2 * scale;

    for (const paper of papers) {
      // The line itself lies still; what turns are the gaps in it, its star and its tail.
      const gap = (small ? 2 : 3.5) / (paper.radius * scale) / SPAN;
      paper.ring = ring.map((a) => project(paper.radius, a));
      paper.pieces = sectors.map((sector) => ({ own: sector === paper.sector, from: sector.from + (sector.from > 0 ? gap : 0), to: sector.to - (sector.to < 0.999 ? gap : 0) }));
      Object.assign(paper, { from: paper.pieces.find((p) => p.own).from, to: paper.pieces.find((p) => p.own).to });
      paper.tail = (paper.lead ? 176 : 84) * (small ? 0.42 : 1) / (paper.radius * scale);
      paper.wide = paper.text.getComputedTextLength() / 2;
    }
    sectors.forEach((sector) => { sector.half = sector.text.getComputedTextLength() / 2; });
    colours();
    place(0);
    name(true);
    draw();
  }

  // ---- Where things are at this moment.
  const set = (node, key, value) => { const id = `now-${key}`; if (node[id] !== value) { node[id] = value; node.setAttribute(key, value); } };
  function place(dt) {
    const past = turn;
    turn = spin + (END - now) * YEAR;
    if (dt) pace += ((past - turn) / dt - pace) * (1 - Math.exp(-dt * 9));
    for (const paper of papers) {
      // Every star flies in along its own line, from the opening to its place.
      const u = reached(paper.year), t = clamp(u / (0.45 + 0.55 * paper.at)), at = paper.at * (1 - Math.pow(1 - t, 2.6));
      if (dt) paper.pace += (pace + (at - (paper.now || 0)) * SPAN / dt - paper.pace) * (1 - Math.exp(-dt * 12));
      paper.now = at;
      paper.home = t > 0.8;
      paper.here = soft(u / 0.1);
      const p = paper.spot = project(paper.radius, angle(at));
      paper.size = (paper.lead ? 4.6 : 2.7) * p.k * (small ? 0.78 : 1);
    }
    for (const band of bands) band.spot = project(band.middle, turn);
    for (const sector of sectors) {
      // Outside the rim, at the middle of its direction, and as far out as its own length asks.
      const a = angle((sector.from + sector.to) / 2), p = project(RIM, a), q = project(RIM * 1.02, a), b = project(RIM, a + 0.01);
      let nx = b.y - p.y, ny = p.x - b.x;
      const l = Math.hypot(nx, ny) * Math.sign(nx * (q.x - p.x) + ny * (q.y - p.y)) || 1;
      nx /= l; ny /= l;
      const out = sector.half * Math.abs(nx) + 9 * Math.abs(ny) + 13, x = p.x + nx * out;
      sector.x = Math.min(W - sector.half - 4, Math.max(sector.half + 4, x));
      sector.y = Math.min(H - 10, Math.max(10, p.y + ny * out));
      sector.squeezed = Math.abs(sector.x - x);
    }
  }

  // ---- Names. A name keeps its side of the star as long as it can, and then goes round to a free
  // one. What finds no room is not shown; when it comes back it needs a little more.
  const SIDES = [[1, 0], [-1, 0], [0, -1], [0, 1], [0.8, -1], [0.8, 1], [-0.8, -1], [-0.8, 1]];
  const beside = (paper, a) => {
    const w = paper.wide + paper.size + 7, h = paper.size + 13, c = Math.cos(a), s = Math.sin(a);
    const far = Math.min(w / Math.max(1e-4, Math.abs(c)), h / Math.max(1e-4, Math.abs(s)));
    return [c * far, s * far];
  };
  let checked = 0;
  function name(fresh) {
    checked = performance.now();
    const swift = Math.abs(pace) > 0.2 || Boolean(facing), taken = [];
    const cross = (a, b, room) => a[0] < b[2] + room && a[2] + room > b[0] && a[1] < b[3] + room && a[3] + room > b[1];
    const free = (box, room) => !taken.some((other) => cross(box, other, room));
    for (const band of bands.slice().reverse()) {
      const box = [band.spot.x - 16, band.spot.y - 8, band.spot.x + 16, band.spot.y + 8];
      band.shown = band.year === pointed || free(box, band.shown ? 0 : 5);
      if (band.shown) taken.push(box);
    }
    for (const sector of sectors) {
      const box = [sector.x - sector.half - 4, sector.y - 10, sector.x + sector.half + 4, sector.y + 10];
      sector.shown = sector.squeezed < (sector.shown ? 18 : 12) && free(box, sector.shown ? 0 : 8);
      if (sector.shown) taken.push(box);
    }
    const wanted = (paper) => paper.home && !swift && (filter || pointed ? asked(paper) : paper.lead && !small);
    const order = papers.slice().sort((a, b) => wanted(b) - wanted(a) || b.lead - a.lead || b.year - a.year);
    for (const paper of order) {
      const { x, y } = paper.spot, was = paper.named && !fresh;
      const cost = (a) => {
        const [dx, dy] = beside(paper, a), box = [x + dx - paper.wide - 3, y + dy - 9, x + dx + paper.wide + 3, y + dy + 9], room = was ? 0 : 5;
        let sum = box[0] < 0 || box[2] > W || box[1] < 0 || box[3] > H ? 9 : 0;
        for (const other of taken) if (cross(box, other, room)) sum += 3;
        for (const other of papers) if (other !== paper) {
          const o = other.spot;
          if (o.x > box[0] - 5 && o.x < box[2] + 5 && o.y > box[1] - 1 && o.y < box[3] + 1) sum += 1;
          // A name close above or below another star would seem to be that star's.
          else if (o.x > box[0] && o.x < box[2] && o.y > box[1] - 12 && o.y < box[3] + 12) sum += 0.4;
        }
        return { sum, box };
      };
      let best = null;
      if (was) { const c = cost(paper.goal); if (c.sum < 0.9) best = { a: paper.goal, ...c }; }
      if (!best) SIDES.forEach(([sx, sy], i) => {
        const a = Math.atan2(sy * (paper.size + 13), sx * (paper.wide + paper.size + 7)), c = cost(a);
        c.sum += i * 0.05 - (i < 2 && sx * (x - cx) > 0 ? 0.06 : 0);
        if (!best || c.sum < best.sum) best = { a, ...c };
      });
      paper.goal = best.a;
      paper.named = wanted(paper) && best.sum < 1;
      if (!was || calm.matches) paper.lean = paper.goal;
      if (paper.named) taken.push(best.box);
    }
  }

  const reached = (year) => clamp((now - (year - first)) / LAG);
  // Lines part a little around the pointer, except where a star holds its own line in place.
  function bend(p, paper) {
    if (hand.near < 0.01) return p;
    const dx = p.x - hand.x, dy = p.y - hand.y, d2 = dx * dx + dy * dy;
    if (d2 > 7000) return p;
    const d = Math.sqrt(d2), held = Math.min(1, Math.hypot(p.x - paper.spot.x, p.y - paper.spot.y) / 34);
    const push = 7 * hand.near * held * Math.exp(-d2 / 1300) / (d + 5);
    return { x: p.x + dx * push, y: p.y + dy * push };
  }
  const warmth = (p) => {
    if (hand.near < 0.01) return 0;
    const dx = p.x - hand.x, dy = p.y - hand.y;
    return hand.near * Math.exp(-(dx * dx + dy * dy) / 3600);
  };
  // Which part of a line lies on a piece of the ring just now, counted from the opening.
  const lies = (i) => { const at = ((((turn - SEAM - ring[i]) % FULL) + FULL) % FULL) / SPAN; return at + ROUND / PARTS > ROUND ? at - ROUND : at; };
  // The line nearest to a point, if there is one close by.
  function lineAt(x, y, reach) {
    let best = null, near = reach * reach;
    for (const paper of papers) {
      if (!asked(paper) || !(paper.here > 0.5)) continue;
      for (let i = 0; i < PARTS; i++) {
        const a = paper.ring[i], b = paper.ring[i + 1], ex = b.x - a.x, ey = b.y - a.y;
        const t = clamp(((x - a.x) * ex + (y - a.y) * ey) / (ex * ex + ey * ey || 1));
        const d = (a.x + ex * t - x) ** 2 + (a.y + ey * t - y) ** 2;
        if (d >= near) continue;
        const at = lies(i) + t * ROUND / PARTS;
        if (at >= 0 && at <= 1) { near = d; best = { paper, at }; }
      }
    }
    return best;
  }

  // ---- One picture for one moment.
  function draw() {
    pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    pen.clearRect(0, 0, W, H);
    pen.lineCap = 'butt';
    const thin = small ? 0.65 : 0.9, close = hand.near > 0.01;
    for (const paper of papers) { const u = reached(paper.year); paper.front = u >= 1 ? 9 : (1 - (1 - u) * (1 - u)) * 1.06; }
    // The lines, piece by piece round the ring; those with the same light go down together.
    for (let i = 0; i < PARTS; i++) {
      const s0 = lies(i), s1 = s0 + ROUND / PARTS, shade = shades[i];
      if (s0 > 1) continue;
      let alpha = -1, width = -1, open = false;
      pen.strokeStyle = shade.colour;
      for (const paper of papers) {
        const a = paper.ring[i], b = paper.ring[i + 1], quiet = 1 - 0.62 * paper.dim;
        const drawn = paper.front > 2 ? 1 : 0.2 + 0.8 * clamp((paper.front - s0) / 0.06), warm = close ? 1.5 * warmth(a) : 0;
        for (const piece of paper.pieces) {
          const from = Math.max(s0, piece.from), to = Math.min(s1, piece.to);
          if (from >= to) continue;
          const now = Math.min(0.9, shade.alpha * drawn * quiet * (1 + (piece.own ? 1.3 : 0.6) * paper.hold + warm)), w = thin + 0.5 * paper.hold;
          if (now !== alpha || w !== width) {
            if (open) pen.stroke();
            pen.beginPath();
            pen.globalAlpha = alpha = now;
            pen.lineWidth = width = w;
            open = true;
          }
          const t0 = (from - s0) / (s1 - s0), t1 = (to - s0) / (s1 - s0), n = close && warm > 0.02 ? 4 : 1;
          for (let j = 0; j <= n; j++) {
            const t = t0 + (t1 - t0) * j / n, p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, q = close ? bend(p, paper) : p;
            if (j) pen.lineTo(q.x, q.y); else pen.moveTo(q.x, q.y);
          }
        }
      }
      if (open) pen.stroke();
    }
    for (const paper of papers) {
      const here = paper.here, p = paper.spot;
      if (here > 0) {
        const heavy = small ? 0.72 : 1, along = (at) => bend(project(paper.radius, angle(at)), paper);
        pen.strokeStyle = `rgb(${(paper.lead ? ink.sunrise : ink.limb).join(' ')})`;
        // Its tail: longer the faster it goes, short when it is going back.
        const fast = Math.max(0, paper.pace), back = clamp(-paper.pace / 0.3);
        const length = (paper.tail * (1 + 0.5 * paper.hold) * (1 - 0.75 * back) + Math.min(1.1, fast * 0.9)) / SPAN;
        const tail = paper.now - length, from = Math.max(0, tail), n = Math.max(8, Math.min(44, Math.ceil((paper.now - from) * SPAN * paper.radius * scale / 7)));
        let last = along(from);
        for (let i = 0; i < n; i++) {
          const next = along(from + (paper.now - from) * (i + 1) / n), t = (from + (paper.now - from) * (i + 0.5) / n - tail) / length;
          pen.globalAlpha = here * (1 - 0.8 * paper.dim) * 0.95 * Math.pow(t, 1.5);
          pen.lineWidth = (0.5 + (paper.lead ? 2.9 : 1.5) * t * t) * heavy;
          pen.beginPath(); pen.moveTo(last.x, last.y); pen.lineTo(next.x, next.y); pen.stroke();
          last = next;
        }
        // When its direction is chosen, its line is lit across the whole of it.
        const g = paper.thread === filter ? paper.glow : 0;
        if (g > 0) {
          const a = paper.now + (paper.from - paper.now) * g, b = paper.now + (paper.to - paper.now) * g;
          pen.globalAlpha = here * 0.82 * g;
          pen.lineWidth = (paper.lead ? 1.8 : 1.2) * (small ? 0.75 : 1);
          pen.beginPath();
          for (let i = 0; i <= 40; i++) { const q = along(a + (b - a) * i / 40); if (i) pen.lineTo(q.x, q.y); else pen.moveTo(q.x, q.y); }
          pen.stroke();
        }
        // A light sent along the line from where it was touched to its star.
        if (paper.spark) {
          const { from: a, t } = paper.spark, head = a + (paper.now - a) * soft(t), end = head - Math.sign(paper.now - a) * Math.min(0.07, Math.abs(head - a));
          let last = along(end);
          for (let i = 1; i <= 16; i++) {
            const next = along(end + (head - end) * i / 16);
            pen.globalAlpha = (i / 16) ** 2 * Math.min(1, (1 - t) * 5);
            pen.lineWidth = 2.4 * (small ? 0.8 : 1);
            pen.beginPath(); pen.moveTo(last.x, last.y); pen.lineTo(next.x, next.y); pen.stroke();
            last = next;
          }
        }
        // A clear moat, so that the star stands on its line and not in it.
        pen.globalAlpha = here;
        pen.globalCompositeOperation = 'destination-out';
        pen.beginPath(); pen.arc(p.x, p.y, paper.size + (small ? 1.4 : 2.2), 0, 7); pen.fill();
        pen.globalCompositeOperation = 'source-over';
      }
      const [dx, dy] = beside(paper, paper.lean), shown = paper.named || paper === picked;
      set(paper.link, 'transform', `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`);
      set(paper.text, 'transform', `translate(${dx.toFixed(2)} ${(dy + 4.5).toFixed(2)})`);
      set(paper.dot, 'r', (paper.size * (0.4 + 0.6 * here) * (1 + 0.25 * paper.hold)).toFixed(2));
      set(paper.halo, 'r', (paper.size * 5).toFixed(1));
      paper.link.style.opacity = (here * (1 - 0.74 * paper.dim * (1 - paper.hold))).toFixed(3);
      paper.halo.style.opacity = paper.hold.toFixed(3);
      paper.text.style.opacity = shown ? 1 : 0;
      paper.link.classList.toggle('named', shown);
    }
    pen.globalAlpha = 1;
    for (const band of bands) {
      set(band.text, 'transform', `translate(${band.spot.x.toFixed(2)} ${(band.spot.y + 4).toFixed(2)})`);
      band.text.style.opacity = band.shown ? (0.35 + 0.65 * soft(reached(band.year) * 3)).toFixed(2) : 0;
      band.text.classList.toggle('away', !band.shown);
    }
    for (const sector of sectors) {
      set(sector.text, 'transform', `translate(${sector.x.toFixed(2)} ${(sector.y + 4.5).toFixed(2)})`);
      sector.text.classList.toggle('away', !sector.shown);
    }
  }

  // ---- Time: it runs once when the map comes into view, and follows the hand when dragged.
  function run(to, length) {
    if (calm.matches) { now = to; telling = null; wake(); return; }
    telling = { from: now, to, length: Math.max(0.001, length), t: 0 };
    wake();
  }
  function settle(dt) {
    let busy = false;
    const step = calm.matches ? 1 : 1 - Math.exp(-dt * 7);
    for (const paper of papers) {
      const goals = { glow: filter && within(paper, filter) ? 1 : 0, dim: asked(paper) ? 0 : 1, hold: paper === picked ? 1 : 0 };
      for (const key in goals) {
        const left = goals[key] - paper[key];
        if (Math.abs(left) < 0.004) paper[key] = goals[key];
        else { paper[key] += left * step; busy = true; }
      }
    }
    if (hand.on || hand.near > 0.004) {
      const follow = calm.matches ? 1 : 1 - Math.exp(-dt * 16);
      hand.x += (hand.tx - hand.x) * follow;
      hand.y += (hand.ty - hand.y) * follow;
      hand.near += ((hand.on ? 1 : 0) - hand.near) * step;
      if (!hand.on && hand.near <= 0.004) hand.near = 0;
      if (hand.on ? hand.near < 0.99 || Math.hypot(hand.tx - hand.x, hand.ty - hand.y) > 0.3 : hand.near) busy = true;
    }
    for (const paper of papers) if (paper.spark) {
      paper.spark.t += dt / paper.spark.length;
      if (paper.spark.t >= 1) paper.spark = null;
      busy = true;
    }
    if (telling) {
      telling.t = Math.min(1, telling.t + dt / telling.length);
      const t = telling.t, even = t < 0.8 ? t * 1.0625 : 0.85 + 0.15 * (1 - Math.pow(1 - (t - 0.8) / 0.2, 1.4));
      now = telling.from + (telling.to - telling.from) * even;
      if (t >= 1) { now = telling.to; telling = null; } else busy = true;
    }
    for (const paper of papers) {
      const left = Math.atan2(Math.sin(paper.goal - paper.lean), Math.cos(paper.goal - paper.lean));
      if (Math.abs(left) < 0.005) paper.lean = paper.goal;
      else { paper.lean += left * (1 - Math.exp(-dt * 6)); busy = true; }
    }
    // Its own turning. It waits for a hand on it, and while one direction or year is being read.
    if (facing) {
      facing.t = Math.min(1, facing.t + dt / facing.length);
      const t = facing.t, even = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(2 - 2 * t, 3) / 2;
      spin = facing.from + (facing.to - facing.from) * even;
      if (t >= 1) facing = null;
      speed = 0;
      busy = true;
    } else if (!drag.on) {
      const able = told && !calm.matches && !document.documentElement.classList.contains('motion-paused');
      const goal = able && !filter && !pointed && !over && performance.now() > stay ? DRIFT : 0;
      speed += (goal - speed) * (1 - Math.exp(-dt * (coast ? 1.6 : goal ? 1.4 : 9)));
      if (coast && Math.abs(speed - goal) < 0.02) coast = false;
      if (!goal && Math.abs(speed) < 0.0004) speed = 0;
      spin -= speed * dt;
      // While it only waits, it looks again every frame whether it may go on.
      if (speed || able && !filter && !pointed && !over) busy = true;
    }
    if (Math.abs(pace) > 0.001 || papers.some((paper) => Math.abs(paper.pace) > 0.001)) busy = true;
    return busy;
  }
  function frame(time) {
    raf = 0;
    const dt = Math.min(0.05, Math.max(0, (time - before) / 1000));
    before = time;
    const busy = settle(dt);
    // Without motion there is no speed either, only the next picture.
    place(calm.matches ? 0 : dt);
    if (calm.matches || time - checked > 140) name();
    draw();
    if (busy && seen && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function wake() {
    if (raf || document.hidden) return;
    before = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function pick(paper) {
    if (picked === paper) return;
    if (picked) { picked.link.classList.remove('picked'); picked.row.classList.remove('picked'); }
    picked = paper;
    paper.link.classList.add('picked');
    paper.row.classList.add('picked');
    title.textContent = paper.title;
    title.href = paper.href;
    about.textContent = /\d{4}/.test(paper.venue) ? paper.venue : `${paper.venue}, ${paper.year}`;
    about.classList.toggle('lead', paper.lead);
    wake();
  }

  // ---- The reader's hand.
  let pause = 0;
  papers.forEach((paper) => {
    paper.link.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'touch' || !moved(event) || drag.on || (filter && !within(paper, filter))) return;
      // Stars passed on the way to somewhere else do not answer.
      clearTimeout(pause);
      pause = setTimeout(() => pick(paper), 90);
    });
    paper.link.addEventListener('pointerleave', () => clearTimeout(pause));
    paper.link.addEventListener('click', (event) => {
      // A finger has no hover: a tap names the paper, and the title below opens it.
      if (drag.moved || drag.touch) event.preventDefault();
      if (drag.touch && !drag.moved) pick(paper);
    });
    paper.row.addEventListener('pointerenter', (event) => { if (seen && event.pointerType === 'mouse') pick(paper); });
  });
  let line = null;
  function touchLine(found) {
    pick(found.paper);
    if (calm.matches) return;
    const far = Math.abs(found.at - found.paper.now);
    if (far > 0.02) found.paper.spark = { from: found.at, t: 0, length: 0.28 + 0.5 * far };
    wake();
  }
  const spot = (event) => { const box = svg.getBoundingClientRect(); return [event.clientX - box.left, event.clientY - box.top]; };
  svg.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch' || !moved(event)) return;
    real.x = event.clientX;
    real.y = event.clientY;
    stay = performance.now() + 1800;
    over = Boolean(event.target.closest('.star, .year, .thread-name'));
    const [x, y] = spot(event);
    hand.tx = x;
    hand.ty = y;
    if (!hand.on && hand.near < 0.05) { hand.x = x; hand.y = y; }
    const free = !drag.on && event.target === svg, found = free ? lineAt(x, y, 14) : null;
    hand.on = !drag.on && Boolean(found || event.target.closest('.star'));
    chart.classList.toggle('on-line', Boolean(found));
    wake();
    if (!free) { line = null; return; }
    if (!found) { line = null; clearTimeout(pause); return; }
    if (line && line.paper === found.paper) { line.at = found.at; return; }
    line = found;
    clearTimeout(pause);
    if (found.paper !== picked) pause = setTimeout(() => { if (line) touchLine(line); }, 70);
  });
  svg.addEventListener('pointerleave', () => { hand.on = over = false; stay = performance.now() + 700; line = null; clearTimeout(pause); chart.classList.remove('on-line'); wake(); });
  // A click or a tap on a line does the same at once, and a finger may be less exact.
  svg.addEventListener('click', (event) => {
    if (event.target !== svg || drag.moved) return;
    const found = lineAt(...spot(event), drag.touch ? 20 : 14);
    if (found) { clearTimeout(pause); touchLine(found); }
    else if (pointed) { pointed = null; name(); wake(); }
  });
  svg.addEventListener('dragstart', (event) => event.preventDefault());
  svg.addEventListener('pointerdown', (event) => {
    if (event.button) return;
    Object.assign(drag, { on: true, id: event.pointerId, x: event.clientX, y: event.clientY, moved: false, touch: event.pointerType === 'touch' });
    speed = 0;
    coast = false;
    stay = performance.now() + 4000;
  });
  svg.addEventListener('pointermove', (event) => {
    if (!drag.on || drag.id !== event.pointerId) return;
    if (event.pointerType === 'mouse' && !event.buttons) { release(); return; }
    const dx = event.clientX - drag.x;
    if (!drag.moved) {
      if (Math.hypot(dx, event.clientY - drag.y) <= 5) return;
      drag.moved = true;
      drag.x = event.clientX;
      facing = null;
      svg.setPointerCapture(event.pointerId);
      chart.classList.add('dragging');
      return;
    }
    // The near side follows the hand. To the left lies the past; to the right, past today, it only turns.
    telling = null;
    told = true;
    drag.x = event.clientX;
    const then = now + dx / Math.max(28, YEAR * RIM * scale);
    now = Math.min(END, Math.max(0.6, then));
    if (then > END) spin -= (then - END) * YEAR;
    wake();
  });
  function release() {
    if (!drag.on) return;
    drag.on = false;
    chart.classList.remove('dragging');
    stay = performance.now() + (drag.touch ? 4000 : 1200);
    if (!drag.moved) return;
    if (now < END - 0.01) run(END, 0.5 + (END - now) * 0.24);
    else if (!calm.matches) { now = END; coast = true; speed = Math.min(1.2, Math.max(-1.2, pace)); }
    wake();
  }
  svg.addEventListener('pointerup', release);
  svg.addEventListener('pointercancel', release);

  buttons.forEach((button) => button.addEventListener('click', () => {
    filter = button.dataset.filter === 'all' ? null : button.dataset.filter;
    buttons.forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
    sectors.forEach((sector) => sector.text.classList.toggle('dim', Boolean(filter) && sector.name !== filter));
    papers.forEach((paper) => paper.link.classList.toggle('off', Boolean(filter) && !within(paper, filter)));
    pointed = null;
    narrow();
    face(sectors.find((sector) => sector.name === filter));
    name();
    pick(newest());
    told = true;
    if (now < END) run(END, 0.9);
    wake();
  }));
  // The newest of its own first-author papers stands for a direction.
  const newest = () => papers.filter((p) => !filter || p.thread === filter).sort((a, b) => b.lead - a.lead || b.year - a.year)[0];

  // A chosen direction is turned to the near side, the shorter way round.
  function face(sector) {
    facing = null;
    if (!sector || calm.matches) return;
    const goal = Math.PI / 2 - 0.1 + SEAM + (sector.from + sector.to) / 2 * SPAN, way = Math.atan2(Math.sin(goal - spin), Math.cos(goal - spin));
    if (Math.abs(way) > 0.02) facing = { from: spin, to: spin + way, t: 0, length: 0.9 + 0.35 * Math.abs(way) };
  }

  // The list below shows the chosen direction in full, with the years it has papers in.
  function narrow() {
    let year = null, turn = 0;
    list.classList.toggle('narrowed', Boolean(filter));
    Array.from(list.children).forEach((row) => {
      row.classList.remove('in', 'unfolding');
      if (!filter) return;
      if (row.matches('h3')) { year = row; return; }
      const paper = papers.find((p) => p.row === row);
      if (!paper || !within(paper, filter)) return;
      for (const item of [year, row]) {
        if (!item || item.classList.contains('in')) continue;
        item.style.setProperty('--turn', Math.min(turn, 10));
        item.classList.add('in', 'unfolding');
      }
      turn++;
    });
  }

  root.hidden = false;
  pick(newest());
  layout();
  new IntersectionObserver((entries) => {
    const entry = entries[entries.length - 1];
    seen = entry.isIntersecting;
    if (!seen) return;
    if (!told && entry.intersectionRatio >= 0.45) { told = true; run(END, 4.2); }
    wake();
  }, { threshold: [0, 0.45] }).observe(chart);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && seen) wake(); });
  new ResizeObserver(layout).observe(chart);
  new MutationObserver(() => { colours(); draw(); wake(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
  if (document.fonts) document.fonts.ready.then(layout);
}

document.querySelectorAll('[data-orbit]').forEach(orbit);

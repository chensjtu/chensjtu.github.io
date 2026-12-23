// The drawing of the portrait is a scene. assets/portrait.bin holds its layers (sky, seat, the two round
// ones, the sitter, the hand and the bag), each a mesh with the depth it has in the 3D model. Straight on it is the
// flat picture images/web/portrait-toon.jpg; the pointer or a finger turns it. It comes the way the cover makes
// things: first the mesh, then its colours. Without WebGL or with reduced motion the flat picture stays.
const YAW = 0.235, PITCH = 0.12, PIVOT = 3.0, SKY = 4.1; // radians and metres
const OPEN = 1.7, SHUT = 0.75;                           // seconds

const VERTEX = `
attribute vec3 aPoint; attribute vec3 aNormal; attribute vec2 aAt; attribute vec2 aCell;
uniform vec4 uCamera; uniform vec3 uWindow, uPivot; uniform mat3 uTurn; uniform float uZoom;
varying vec2 vAt, vCell; varying vec3 vNormal;
void main() {
  vec3 p = uTurn * (aPoint - uPivot) + uPivot;
  vec2 s = uCamera.xy * p.z + uCamera.z * p.xy;            // pixels of the painting, times depth
  vec2 c = (s - uWindow.xy * p.z) / uWindow.z * 2.0 - p.z; // -1..1, times depth
  gl_Position = vec4(c.x * uZoom, -c.y * uZoom, (p.z - 3.4) * 0.5 * p.z, p.z);
  vAt = aAt; vCell = aCell; vNormal = uTurn * aNormal;
}`;
const FRAGMENT = `
#extension GL_OES_standard_derivatives : enable
precision highp float;
uniform sampler2D uPaint; uniform vec4 uWave; uniform float uSky, uDay; uniform vec2 uSize;
varying vec2 vAt, vCell; varying vec3 vNormal;
void main() {
  // How long ago the wave went over this place: under 0 the photograph is still there.
  vec2 at = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y) / uSize;
  float d = uWave.z - distance(at, uWave.xy);
  if (d < 0.0) discard;
  vec4 paint = texture2D(uPaint, vAt);
  if (paint.a < 0.02) discard;
  float bare = 1.0 - smoothstep(0.42, 0.62, d + 0.05 * vNormal.y);
  vec3 colour = paint.rgb;
  if (bare > 0.0) {
    vec3 n = normalize(vNormal), ground = mix(vec3(0.043, 0.055, 0.086), vec3(0.945, 0.957, 0.980), uDay);
    float light = clamp(dot(n, normalize(vec3(-0.55, -0.65, -0.62))), 0.0, 1.0);
    vec3 clay = mix(mix(vec3(0.10, 0.13, 0.20), vec3(0.56, 0.62, 0.74), light), mix(vec3(0.60, 0.66, 0.77), vec3(0.98, 0.985, 1.0), light), uDay);
    vec2 g = abs(fract(vCell - 0.5) - 0.5) / fwidth(vCell);
    float wire = (1.0 - clamp(min(g.x, g.y), 0.0, 1.0)) * 0.75;
    clay = mix(clay, mix(vec3(0.90, 0.94, 1.0), vec3(0.16, 0.24, 0.42), uDay), wire);
    clay = mix(clay, ground, uSky);
    float rim = smoothstep(0.03, 0.0, abs(d + 0.05 * vNormal.y - 0.50));
    clay = mix(clay, vec3(0.93, 0.55, 0.28), 0.55 * rim * (1.0 - uSky));
    colour = mix(colour, clay * paint.a, bare);
  }
  float edge = smoothstep(0.0, 0.012, d);
  gl_FragColor = vec4(colour, paint.a) * edge;
}`;

async function open(frame) {
  const buffer = await (await fetch(frame.dataset.scene)).arrayBuffer();
  const length = new DataView(buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
  const bytes = new Uint8Array(buffer, 4 + length, head.grids);
  const picture = new Image();
  const address = URL.createObjectURL(new Blob([new Uint8Array(buffer, 4 + length + head.grids)], { type: 'image/webp' }));
  picture.src = address;
  await picture.decode();
  URL.revokeObjectURL(address);

  const canvas = document.createElement('canvas');
  canvas.className = 'profile-photo-model';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl || !gl.getExtension('OES_standard_derivatives') || gl.getParameter(gl.MAX_TEXTURE_SIZE) < Math.max(...head.size)) return null;

  /* ---------- The meshes ---------- */
  const [cx, cy] = head.eye, f = head.focal, points = [], index = [], layers = [];
  let read = 0;
  for (const layer of head.layers) {
    const sky = !layer.grid, [gx, gy] = layer.grid || [2, 2], [x0, y0, x1, y1] = layer.box, base = points.length / 10, first = index.length;
    const z = new Float32Array(gx * gy).fill(SKY);
    if (!sky) {
      const [near, far] = layer.depth;
      for (let j = 0; j < gy; j++) for (let i = 0, v = 0; i < gx; i++) { v = (v + bytes[read++]) & 255; z[j * gx + i] = near + (far - near) * v / 255; }
    }
    const place = (i, j) => { i = Math.max(0, Math.min(gx - 1, i)); j = Math.max(0, Math.min(gy - 1, j)); const d = z[j * gx + i]; return [(x0 + (x1 - x0) * i / (gx - 1) - cx) / f * d, (y0 + (y1 - y0) * j / (gy - 1) - cy) / f * d, d]; };
    for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
      const p = place(i, j), a = place(i + 1, j), b = place(i - 1, j), c = place(i, j + 1), d = place(i, j - 1);
      const u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], v = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
      let n = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]];
      const l = Math.hypot(...n) || 1;
      n = n.map((e) => e / l);
      const s = layer.at;
      points.push(...p, ...n, (s[0] + 0.5 + (s[2] - 1) * i / (gx - 1)) / head.size[0], (s[1] + 0.5 + (s[3] - 1) * j / (gy - 1)) / head.size[1], i / 2, j / 2);
      if (i < gx - 1 && j < gy - 1 && (sky || bytes[read + j * (gx - 1) + i])) { const k = base + j * gx + i; index.push(k, k + 1, k + gx, k + 1, k + gx + 1, k + gx); }
    }
    if (!sky) read += (gx - 1) * (gy - 1);
    layers.push({ first: first * 2, count: index.length - first, sky });
  }

  /* ---------- WebGL ---------- */
  let u;
  const setup = () => {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    ['aPoint', 'aNormal', 'aAt', 'aCell'].forEach((name, i) => gl.bindAttribLocation(program, i, name));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.warn('portrait', gl.getProgramInfoLog(program)); return false; }
    gl.useProgram(program);
    u = (name) => gl.getUniformLocation(program, name);
    u = Object.fromEntries(['uCamera', 'uWindow', 'uPivot', 'uTurn', 'uZoom', 'uWave', 'uSky', 'uDay', 'uSize'].map((name) => [name, u(name)]));
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW);
    [[3, 0], [3, 12], [2, 24], [2, 32]].forEach(([size, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 40, at); });
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.uniform4f(u.uCamera, cx, cy, f, 0);
    gl.uniform3f(u.uWindow, ...head.window);
    const mid = head.window[2] / 2;
    gl.uniform3f(u.uPivot, (head.window[0] + mid - cx) / f * PIVOT, (head.window[1] + mid - cy) / f * PIVOT, PIVOT);
    return true;
  };
  if (!setup()) return null;

  /* ---------- Turning it ---------- */
  const wave = { x: 0.7, y: 0.3, r: 0, on: false }, view = { x: 0, y: 0 }, aim = { x: 0, y: 0 };
  let raf = 0, last = 0, still = 0, held = false;
  const reach = () => Math.max(...[[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => Math.hypot(x - wave.x, y - wave.y))) + 0.72;

  function draw() {
    const size = canvas.clientWidth * 2; // twice on any screen: the lines are fine
    if (size && (canvas.width !== size || canvas.height !== size)) canvas.width = canvas.height = size;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const a = view.x * YAW, b = view.y * PITCH, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    gl.uniformMatrix3fv(u.uTurn, false, [ca, sa * sb, sa * cb, 0, cb, -sb, -sa, ca * sb, ca * cb]);
    gl.uniform1f(u.uZoom, 1 + 0.035 * Math.min(1, Math.hypot(view.x, view.y)));
    gl.uniform4f(u.uWave, wave.x, wave.y, wave.r, 0);
    gl.uniform2f(u.uSize, canvas.width, canvas.height);
    gl.uniform1f(u.uDay, document.documentElement.dataset.theme === 'light' ? 1 : 0);
    // Every layer is whole behind the next one, so each is laid over the last.
    for (const layer of layers) {
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(u.uSky, layer.sky ? 1 : 0);
      gl.drawElements(gl.TRIANGLES, layer.count, gl.UNSIGNED_SHORT, layer.first);
    }
  }

  function frameOf(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000), end = reach();
    last = now;
    wave.r = wave.on ? Math.min(end, wave.r + dt * end / OPEN) : Math.max(0, wave.r - dt * end / SHUT);
    // Left alone, it goes on turning slowly by itself.
    still += dt;
    const alone = !held && still > 1.6, x = !wave.on ? 0 : alone ? 0.72 * Math.sin((still - 1.6) * 0.85 + Math.asin(Math.max(-1, Math.min(1, aim.x / 0.72)))) : aim.x;
    const y = !wave.on ? 0 : alone ? aim.y + (0.35 * Math.sin((still - 1.6) * 0.55) - aim.y) * Math.min(1, (still - 1.6) / 3) : aim.y;
    const k = 1 - Math.exp(-dt * (alone ? 2.6 : 5.5));
    view.x += (x - view.x) * k;
    view.y += (y - view.y) * k;
    draw();
    if (wave.on || wave.r > 0) run();
    else canvas.hidden = true;
  }
  function run() { if (!raf) raf = requestAnimationFrame(frameOf); }

  canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); cancelAnimationFrame(raf); raf = 0; frame.classList.remove('is-solid'); });
  canvas.addEventListener('webglcontextrestored', () => { if (setup()) { frame.classList.add('is-solid'); if (wave.on) { last = performance.now(); run(); } } });
  canvas.hidden = true;
  frame.insertBefore(canvas, frame.querySelector('button'));

  return {
    show(on, x, y, all) {
      if (x !== undefined) { wave.x = x; wave.y = y; }
      wave.on = on;
      if (all) wave.r = reach();
      if (on) { still = 0; canvas.hidden = false; }
      last = performance.now();
      run();
    },
    turn(x, y, hold) { aim.x = x; aim.y = y; still = 0; held = hold; },
    get aim() { return aim; },
  };
}

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
document.querySelectorAll('.profile-photo-frame[data-scene]').forEach((frame) => {
  let model = null, from = null;
  const quiet = () => calm.matches || document.documentElement.classList.contains('motion-paused');
  const solid = () => frame.classList.toggle('is-solid', !!model && !quiet());
  const at = (event) => { const box = frame.getBoundingClientRect(); return [(event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height]; };
  const clamp = (v) => Math.max(-1, Math.min(1, v));

  frame.addEventListener('portrait:show', (event) => {
    if (!model || !solid()) return;
    const { on, x, y } = event.detail;
    model.show(on, x, y);
  });
  // A mouse is followed; a finger takes hold and pulls. Up and down stay with the page.
  frame.addEventListener('pointermove', (event) => {
    if (!model) return;
    const [x, y] = at(event);
    if (event.pointerType === 'mouse') { model.turn(clamp(x * 2 - 1), clamp(y * 2 - 1), true); return; }
    if (!from || !frame.classList.contains('is-drawn')) return;
    from.moved = from.moved || Math.abs(x - from.x) > 0.03;
    if (from.moved) model.turn(clamp(from.ax - (x - from.x) * 2.4), clamp(from.ay - (y - from.y) * 1.2), true);
  });
  frame.addEventListener('pointerdown', (event) => {
    if (!model || event.pointerType === 'mouse') return;
    const [x, y] = at(event);
    from = { x, y, ax: model.aim.x, ay: model.aim.y, moved: false };
  });
  const loose = (event) => {
    if (!model || event.pointerType === 'mouse') { if (model && event.type === 'pointerleave') model.turn(model.aim.x, model.aim.y, false); return; }
    if (from && from.moved) { model.turn(model.aim.x, model.aim.y, false); frame.dataset.pulled = '1'; setTimeout(() => { delete frame.dataset.pulled; }, 60); }
    from = null;
  };
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((name) => frame.addEventListener(name, loose));

  const load = () => {
    if (model !== null || quiet()) return;
    model = false;
    open(frame).then((made) => {
      model = made || false;
      if (!model || !solid()) return;
      if (frame.classList.contains('is-drawn')) model.show(true, undefined, undefined, true);
    }).catch((error) => { console.warn('portrait', error); });
  };
  if (!('IntersectionObserver' in window)) return;
  new IntersectionObserver((entries, watcher) => {
    if (entries.some((entry) => entry.isIntersecting)) { watcher.disconnect(); load(); }
  }, { rootMargin: '60% 0px' }).observe(frame);
});

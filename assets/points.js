// Pictures that arrive as a cloud of points and settle into the finished image.
// Used by the project stage on the homepage, the first time each project is reached.

const VS = `
precision highp float;
attribute vec2 aUv;
attribute vec4 aRand;
uniform sampler2D uA, uB;
uniform vec4 uRectA, uRectB;   // centre x, y and half width, half height, in clip units
uniform vec2 uView;
uniform float uT, uTime, uCell, uDense, uHasA, uDay;
varying vec4 vColor;
varying float vRound;
void main() {
  vec2 q = aUv * 2.0 - 1.0;
  vec3 ca = texture2D(uA, aUv).rgb, cb = texture2D(uB, aUv).rgb;
  float aspect = uView.x / uView.y;
  vec3 a = vec3(uRectA.xy + q * uRectA.zw, 0.0);
  vec3 b = vec3(uRectB.xy + q * uRectB.zw, 0.0);
  vec3 weight = vec3(0.30, 0.59, 0.11);

  // The change sweeps in from the upper right, like the light in the hero.
  float delay = 0.42 * (0.66 * clamp(0.5 - 0.27 * (q.x + q.y), 0.0, 1.0) + 0.34 * aRand.x);
  float e = clamp((uT - delay) / 0.58, 0.0, 1.0);
  e = e * e * e * (e * (e * 6.0 - 15.0) + 10.0);
  float air = sin(3.14159265 * e);
  float from = mix(1.0 - e, air, uHasA);

  vec3 p = mix(mix(b, a, uHasA), b, e);
  vec3 s = p * 2.2 + aRand.xyz;
  vec3 flow = vec3(
    sin(s.y * 2.3 + uTime * 0.7) + 0.5 * sin(s.x * 3.7 - uTime * 0.5),
    sin(s.x * 2.1 - uTime * 0.6) + 0.5 * sin(s.y * 3.9 + uTime * 0.4),
    0.0);
  p.xy += flow.xy * from * (0.05 + 0.20 * aRand.y * aRand.y) * vec2(1.0, aspect * 0.8);
  vec3 col = mix(mix(cb, ca, uHasA), cb, e);
  float lum = dot(col, weight);
  // Bright parts stand forward while the picture is still made of points.
  float relief = (lum - 0.45) * 0.30 * (1.0 - uDense) + (aRand.z - 0.5) * 0.9 * from;
  p.xy += vec2(0.35, 0.2 * aspect) * relief;
  float k = 1.0 / (1.0 - relief * 0.32);
  gl_Position = vec4(p.xy * k, 0.0, 1.0);

  float size = uCell * mix(0.62, 1.62, uDense) * k * mix(1.0, 0.72, from);
  gl_PointSize = max(size, 1.0);
  vRound = 1.0 - uDense;
  float alpha = mix(1.0, 0.30 + 0.5 * aRand.w, from);
  alpha *= mix(smoothstep(0.0, 0.30, uT - delay * 0.4), 1.0, uHasA);
  // Star colours take over in flight.
  vec3 star = mix(vec3(0.62, 0.72, 0.85), vec3(0.94, 0.78, 0.66), step(0.82, aRand.w));
  vec3 ink = mix(vec3(0.17, 0.35, 0.56), vec3(0.63, 0.30, 0.09), step(0.82, aRand.w));
  col = mix(col, mix(star * (0.55 + 0.6 * lum), ink, uDay), from * 0.55);
  vColor = vec4(col, alpha);
}`;

const FS = `
precision mediump float;
varying vec4 vColor;
varying float vRound;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = vColor.a * mix(1.0, 1.0 - smoothstep(0.72, 1.0, r), vRound);
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor.rgb * a, a);
}`;

export const still = window.matchMedia('(prefers-reduced-motion: reduce)');

const loaded = new Map();
function picture(src) {
  if (!loaded.has(src)) {
    loaded.set(src, new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = src;
    }));
  }
  return loaded.get(src);
}

export class PointPicture {
  // host: positioned element. The canvas covers it with a margin so points can stray.
  constructor(host, { columns = 200, rows = 112, bleed = 0.12, lost } = {}) {
    this.host = host;
    this.bleed = bleed;
    this.columns = columns;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'point-picture';
    this.canvas.setAttribute('aria-hidden', 'true');
    const gl = this.gl = this.canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
    if (!gl || !gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)) throw new Error('points: unsupported');
    this.canvas.style.inset = `${-bleed * 100}%`;
    this.canvas.style.width = this.canvas.style.height = `${(1 + 2 * bleed) * 100}%`;
    host.append(this.canvas);
    this.canvas.addEventListener('webglcontextlost', () => {
      if (this.dead) return;
      this.dead = true;
      this.canvas.remove();
      if (lost) lost();
    });
    this.textures = new Map();
    this.count = columns * rows;
    this.shown = null;
    this.next = null;
    this.busy = false;

    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error('points: ' + gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('points: ' + gl.getProgramInfoLog(program));
    gl.useProgram(program);
    this.u = {};
    for (const name of ['uA', 'uB', 'uRectA', 'uRectB', 'uView', 'uT', 'uTime', 'uCell', 'uDense', 'uHasA', 'uDay']) {
      this.u[name] = gl.getUniformLocation(program, name);
    }
    const uv = new Float32Array(this.count * 2), rand = new Float32Array(this.count * 4);
    for (let i = 0; i < this.count; i++) {
      uv[i * 2] = ((i % columns) + 0.5) / columns;
      uv[i * 2 + 1] = (Math.floor(i / columns) + 0.5) / rows;
    }
    for (let i = 0; i < rand.length; i++) rand[i] = Math.random();
    for (const [name, data, size] of [['aUv', uv, 2], ['aRand', rand, 4]]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const at = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1i(this.u.uA, 0);
    gl.uniform1i(this.u.uB, 1);
  }

  // tone below 1 mutes the colour, matching the filter on surgical clips.
  async texture(src, tone = 1) {
    if (this.textures.has(src)) return this.textures.get(src);
    const image = await picture(src);
    // A small copy is plenty: each point reads one texel.
    const copy = document.createElement('canvas');
    copy.width = 512;
    copy.height = Math.round(512 * image.naturalHeight / image.naturalWidth);
    const context = copy.getContext('2d');
    context.drawImage(image, 0, 0, copy.width, copy.height);
    if (tone < 1) {
      const pixels = context.getImageData(0, 0, copy.width, copy.height), d = pixels.data;
      for (let i = 0; i < d.length; i += 4) {
        const grey = d[i] * 0.21 + d[i + 1] * 0.72 + d[i + 2] * 0.07;
        for (let c = 0; c < 3; c++) d[i + c] = grey + (d[i + c] - grey) * tone;
      }
      context.putImageData(pixels, 0, 0);
    }
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, copy);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) {
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    }
    this.textures.set(src, t);
    return t;
  }

  rect(element) {
    const c = this.canvas.getBoundingClientRect(), r = element.getBoundingClientRect();
    return {
      clip: [
        ((r.left + r.width / 2 - c.left) / c.width) * 2 - 1,
        1 - ((r.top + r.height / 2 - c.top) / c.height) * 2,
        r.width / c.width, r.height / c.height,
      ],
      width: r.width,
    };
  }

  // Show item {src, element, done}. The latest request wins if one is still in flight.
  show(item) {
    this.next = item;
    if (!this.busy) this.run();
  }

  async run() {
    this.busy = true;
    while (this.next && !this.dead) {
      const item = this.next;
      this.next = null;
      if (this.shown && this.shown.src === item.src) { if (item.done) item.done(); continue; }
      let to, from;
      try {
        to = await this.texture(item.src, item.tone);
        from = this.shown ? await this.texture(this.shown.src) : to;
      } catch (error) {
        if (item.done) item.done();
        this.shown = null;
        continue;
      }
      if (this.dead) return;
      if (item.start) item.start();
      this.playing = item;
      await this.play(from, to, item);
      if (this.dead) return;
      // forget() was called while this one was in flight.
      if (this.playing !== item) continue;
      this.shown = item;
      if (!this.next && item.done) item.done();
    }
    this.busy = false;
  }

  play(from, to, item) {
    const gl = this.gl, before = this.shown;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = this.canvas.width = Math.round(this.canvas.clientWidth * dpr);
    const h = this.canvas.height = Math.round(this.canvas.clientHeight * dpr);
    const b = this.rect(item.element), a = before ? this.rect(before.element) : b;
    gl.viewport(0, 0, w, h);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, to);
    gl.uniform4fv(this.u.uRectA, a.clip);
    gl.uniform4fv(this.u.uRectB, b.clip);
    gl.uniform2f(this.u.uView, w, h);
    gl.uniform1f(this.u.uHasA, before ? 1 : 0);
    gl.uniform1f(this.u.uDay, document.documentElement.dataset.theme === 'light' ? 1 : 0);
    this.canvas.style.opacity = 1;
    return new Promise((resolve) => {
      let begin = 0;
      const frame = (now) => {
        if (this.dead) { resolve(); return; }
        begin = begin || now;
        const s = (now - begin) / 1000;
        const t = Math.min(1, s / 0.95);
        const close = Math.min(1, Math.max(0, (s - 0.98) / 0.27));
        const open = before ? Math.max(0, 1 - s / 0.2) : 0;
        const dense = Math.max(open, close * close * (3 - 2 * close));
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform1f(this.u.uT, t);
        gl.uniform1f(this.u.uTime, now / 1000);
        gl.uniform1f(this.u.uDense, dense);
        gl.uniform1f(this.u.uCell, ((a.width + (b.width - a.width) * t) * dpr) / this.columns);
        gl.drawArrays(gl.POINTS, 0, this.count);
        if (s >= 1.25 || (this.next && s >= 0.95)) resolve();
        else requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
  }

  hide() { this.canvas.style.opacity = 0; }

  // The host moved on without points: the next picture starts from dust, not from an old one.
  forget() { this.playing = null; this.next = null; this.shown = null; this.hide(); }

  dispose() {
    this.dead = true;
    this.canvas.remove();
    const lose = this.gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
  }
}

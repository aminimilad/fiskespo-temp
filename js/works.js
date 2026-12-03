/* WORK + SKILLS on the front page, desktop: one long WebGL scene played by the scroll, like a film.
   1. Scrolling in: the camera hangs high over a red grid floor while the grid scans out, swoops down and
      levels off, and the project covers rise out of the floor one by one.
   2. A pause: the covers can be dragged (endless loop) and clicked, as a normal project strip.
   3. Scrolling on: the covers sink back into the floor, the camera flies forward, the grid rises into
      wireframe mountains and the key skills hang in the space as extruded 3D titles (opening-credits style:
      a small italic line over a big bold one).
   4. The camera slows down and settles on the grid, where STUDIO MILAD rises out of the floor letter by letter,
      and the contact details fade in over it: this is the footer on desktop.
   Phones (and browsers without WebGL) get the plain list of cards and the normal skills section instead. */
(() => {
  const sec = document.querySelector('.wg');
  if (!sec) return;
  const links = [...sec.querySelectorAll('.wg__item')];
  const canvas = sec.querySelector('.wg__gl');
  const N = links.length;
  const desktop = matchMedia('(min-width: 861px)');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const noGl = () => document.documentElement.classList.add('no-gl');

  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false, depth: true });
  if (!gl || !gl.getExtension('OES_standard_derivatives')) { noGl(); return; }

  /* ---------- shaders ---------- */
  // One camera for everything. World units are pixels at depth 0. The camera orbits a look-at point (uCam)
  // at distance uD, turned by yaw then pitch; at rest it is level, straight on, at distance uF.
  const PROJ = `
    uniform vec2 uRes;
    uniform float uF, uD, uYo;
    uniform vec3 uCam;
    uniform vec4 uRot;        // cos yaw, sin yaw, cos pitch, sin pitch
    vec4 proj(vec3 p) {
      vec3 q = p - uCam;
      q = vec3(q.x * uRot.x - q.z * uRot.y, q.y, q.x * uRot.y + q.z * uRot.x);
      q = vec3(q.x, q.y * uRot.z - q.z * uRot.w, q.y * uRot.w + q.z * uRot.z);
      float w = uD + q.z;
      return vec4(q.x * uF / (uRes.x * 0.5), (q.y * uF + uYo * w) / (uRes.y * 0.5), w - 300.0, w);   // near plane at 150
    }`;

  const CARD_VS = `
    attribute vec2 aPos;
    ${PROJ}
    uniform vec3 uC;          // centre of the cover
    uniform vec2 uS;          // its size
    uniform float uMir, uFloor;
    varying vec2 vUv;
    varying float vY;
    void main() {
      vec3 p = vec3(uC.x + (aPos.x - 0.5) * uS.x, uC.y + (aPos.y - 0.5) * uS.y, uC.z);
      if (uMir > 0.5) p.y = 2.0 * uFloor - p.y;            // the reflection in the floor
      vUv = aPos;
      vY = p.y;
      gl_Position = proj(p);
    }`;
  const CARD_FS = `
    precision highp float;
    uniform sampler2D uTex;
    uniform float uImgA, uBoxA, uFocus, uReady, uMir, uVel, uFloor, uSeam, uAlpha;
    varying vec2 vUv;
    varying float vY;
    void main() {
      // the floor cuts the cover while it rises through it
      if (uMir < 0.5 && vY < uFloor) discard;
      if (uMir > 0.5 && vY > uFloor) discard;
      vec2 uv = vUv - 0.5;
      if (uImgA > uBoxA) uv.x *= uBoxA / uImgA; else uv.y *= uImgA / uBoxA;
      uv = uv * 0.96 + 0.5;
      float s = clamp(uVel * 0.0006, -0.008, 0.008);
      vec3 c = vec3(texture2D(uTex, uv + vec2(s, 0.0)).r, texture2D(uTex, uv).g, texture2D(uTex, uv - vec2(s, 0.0)).b);
      float g = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(mix(vec3(g), c, 0.35) * 0.42, c, uFocus);
      c = mix(vec3(0.05, 0.04, 0.04), c, uReady);
      // a red seam of light where it comes out of the floor
      c += vec3(0.95, 0.16, 0.1) * exp(-abs(vY - uFloor) / 10.0) * uSeam;
      float a = uAlpha;
      if (uMir > 0.5) a *= 0.3 * (1.0 - smoothstep(0.0, 0.55, vUv.y));
      gl_FragColor = vec4(c, a);
    }`;

  // the floor: a flat grid that can rise into wireframe mountains on both sides of the path (uAmp)
  const TERRAIN = `
    float terrain(vec2 p) {
      float side = smoothstep(560.0, 1900.0, abs(p.x));
      float n = 0.55 + 0.45 * sin(p.x * 0.0019 + p.y * 0.0011) * cos(p.y * 0.0016 - p.x * 0.0007);
      n += 0.28 * sin(p.x * 0.0057 + 1.3) * sin(p.y * 0.0049 + 0.7);
      n += 0.12 * sin(p.x * 0.013 - p.y * 0.011);
      return max(n, 0.0) * side * (1.0 + abs(p.x) / 2600.0);
    }`;
  const FLOOR_VS = `
    attribute vec2 aPos;
    ${PROJ}
    ${TERRAIN}
    uniform float uFloor, uNear, uFar, uX, uBase, uAmp, uOff, uEye;
    varying vec3 vW;
    varying float vH;
    void main() {
      vec3 p = vec3((aPos.x - 0.5) * uX, uFloor, uBase + mix(uNear, uFar, aPos.y));
      // hills only rise out ahead: right in front of the lens the floor stays flat (no towering close-ups)
      vH = uAmp > 0.0 ? terrain(vec2(p.x + uOff, p.z)) * uAmp * smoothstep(300.0, 2600.0, p.z - uEye) : 0.0;
      p.y += vH;
      vW = p;
      gl_Position = proj(p);
    }`;
  const FLOOR_FS = `#extension GL_OES_standard_derivatives : enable
    precision highp float;
    uniform float uOff, uCell, uFar, uNear, uReveal, uRest, uBase, uAmp;
    uniform vec3 uCol;
    varying vec3 vW;
    varying float vH;
    void main() {
      vec2 c = vec2(vW.x + uOff, vW.z) / uCell;
      vec2 f = abs(fract(c - 0.5) - 0.5) / fwidth(c);
      float line = 1.0 - min(min(f.x, f.y), 1.0);
      float dz = vW.z - uBase;
      // at rest: fade to the horizon and out before the bottom edge; in flight the whole floor shows
      float far = smoothstep(uFar, uFar * 0.2, dz);
      float near = mix(1.0, smoothstep(uNear, uNear * 0.35, dz), uRest);
      float glow = exp(-vW.x * vW.x / 9.0e5) * exp(-max(dz, 0.0) / 1400.0);
      // the scan: the grid draws itself outwards from under the covers, led by a bright ring
      float rr = length(vW.xz);
      float shown = smoothstep(uReveal, uReveal - 500.0, rr);
      float ring = exp(-pow((rr - uReveal) / 70.0, 2.0)) * (1.0 - uRest);
      float hk = uAmp > 0.0 ? clamp(vH / (uAmp * 1.4), 0.0, 1.0) : 0.0;
      float a = (line * (0.42 + 0.5 * glow + 0.6 * hk) + glow * 0.05) * shown + ring * (0.12 + line * 0.9);
      // the mountains are solid: dark faces that hide what is behind them
      float solid = smoothstep(2.0, 60.0, vH) * 0.94;
      vec3 col = mix(vec3(0.024, 0.016, 0.016), uCol * (1.0 + hk * 0.5), clamp(a * 1.4, 0.0, 1.0));
      gl_FragColor = vec4(col, max(a, solid) * far * near);
    }`;

  // the credits: one quad per layer, stacked back to front, so the type looks cut from a solid block
  const TEXT_VS = `
    attribute vec2 aPos;
    ${PROJ}
    uniform vec3 uP;          // centre of the title
    uniform vec2 uSz;         // its size
    uniform float uA, uLz;    // yaw of the block, depth of this layer
    varying vec2 vUv;
    varying float vDepth;
    varying float vY;
    void main() {
      float lx = (aPos.x - 0.5) * uSz.x, ly = (aPos.y - 0.5) * uSz.y;
      vec3 p = uP + vec3(lx * cos(uA) - uLz * sin(uA), ly, lx * sin(uA) + uLz * cos(uA));
      vUv = aPos;
      vY = p.y;
      vec4 g = proj(p);
      vDepth = g.w;
      gl_Position = g;
    }`;
  const TEXT_FS = `
    precision highp float;
    uniform sampler2D uTex;
    uniform vec3 uTint;
    uniform float uAlpha, uSheen, uFront, uClip, uSeam;
    varying vec2 vUv;
    varying float vDepth;
    varying float vY;
    void main() {
      if (vY < uClip) discard;                                  // letters rising come up through the floor
      float a = texture2D(uTex, vUv).a;
      if (a < 0.02) discard;
      vec3 c = uTint;
      c += vec3(0.95, 0.16, 0.1) * exp(-abs(vY - uClip) / 9.0) * uSeam;
      // a band of light sweeps across the face as it passes
      c += uFront * 0.55 * exp(-pow((vUv.x - uSheen) * 5.0, 2.0)) * smoothstep(0.0, 1.0, vUv.y + 0.3);
      // fog: out of the dark far away, and gone before the camera reaches it
      float fog = smoothstep(12500.0, 8200.0, vDepth) * smoothstep(700.0, 1500.0, vDepth);
      gl_FragColor = vec4(c, a * uAlpha * fog);
    }`;

  // a red glow on the horizon, behind everything, during the flight
  const SKY_VS = `
    attribute vec2 aPos;
    ${PROJ}
    uniform float uFloor, uZ, uX;
    varying float vY;
    varying float vX;
    void main() {
      vec3 p = vec3((aPos.x - 0.5) * uX, uFloor + aPos.y * 4200.0, uZ);
      vY = aPos.y * 4200.0;
      vX = aPos.x;
      gl_Position = proj(p);
    }`;
  const SKY_FS = `
    precision highp float;
    uniform float uGlow, uTime;
    varying float vY;
    varying float vX;
    void main() {
      float a = exp(-vY / 420.0) * 0.55 + exp(-vY / 1700.0) * 0.18;
      a *= 0.9 + 0.1 * sin(vY * 0.045 - uTime * 1.5);          // faint scanlines drifting up
      a *= smoothstep(0.0, 0.25, vX) * smoothstep(1.0, 0.75, vX);
      gl_FragColor = vec4(vec3(0.85, 0.12, 0.08), a * uGlow);
    }`;

  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  function program(vs, fs, names) {
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(p)); return null; }
    const u = {};
    names.forEach((n) => { u[n] = gl.getUniformLocation(p, n); });
    return { p, u, a: gl.getAttribLocation(p, 'aPos') };
  }
  const CAM = ['uRes', 'uF', 'uD', 'uYo', 'uCam', 'uRot'];
  const CP = program(CARD_VS, CARD_FS, [...CAM, 'uC', 'uS', 'uMir', 'uFloor', 'uTex', 'uImgA', 'uBoxA', 'uFocus', 'uReady', 'uVel', 'uSeam', 'uAlpha']);
  const FP = program(FLOOR_VS, FLOOR_FS, [...CAM, 'uFloor', 'uNear', 'uFar', 'uX', 'uOff', 'uCell', 'uCol', 'uReveal', 'uRest', 'uBase', 'uAmp', 'uEye']);
  const TP = program(TEXT_VS, TEXT_FS, [...CAM, 'uP', 'uSz', 'uA', 'uLz', 'uTex', 'uTint', 'uAlpha', 'uSheen', 'uFront', 'uClip', 'uSeam']);
  const SP = program(SKY_VS, SKY_FS, [...CAM, 'uFloor', 'uZ', 'uX', 'uGlow', 'uTime']);
  if (!CP || !FP || !TP || !SP) { noGl(); return; }

  // meshes: a small grid for covers, titles and sky, a fine one for the floor so it can fold into hills
  function mesh(gx, gy) {
    const v = [], ix = [];
    for (let y = 0; y <= gy; y++) for (let x = 0; x <= gx; x++) v.push(x / gx, y / gy);
    for (let y = 0; y < gy; y++) for (let x = 0; x < gx; x++) {
      const i = y * (gx + 1) + x;
      ix.push(i, i + 1, i + gx + 1, i + 1, i + gx + 2, i + gx + 1);
    }
    const vb = gl.createBuffer(), ib = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
    return { vb, ib, n: ix.length };
  }
  const QUAD = mesh(12, 12);
  const FLOOR = mesh(150, 110);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.depthFunc(gl.LEQUAL);
  const use = (P, M) => {
    gl.useProgram(P.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, M.vb);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, M.ib);
    gl.enableVertexAttribArray(P.a);
    gl.vertexAttribPointer(P.a, 2, gl.FLOAT, false, 0, 0);
  };
  const draw = (M) => gl.drawElements(gl.TRIANGLES, M.n, gl.UNSIGNED_SHORT, 0);
  function texture(src) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  /* ---------- covers ---------- */
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  const covers = links.map((a) => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([12, 10, 10, 255]));
    const c = { tex, aspect: 1.6, ready: 0, focus: 0 };
    const img = new Image();
    img.onload = () => { c.tex = texture(img); c.aspect = img.naturalWidth / img.naturalHeight; c.loaded = true; };
    img.src = a.dataset.img;
    return c;
  });

  /* ---------- credits: the key skills, read from the skills section ---------- */
  // each group becomes a few titles: its label in small italics over two or three skills set big and bold
  const credits = [];
  const skills = document.querySelector('.skills');
  if (skills) {
    const kick = (skills.querySelector('.skills__kicker')?.textContent || 'My areas of focus').replace(/[()]/g, '').trim();
    const big = [...skills.querySelectorAll('.skills__title span')].map((s) => s.textContent.trim()).filter(Boolean);
    credits.push({ label: kick, lines: big.length ? big : ['Key skills', '& interests'], opener: true, side: 0 });
    skills.querySelectorAll('.skills__group').forEach((g) => {
      const label = g.querySelector('.skills__label')?.textContent.trim() || '';
      const items = [...g.querySelectorAll('li')].map((li) => li.textContent.trim());
      const sizes = [];
      let left = items.length;
      while (left > 0) { const n = left === 4 ? 2 : Math.min(3, left); sizes.push(n); left -= n; }
      let at = 0;
      sizes.forEach((n) => { credits.push({ label, lines: items.slice(at, at + n), side: 0 }); at += n; });
    });
  }
  const BIG = 200, SMALL = 74;
  function bakeCredit(c) {
    const cv = document.createElement('canvas');
    const x = cv.getContext('2d');
    const fBig = `700 ${BIG}px "Helvetica Now Display", "Helvetica Neue", Arial, sans-serif`;
    const fSmall = `italic 400 ${SMALL}px "Apparel Display", "Times New Roman", serif`;
    const track = (f, ls) => { x.font = f; if ('letterSpacing' in x) x.letterSpacing = ls; };
    track(fBig, `${-0.045 * BIG}px`);
    const wb = Math.max(...c.lines.map((l) => x.measureText(l).width));
    track(fSmall, '0px');
    const ws = x.measureText(c.label).width;
    const pad = 24, lh = BIG * 0.9;
    cv.width = Math.ceil(Math.max(wb, ws) + pad * 2 + 20);
    cv.height = Math.ceil(SMALL * 1.25 + lh * c.lines.length + pad * 2 + BIG * 0.12);
    x.fillStyle = '#fff';
    x.textBaseline = 'alphabetic';
    // titles on the right of the path are set flush right, so the two sides mirror each other
    // set centred: the titles sit on the middle of the path
    x.textAlign = 'center';
    const x0 = cv.width / 2;
    track(fSmall, '0px');
    x.fillText(c.label, x0, pad + SMALL * 0.95);
    track(fBig, `${-0.045 * BIG}px`);
    c.lines.forEach((l, k) => x.fillText(l, x0, pad + SMALL * 1.25 + lh * (k + 0.82)));
    c.tex = texture(cv);
    c.pw = cv.width; c.ph = cv.height;
  }
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
    const want = ['700 40px "Helvetica Now Display"', 'italic 400 40px "Apparel Display"'];
    return Promise.all(want.map((f) => (document.fonts ? document.fonts.load(f).catch(() => {}) : 0)));
  }).then(() => { credits.forEach(bakeCredit); bakeMark(); });

  /* ---------- STUDIO MILAD: one texture per letter, so each can rise on its own ---------- */
  // set like the hero wordmark: Studio in the grotesk, Milad in the italic serif, slightly larger
  const glyphs = [];
  let markW = 1;
  function bakeMark() {
    const S = 260;
    const parts = [
      { text: 'Studio', font: `500 ${S}px "Helvetica Now Display", "Helvetica Neue", Arial, sans-serif`, ls: -0.055 * S },
      { text: ' ', font: `500 ${S}px "Helvetica Now Display", Arial, sans-serif`, ls: 0 },
      { text: 'Milad', font: `italic 400 ${S * 1.06}px "Apparel Display", "Times New Roman", serif`, ls: -0.025 * S * 1.06 },
    ];
    const m = document.createElement('canvas').getContext('2d');
    let pen = 0;
    parts.forEach((p) => {
      m.font = p.font;
      [...p.text].forEach((ch) => {
        const adv = m.measureText(ch).width + p.ls;
        if (ch !== ' ') {
          const cv = document.createElement('canvas');
          const pad = S * 0.25;
          cv.width = Math.ceil(m.measureText(ch).width + pad * 2);
          cv.height = Math.ceil(S * 1.3);
          const x = cv.getContext('2d');
          x.font = p.font; x.fillStyle = '#fff'; x.textBaseline = 'alphabetic';
          const base = S * 1.0;                                  // baseline, px from the top
          x.fillText(ch, pad, base);
          glyphs.push({ tex: texture(cv), pw: cv.width, ph: cv.height, cx: pen - pad + cv.width / 2, base: cv.height - base });
        }
        pen += adv;
      });
    });
    markW = pen;
  }

  /* ---------- layout ---------- */
  let W = 0, H = 0, dpr = 1, cw = 0, ch = 0, step = 0, F = 1400, yo = 0, floorY = 0;
  const GAP = 1500, READ = 5600, SETTLE = 2600;   // credits spacing, reading distance; the last glide          // credits: spacing along the path, and how far ahead each is read
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    cw = Math.min(W * 0.4, 720); ch = cw / 1.6; step = cw * 1.18;
    F = Math.max(W, 1100) * 1.05;          // focal length: wide enough to feel like a room, not a fisheye
    yo = H * 0.1;                          // lift the horizon so the floor gets room below
    floorY = -ch / 2 - Math.max(18, ch * 0.06);
  }
  // where a point lands on screen (px from the top left) and how much it shrinks with depth: camera at rest
  const toScreen = (x, y, z) => { const s = F / (F + z); return { x: W / 2 + x * s, y: H / 2 - (y * s + yo), s }; };

  /* ---------- the film: how far it has played, from the scroll ---------- */
  // The section is 100vh plus these stretches (in screen heights), set in CSS: --wg-len
  const SEG = { intro: 0.75, rest: 1.2, flight: 6.0, settle: 1.3 };
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const ease = (v) => (v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2);
  const outE = (v) => 1 - Math.pow(1 - v, 3);
  const smooth = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };
  const lerp = (a, b, k) => a + (b - a) * k;
  function scroll() {
    const r = sec.getBoundingClientRect();
    if (r.top > 0) return { film: 0.45 * clamp01(1 - r.top / innerHeight), fly: 0, out: 0 };
    const u = -r.top / innerHeight;
    return {
      film: 0.45 + 0.55 * clamp01(u / SEG.intro),
      fly: clamp01((u - SEG.intro - SEG.rest) / SEG.flight),
      out: clamp01((u - SEG.intro - SEG.rest - SEG.flight) / (SEG.settle * 0.85)),   // done a little before the end
    };
  }
  let film = reduce ? 1 : 0, fly = 0, out = 0;

  /* ---------- the title under the middle cover ---------- */
  const ui = sec.querySelector('.wg__ui');
  const tName = ui.querySelector('.wg__name');
  const tNum = ui.querySelector('.wg__num');
  const tType = ui.querySelector('.wg__type');
  let shown = -1;
  function setTitle(i, v = 0) {
    if (i === shown) return;
    const dir = v < 0 ? -1 : 1;
    shown = i;
    const a = links[i];
    const fill = () => {
      tName.textContent = a.dataset.name;
      tNum.textContent = `${String(i + 1).padStart(2, '0')} / ${String(N).padStart(2, '0')}`;
      tType.textContent = a.dataset.type;
    };
    if (!window.gsap || reduce) { fill(); return; }
    gsap.to(tName, { yPercent: -60 * dir, autoAlpha: 0, duration: 0.22, ease: 'power2.in', overwrite: true, onComplete: () => {
      fill();
      gsap.fromTo(tName, { yPercent: 60 * dir, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.6, ease: 'expo.out' });
    } });
    gsap.fromTo([tNum, tType], { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, delay: 0.15, overwrite: true });
  }

  /* ---------- drag, sideways wheel, endless loop ---------- */
  // cur/tgt run without bounds; each cover's position is wrapped into one loop length, so it never ends.
  let cur = 0, tgt = 0, vel = 0, mx = -1, my = -1, hover = -1;
  let down = false, moved = 0, lastX = 0, lastT = 0, flick = 0, idle = 0;
  const pill = document.querySelector('.wl__cursor');
  const snap = () => { tgt = Math.round(tgt / step) * step; };
  const local = (e) => { const r = canvas.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top; };
  // the footer content laid over the last view
  const foot = sec.querySelector('.wg__foot');
  // on desktop the end of this scene is the footer: #contact links land on it
  const old = document.getElementById('contact');
  const endMark = sec.querySelector('.wg__end');
  if (old && endMark && desktop.matches) { old.removeAttribute('id'); endMark.id = 'contact'; }
  const live = () => film > 0.97 && fly < 0.015;   // the strip works once the film has played, until the flight

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !live()) return;
    down = true; moved = 0; lastX = e.clientX; lastT = performance.now(); flick = 0;
    canvas.setPointerCapture(e.pointerId);
    sec.classList.add('is-drag');
  });
  canvas.addEventListener('pointermove', (e) => {
    local(e);
    if (pill) { pill.style.left = e.clientX + 'px'; pill.style.top = e.clientY + 'px'; }
    if (!down) return;
    const dx = e.clientX - lastX, now = performance.now();
    moved += Math.abs(dx);
    tgt -= dx * 1.5;
    flick = flick * 0.6 + (dx / Math.max(1, now - lastT)) * 0.4;   // px per ms
    lastX = e.clientX; lastT = now; idle = 0;
  });
  const release = () => {
    if (!down) return;
    down = false;
    sec.classList.remove('is-drag');
    tgt -= flick * 260;                                        // throw
    snap();
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', () => { if (!down) mx = my = -1; });
  canvas.addEventListener('click', () => { if (moved < 6 && hover >= 0) links[hover].click(); });

  // a sideways swipe on the trackpad moves the strip; an up/down scroll is left to the page
  let wheelT;
  canvas.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || !live()) return;
    e.preventDefault();
    tgt += e.deltaX * 1.2; idle = 0;
    clearTimeout(wheelT); wheelT = setTimeout(snap, 140);
  }, { passive: false });

  addEventListener('keydown', (e) => {
    const r = sec.getBoundingClientRect();
    if (!live() || r.bottom < innerHeight * 0.3 || r.top > innerHeight * 0.7) return;
    if (e.key === 'ArrowRight') { tgt = Math.round(tgt / step + 1) * step; idle = 0; }
    if (e.key === 'ArrowLeft') { tgt = Math.round(tgt / step - 1) * step; idle = 0; }
  });

  const mod = (n, m) => ((n % m) + m) % m;

  function frame(now) {
    requestAnimationFrame(frame);
    if (!desktop.matches) return;
    const r = sec.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;           // off screen: nothing to draw
    const t = now / 1000;
    const S = scroll();
    film = reduce ? S.film : film + (S.film - film) * 0.07;
    fly = reduce ? S.fly : fly + (S.fly - fly) * 0.08;
    out = reduce ? S.out : out + (S.out - out) * 0.08;
    if (Math.abs(1 - film) < 0.002) film = 1;

    // left alone for a while, it moves on to the next project by itself (not while someone hovers a cover)
    if (live() && !down && !reduce && hover < 0 && ++idle > 330) { idle = 0; tgt = Math.round(tgt / step + 1) * step; }
    const prev = cur;
    cur += (tgt - cur) * (reduce ? 1 : (down ? 0.18 : 0.075));
    vel += ((cur - prev) - vel) * 0.2;

    /* ---- the camera through the film ---- */
    const lv = ease(clamp01((film - 0.08) / 0.8));            // high over the floor -> level and straight on
    let yaw = lerp(-0.42, 0, lv), pitch = lerp(-1.18, 0, lv);
    const D = lerp(F * 2.3, F, lv);
    const cam = [lerp(-cw * 0.9, 0, lv), lerp(floorY, 0, lv), lerp(ch * 1.4, 0, lv)];
    // the flight: dead straight down the middle, a little higher, horizon in the middle of the screen
    const lift = smooth(fly / 0.12);
    const zEnd = (credits.length - 0.5) * GAP + F + 900;   // the last title has passed
    cam[2] += fly * zEnd;
    cam[1] += lift * ch * 0.55;
    // the end: it carries on and slows to a stop in front of the wordmark
    const st = out;
    cam[2] += outE(st) * SETTLE;
    cam[1] -= ease(st) * ch * 0.42;                          // and sinks low: a heroic angle on the wordmark
    const camY = cam[1];
    const yoNow = yo * (1 - lift);
    const reveal = lerp(0, F * 9, outE(clamp01(film / 0.62))) + (film > 0.62 ? 1e7 : 0);
    const rest = clamp01((film - 0.8) / 0.2);
    const amp = 0;                                             // the floor stays flat (no hills)
    const eyeZ = cam[2] - D;

    // ---- covers: wrapped x, the ones off centre step back into the room, each rising (and later sinking) in turn
    const L = N * step;
    const mid = mod(Math.round(cur / step), N);
    const list = [];
    const sink = outE(clamp01(fly / 0.09));
    for (let i = 0; i < N; i++) {
      const x = mod(i * step - cur + L / 2, L) - L / 2;
      const d = Math.min(1.6, Math.abs(x) / step);
      const z = d * ch * 0.9;
      const sp = toScreen(x, 0, z);
      const sw = cw * sp.s, shh = ch * sp.s;
      if (rest > 0.99 && (sp.x + sw / 2 < -40 || sp.x - sw / 2 > W + 40)) continue;
      const rise = Math.min(outE(clamp01((film - 0.36 - d * 0.1) / 0.36)), 1 - outE(clamp01(sink * 1.15 - d * 0.1)));
      if (rise <= 0) continue;
      const y = lerp(floorY - ch / 2 - 4, 0, rise);
      list.push({ i, x, y, z, sp, sw, sh: shh, rise });
    }
    list.sort((a, b) => b.z - a.z);                            // far ones first

    // which cover the cursor is over (nearest wins)
    hover = -1;
    if (live()) for (const o of list) {
      const l = o.sp.x - o.sw / 2, tp = o.sp.y - o.sh / 2;
      if (mx >= l && mx <= l + o.sw && my >= tp && my <= tp + o.sh) hover = o.i;
    }

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    const camU = (u) => {
      gl.uniform2f(u.uRes, W, H); gl.uniform1f(u.uF, F); gl.uniform1f(u.uD, D); gl.uniform1f(u.uYo, yoNow);
      gl.uniform3f(u.uCam, cam[0], cam[1], cam[2]);
      gl.uniform4f(u.uRot, Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch));
    };

    // the glow on the horizon (only on the flight)
    const glow = smooth(fly / 0.2);
    if (glow > 0.001) {
      use(SP, QUAD);
      camU(SP.u);
      gl.uniform1f(SP.u.uFloor, floorY); gl.uniform1f(SP.u.uZ, eyeZ + F * 5.2); gl.uniform1f(SP.u.uX, W * 16);
      gl.uniform1f(SP.u.uGlow, glow); gl.uniform1f(SP.u.uTime, t);
      draw(QUAD);
    }

    // reflections first (under the grid), then the floor, then the covers themselves
    const drawCovers = (mir) => {
      use(CP, QUAD);
      const u = CP.u;
      camU(u);
      gl.uniform1f(u.uFloor, floorY); gl.uniform1f(u.uMir, mir ? 1 : 0);
      gl.uniform1f(u.uVel, Math.max(-60, Math.min(60, vel * 1.4)));
      for (const o of list) {
        const c = covers[o.i];
        if (!mir) {
          c.focus += ((o.i === mid ? 1 : 0) - c.focus) * 0.08;
          if (c.loaded) c.ready = Math.min(1, c.ready + 0.04);
        }
        gl.uniform3f(u.uC, o.x, o.y, o.z);
        gl.uniform2f(u.uS, cw, ch);
        gl.uniform1f(u.uFocus, c.focus);
        gl.uniform1f(u.uImgA, c.aspect);
        gl.uniform1f(u.uBoxA, cw / ch);
        gl.uniform1f(u.uReady, c.ready);
        gl.uniform1f(u.uSeam, (1 - o.rise) * 1.6);
        gl.uniform1f(u.uAlpha, Math.min(1, o.rise * 4));
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, c.tex);
        gl.uniform1i(u.uTex, 0);
        draw(QUAD);
      }
    };
    if (list.length) drawCovers(true);

    use(FP, FLOOR);
    const f = FP.u;
    camU(f);
    gl.uniform1f(f.uFloor, floorY);
    gl.uniform1f(f.uNear, -F * 0.62 - (1 - rest) * F * 2);
    gl.uniform1f(f.uFar, F * 4.5 + lift * F * 1.2);
    gl.uniform1f(f.uX, W * 8 + (1 - lv) * W * 6);
    gl.uniform1f(f.uBase, cam[2]);
    gl.uniform1f(f.uOff, cur);
    gl.uniform1f(f.uAmp, amp);
    gl.uniform1f(f.uEye, eyeZ);
    gl.uniform1f(f.uCell, Math.round(ch / 3.5));
    gl.uniform3f(f.uCol, 0.86, 0.13, 0.09);
    gl.uniform1f(f.uReveal, reveal);
    gl.uniform1f(f.uRest, rest);
    gl.enable(gl.DEPTH_TEST);
    draw(FLOOR);
    gl.disable(gl.DEPTH_TEST);

    if (list.length) drawCovers(false);

    // ---- the credits, far ones first
    if (fly > 0 && credits.length) {
      use(TP, QUAD);
      const u = TP.u;
      camU(u);
      gl.uniform1f(u.uClip, -1e9); gl.uniform1f(u.uSeam, 0);
      const order = credits.map((c, k) => k).sort((a, b) => b - a);
      for (const k of order) {
        const c = credits[k];
        if (!c.tex) continue;
        const zk = READ + k * GAP;                             // where the title stands
        const depth = zk - eyeZ;
        if (depth < 600 || depth > 13000) continue;
        // its own window: comes out of the dark ahead, holds while it is read, gone before the camera reaches it
        const vin = smooth((READ + GAP * 0.5 - depth) / (GAP * 0.25));
        const vout = smooth((depth - (READ - GAP * 0.5)) / (GAP * 0.25));
        const vis = vin * vout;
        if (vis <= 0.001) continue;
        const side = c.side;
        const k1 = Math.min((ch * 0.95) / BIG, 2100 / c.pw);   // world units per texture pixel
        const w = c.pw * k1, h = c.ph * k1;
        const yawB = 0;
        const x = 0;
        const y = camY;          // at eye height: the middle of the screen
        const grow = outE(vin);                                // extrudes out of the face as it arrives
        const depthW = BIG * k1 * 0.3 * grow;
        const rise = (1 - grow) * -ch * 0.3;
        const m = clamp01((READ + GAP * 0.5 - depth) / GAP);
        gl.uniform3f(u.uP, x, y + rise, zk);
        gl.uniform2f(u.uSz, w, h);
        gl.uniform1f(u.uA, yawB);
        gl.uniform1f(u.uSheen, lerp(-0.4, 1.4, clamp01((m - 0.25) / 0.5)));
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, c.tex);
        gl.uniform1i(u.uTex, 0);
        const LAY = 18;
        for (let l = LAY; l >= 0; l--) {
          const kz = l / LAY;
          gl.uniform1f(u.uLz, kz * depthW);
          if (l === 0) { gl.uniform3f(u.uTint, 0.93, 0.91, 0.88); gl.uniform1f(u.uFront, 1); }
          else { const v = lerp(0.42, 0.1, kz); gl.uniform3f(u.uTint, v * 1.25, v * 0.32, v * 0.26); gl.uniform1f(u.uFront, 0); }
          gl.uniform1f(u.uAlpha, vis * (l === 0 ? 0.96 : 1));
          draw(QUAD);
        }
      }
    }

    // ---- STUDIO MILAD, rising out of the grid letter by letter at the end
    if (st > 0 && glyphs.length) {
      use(TP, QUAD);
      const u = TP.u;
      camU(u);
      gl.uniform1f(u.uClip, floorY);
      const zW = zEnd + SETTLE + D * 0.55;                     // where it stands, ahead of where the camera stops
      const sW = (W * 0.78 * (D * 0.55 + D) / F) / markW;     // world units per texture pixel: about 78% of the screen wide
      glyphs.forEach((g, i) => {
        const r0 = clamp01((st - 0.12 - i * 0.035) / 0.38);
        if (r0 <= 0) return;
        const rise = outE(r0);
        const w = g.pw * sW, h = g.ph * sW;
        const gx = (g.cx - markW / 2) * sW;
        const gy = floorY + h * 0.5 - g.base * sW + lerp(-h * 1.05, 0, rise);
        gl.uniform3f(u.uP, gx, gy, zW);
        gl.uniform2f(u.uSz, w, h);
        gl.uniform1f(u.uA, 0);
        gl.uniform1f(u.uSeam, (1 - rise) * 1.8);
        gl.uniform1f(u.uSheen, lerp(-0.6, 1.6, clamp01((st - 0.5 - i * 0.03) / 0.35)));
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, g.tex);
        gl.uniform1i(u.uTex, 0);
        const LAY = 16, depthW = h * 0.16 * rise;
        for (let l = LAY; l >= 0; l--) {
          const kz = l / LAY;
          gl.uniform1f(u.uLz, kz * depthW);
          if (l === 0) { gl.uniform3f(u.uTint, 0.94, 0.92, 0.89); gl.uniform1f(u.uFront, 1); }
          else { const v = lerp(0.5, 0.12, kz); gl.uniform3f(u.uTint, v * 1.25, v * 0.3, v * 0.24); gl.uniform1f(u.uFront, 0); }
          gl.uniform1f(u.uAlpha, Math.min(1, rise * 3));
          draw(QUAD);
        }
      });
    }

    // the title comes in at the end of the film, and leaves when the flight starts
    const tIn = ease(rest) * (1 - smooth(fly / 0.04));
    ui.style.opacity = tIn;
    ui.style.transform = `translateY(${(1 - ease(rest)) * 30}px)`;
    ui.style.visibility = tIn < 0.01 ? 'hidden' : '';
    // the footer content over the last view
    const fIn = smooth((st - 0.55) / 0.4);
    if (foot) {
      foot.style.opacity = fIn;
      foot.style.transform = `translateY(${(1 - fIn) * 24}px)`;
      foot.style.visibility = fIn < 0.01 ? 'hidden' : 'visible';
    }

    canvas.style.cursor = live() ? 'none' : '';
    if (pill) {
      const label = down && moved > 6 ? 'Drag' : (hover >= 0 ? 'See project' : 'Drag');
      if (pill.textContent !== label) pill.textContent = label;
      pill.classList.toggle('is-on', mx >= 0 && live());
    }
    setTitle(mid, vel);
  }

  resize();
  addEventListener('resize', resize);
  document.documentElement.classList.add('has-gl');
  // the skills section folds into this scene on desktop, so the page got shorter: let the scroll scenes re-measure
  requestAnimationFrame(() => { window.ScrollTrigger && ScrollTrigger.refresh(); });
  requestAnimationFrame(frame);
})();

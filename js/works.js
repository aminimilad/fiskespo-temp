/* WORK on the front page: an endless row of flat covers standing over a red grid floor, in real perspective.
   Scrolling into it plays a short film: the camera hangs high over the floor while the grid scans out,
   swoops down and levels off, and the covers rise out of the floor one by one. Then it holds still.
   Drag it, swipe sideways, or scroll on through the pinned hold, and it loops for ever; the floor moves with it and mirrors the covers.
   Click a cover to open the project.
   Phones (and browsers without WebGL) get the plain list of cards from the HTML instead. */
(() => {
  const sec = document.querySelector('.wg');
  if (!sec) return;
  const links = [...sec.querySelectorAll('.wg__item')];
  const canvas = sec.querySelector('.wg__gl');
  const N = links.length;
  const desktop = matchMedia('(min-width: 861px)');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const noGl = () => document.documentElement.classList.add('no-gl');

  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false });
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
      return vec4(q.x * uF / (uRes.x * 0.5), (q.y * uF + uYo * w) / (uRes.y * 0.5), 0.0, w);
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

  const FLOOR_VS = `
    attribute vec2 aPos;
    ${PROJ}
    uniform float uFloor, uNear, uFar, uX;
    varying vec3 vW;
    void main() {
      vec3 p = vec3((aPos.x - 0.5) * uX, uFloor, mix(uNear, uFar, aPos.y));
      vW = p;
      gl_Position = proj(p);
    }`;
  const FLOOR_FS = `#extension GL_OES_standard_derivatives : enable
    precision highp float;
    uniform float uOff, uCell, uFar, uNear, uReveal, uRest;
    uniform vec3 uCol;
    varying vec3 vW;
    void main() {
      vec2 c = vec2(vW.x + uOff, vW.z) / uCell;
      vec2 f = abs(fract(c - 0.5) - 0.5) / fwidth(c);
      float line = 1.0 - min(min(f.x, f.y), 1.0);
      // at rest: fade to the horizon and out before the bottom edge; in flight the whole floor shows
      float far = smoothstep(uFar, 0.0, vW.z);
      float near = mix(1.0, smoothstep(uNear, uNear * 0.35, vW.z), uRest);
      float glow = exp(-vW.x * vW.x / 9.0e5) * exp(-max(vW.z, 0.0) / 1400.0);
      // the scan: the grid draws itself outwards from under the covers, led by a bright ring
      float rr = length(vW.xz);
      float shown = smoothstep(uReveal, uReveal - 500.0, rr);
      float ring = exp(-pow((rr - uReveal) / 70.0, 2.0)) * (1.0 - uRest);
      float a = (line * (0.42 + 0.5 * glow) + glow * 0.05) * shown + ring * (0.12 + line * 0.9);
      gl_FragColor = vec4(uCol, a * far * near);
    }`;

  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  function program(vs, fs, names) {
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    const u = {};
    names.forEach((n) => { u[n] = gl.getUniformLocation(p, n); });
    return { p, u, a: gl.getAttribLocation(p, 'aPos') };
  }
  const CAM = ['uRes', 'uF', 'uD', 'uYo', 'uCam', 'uRot'];
  const CP = program(CARD_VS, CARD_FS, [...CAM, 'uC', 'uS', 'uMir', 'uFloor', 'uTex', 'uImgA', 'uBoxA', 'uFocus', 'uReady', 'uVel', 'uSeam', 'uAlpha']);
  const FP = program(FLOOR_VS, FLOOR_FS, [...CAM, 'uFloor', 'uNear', 'uFar', 'uX', 'uOff', 'uCell', 'uCol', 'uReveal', 'uRest']);
  if (!CP || !FP) { noGl(); return; }

  // a 20 x 20 grid, shared by covers and floor
  const G = 20, verts = [], idx = [];
  for (let y = 0; y <= G; y++) for (let x = 0; x <= G; x++) verts.push(x / G, y / G);
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    const i = y * (G + 1) + x;
    idx.push(i, i + 1, i + G + 1, i + 1, i + G + 2, i + G + 1);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const use = (P) => {
    gl.useProgram(P.p);
    gl.enableVertexAttribArray(P.a);
    gl.vertexAttribPointer(P.a, 2, gl.FLOAT, false, 0, 0);
  };

  /* ---------- covers ---------- */
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  const covers = links.map((a) => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([12, 10, 10, 255]));
    const c = { tex, aspect: 1.6, ready: 0, focus: 0 };
    const img = new Image();
    img.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      c.aspect = img.naturalWidth / img.naturalHeight;
      c.loaded = true;
    };
    img.src = a.dataset.img;
    return c;
  });

  /* ---------- layout ---------- */
  let W = 0, H = 0, dpr = 1, cw = 0, ch = 0, step = 0, F = 1400, yo = 0, floorY = 0;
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
  // 0 when the section's top meets the bottom of the screen, 1 after 75vh of the hold (CSS gives 195vh)
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const ease = (v) => (v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2);
  const outE = (v) => 1 - Math.pow(1 - v, 3);
  const lerp = (a, b, k) => a + (b - a) * k;
  function scrollFilm() {
    const r = sec.getBoundingClientRect();
    if (r.top > 0) return 0.45 * clamp01(1 - r.top / innerHeight);   // coming into view
    return 0.45 + 0.55 * clamp01(-r.top / (innerHeight * 0.75));      // held on screen; the rest of the hold is a pause
  }
  let film = reduce ? 1 : 0;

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
  const live = () => film > 0.97;          // drag and click once the film has played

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

  // landing on the section with a jump (Back from a project, the Work link, a reload at #work) skips the
  // scroll that drives the film, so it would stop halfway; then it plays the rest through by itself
  let lastTop = null, auto = -1, lastT0 = performance.now();
  // once the film has played the section stays pinned a while longer: scrolling up or down through that
  // hold (wheel or trackpad, anywhere over the view) slides the covers along, then the page moves on
  const HOLD_COVERS = 3;                                       // covers passed in the whole hold
  let lastHold = null, holdSnapT;
  const AUTO_S = 2.6;                                          // seconds for a whole film

  function frame() {
    requestAnimationFrame(frame);
    const now = performance.now(), dt = Math.min(0.1, (now - lastT0) / 1000);
    lastT0 = now;
    if (!desktop.matches) return;
    const r = sec.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) { auto = -1; lastTop = r.top; lastHold = null; return; }   // off screen: nothing to draw
    const jumped = lastTop === null || Math.abs(r.top - lastTop) > innerHeight * 0.5;
    const hold = clamp01((-r.top - innerHeight * 0.75) / Math.max(1, sec.offsetHeight - innerHeight * 1.75));
    if (lastHold !== null && !jumped && !down && live() && hold !== lastHold) {
      tgt += (hold - lastHold) * HOLD_COVERS * step; idle = 0;
      clearTimeout(holdSnapT); holdSnapT = setTimeout(snap, 160);
    }
    lastHold = hold;
    if (jumped && auto < 0 && r.top <= innerHeight * 0.05 && r.bottom >= innerHeight * 0.95) auto = film;
    lastTop = r.top;
    if (auto >= 0) auto = Math.min(1, auto + dt / AUTO_S);
    film = reduce ? 1 : film + (Math.max(scrollFilm(), auto) - film) * 0.07;
    if (Math.abs(1 - film) < 0.002) film = 1;

    // left alone for a while, it moves on to the next project by itself (not while someone hovers a cover)
    if (live() && !down && !reduce && hover < 0 && ++idle > 330) { idle = 0; tgt = Math.round(tgt / step + 1) * step; }
    const prev = cur;
    cur += (tgt - cur) * (reduce ? 1 : (down ? 0.18 : 0.075));
    vel += ((cur - prev) - vel) * 0.2;

    /* the camera through the film */
    const fly = ease(clamp01((film - 0.08) / 0.8));            // high over the floor -> level and straight on
    const yaw = lerp(-0.42, 0, fly), pitch = lerp(-1.18, 0, fly);
    const D = lerp(F * 2.3, F, fly);
    const cam = [lerp(-cw * 0.9, 0, fly), lerp(floorY, 0, fly), lerp(ch * 1.4, 0, fly)];
    const reveal = lerp(0, F * 9, outE(clamp01(film / 0.62)));  // the grid scanning out
    const rest = clamp01((film - 0.8) / 0.2);

    // lay the covers out: wrapped x, the ones off centre step back into the room, each rising in its turn
    const L = N * step;
    const mid = mod(Math.round(cur / step), N);
    const list = [];
    for (let i = 0; i < N; i++) {
      const x = mod(i * step - cur + L / 2, L) - L / 2;
      const d = Math.min(1.6, Math.abs(x) / step);
      const z = d * ch * 0.9;
      const sp = toScreen(x, 0, z);
      const sw = cw * sp.s, shh = ch * sp.s;
      if (rest > 0.99 && (sp.x + sw / 2 < -40 || sp.x - sw / 2 > W + 40)) continue;
      const rise = outE(clamp01((film - 0.36 - d * 0.1) / 0.36));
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
    gl.clear(gl.COLOR_BUFFER_BIT);
    const camU = (u) => {
      gl.uniform2f(u.uRes, W, H); gl.uniform1f(u.uF, F); gl.uniform1f(u.uD, D); gl.uniform1f(u.uYo, yo);
      gl.uniform3f(u.uCam, cam[0], cam[1], cam[2]);
      gl.uniform4f(u.uRot, Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch));
    };

    // reflections first (under the grid), then the floor, then the covers themselves
    const drawCovers = (mir) => {
      use(CP);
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
        gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
      }
    };
    drawCovers(true);

    use(FP);
    const f = FP.u;
    camU(f);
    gl.uniform1f(f.uFloor, floorY);
    gl.uniform1f(f.uNear, -F * 0.62 - (1 - rest) * F * 2);
    gl.uniform1f(f.uFar, F * 4.5);
    gl.uniform1f(f.uX, W * 14);
    gl.uniform1f(f.uOff, cur);
    gl.uniform1f(f.uCell, Math.round(ch / 3.5));
    gl.uniform3f(f.uCol, 0.86, 0.13, 0.09);
    gl.uniform1f(f.uReveal, reveal);
    gl.uniform1f(f.uRest, rest);
    gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);

    drawCovers(false);

    // the title comes in at the end of the film
    const tIn = ease(rest);
    ui.style.opacity = tIn;
    ui.style.transform = `translateY(${(1 - tIn) * 30}px)`;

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
  requestAnimationFrame(frame);
})();

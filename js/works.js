/* WORK on the front page: an endless row of flat covers standing over a red grid floor, in real perspective.
   Drag it (or swipe sideways) and it loops for ever; the floor moves with it and mirrors the covers.
   Hover a cover and it behaves like water: rings run out from the cursor and bend the image under them.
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
  // one projection for everything: world units are pixels at depth 0, camera level, horizon lifted by uYo
  const PROJ = `
    uniform vec2 uRes;
    uniform float uF, uYo;
    vec4 proj(vec3 p) {
      float w = uF + p.z;
      return vec4(p.x * uF / (uRes.x * 0.5), (p.y * uF + uYo * w) / (uRes.y * 0.5), 0.0, w);
    }`;

  const CARD_VS = `
    attribute vec2 aPos;
    ${PROJ}
    uniform vec3 uC;          // centre of the cover
    uniform vec2 uS;          // its size
    uniform float uMir, uFloor;
    varying vec2 vUv;
    void main() {
      vec3 p = vec3(uC.x + (aPos.x - 0.5) * uS.x, uC.y + (aPos.y - 0.5) * uS.y, uC.z);
      if (uMir > 0.5) p.y = 2.0 * uFloor - p.y;            // the reflection in the floor
      vUv = aPos;
      gl_Position = proj(p);
    }`;
  const CARD_FS = `
    precision highp float;
    uniform sampler2D uTex;
    uniform float uImgA, uBoxA, uFocus, uReady, uMir, uVel, uTime;
    uniform vec4 uDrop[5];    // x, y, age (s), strength
    uniform vec3 uFinger;     // x, y, strength: the cursor resting in the water
    varying vec2 vUv;
    void main() {
      vec2 asp = vec2(uBoxA, 1.0);
      vec2 disp = vec2(0.0);
      float sh = 0.0;
      // rings from where the finger went in
      for (int i = 0; i < 5; i++) {
        vec4 d = uDrop[i];
        if (d.w <= 0.0) continue;
        vec2 q = (vUv - d.xy) * asp;
        float r = length(q);
        float k = r - d.z * 0.42;
        float env = exp(-d.z * 1.6) * d.w;
        float wv = sin(k * 64.0) * exp(-k * k * 70.0) * env;
        disp += (q / max(r, 1e-4)) / asp * wv * 0.014;
        sh += wv;
      }
      // a slow ripple around the resting finger
      vec2 q = (vUv - uFinger.xy) * asp;
      float r = length(q);
      float wv = sin(r * 48.0 - uTime * 4.5) * exp(-r * 5.5) * uFinger.z;
      disp += (q / max(r, 1e-4)) / asp * wv * 0.008;
      sh += wv * 0.6;

      vec2 uv = vUv + disp - 0.5;
      if (uImgA > uBoxA) uv.x *= uBoxA / uImgA; else uv.y *= uImgA / uBoxA;
      uv = uv * 0.96 + 0.5;
      float s = clamp(uVel * 0.0006, -0.008, 0.008);
      vec3 c = vec3(texture2D(uTex, uv + vec2(s, 0.0)).r, texture2D(uTex, uv).g, texture2D(uTex, uv - vec2(s, 0.0)).b);
      c += sh * 0.09;                                       // light catching the crests
      float g = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(mix(vec3(g), c, 0.35) * 0.42, c, uFocus);
      c = mix(vec3(0.05, 0.04, 0.04), c, uReady);
      float a = 1.0;
      if (uMir > 0.5) a = 0.3 * (1.0 - smoothstep(0.0, 0.55, vUv.y));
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
    uniform float uOff, uCell, uFar, uNear;
    uniform vec3 uCol;
    varying vec3 vW;
    void main() {
      vec2 c = vec2(vW.x + uOff, vW.z) / uCell;
      vec2 f = abs(fract(c - 0.5) - 0.5) / fwidth(c);
      float line = 1.0 - min(min(f.x, f.y), 1.0);
      float far = smoothstep(uFar, 0.0, vW.z)                  // fades towards the horizon
                * smoothstep(uNear, uNear * 0.35, vW.z);        // and out before the bottom edge
      float glow = exp(-vW.x * vW.x / 9.0e5) * exp(-max(vW.z, 0.0) / 1400.0);
      float a = line * far * (0.42 + 0.5 * glow) + glow * 0.05 * far;
      gl_FragColor = vec4(uCol, a);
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
  const CP = program(CARD_VS, CARD_FS, ['uRes', 'uF', 'uYo', 'uC', 'uS', 'uMir', 'uFloor', 'uTex', 'uImgA', 'uBoxA', 'uFocus', 'uReady', 'uVel', 'uTime', 'uDrop', 'uFinger']);
  const FP = program(FLOOR_VS, FLOOR_FS, ['uRes', 'uF', 'uYo', 'uFloor', 'uNear', 'uFar', 'uX', 'uOff', 'uCell', 'uCol', 'uNear']);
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
    const c = { tex, aspect: 1.6, ready: 0, focus: 0, finger: 0, fx: 0.5, fy: 0.5, drops: [] };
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
  let W = 0, H = 0, dpr = 1, cw = 0, ch = 0, step = 0, F = 1400, yo = 0, cy = 0, floorY = 0;
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    cw = Math.min(W * 0.4, 720); ch = cw / 1.6; step = cw * 1.18;
    F = Math.max(W, 1100) * 1.05;          // focal length: wide enough to feel like a room, not a fisheye
    yo = H * 0.1;                          // lift the horizon so the floor gets room below
    cy = 0;
    floorY = -ch / 2 - Math.max(18, ch * 0.06);
  }
  // where a point lands on screen (px from the top left) and how much it shrinks with depth
  const toScreen = (x, y, z) => { const s = F / (F + z); return { x: W / 2 + x * s, y: H / 2 - (y * s + yo), s }; };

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

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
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
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    tgt += e.deltaX * 1.2; idle = 0;
    clearTimeout(wheelT); wheelT = setTimeout(snap, 140);
  }, { passive: false });

  addEventListener('keydown', (e) => {
    const r = sec.getBoundingClientRect();
    if (r.bottom < innerHeight * 0.3 || r.top > innerHeight * 0.7) return;
    if (e.key === 'ArrowRight') { tgt = Math.round(tgt / step + 1) * step; idle = 0; }
    if (e.key === 'ArrowLeft') { tgt = Math.round(tgt / step - 1) * step; idle = 0; }
  });

  const mod = (n, m) => ((n % m) + m) % m;
  const dropBuf = new Float32Array(20);
  let lastDrop = 0, lastHover = -1;

  function frame(now) {
    requestAnimationFrame(frame);
    if (!desktop.matches) return;
    const r = sec.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;           // off screen: nothing to draw
    const t = now / 1000;
    // left alone for a while, it moves on to the next project by itself (not while someone hovers a cover)
    if (!down && !reduce && hover < 0 && ++idle > 330) { idle = 0; tgt = Math.round(tgt / step + 1) * step; }
    const prev = cur;
    cur += (tgt - cur) * (reduce ? 1 : (down ? 0.18 : 0.075));
    vel += ((cur - prev) - vel) * 0.2;

    // lay the covers out: wrapped x, the ones off centre step back into the room
    const L = N * step;
    const mid = mod(Math.round(cur / step), N);
    const list = [];
    for (let i = 0; i < N; i++) {
      const x = mod(i * step - cur + L / 2, L) - L / 2;
      const d = Math.min(1.6, Math.abs(x) / step);
      const z = d * ch * 0.9;
      const sp = toScreen(x, cy, z);
      const sw = cw * sp.s, shh = ch * sp.s;
      if (sp.x + sw / 2 < -40 || sp.x - sw / 2 > W + 40) continue;
      list.push({ i, x, z, sp, sw, sh: shh });
    }
    list.sort((a, b) => b.z - a.z);                            // far ones first

    // which cover the cursor is over (nearest wins), and where on it
    hover = -1;
    let hu = 0, hv = 0;
    for (const o of list) {
      const l = o.sp.x - o.sw / 2, tp = o.sp.y - o.sh / 2;
      if (mx >= l && mx <= l + o.sw && my >= tp && my <= tp + o.sh) { hover = o.i; hu = (mx - l) / o.sw; hv = 1 - (my - tp) / o.sh; }
    }
    // the finger in the water: a drop as it goes in, then more as it moves
    if (hover >= 0 && !down) {
      const c = covers[hover];
      const dist = Math.hypot(hu - c.fx, hv - c.fy);
      if (hover !== lastHover || (dist > 0.035 && now - lastDrop > 70)) {
        c.drops.push({ x: hu, y: hv, t0: t, a: hover !== lastHover ? 1 : Math.min(1, 0.35 + dist * 6) });
        if (c.drops.length > 5) c.drops.shift();
        lastDrop = now;
      }
      c.fx = hu; c.fy = hv;
    }
    lastHover = down ? -1 : hover;

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // covers: reflections first (under the grid), then the floor, then the covers themselves
    const drawCovers = (mir) => {
      use(CP);
      const u = CP.u;
      gl.uniform2f(u.uRes, W, H); gl.uniform1f(u.uF, F); gl.uniform1f(u.uYo, yo);
      gl.uniform1f(u.uFloor, floorY); gl.uniform1f(u.uMir, mir ? 1 : 0);
      gl.uniform1f(u.uVel, Math.max(-60, Math.min(60, vel * 1.4)));
      gl.uniform1f(u.uTime, t);
      for (const o of list) {
        const c = covers[o.i];
        if (!mir) {
          c.focus += ((o.i === mid ? 1 : 0) - c.focus) * 0.08;
          if (c.loaded) c.ready = Math.min(1, c.ready + 0.04);
          c.finger += ((o.i === hover && !down ? 1 : 0) - c.finger) * 0.06;
        }
        dropBuf.fill(0);
        c.drops = c.drops.filter((d) => t - d.t0 < 2.6);
        c.drops.forEach((d, k) => { dropBuf.set([d.x, d.y, t - d.t0, d.a], k * 4); });
        gl.uniform4fv(u.uDrop, dropBuf);
        gl.uniform3f(u.uFinger, c.fx, c.fy, c.finger);
        gl.uniform3f(u.uC, o.x, cy, o.z);
        gl.uniform2f(u.uS, cw, ch);
        gl.uniform1f(u.uFocus, c.focus);
        gl.uniform1f(u.uImgA, c.aspect);
        gl.uniform1f(u.uBoxA, cw / ch);
        gl.uniform1f(u.uReady, c.ready);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, c.tex);
        gl.uniform1i(u.uTex, 0);
        gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
      }
    };
    drawCovers(true);

    use(FP);
    const f = FP.u;
    gl.uniform2f(f.uRes, W, H); gl.uniform1f(f.uF, F); gl.uniform1f(f.uYo, yo);
    gl.uniform1f(f.uFloor, floorY);
    gl.uniform1f(f.uNear, -F * 0.62);
    gl.uniform1f(f.uFar, F * 4.5);
    gl.uniform1f(f.uX, W * 14);
    gl.uniform1f(f.uOff, cur);
    gl.uniform1f(f.uCell, Math.round(ch / 3.5));
    gl.uniform3f(f.uCol, 0.86, 0.13, 0.09);
    gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);

    drawCovers(false);

    canvas.style.cursor = 'none';
    if (pill) {
      const label = down && moved > 6 ? 'Drag' : (hover >= 0 ? 'See project' : 'Drag');
      if (pill.textContent !== label) pill.textContent = label;
      pill.classList.toggle('is-on', mx >= 0);
    }
    setTitle(mid, vel);
  }

  resize();
  addEventListener('resize', resize);
  document.documentElement.classList.add('has-gl');
  requestAnimationFrame(frame);
})();

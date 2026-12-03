/* WORK on the front page: an endless WebGL film strip you drag (or swipe sideways).
   The covers sit on a gentle arc; dragging slides them sideways, bends them with the speed and splits
   the colour a little. The one in the middle is in full colour, the rest fall back to grey, and its title
   is set large over it. Click a cover to open the project.
   Phones (and browsers without WebGL) get the plain list of cards from the HTML instead. */
(() => {
  const sec = document.querySelector('.wg');
  if (!sec) return;
  const links = [...sec.querySelectorAll('.wg__item')];
  const canvas = sec.querySelector('.wg__gl');
  const N = links.length;
  const desktop = matchMedia('(min-width: 861px)');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false });
  if (!gl) { document.documentElement.classList.add('no-gl'); return; }

  /* ---------- shaders ---------- */
  const VS = `
    attribute vec2 aPos;
    uniform vec2 uRes, uCenter, uSize;
    uniform float uVel, uArc;
    varying vec2 vUv;
    void main() {
      vec2 p = uCenter + (aPos - 0.5) * uSize;
      float nx = p.x / (uRes.x * 0.5);
      p.y -= nx * nx * uArc;                                  // the arc: covers drop towards the edges
      p.y += sin(aPos.x * 3.14159) * uVel * 0.9;              // speed bends the cover like film
      p.x += sin(aPos.y * 3.14159) * uVel * 0.25;
      vUv = aPos;
      gl_Position = vec4(p / (uRes * 0.5), 0.0, 1.0);
    }`;
  const FS = `
    precision highp float;
    uniform sampler2D uTex;
    uniform float uVel, uFocus, uPar, uImgA, uBoxA, uReady;
    varying vec2 vUv;
    void main() {
      vec2 uv = vUv - 0.5;
      // cover-fit, a little zoom for the parallax to move in
      if (uImgA > uBoxA) uv.x *= uBoxA / uImgA; else uv.y *= uImgA / uBoxA;
      uv *= 0.9;
      uv.x += uPar * 0.05;
      uv += 0.5;
      float s = clamp(uVel * 0.0012, -0.02, 0.02);
      vec3 c = vec3(texture2D(uTex, uv + vec2(s, 0.0)).r, texture2D(uTex, uv).g, texture2D(uTex, uv - vec2(s, 0.0)).b);
      float g = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(g) * 0.5, c, uFocus);
      gl_FragColor = vec4(mix(vec3(0.05, 0.04, 0.04), c, uReady), 1.0);
    }`;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { document.documentElement.classList.add('no-gl'); return; }
  gl.useProgram(prog);
  const U = {};
  ['uRes', 'uCenter', 'uSize', 'uVel', 'uArc', 'uTex', 'uFocus', 'uPar', 'uImgA', 'uBoxA', 'uReady'].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });

  // a 24 x 24 grid per cover, so it can bend
  const G = 24, verts = [], idx = [];
  for (let y = 0; y <= G; y++) for (let x = 0; x <= G; x++) verts.push(x / G, y / G);
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    const i = y * (G + 1) + x;
    idx.push(i, i + 1, i + G + 1, i + 1, i + G + 2, i + G + 1);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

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
  let W = 0, H = 0, dpr = 1, cw = 0, ch = 0, step = 0;
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    cw = Math.min(W * 0.46, 820); ch = cw / 1.6; step = cw * 1.12;
  }

  /* ---------- the title over the middle cover ---------- */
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

  function frame() {
    requestAnimationFrame(frame);
    if (!desktop.matches) return;
    const r = sec.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;           // off screen: nothing to draw
    // left alone for a while, it moves on to the next project by itself
    if (!down && !reduce && ++idle > 330) { idle = 0; tgt = Math.round(tgt / step + 1) * step; }
    const prev = cur;
    cur += (tgt - cur) * (reduce ? 1 : (down ? 0.18 : 0.075));
    vel += ((cur - prev) - vel) * 0.2;

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(U.uRes, W, H);
    gl.uniform1f(U.uVel, Math.max(-60, Math.min(60, vel * 1.4)));
    gl.uniform1f(U.uArc, H * 0.12);

    const L = N * step;
    const mid = mod(Math.round(cur / step), N);
    hover = -1;
    for (let i = 0; i < N; i++) {
      const x = mod(i * step - cur + L / 2, L) - L / 2;        // centre, px from the middle of the screen, wrapped
      if (Math.abs(x) > W * 0.5 + cw) continue;
      const d = Math.abs(x) / step;
      const c = covers[i];
      const k = Math.max(0, 1 - d);
      c.focus += ((i === mid ? 1 : 0) - c.focus) * 0.1;
      if (c.loaded) c.ready = Math.min(1, c.ready + 0.05);
      const sc = 0.78 + 0.22 * k;
      const w = cw * sc, h = ch * sc;
      const nx = x / (W * 0.5);
      const y = -nx * nx * H * 0.12;
      if (mx >= 0 && mx > W / 2 + x - w / 2 && mx < W / 2 + x + w / 2 && my > H / 2 - y - h / 2 && my < H / 2 - y + h / 2) hover = i;
      gl.uniform2f(U.uCenter, x, 0);
      gl.uniform2f(U.uSize, w, h);
      gl.uniform1f(U.uFocus, c.focus);
      gl.uniform1f(U.uPar, Math.max(-1, Math.min(1, x / step)));
      gl.uniform1f(U.uImgA, c.aspect);
      gl.uniform1f(U.uBoxA, w / h);
      gl.uniform1f(U.uReady, c.ready);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, c.tex);
      gl.uniform1i(U.uTex, 0);
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
    }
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

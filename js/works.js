/* WORK on the front page: a row of wide panels, the one in the middle flat and framed, the ones beside it
   bending away towards the edges of the screen as if seen through a wide lens, with colour fringes there.
   Swipe sideways on the trackpad, drag, or use the arrow keys; it loops for ever and moves on by itself when
   left alone. The project's name sits over the middle panel, its type just inside it, the count below.
   Click the middle panel (or any you can see) to open the project.
   Phones get the same row, swiped with a finger; browsers without WebGL get the plain list of cards.
   The section is as tall as the bent panels at the screen's edges, so nothing is cut off.
   The earlier version (covers over a red grid floor) is kept on the branch saved/work-grid-film. */
(() => {
  const sec = document.querySelector('.wg');
  if (!sec) return;
  const links = [...sec.querySelectorAll('.wg__item')];
  const canvas = sec.querySelector('.wg__gl');
  const N = links.length;
  const phone = matchMedia('(max-width: 860px)');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const noGl = () => document.documentElement.classList.add('no-gl');

  // opening a project marks this page #work: the browser's back button then comes back to the work section
  links.forEach((a) => a.addEventListener('click', () => { try { history.replaceState(history.state, '', '#work'); } catch (e) {} }));

  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false });
  if (!gl) { noGl(); return; }

  /* ---------- shaders ---------- */
  // Everything in screen pixels from the centre, y up. The bend: away from the middle each column is
  // stretched vertically about the panels' centre line, more and more towards the edges (uA: where it
  // starts, uK: how strong).
  // The bend is worked out per pixel (in the fragment shader), not per vertex: stretching triangles
  // unevenly made the side panels zigzag along their diagonals. Each panel draws a box tall enough to
  // hold its bent shape; every pixel undoes the bend to find where it lands on the flat panel.
  const VS = `
    attribute vec2 aPos;
    uniform vec2 uRes;
    uniform vec2 uC;          // centre of the panel
    uniform vec2 uS;          // its size, flat
    uniform float uMaxB;      // the most it is stretched anywhere across it
    varying vec2 vP;
    void main() {
      vec2 p = uC + (aPos - 0.5) * vec2(uS.x, uS.y * uMaxB);
      vP = p;
      gl_Position = vec4(p / (uRes * 0.5), 0.0, 1.0);
    }`;
  const FS = `
    precision highp float;
    uniform sampler2D uTex;
    uniform vec2 uRes, uC, uS;
    uniform float uImgA, uBoxA, uFocus, uReady, uVel, uAlpha, uA, uK;
    uniform vec3 uCard;
    varying vec2 vP;
    void main() {
      float nx = vP.x / (uRes.x * 0.5);
      float e = max(abs(nx) - uA, 0.0);
      float b = 1.0 + uK * e * e;
      vec2 vUv = vec2((vP.x - uC.x) / uS.x, (vP.y - uC.y) / (uS.y * b)) + 0.5;
      // soft edges, about a pixel wide
      float ex = (0.5 - abs(vUv.x - 0.5)) * uS.x, ey = (0.5 - abs(vUv.y - 0.5)) * uS.y * b;
      float edgeA = clamp(min(ex, ey) + 0.5, 0.0, 1.0);
      if (edgeA <= 0.0) discard;
      // in focus the screenshot sits inside a coloured card; out of focus it fills the panel
      vec2 pad = vec2(0.157, 0.124) * uFocus;
      vec2 r = (vUv - pad) / (1.0 - 2.0 * pad);
      vec3 c = uCard;
      if (r.x >= 0.0 && r.x <= 1.0 && r.y >= 0.0 && r.y <= 1.0) {
        float boxA = uBoxA * (1.0 - 2.0 * pad.x) / (1.0 - 2.0 * pad.y);
        vec2 uv = r - 0.5;
        if (uImgA > boxA) uv.x *= boxA / uImgA; else uv.y *= uImgA / boxA;
        uv += 0.5;
        // colour fringes grow towards the edges of the screen, and a little with speed
        float edge = smoothstep(uA - 0.1, 1.0, abs(nx));
        float s = edge * 0.014 * sign(nx) + clamp(uVel * 0.0005, -0.006, 0.006);
        vec3 img = vec3(texture2D(uTex, uv + vec2(s, 0.0)).r, texture2D(uTex, uv).g, texture2D(uTex, uv - vec2(s, 0.0)).b);
        c = mix(vec3(0.05, 0.045, 0.045), img, uReady);
      }
      gl_FragColor = vec4(c, uAlpha * edgeA);
    }`;

  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const P = (() => {
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    const u = {};
    ['uRes', 'uC', 'uS', 'uMaxB', 'uA', 'uK', 'uTex', 'uImgA', 'uBoxA', 'uFocus', 'uReady', 'uVel', 'uAlpha', 'uCard']
      .forEach((n) => { u[n] = gl.getUniformLocation(p, n); });
    return { p, u, a: gl.getAttribLocation(p, 'aPos') };
  })();
  if (!P) { noGl(); return; }

  // one quad per panel (the bend happens per pixel)
  const GX = 1, GY = 1, verts = [], idx = [];
  for (let y = 0; y <= GY; y++) for (let x = 0; x <= GX; x++) verts.push(x / GX, y / GY);
  for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) {
    const i = y * (GX + 1) + x;
    idx.push(i, i + 1, i + GX + 1, i + 1, i + GX + 2, i + GX + 1);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  gl.useProgram(P.p);
  gl.enableVertexAttribArray(P.a);
  gl.vertexAttribPointer(P.a, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  /* ---------- panels ---------- */
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  const covers = links.map((a) => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([12, 10, 10, 255]));
    const c = { tex, aspect: 1.6, ready: 0, focus: 0, card: [0.2, 0.19, 0.17] };
    const img = new Image();
    img.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      c.aspect = img.naturalWidth / img.naturalHeight;
      // the card takes a dark, muted version of the screenshot's own colour
      try {
        const k = document.createElement('canvas'); k.width = k.height = 8;
        const x = k.getContext('2d'); x.drawImage(img, 0, 0, 8, 8);
        const d = x.getImageData(0, 0, 8, 8).data; let r = 0, g = 0, b = 0;
        for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
        const n = d.length / 4 * 255, m = (r + g + b) / (3 * n);
        c.card = [r / n, g / n, b / n].map((v) => 0.1 + (v * 0.45 + m * 0.55) * 0.26);
      } catch (e) {}
      c.loaded = true;
    };
    img.src = a.dataset.img;
    return c;
  });

  /* ---------- layout ---------- */
  // the bend starts a little inside the middle panel's edges (A) and stretches the screen's edges EDGE times
  const EDGE = 2.3;
  let W = 0, H = 0, dpr = 1, cw = 0, ch = 0, step = 0, yc = 0, BEND_A = 0.5, BEND_K = 6;
  const ui = sec.querySelector('.wg__ui');
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth;
    const small = phone.matches, wide = small ? 0.8 : 0.6;     // the middle panel's share of the width
    ch = Math.min(W * wide * 0.56, innerHeight * (small ? 0.42 : 0.62));
    cw = ch / 0.56;
    step = cw + Math.max(small ? 14 : 28, W * (small ? 0.04 : 0.03));
    BEND_A = Math.max(0.3, cw / W - 0.1);
    BEND_K = (EDGE - 1) / Math.pow(1 - BEND_A, 2);
    // tall enough for the most-bent edge, plus room for the name above and the count below
    const hpx = `${Math.round(ch * EDGE + (small ? 40 : 60))}px`;
    if (sec.style.height !== hpx) {
      sec.style.height = hpx;
      if (window.ScrollTrigger) requestAnimationFrame(() => ScrollTrigger.refresh());   // the page got longer
    }
    H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    yc = 0;
    // where the panel's edges are, for the title above it and the count below (px from the top)
    ui.style.setProperty('--pt', `${H / 2 - yc - ch / 2}px`);
    ui.style.setProperty('--pb', `${H / 2 - yc + ch / 2}px`);
    ui.style.setProperty('--pw', `${cw}px`);
  }
  const bend = (nx, k) => { const e = Math.max(Math.abs(nx) - BEND_A, 0); return 1 + k * e * e; };

  /* ---------- the entrance: plays whenever the section comes into view ---------- */
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const outE = (v) => 1 - Math.pow(1 - v, 3);
  const ease = (v) => (v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2);
  let intro = reduce ? 1 : 0, playing = reduce, lastT0 = performance.now();
  const INTRO_S = 1.6;
  const live = () => intro > 0.6;

  /* ---------- the title ---------- */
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
      tNum.textContent = `${String(i + 1).padStart(2, '0')}/${String(N).padStart(2, '0')}`;
      tType.textContent = a.dataset.type;
    };
    if (!window.gsap || reduce) { fill(); return; }
    gsap.to([tName, tType], { yPercent: -40 * dir, autoAlpha: 0, duration: 0.2, ease: 'power2.in', overwrite: true, onComplete: () => {
      fill();
      gsap.fromTo([tName, tType], { yPercent: 40 * dir, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.6, ease: 'expo.out', stagger: 0.05 });
    } });
    gsap.fromTo(tNum, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, delay: 0.15, overwrite: true });
  }

  /* ---------- drag, sideways swipe, keys, endless loop ---------- */
  let cur = 0, tgt = 0, vel = 0, mx = -1, my = -1, hover = -1;
  let down = false, moved = 0, lastX = 0, lastT = 0, flick = 0, idle = 0;
  const pill = document.querySelector('.wl__cursor');
  // the pill lives on <body>: inside the work section (which the parallax transforms) "fixed" would be
  // measured from the section instead of the screen, and the pill would drift away from the mouse
  if (pill) document.body.appendChild(pill);
  let cx = -1, cy = -1;                 // last mouse position on screen, to follow the page when it scrolls under a still mouse
  const snap = () => { tgt = Math.round(tgt / step) * step; };
  const local = (e) => { cx = e.clientX; cy = e.clientY; const r = canvas.getBoundingClientRect(); mx = cx - r.left; my = cy - r.top; };

  canvas.addEventListener('pointerdown', (e) => {
    local(e);
    if (e.button !== 0 || !live()) return;
    down = true; moved = 0; lastX = e.clientX; lastT = performance.now(); flick = 0;
    canvas.setPointerCapture(e.pointerId);
    sec.classList.add('is-drag'); if (pill) pill.classList.add('is-drag');
  });
  canvas.addEventListener('pointermove', (e) => {
    local(e);
    if (pill) { pill.style.left = e.clientX + 'px'; pill.style.top = e.clientY + 'px'; }
    if (!down) return;
    const dx = e.clientX - lastX, now = performance.now();
    moved += Math.abs(dx);
    tgt -= dx * 1.4;
    flick = flick * 0.6 + (dx / Math.max(1, now - lastT)) * 0.4;
    lastX = e.clientX; lastT = now; idle = 0;
  });
  const release = () => {
    if (!down) return;
    down = false;
    sec.classList.remove('is-drag'); if (pill) pill.classList.remove('is-drag');
    tgt -= flick * 260;
    snap();
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', (e) => { if (!down || e.pointerType !== 'mouse') { mx = my = -1; cx = cy = -1; } });
  // a tap or click opens the panel under it (worked out here too: on a phone there is no hover first)
  let lastList = [], lastK = 0;
  canvas.addEventListener('click', (e) => {
    if (moved >= 6) return;
    local(e);
    const i = hit(lastList, lastK);
    if (i >= 0) links[i].click();
  });

  // a sideways swipe on the trackpad (or shift + wheel) moves the row; up/down is left to the page
  let wheelT;
  canvas.addEventListener('wheel', (e) => {
    const side = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
    const upDown = e.shiftKey ? 0 : e.deltaY;
    if (Math.abs(side) <= Math.abs(upDown) || !live()) return;
    e.preventDefault();
    tgt += side * (e.deltaMode === 1 ? 32 : 1) * 1.3; idle = 0;
    clearTimeout(wheelT); wheelT = setTimeout(snap, 140);
  }, { passive: false });

  addEventListener('keydown', (e) => {
    const r = sec.getBoundingClientRect();
    if (!live() || r.bottom < innerHeight * 0.3 || r.top > innerHeight * 0.7) return;
    if (e.key === 'ArrowRight') { tgt = Math.round(tgt / step + 1) * step; idle = 0; }
    if (e.key === 'ArrowLeft') { tgt = Math.round(tgt / step - 1) * step; idle = 0; }
  });

  const mod = (n, m) => ((n % m) + m) % m;

  // which panel is under the pointer: undo the bend at the pointer's column first
  function hit(list, k) {
    if (!live() || mx < 0) return -1;
    const X = mx - W / 2, nx = X / (W / 2);
    const Y = (H / 2 - my - yc) / bend(nx, k) + yc;
    let i = -1;
    for (const o of list) if (Math.abs(X - o.x) <= cw / 2 && Math.abs(Y - yc) <= ch / 2) i = o.i;
    return i;
  }

  function frame() {
    requestAnimationFrame(frame);
    const now = performance.now(), dt = Math.min(0.1, (now - lastT0) / 1000);
    lastT0 = now;
    const r = sec.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) {                 // off screen: reset, so it plays in again
      if (!reduce) { intro = 0; playing = false; }
      return;
    }
    const seen = (Math.min(innerHeight, r.bottom) - Math.max(0, r.top)) / Math.min(innerHeight, r.height);
    if (!playing && seen > 0.45) playing = true;
    if (playing) intro = Math.min(1, intro + dt / INTRO_S);

    if (live() && !down && !reduce && hover < 0 && ++idle > 360) { idle = 0; tgt = Math.round(tgt / step + 1) * step; }
    const prev = cur;
    cur += (tgt - cur) * (reduce ? 1 : (down ? 0.2 : 0.08));
    vel += ((cur - prev) - vel) * 0.2;

    // the entrance: the row slides in from the right while the lens bends in
    const k = BEND_K * ease(clamp01(intro / 0.9));
    const L = N * step;
    const mid = mod(Math.round(cur / step), N);
    const list = [];
    for (let i = 0; i < N; i++) {
      let x = mod(i * step - cur + L / 2, L) - L / 2;
      const d = Math.abs(x) / step;
      const t = outE(clamp01((intro - Math.min(d, 2) * 0.1) / 0.7));
      x += (1 - t) * W * 0.9;
      if (x - cw / 2 > W / 2 + 10 || x + cw / 2 < -W / 2 - 10) continue;
      list.push({ i, x, t });
    }

    lastList = list; lastK = k;
    hover = phone.matches ? -1 : hit(list, k);

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const u = P.u;
    gl.uniform2f(u.uRes, W, H);
    gl.uniform1f(u.uA, BEND_A);
    gl.uniform1f(u.uK, k);
    gl.uniform1f(u.uVel, Math.max(-60, Math.min(60, vel * 1.4)));
    gl.uniform2f(u.uS, cw, ch);
    gl.uniform1f(u.uBoxA, cw / ch);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(u.uTex, 0);
    for (const o of list) {
      const c = covers[o.i];
      c.focus += ((o.i === mid ? 1 : 0) - c.focus) * 0.09;
      if (c.loaded) c.ready = Math.min(1, c.ready + 0.05);
      gl.uniform2f(u.uC, o.x, yc);
      gl.uniform1f(u.uMaxB, Math.max(bend((o.x - cw / 2) / (W / 2), k), bend((o.x + cw / 2) / (W / 2), k)) + 0.01);
      gl.uniform1f(u.uFocus, c.focus);
      gl.uniform1f(u.uImgA, c.aspect);
      gl.uniform1f(u.uReady, c.ready);
      gl.uniform1f(u.uAlpha, o.t);
      gl.uniform3f(u.uCard, c.card[0], c.card[1], c.card[2]);
      gl.bindTexture(gl.TEXTURE_2D, c.tex);
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
    }

    // the title comes in after the row
    const tIn = ease(clamp01((intro - 0.45) / 0.55));
    ui.style.opacity = tIn;
    ui.style.transform = `translateY(${(1 - tIn) * 24}px)`;

    canvas.style.cursor = live() ? 'none' : '';
    // the page can move under a still mouse (a jump from the menu, the wheel): keep the hover point in step
    if (cx >= 0) {
      const r = canvas.getBoundingClientRect();
      if (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) { if (!down) { mx = my = -1; cx = cy = -1; } }
      else { mx = cx - r.left; my = cy - r.top; }
    }
    if (pill) {
      const label = down && moved > 6 ? 'Drag' : (hover >= 0 ? 'See project' : 'Drag');
      if (pill.textContent !== label) pill.textContent = label;
      pill.classList.toggle('is-on', mx >= 0 && live());
    }
    setTitle(mid, vel);
  }

  // on phones the canvas is hidden until has-gl is set, so set it before measuring
  document.documentElement.classList.add('has-gl');
  resize();
  // phones fire resize when the address bar slides; only a change of width needs a new layout
  let lastW = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== lastW || !phone.matches) { lastW = innerWidth; resize(); } });
  requestAnimationFrame(frame);
})();

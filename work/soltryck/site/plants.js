/* Soltryck: pressed plants drawn in code. Every specimen is built from a seeded random sequence, so the
   same seed gives the same plant twice: once as a white light mask (what the sun can't reach) and once
   in colour (the real plant lying on the paper). Colours never use the random sequence, so both
   drawings stay identical in shape. */
(() => {
  const TAU = Math.PI * 2;
  const rng = (seed) => () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // a gently bending line from (x, y): returns the points and the angle at each one
  function curve(x, y, ang, len, bend, n) {
    const pts = [{ x, y, a: ang }];
    for (let i = 0; i < n; i++) {
      ang += bend / n;
      x += Math.cos(ang) * len / n;
      y += Math.sin(ang) * len / n;
      pts.push({ x, y, a: ang });
    }
    return pts;
  }
  function stroke(ctx, pts, w) {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
  }
  function tapered(ctx, pts, w0, w1) {
    for (let i = 1; i < pts.length; i++) {
      const t = i / (pts.length - 1);
      ctx.lineWidth = w0 + (w1 - w0) * t;
      ctx.beginPath();
      ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
      ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    }
  }
  function ellipse(ctx, x, y, rx, ry, a) {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(0.3, rx), Math.max(0.3, ry), a, 0, TAU);
    ctx.fill();
  }

  /* fern: a frond of pinnae, each a row of rounded pinnules */
  function frond(ctx, r, x, y, ang, len, depth, bend) {
    const n = depth === 2 ? 17 : 11;
    const pts = curve(x, y, ang, len, bend, n);
    if (depth === 2) tapered(ctx, pts, Math.max(1, len * 0.014), 0.6);
    else stroke(ctx, pts, Math.max(0.5, len * 0.03));
    for (let i = 1; i < n; i++) {
      const p = pts[i], t = i / n;
      const life = Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.95));
      for (const side of [-1, 1]) {
        if (depth === 2) {
          const s = len * 0.3 * life * (1 - t * 0.25) * (0.92 + r() * 0.16);
          if (s < 2) continue;
          frond(ctx, r, p.x, p.y, p.a + side * (0.95 - t * 0.25), s, 1, -side * 0.3 + (r() - 0.5) * 0.15);
        } else {
          const s = len * 0.15 * (1 - t * 0.55) * (0.85 + r() * 0.3);
          const a = p.a + side * 0.8;
          ellipse(ctx, p.x + Math.cos(a) * s * 0.5, p.y + Math.sin(a) * s * 0.5, s * 0.52, s * 0.2, a);
        }
      }
    }
    const tip = pts[n];
    ellipse(ctx, tip.x, tip.y, len * (depth === 2 ? 0.02 : 0.09), len * (depth === 2 ? 0.012 : 0.05), tip.a);
  }

  /* dandelion clock: a stem and a sphere of seeds on fine threads */
  function dandelion(ctx, r, x, y, len, ang) {
    const pts = curve(x, y, ang, len, (r() - 0.5) * 0.5, 30);
    tapered(ctx, pts, len * 0.012, len * 0.007);
    const c = pts[pts.length - 1];
    const R = len * 0.19;
    const gap = r() * TAU, gapW = 0.5 + r() * 0.9;      // the wind took a few
    ctx.lineWidth = Math.max(0.9, R * 0.01);
    for (let k = 0; k < 140; k++) {
      const a = r() * TAU;
      let d = Math.abs(((a - gap + Math.PI) % TAU + TAU) % TAU - Math.PI);
      if (d < gapW * 0.5 && r() < 0.85) continue;
      const rr = R * (0.82 + r() * 0.18);
      const tx = c.x + Math.cos(a) * rr, ty = c.y + Math.sin(a) * rr;
      ctx.beginPath(); ctx.moveTo(c.x + Math.cos(a) * R * 0.1, c.y + Math.sin(a) * R * 0.1); ctx.lineTo(tx, ty); ctx.stroke();
      for (let j = -3; j <= 3; j++) {
        const b = a + j * 0.22;
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + Math.cos(b) * R * 0.13, ty + Math.sin(b) * R * 0.13); ctx.stroke();
      }
    }
    ellipse(ctx, c.x, c.y, R * 0.11, R * 0.11, 0);
  }

  /* grass: a thin stem with a drooping panicle of seed lockets */
  function grass(ctx, r, x, y, len, ang) {
    const pts = curve(x, y, ang, len, (r() - 0.5) * 0.7, 40);
    tapered(ctx, pts, Math.max(0.8, len * 0.006), 0.5);
    ctx.lineWidth = Math.max(1, len * 0.003);
    for (let i = 22; i < 40; i += 1 + Math.floor(r() * 2)) {
      const p = pts[i];
      const side = r() < 0.5 ? -1 : 1;
      const bl = len * (0.03 + r() * 0.07) * (1 - (i - 22) / 26);
      const br = curve(p.x, p.y, p.a + side * (0.5 + r() * 0.5), bl, side * 0.9, 8);
      stroke(ctx, br, ctx.lineWidth);
      const e = br[br.length - 1];
      ellipse(ctx, e.x, e.y, len * 0.016, len * 0.009, e.a);
    }
    const e = pts[pts.length - 1];
    ellipse(ctx, e.x, e.y, len * 0.02, len * 0.01, e.a);
  }

  /* umbel (wild carrot): rays from one point, each ending in a small umbel of florets */
  function umbel(ctx, r, x, y, len, ang) {
    const pts = curve(x, y, ang, len * 0.72, (r() - 0.5) * 0.4, 30);
    tapered(ctx, pts, len * 0.013, len * 0.008);
    const c = pts[pts.length - 1];
    const m = 15;
    for (let k = 0; k < m; k++) {
      const a = c.a + (k / (m - 1) - 0.5) * 2.2 + (r() - 0.5) * 0.08;
      const rl = len * (0.2 + r() * 0.06) * (1 - Math.abs(k / (m - 1) - 0.5) * 0.4);
      const ray = curve(c.x, c.y, a, rl, (c.a - a) * 0.5, 10);
      stroke(ctx, ray, Math.max(1.3, len * 0.005));
      const e = ray[ray.length - 1];
      for (let j = 0; j < 12; j++) {
        const b = e.a + (j / 11 - 0.5) * 2.4;
        const fl = len * 0.04 * (0.8 + r() * 0.4);
        const fx = e.x + Math.cos(b) * fl, fy = e.y + Math.sin(b) * fl;
        ctx.lineWidth = Math.max(1, len * 0.0024);
        ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(fx, fy); ctx.stroke();
        ellipse(ctx, fx, fy, Math.max(1.4, len * 0.009), Math.max(1.4, len * 0.009), 0);
      }
    }
  }

  /* sprig: alternate leaves, with veins the light shines through */
  function leaf(ctx, x, y, a, L, W, style) {
    const c = Math.cos(a), s = Math.sin(a);
    const P = (u, v) => [x + c * u - s * v, y + s * u + c * v];
    ctx.beginPath();
    ctx.moveTo(...P(0, 0));
    ctx.bezierCurveTo(...P(L * 0.25, W), ...P(L * 0.7, W * 0.9), ...P(L, 0));
    ctx.bezierCurveTo(...P(L * 0.7, -W * 0.9), ...P(L * 0.25, -W), ...P(0, 0));
    ctx.fill();
    ctx.save();
    if (style.mode === 'mask') ctx.globalCompositeOperation = 'destination-out';
    else ctx.strokeStyle = style.vein;
    ctx.lineWidth = Math.max(0.5, W * 0.06);
    ctx.beginPath(); ctx.moveTo(...P(L * 0.04, 0)); ctx.lineTo(...P(L * 0.92, 0)); ctx.stroke();
    ctx.lineWidth = Math.max(0.4, W * 0.035);
    for (let i = 1; i < 7; i++) {
      const u = L * (0.08 + i * 0.12);
      for (const sd of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(...P(u, 0)); ctx.lineTo(...P(u + L * 0.12, sd * W * 0.62 * Math.sin(Math.PI * u / L))); ctx.stroke();
      }
    }
    ctx.restore();
  }
  function sprig(ctx, r, x, y, len, ang, style) {
    const pts = curve(x, y, ang, len, (r() - 0.5) * 0.8, 24);
    tapered(ctx, pts, len * 0.012, len * 0.004);
    for (let i = 3; i <= 24; i += 3) {
      const p = pts[i], t = i / 24;
      const side = (i / 3) % 2 ? 1 : -1;
      const L = len * 0.24 * (1 - t * 0.45) * (0.9 + r() * 0.2);
      leaf(ctx, p.x, p.y, p.a + side * (0.7 + r() * 0.3), L, L * 0.34, style);
    }
    const e = pts[24];
    leaf(ctx, e.x, e.y, e.a, len * 0.12, len * 0.04, style);
  }

  const KINDS = {
    fern: (ctx, r, x, y, len, ang) => frond(ctx, r, x, y, ang, len, 2, (r() - 0.5) * 0.6),
    dandelion, grass, umbel, sprig,
  };
  const REAL = {
    fern: ['#4d5a2b', '#3f4c24'], dandelion: ['#8a8466', '#77724f'], grass: ['#9a8a55', '#857549'],
    umbel: ['#6b6a3c', '#5a5a31'], sprig: ['#56622f', '#4a5427'],
  };

  // one specimen: kind, base point (0..1 of the sheet), length (of the short side) and angle
  function draw(ctx, w, h, list, seed, style) {
    const r = rng(seed);
    const S = Math.min(w, h);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    list.forEach((sp, i) => {
      const col = style.mode === 'mask' ? '#fff' : REAL[sp.k][i % 2];
      ctx.fillStyle = col;
      ctx.strokeStyle = col;
      KINDS[sp.k](ctx, r, sp.x * w, sp.y * h, sp.l * S, sp.a, { ...style, vein: 'rgba(230,225,180,.55)' });
    });
    ctx.restore();
  }

  // arrangements
  function hero(seed, w, h) {
    const r = rng(seed * 7 + 1);
    const wide = w / h > 1;
    const j = (v, d) => v + (r() - 0.5) * d;
    const UP = -Math.PI / 2, DOWN = Math.PI / 2;
    if (!wide) {
      // phones: everything grows up from the bottom, the title sits at the top
      return [
        { k: 'fern', x: j(0.9, 0.08), y: 1.05, l: j(1.15, 0.1), a: UP - j(0.3, 0.1) },
        { k: 'dandelion', x: j(0.3, 0.1), y: 1.03, l: j(0.95, 0.1), a: UP + j(0.15, 0.1) },
        { k: 'grass', x: j(0.55, 0.15), y: 1.02, l: j(1.2, 0.15), a: UP + j(0, 0.3) },
        { k: 'umbel', x: j(0.08, 0.06), y: 1.03, l: j(0.9, 0.1), a: UP + j(0.25, 0.1) },
        { k: 'sprig', x: 1.04, y: j(0.62, 0.08), l: j(0.55, 0.08), a: Math.PI + j(0.35, 0.2) },
      ];
    }
    return [
      { k: 'fern', x: j(0.99, 0.03), y: 1.06, l: j(1.02, 0.08), a: UP - j(0.55, 0.12) },
      { k: 'fern', x: j(0.5, 0.06), y: -0.06, l: j(0.62, 0.08), a: DOWN - j(0.45, 0.15) },
      { k: 'dandelion', x: j(0.72, 0.05), y: 1.03, l: j(0.82, 0.06), a: UP + j(0.05, 0.1) },
      { k: 'umbel', x: j(0.36, 0.04), y: -0.05, l: j(0.6, 0.05), a: DOWN - j(0.05, 0.1) },
      { k: 'grass', x: j(0.86, 0.05), y: 1.02, l: j(1.0, 0.1), a: UP + j(-0.1, 0.15) },
      { k: 'grass', x: j(0.6, 0.05), y: 1.02, l: j(0.95, 0.1), a: UP + j(0.28, 0.12) },
      { k: 'sprig', x: -0.03, y: j(0.14, 0.05), l: j(0.5, 0.05), a: j(0.25, 0.15) },
    ];
  }
  // one specimen centred on the sheet, the way Anna Atkins laid out her algae
  function single(kind, seed) {
    const r = rng(seed * 13 + 5);
    const base = { fern: [0.5, 0.95, 1.18], dandelion: [0.5, 0.96, 1.0], grass: [0.46, 0.96, 1.15], umbel: [0.5, 0.96, 1.1], sprig: [0.5, 0.95, 1.12] }[kind];
    const list = [{ k: kind, x: base[0] + (r() - 0.5) * 0.08, y: base[1], l: base[2], a: -Math.PI / 2 + (r() - 0.5) * 0.2 }];
    if (kind === 'grass') list.push({ k: 'grass', x: base[0] + 0.12, y: base[1], l: base[2] * 0.85, a: -Math.PI / 2 + 0.15 });
    return list;
  }

  window.Plants = { draw, hero, single, rng };
})();

(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const root = document.documentElement;
  const qs = new URLSearchParams(location.search);
  const SHOT = qs.has('shot');                       // still frames for the case study screenshots
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const DPR = Math.min(window.devicePixelRatio || 1, innerWidth > 1600 ? 1.25 : 1.5);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const t0 = performance.now();
  const clock = () => (SHOT ? Number(qs.get('t') || 14) : (performance.now() - t0) / 1000);
  const SANS = '"Helvetica Now Display", "Helvetica Neue", Helvetica, Arial, sans-serif';
  const MONO = '"IBM Plex Mono", Menlo, monospace';

  /* ---------------- SOUND ----------------
     A low drone that follows the mouse, and a ping for every click, quantised to a pentatonic scale
     and fed through an echo. Nothing plays until the visitor chooses "Enter with sound". */
  const Sound = {
    ctx: null, on: false,
    init() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = this.ctx = new AC();
      this.master = c.createGain(); this.master.gain.value = 0; this.master.connect(c.destination);
      this.delay = c.createDelay(2); this.delay.delayTime.value = 0.36;
      const fb = c.createGain(); fb.gain.value = 0.42;
      const wet = c.createGain(); wet.gain.value = 0.5;
      this.delay.connect(fb); fb.connect(this.delay); this.delay.connect(wet); wet.connect(this.master);
      this.filter = c.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 420; this.filter.Q.value = 6;
      const dg = c.createGain(); dg.gain.value = 0.11;
      this.filter.connect(dg); dg.connect(this.master);
      this.drone = [55, 55.35, 110.2].map((f, i) => {
        const o = c.createOscillator(); o.type = i === 2 ? 'triangle' : 'sine'; o.frequency.value = f;
        o.connect(this.filter); o.start(); return o;
      });
    },
    set(on) {
      this.on = on;
      root.classList.toggle('is-sound', on);
      $('.bar__label').textContent = on ? 'Sound on' : 'Sound off';
      $('.bar__sound').setAttribute('aria-pressed', on);
      if (on) this.init();
      if (!this.ctx) return;
      if (on && this.ctx.state === 'suspended') this.ctx.resume();
      this.master.gain.setTargetAtTime(on ? 0.8 : 0, this.ctx.currentTime, 0.4);
    },
    move(x, y) {
      if (!this.ctx || !this.on) return;
      const t = this.ctx.currentTime;
      this.filter.frequency.setTargetAtTime(160 + (1 - y) * 900, t, 0.2);
      this.drone[1].frequency.setTargetAtTime(55 + x * 1.2, t, 0.3);
    },
    hz(y) {
      const scale = [0, 2, 4, 7, 9];
      const step = Math.round((1 - y) * 14);
      const semis = Math.floor(step / 5) * 12 + scale[step % 5];
      return 196 * Math.pow(2, semis / 12);
    },
    ping(y, amp = 1) {
      if (!this.ctx || !this.on) return;
      const c = this.ctx, t = c.currentTime, f = this.hz(y);
      [1, 2.01].forEach((m, i) => {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.value = f * m;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime((i ? 0.06 : 0.22) * amp, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
        o.connect(g); g.connect(this.master); g.connect(this.delay);
        o.start(t); o.stop(t + 2.7);
      });
    },
  };

  /* ---------------- SMOOTH SCROLL ---------------- */
  let lenis = null;
  if (window.gsap && window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);
  if (!SHOT && !reduce && window.Lenis) {
    lenis = new Lenis({ duration: 1.2, easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)) });
    lenis.on('scroll', () => window.ScrollTrigger && ScrollTrigger.update());
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    lenis.stop();
  }
  $$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
    const el = $(a.getAttribute('href'));
    if (!el) return;
    e.preventDefault();
    lenis ? lenis.scrollTo(el, { duration: 1.8 }) : el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  }));

  /* ---------------- HERO: the living poster ---------------- */
  const heroCanvas = $('.hero__gl');
  const hero = Halftone.create(heroCanvas);
  const H = {
    mouse: [0.62, 0.42], target: [0.62, 0.42], vel: 0, rings: [], zoom: 1, textAmt: 1, visible: true, lastRing: 0,
  };
  const word = (ctx, w, h) => {
    const narrow = w / h < 0.85;
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'alphabetic';
    if ('filter' in ctx) ctx.filter = `blur(${Math.round(3 * DPR)}px)`;
    if (narrow) {
      const size = w * 0.5;
      ctx.font = `700 ${size}px ${SANS}`;
      const fs = size * (w * 0.9) / Math.max(ctx.measureText('RESO').width, ctx.measureText('NANS').width);
      ctx.font = `700 ${fs}px ${SANS}`;
      ['RESO', 'NANS'].forEach((s, i) => ctx.fillText(s, w * 0.05, h * 0.6 + i * fs * 0.82));
    } else {
      ctx.font = `700 ${w * 0.2}px ${SANS}`;
      const m = ctx.measureText('RESONANS');
      const fs = w * 0.2 * (w * 0.95) / m.width;
      ctx.font = `700 ${fs}px ${SANS}`;
      try { ctx.letterSpacing = `${-0.04 * fs}px`; } catch (e) {}
      const m2 = ctx.measureText('RESONANS');
      ctx.fillText('RESONANS', (w - m2.width) / 2, h * 0.9);
    }
  };
  function sizeHero() {
    if (!hero) return;
    hero.size(heroCanvas.clientWidth, heroCanvas.clientHeight, DPR);
    hero.text(word);
  }

  if (hero) {
    const stick = $('.hero__stick');
    const toN = (e) => {
      const r = stick.getBoundingClientRect();
      return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
    };
    stick.addEventListener('pointermove', (e) => {
      H.target = toN(e);
      Sound.move(H.target[0], H.target[1]);
    });
    stick.addEventListener('pointerdown', (e) => {
      const [x, y] = toN(e);
      H.rings.push([x, y, clock(), 0.95]);
      H.lastRing = clock();
      Sound.ping(y);
      if (window.gsap) gsap.fromTo('.cursor', { scale: 0.6 }, { scale: 1, duration: 0.8, ease: 'elastic.out(1, 0.4)' });
    });
    new IntersectionObserver(([en]) => { H.visible = en.isIntersecting; }, { rootMargin: '100px' }).observe(stick);

    const ro = { f: $('.ro-f'), x: $('.ro-x'), y: $('.ro-y'), p: $('.ro-p') };
    let lastRo = 0;
    const draw = () => {
      const t = clock();
      const px = H.mouse[0], py = H.mouse[1];
      H.mouse[0] += (H.target[0] - H.mouse[0]) * 0.08;
      H.mouse[1] += (H.target[1] - H.mouse[1]) * 0.08;
      const v = Math.hypot(H.mouse[0] - px, H.mouse[1] - py) * 1000;
      H.vel += (v - H.vel) * 0.1;
      // when nobody plays, the poster plays itself
      if (!SHOT && t - H.lastRing > 3.2) {
        H.lastRing = t;
        const y = 0.2 + Math.random() * 0.6;
        H.rings.push([0.15 + Math.random() * 0.7, y, t, 0.7]);
        Sound.ping(y, 0.35);
      }
      H.rings = H.rings.filter((r) => t - r[2] < 5);
      const m = clamp(H.vel * 0.5, 0, 9);
      hero.draw({
        time: t, mouse: H.mouse, rings: H.rings, pitch: innerWidth < 860 ? 7 : 9, zoom: H.zoom, textAmt: H.textAmt,
        mis: [2 + m, -1 - m * 0.6], k: 44, mode: 0, seed: 1.3,
      });
      if (t - lastRo > 0.08) {
        lastRo = t;
        ro.f.textContent = String(Math.round(Sound.hz(H.mouse[1]))).padStart(3, '0');
        ro.x.textContent = H.mouse[0].toFixed(2);
        ro.y.textContent = (1 - H.mouse[1]).toFixed(2);
        ro.p.textContent = Math.round((innerWidth < 860 ? 7 : 9) * H.zoom);
      }
    };
    H.draw = draw;
  }

  /* scroll through the hero: zoom into the print until the dots are huge, then the statement appears */
  function heroScroll() {
    if (!window.ScrollTrigger || !hero) return;
    const lines = $$('.st > span');
    ScrollTrigger.create({
      trigger: '.hero', start: 'top top', end: 'bottom bottom', scrub: true,
      onUpdate: (st) => {
        const p = st.progress;
        H.zoom = 1 + Math.pow(p, 1.6) * 8;
        H.textAmt = 1 - clamp(p / 0.4, 0, 1);
        if (reduce || SHOT) H.draw && H.draw();
      },
    });
    const tl = gsap.timeline({ scrollTrigger: { trigger: '.hero', start: '35% top', end: '62% top', scrub: true } });
    tl.to(lines, { yPercent: -110, stagger: 0.25, ease: 'none' });
    gsap.to(['.hero__meta', '.hero__scroll'], { autoAlpha: 0, scrollTrigger: { trigger: '.hero', start: '5% top', end: '25% top', scrub: true } });
  }

  /* ---------------- BAKED PRINTS (works list, the poster) ---------------- */
  const bakeCanvas = document.createElement('canvas');
  const baker = Halftone.create(bakeCanvas, { preserve: true });
  const MODE_K = [46, 40, 38, 30, 40, 60];
  const MODE_NAME = ['Interference', 'Standing wave', 'Spiral', 'Static', 'Low tide', 'Echo'];
  function bake(w, h, u, textFn) {
    baker.size(w, h, 1);
    baker.text(textFn || null);
    baker.draw(u);
    return bakeCanvas;
  }

  const works = $$('.work');
  function bakeWorks() {
    if (!baker) return;
    works.forEach((li, i) => {
      const mode = Number(li.dataset.mode), seed = Number(li.dataset.seed);
      const no = String(i + 1).padStart(2, '0');
      bake(560, 700, {
        time: seed * 2.1, mode, seed, k: MODE_K[mode] * 0.9, pitch: 10, zoom: 1, inkA: li.dataset.a, inkB: li.dataset.b,
        mouse: [0.3 + (seed % 5) * 0.1, 0.35 + (seed % 3) * 0.12], mis: [3, -2], textAmt: 1,
        rings: [[0.5, 0.42, seed * 2.1 - 0.9, 0.9]],
      }, (ctx, w, h) => {
        ctx.fillStyle = '#fff';
        if ('filter' in ctx) ctx.filter = 'blur(3px)';
        ctx.font = `700 ${w * 0.62}px ${SANS}`;
        try { ctx.letterSpacing = `${-0.05 * w * 0.62}px`; } catch (e) {}
        ctx.fillText(no, w * 0.04, h * 0.96);
      });
      li.dataset.img = bakeCanvas.toDataURL('image/jpeg', 0.9);
    });
  }

  function worksHover() {
    const fl = $('.works__float');
    const [ia, ib] = $$('img', fl);
    let front = ia, back = ib, cur = null;
    if (!window.gsap || !fine) return;
    const xTo = gsap.quickTo(fl, 'x', { duration: 0.7, ease: 'power3' });
    const yTo = gsap.quickTo(fl, 'y', { duration: 0.7, ease: 'power3' });
    const rTo = gsap.quickTo(fl, 'rotation', { duration: 0.9, ease: 'power3' });
    let lx = 0;
    addEventListener('pointermove', (e) => {
      xTo(e.clientX - fl.offsetWidth * 0.5);
      yTo(e.clientY - fl.offsetHeight * 0.55);
      rTo(clamp((e.clientX - lx) * 0.4, -8, 8));
      lx = e.clientX;
    });
    works.forEach((li) => li.addEventListener('pointerenter', () => {
      if (cur === li) return;
      cur = li;
      back.src = li.dataset.img;
      [front, back] = [back, front];
      gsap.set(front, { zIndex: 2 });
      gsap.set(back, { zIndex: 1 });
      gsap.fromTo(front, { clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0% 0 0 0)', duration: 0.7, ease: 'expo.out' });
      gsap.to(fl, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.8, ease: 'expo.out' });
      Sound.ping(1 - (works.indexOf(li) / works.length) * 0.8, 0.5);
    }));
    $('.works__list').addEventListener('pointerleave', () => {
      cur = null;
      gsap.to(fl, { clipPath: 'inset(50% 50% 50% 50%)', duration: 0.6, ease: 'expo.inOut' });
    });
  }

  /* ---------------- PRINT YOUR NAME ---------------- */
  const INKS = [
    ['#1f3fff', '#ff3ea5', 'Blue + Fluo Pink'], ['#00838a', '#ff7477', 'Teal + Fluo Orange'],
    ['#765ba7', '#ffe800', 'Purple + Yellow'], ['#1f3fff', '#ffe800', 'Blue + Yellow'],
    ['#ff3ea5', '#00838a', 'Fluo Pink + Teal'], ['#14120f', '#ff3ea5', 'Black + Fluo Pink'],
  ];
  const hashStr = (s) => {
    let h = 2166136261;
    for (const ch of s) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };
  const rnd = (seed) => () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  const poster = $('.print__poster');
  const pctx = poster.getContext('2d');
  let posterName = '';
  function printPoster(raw, animate) {
    if (!baker) return;
    const name = (raw || '').trim().slice(0, 18) || 'Resonans';
    posterName = name;
    const h = hashStr(name.toLowerCase());
    const r = rnd(h);
    const mode = h % 6, ink = INKS[(h >>> 3) % INKS.length];
    const hz = 40 + (h % 900);
    const W = poster.width, Hh = poster.height;
    const up = name.toUpperCase();
    bake(W, Hh, {
      time: r() * 40, mode, seed: r() * 6, k: MODE_K[mode] * (0.8 + r() * 0.5), pitch: 13, zoom: 1,
      inkA: ink[0], inkB: ink[1], mouse: [0.2 + r() * 0.6, 0.2 + r() * 0.5], mis: [3 + r() * 3, -2 - r() * 2], textAmt: 1,
    }, (ctx, w, hgt) => {
      ctx.fillStyle = '#fff';
      if ('filter' in ctx) ctx.filter = 'blur(4px)';
      const lines = up.length > 9 && up.includes(' ') ? up.split(/\s+/).slice(0, 3) : [up];
      let fs = w * 0.3;
      ctx.font = `700 ${fs}px ${SANS}`;
      const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
      fs = Math.min(hgt * 0.32 / lines.length * 1.4, fs * (w * 0.88) / widest);
      ctx.font = `700 ${fs}px ${SANS}`;
      try { ctx.letterSpacing = `${-0.045 * fs}px`; } catch (e) {}
      lines.forEach((l, i) => ctx.fillText(l, w * 0.06, hgt * 0.2 + fs * 0.8 + i * fs * 0.84));
    });

    // typography on top, like labels pasted on the print
    pctx.drawImage(bakeCanvas, 0, 0);
    const label = (txt, x, y, size, opts = {}) => {
      pctx.font = `${opts.weight || 400} ${size}px ${opts.font || MONO}`;
      const lines = txt.split('\n');
      lines.forEach((l, i) => {
        const w = pctx.measureText(l).width;
        const ly = y + i * size * 1.3;
        const lx = opts.right ? x - w : x;
        pctx.fillStyle = '#f2eee4';
        pctx.fillRect(lx - size * 0.35, ly - size * 1.0, w + size * 0.7, size * 1.32);
        pctx.fillStyle = '#14120f';
        pctx.fillText(l, lx, ly);
      });
    };
    const m = 56;
    label('RESONANS®\nAN EXHIBITION OF SOUND ART', m, m + 22, 22);
    label(`NO. ${String(h % 10000).padStart(4, '0')}\nEDITION 1/∞`, W - m, m + 22, 22, { right: true });
    label('HAMNHALLEN, MALMÖ\n12.03 — 24.05.2027', m, Hh - m - 30, 22);
    label(`${MODE_NAME[mode].toUpperCase()}\n${hz} HZ`, W - m, Hh - m - 30, 22, { right: true });
    label(`Printed for ${name}`, m, Hh * 0.66, 40, { font: SANS, weight: 500 });

    $('.ps-ed').textContent = `${String(h % 10000).padStart(4, '0')} / ∞`;
    $('.ps-ink').textContent = ink[2];
    $('.ps-mode').textContent = MODE_NAME[mode];
    $('.ps-hz').textContent = `${hz} Hz`;
    if (animate && window.gsap && !reduce) {
      gsap.fromTo(poster, { clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0% 0)', duration: 1.4, ease: 'expo.inOut' });
    }
  }
  const input = $('#pname');
  let deb;
  input.addEventListener('input', () => { clearTimeout(deb); deb = setTimeout(() => printPoster(input.value), 220); });
  $('.print__form').addEventListener('submit', (e) => {
    e.preventDefault();
    printPoster(input.value, true);
    if (Sound.on) [0.2, 0.45, 0.7].forEach((y, i) => setTimeout(() => Sound.ping(y, 0.7), i * 140));
  });
  $('[data-download]').addEventListener('click', () => {
    poster.toBlob((b) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = `resonans-${posterName.toLowerCase().replace(/[^a-z0-9åäö]+/gi, '-')}.png`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
  });
  // the poster leans towards the mouse
  if (fine && window.gsap) {
    const sec = $('.print');
    const rx = gsap.quickTo(poster, 'rotationX', { duration: 1, ease: 'power3' });
    const ry = gsap.quickTo(poster, 'rotationY', { duration: 1, ease: 'power3' });
    sec.addEventListener('pointermove', (e) => {
      const b = sec.getBoundingClientRect();
      ry(((e.clientX - b.left) / b.width - 0.5) * 14);
      rx(-((e.clientY - b.top) / b.height - 0.5) * 10);
    });
    sec.addEventListener('pointerleave', () => { rx(0); ry(0); });
  }

  /* ---------------- FOOTER: the name once more, as a low tide ---------------- */
  const footCanvas = $('.foot__gl');
  const foot = Halftone.create(footCanvas);
  const F = { visible: false, mouse: [0.5, 0.5], target: [0.5, 0.5] };
  function sizeFoot() {
    if (!foot) return;
    foot.size(footCanvas.clientWidth, footCanvas.clientHeight, DPR);
    foot.text((ctx, w, h) => {
      ctx.fillStyle = '#fff';
      if ('filter' in ctx) ctx.filter = `blur(${Math.round(3 * DPR)}px)`;
      const narrow = w / h < 0.85;
      const s = narrow ? 'RESO\nNANS' : 'RESONANS';
      const lines = s.split('\n');
      ctx.font = `700 ${w * 0.2}px ${SANS}`;
      const mw = Math.max(...lines.map((l) => ctx.measureText(l).width));
      const fs = w * 0.2 * (w * 0.95) / mw;
      ctx.font = `700 ${fs}px ${SANS}`;
      try { ctx.letterSpacing = `${-0.04 * fs}px`; } catch (e) {}
      lines.forEach((l, i) => ctx.fillText(l, w * 0.03, h * 0.55 + fs * 0.35 - (lines.length - 1) * fs * 0.4 + i * fs * 0.8));
    });
  }
  if (foot) {
    new IntersectionObserver(([en]) => { F.visible = en.isIntersecting; }, { rootMargin: '100px' }).observe(footCanvas);
    footCanvas.parentElement.addEventListener('pointermove', (e) => {
      const b = footCanvas.getBoundingClientRect();
      F.target = [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height];
    });
  }
  const drawFoot = () => {
    F.mouse[0] += (F.target[0] - F.mouse[0]) * 0.06;
    F.mouse[1] += (F.target[1] - F.mouse[1]) * 0.06;
    foot.draw({ time: clock(), mode: 4, seed: 2 + F.mouse[0] * 2, k: 34 + F.mouse[1] * 20, pitch: innerWidth < 860 ? 7 : 9, inkA: '#1f3fff', inkB: '#ff3ea5', mouse: F.mouse, mis: [3, -2] });
  };

  /* ---------------- INTRO: words light up as you read ---------------- */
  function introWords() {
    const p = $('.intro__big');
    p.innerHTML = p.textContent.split(' ').map((w) => `<span class="w">${w}</span>`).join(' ');
    if (!window.gsap || SHOT || reduce) return;
    gsap.fromTo($$('.w', p), { opacity: 0.14 }, {
      opacity: 1, stagger: 0.1, ease: 'none',
      scrollTrigger: { trigger: p, start: 'top 80%', end: 'bottom 45%', scrub: true },
    });
  }

  /* ---------------- CURSOR ---------------- */
  const cur = $('.cursor');
  if (fine && window.gsap) {
    const cx = gsap.quickTo(cur, 'x', { duration: 0.35, ease: 'power3' });
    const cy = gsap.quickTo(cur, 'y', { duration: 0.35, ease: 'power3' });
    addEventListener('pointermove', (e) => {
      cx(e.clientX); cy(e.clientY);
      const inHero = e.target.closest('.hero') && H.textAmt > 0.02;
      const inWorks = e.target.closest('.work');
      cur.classList.toggle('is-big', !!inHero);
      cur.classList.toggle('is-hidden', !!inWorks);
    });
  }

  /* ---------------- LOOP ---------------- */
  function loop() {
    if (H.draw && H.visible) H.draw();
    if (foot && F.visible) drawFoot();
    if (!reduce) requestAnimationFrame(loop);
  }

  /* ---------------- GATE + START ---------------- */
  const gate = $('.gate');
  const enter = (withSound) => {
    if (gate.classList.contains('is-gone')) return;
    gate.classList.add('is-gone');
    Sound.set(withSound);
    lenis && lenis.start();
    if (!window.gsap || reduce) { gate.remove(); return; }
    // the print comes off the press: a burst of rings from the middle
    const t = clock();
    H.rings.push([0.5, 0.55, t, 1], [0.3, 0.4, t + 0.25, 0.8], [0.72, 0.62, t + 0.5, 0.8]);
    H.lastRing = t + 1;
    if (withSound) [0.55, 0.4, 0.62].forEach((y, i) => setTimeout(() => Sound.ping(y, 0.8), i * 250));
    gsap.to(gate, { clipPath: 'inset(0 0 100% 0)', duration: 1.3, ease: 'expo.inOut', onComplete: () => gate.remove() });
    gsap.from(['.bar', '.hero__meta', '.hero__readout', '.hero__scroll'], { autoAlpha: 0, y: -10, duration: 1.2, ease: 'expo.out', stagger: 0.08, delay: 0.7 });
  };
  $$('.gate__btn').forEach((b) => b.addEventListener('click', () => enter(b.dataset.sound === '1')));
  $('.bar__sound').addEventListener('click', () => Sound.set(!Sound.on));

  const fontsReady = document.fonts ? Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 2500))]) : Promise.resolve();
  fontsReady.then(() => {
    sizeHero(); sizeFoot();
    bakeWorks();
    printPoster(input.value);
    introWords();
    heroScroll();
    worksHover();
    addEventListener('resize', () => { sizeHero(); sizeFoot(); window.ScrollTrigger && ScrollTrigger.refresh(); });
    if (SHOT) {
      if (qs.has('gate')) { $('.gate__num').textContent = '100'; gate.classList.add('is-ready'); return; }
      gate.remove();
      // headless screenshots lose the picture when the page scrolls, so show only the one section
      const sel = qs.get('shot');
      $$('main > section, footer').forEach((s) => { s.style.display = s.matches(sel) ? '' : 'none'; });
      const off = Number(qs.get('off') || 0);
      document.body.style.marginTop = `${-off * innerHeight}px`;
      if (window.ScrollTrigger) ScrollTrigger.getAll().forEach((t) => t.kill());
      sizeHero(); sizeFoot();
      F.visible = true;
      if (qs.has('name')) { input.value = qs.get('name'); printPoster(input.value); }
      if (qs.has('poster')) {
        const st = document.createElement('style');
        st.textContent = '.bar,.print__copy,.cursor{display:none!important}.print{display:block;min-height:0;padding:0}'
          + '.print__poster{width:100vw!important;height:100vh!important;box-shadow:none}';
        document.head.appendChild(st);
      }
      if (qs.has('zoom')) {
        H.zoom = Number(qs.get('zoom'));
        H.textAmt = 0;
        $$('.hero__meta, .hero__scroll').forEach((e) => { e.style.visibility = 'hidden'; });
        $$('.st > span').forEach((e) => { e.style.transform = 'none'; });
      }
      const hover = qs.get('hover');
      if (hover != null) {
        const li = works[Number(hover)];
        const fl = $('.works__float');
        const b = li.getBoundingClientRect();
        $('img', fl).src = li.dataset.img;
        li.classList.add('is-hover');
        Object.assign(fl.style, { clipPath: 'none', transform: `translate(${innerWidth * 0.58}px, ${b.top - fl.offsetHeight * 0.4}px) rotate(-4deg)` });
      }
      H.rings = [[0.3, 0.45, 12.6, 0.9], [0.7, 0.6, 13.1, 0.8]];
      loop();
      return;
    }
    loop();
    // the counter runs while everything is printed, then the choice appears
    const num = $('.gate__num');
    const c = { v: 0 };
    if (!window.gsap) { gate.classList.add('is-ready'); return; }
    gsap.to(c, {
      v: 100, duration: reduce ? 0.01 : 2.2, ease: 'power2.inOut',
      onUpdate: () => { num.textContent = String(Math.round(c.v)).padStart(3, '0'); },
      onComplete: () => gate.classList.add('is-ready'),
    });
  });
})();

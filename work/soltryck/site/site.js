(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const root = document.documentElement;
  const qs = new URLSearchParams(location.search);
  const SHOT = qs.has('shot');                 // still frames for the case study screenshots
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const SERIF = '"Instrument Serif", "Times New Roman", serif';
  const hasGsap = !!window.gsap;
  if (hasGsap && window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);

  /* ---------------- SMOOTH SCROLL ---------------- */
  let lenis = null;
  if (!SHOT && !reduce && window.Lenis && hasGsap) {
    lenis = new Lenis({ duration: 1.15, easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)) });
    lenis.on('scroll', () => { window.ScrollTrigger && ScrollTrigger.update(); });
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  $$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
    const el = $(a.getAttribute('href'));
    if (!el) return;
    e.preventDefault();
    lenis ? lenis.scrollTo(el, { duration: 1.6 }) : el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  }));

  /* ---------------- offscreen helpers ---------------- */
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  // white plants on black, a little soft: what the sun can't reach
  function drawMask(c, list, seed, extra) {
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, c.width, c.height);
    const tmp = mk(c.width, c.height);
    const t = tmp.getContext('2d');
    Plants.draw(t, c.width, c.height, list, seed, { mode: 'mask' });
    if (extra) extra(t, c.width, c.height);
    if ('filter' in ctx) ctx.filter = `blur(${Math.max(0.6, c.width / 1400)}px)`;
    ctx.drawImage(tmp, 0, 0);
    ctx.filter = 'none';
    return c;
  }
  // even exposure with a little falloff towards the edges, like real sun through glass
  function evenExposure(c, level) {
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(c.width * 0.45, c.height * 0.4, 0, c.width * 0.5, c.height * 0.5, Math.hypot(c.width, c.height) * 0.6);
    const v = (k) => `rgb(${k},${k},${k})`;
    g.addColorStop(0, v(Math.round(255 * level)));
    g.addColorStop(1, v(Math.round(255 * level * 0.72)));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, c.width, c.height);
    return c;
  }

  /* ---------------- BAKED SHEETS (process, prints, footer) ---------------- */
  const bakeCanvas = mk(2, 2);
  const baker = Cyanotype.create(bakeCanvas, { preserve: true });
  function bake(w, h, o) {
    const mask = drawMask(mk(w / 2, h / 2), o.list || [], o.seed || 1, o.extra);
    const exp = evenExposure(mk(w / 2, h / 2), o.exp || 0);
    baker.size(w, h, 1);
    baker.mask(mask);
    baker.exposure(exp);
    baker.draw({ wash: o.wash || 0, seed: o.seed || 1, border: o.border || 0, time: 3 });
    const out = mk(w, h);
    const ctx = out.getContext('2d');
    ctx.drawImage(bakeCanvas, 0, 0);
    if (o.overlay) {
      const pl = mk(w, h);
      Plants.draw(pl.getContext('2d'), w, h, o.list, o.seed, { mode: 'real' });
      ctx.shadowColor = 'rgba(40,36,10,.35)';
      ctx.shadowBlur = w / 120;
      ctx.shadowOffsetX = w / 500;
      ctx.shadowOffsetY = w / 200;
      ctx.drawImage(pl, 0, 0);
    }
    return out.toDataURL('image/jpeg', 0.9);
  }

  /* ---------------- HERO: you are the sun ---------------- */
  const hero = $('.hero');
  const glCanvas = $('.hero__gl');
  const plantCanvas = $('.hero__plants');
  const sunEl = $('.sun');
  const cy = Cyanotype.create(glCanvas, { preserve: SHOT });
  const S = {
    seed: Number(qs.get('seed')) || 1 + Math.floor(Math.random() * 9999),
    list: [], w: 0, h: 0, mask: null, exp: null, washed: false, wash: 0,
    sun: [0.5, 0.45], target: [0.5, 0.45], pointer: false, down: false, idle: 0, time: 0, visible: true,
  };

  function build() {
    if (!cy) return;
    S.w = hero.clientWidth;
    S.h = hero.clientHeight;
    cy.size(S.w, S.h, Math.min(DPR, 1.5));
    S.list = Plants.hero(S.seed, S.w, S.h);
    // the light mask and the exposure at half size are plenty, the shader smooths them
    S.mask = drawMask(mk(S.w / 2, S.h / 2), S.list, S.seed);
    if (!S.exp || S.exp.width !== Math.round(S.w / 2) || S.exp.height !== Math.round(S.h / 2)) {
      const old = S.exp;
      S.exp = mk(S.w / 2, S.h / 2);
      const ctx = S.exp.getContext('2d');
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, S.exp.width, S.exp.height);
      if (old) ctx.drawImage(old, 0, 0, S.exp.width, S.exp.height);
    }
    cy.mask(S.mask);
    cy.exposure(S.exp);
    plantCanvas.width = Math.round(S.w * DPR);
    plantCanvas.height = Math.round(S.h * DPR);
    const pctx = plantCanvas.getContext('2d');
    pctx.clearRect(0, 0, plantCanvas.width, plantCanvas.height);
    Plants.draw(pctx, plantCanvas.width, plantCanvas.height, S.list, S.seed, { mode: 'real' });
    $('.sheet-no').textContent = String(S.seed % 1000).padStart(3, '0');
  }

  function resetExposure() {
    const ctx = S.exp.getContext('2d');
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, S.exp.width, S.exp.height);
    S.time = 0;
  }

  // the sun adds light where it shines; holding the button is a cloud moving away
  function expose(dt) {
    const ctx = S.exp.getContext('2d');
    const W = S.exp.width, H = S.exp.height;
    const x = S.sun[0] * W, y = S.sun[1] * H;
    const R = Math.min(W, H) * (S.down ? 0.34 : 0.26);
    const a = (S.down ? 0.09 : 0.02) * dt * 60;
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y, 0, x, y, R);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(0.5, `rgba(255,255,255,${a * 0.45})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - R, y - R, R * 2, R * 2);
    ctx.fillStyle = `rgba(255,255,255,${0.0012 * dt * 60})`;   // daylight everywhere, slowly
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
    S.time += dt * (S.down ? 1 : 0.22);
  }

  const meterBar = $('.meter__bar i');
  const meterTime = $('.meter__time');
  const washBtn = $('.hero__wash');
  function meter() {
    const k = clamp(S.time / 7, 0, 1);
    meterBar.style.transform = `scaleX(${k})`;
    const secs = Math.floor(S.time * 128);                    // shown as real minutes of sun, sped up
    meterTime.textContent = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
    washBtn.classList.toggle('is-ready', k > 0.3);
  }

  if (cy) {
    const toN = (e) => { const r = hero.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    hero.addEventListener('pointermove', (e) => {
      S.target = toN(e); S.pointer = true; S.idle = 0;
      if (fine) { sunEl.style.transform = `translate(${e.clientX - hero.getBoundingClientRect().left}px, ${e.clientY - hero.getBoundingClientRect().top}px)`; sunEl.classList.add('is-on'); }
    });
    hero.addEventListener('pointerleave', () => { S.pointer = false; S.down = false; sunEl.classList.remove('is-on', 'is-down'); });
    hero.addEventListener('pointerdown', (e) => {
      if (S.washed || e.target.closest('button, a')) return;
      S.target = toN(e); S.sun = S.target.slice(); S.down = true; S.pointer = true; sunEl.classList.add('is-down');
    });
    addEventListener('pointerup', () => { S.down = false; sunEl.classList.remove('is-down'); });
    new IntersectionObserver(([en]) => { S.visible = en.isIntersecting; }, { threshold: 0 }).observe(hero);
  }

  let last = performance.now(), clock = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt;
    if (cy && S.visible) {
      if (!S.washed) {
        // nobody here: the sun drifts across on its own
        S.idle += dt;
        if (!S.pointer || S.idle > 4) S.target = [0.5 + Math.cos(clock * 0.21) * 0.32, 0.42 + Math.sin(clock * 0.33) * 0.22];
        S.sun[0] += (S.target[0] - S.sun[0]) * 0.12;
        S.sun[1] += (S.target[1] - S.sun[1]) * 0.12;
        expose(dt);
        cy.exposure(S.exp);
        meter();
      }
      cy.draw({ wash: S.wash, seed: S.seed % 97, time: clock, border: 0 });
    }
    requestAnimationFrame(frame);
  }

  /* wash: lift the plants, run the water down the sheet, let the blue come */
  function wash() {
    if (S.washed || !cy) return;
    S.washed = true;
    root.classList.add('is-washed');
    // a print nobody exposed would come out blank, so the morning sun finishes the job
    const k = clamp(S.time / 7, 0, 1);
    if (k < 1) {
      const ctx = S.exp.getContext('2d');
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1;
      evenOver(ctx, (1 - k) * 0.75);
      ctx.globalCompositeOperation = 'source-over';
      cy.exposure(S.exp);
    }
    updateBar();
    if (!hasGsap || reduce) {
      S.wash = 1; plantCanvas.style.opacity = 0;
      $$('.hero__title .ln > span').forEach((e) => { e.style.transform = 'none'; });
      $$('.hero__aside p, .hero__btns').forEach((e) => { e.style.opacity = 1; });
      return;
    }
    const tl = gsap.timeline();
    tl.to(plantCanvas, { y: -innerHeight * 0.12, rotation: -2.5, autoAlpha: 0, duration: 1.1, ease: 'power3.in' })
      .to(S, { wash: 1, duration: 2.8, ease: 'power1.inOut' }, 0.7)
      .to('.hero__title .ln > span', { y: 0, duration: 1.5, ease: 'expo.out', stagger: 0.1 }, 2.2)
      .to(['.hero__aside p', '.hero__btns'], { opacity: 1, duration: 1, stagger: 0.1 }, 2.6);
  }
  function evenOver(ctx, level) {
    const W = ctx.canvas.width, H = ctx.canvas.height;
    const g = ctx.createRadialGradient(W * 0.45, H * 0.4, 0, W * 0.5, H * 0.5, Math.hypot(W, H) * 0.6);
    g.addColorStop(0, `rgba(255,255,255,${level})`);
    g.addColorStop(1, `rgba(255,255,255,${level * 0.7})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  function again() {
    S.seed = 1 + Math.floor(Math.random() * 9999);
    S.washed = false; S.wash = 0;
    root.classList.remove('is-washed');
    resetExposure();
    build();
    updateBar();
    if (hasGsap) {
      gsap.set('.hero__title .ln > span', { y: '105%' });
      gsap.set(['.hero__aside p', '.hero__btns'], { opacity: 0 });
      gsap.fromTo(plantCanvas, { y: -innerHeight * 0.1, rotation: 2, autoAlpha: 0 }, { y: 0, rotation: 0, autoAlpha: 1, duration: 1.2, ease: 'power3.out' });
    } else plantCanvas.style.opacity = 1;
  }
  washBtn.addEventListener('click', wash);
  $('[data-again]').addEventListener('click', again);
  $('[data-keep]').addEventListener('click', () => {
    cy.draw({ wash: 1, seed: S.seed % 97, time: clock, border: 0 });
    glCanvas.toBlob((b) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = `soltryck-sheet-${String(S.seed % 1000).padStart(3, '0')}.png`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
  });

  /* ---------------- BAR: light over blue ---------------- */
  const bar = $('.bar');
  function updateBar() {
    const y = 36;
    const light = [S.washed ? hero : null, $('.workshops'), $('.foot')].some((el) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.top <= y && r.bottom >= y;
    });
    bar.classList.toggle('is-light', light);
  }
  addEventListener('scroll', updateBar, { passive: true });

  /* ---------------- PROCESS ---------------- */
  function bakeProcess() {
    const W = 800, H = 1000, seed = 31;
    const list = Plants.hero(seed, W, H);
    const imgs = $$('.process__img');
    const states = [
      { list: [], exp: 0, wash: 0, border: 34 },
      { list, exp: 0, wash: 0, border: 34, overlay: true },
      { list, exp: 0.9, wash: 0, border: 34 },
      { list, exp: 0.9, wash: 1, border: 34 },
    ];
    states.forEach((st, i) => { imgs[i].src = bake(W, H, { ...st, seed }); });
    if (!hasGsap || !window.ScrollTrigger || SHOT) return;
    const no = $('.process__no');
    $$('.step').forEach((step, i) => {
      ScrollTrigger.create({
        trigger: step, start: 'top 55%', end: 'bottom 55%',
        onToggle: (t) => {
          step.classList.toggle('is-on', t.isActive);
          if (!t.isActive) return;
          imgs.forEach((im, k) => im.classList.toggle('is-on', k <= i));
          no.textContent = `0${i + 1} / 04`;
        },
      });
    });
  }

  /* ---------------- PRINTS ---------------- */
  function bakePrints() {
    $$('.print').forEach((li) => {
      const kind = li.dataset.kind, seed = Number(li.dataset.seed);
      const list = Plants.single(kind, seed);
      const [a, b] = $$('img', li);
      a.src = bake(600, 800, { list, seed, exp: 0.85, wash: 0, border: 26 });
      b.src = bake(600, 800, { list, seed, exp: 0.95, wash: 1, border: 26 });
      a.alt = ''; b.alt = `${li.querySelector('.print__name').textContent}, cyanotype`;
      li.addEventListener('pointerenter', () => li.classList.add('is-dev'));
    });
    if (!fine && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver((ens) => ens.forEach((en) => {
        if (en.isIntersecting) { setTimeout(() => en.target.classList.add('is-dev'), 500); io.unobserve(en.target); }
      }), { threshold: 0.6 });
      $$('.print').forEach((li) => io.observe(li));
    }
  }

  /* ---------------- FOOTER: the name, printed by the sun ---------------- */
  function bakeFoot() {
    const img = $('.foot__print');
    const W = Math.round(Math.min(2400, innerWidth * 1.5)), H = Math.round(W * (innerWidth < 860 ? 1.3 : 0.56));
    const list = [
      { k: 'grass', x: 0.08, y: 1.02, l: 0.9, a: -Math.PI / 2 + 0.2 },
      { k: 'fern', x: 0.94, y: 1.05, l: 0.75, a: -Math.PI / 2 - 0.5 },
      { k: 'dandelion', x: 0.8, y: 1.02, l: 0.55, a: -Math.PI / 2 - 0.1 },
    ];
    img.src = bake(W, H, {
      list, seed: 77, exp: 1, wash: 1,
      extra: (ctx, w, h) => {
        const narrow = h > w;
        const fs = narrow ? w * 0.42 : w * 0.25;
        ctx.font = `400 ${fs}px ${SERIF}`;
        ctx.fillStyle = '#fff';
        if (narrow) { ctx.fillText('Sol', w * 0.06, h * 0.36); ctx.fillText('tryck', w * 0.06, h * 0.36 + fs * 0.85); }
        else ctx.fillText('Soltryck', w * 0.04, h * 0.6);
      },
    });
  }

  /* ---------------- INTRO: words come into the light as you read ---------------- */
  function introWords() {
    const p = $('.intro__big');
    p.innerHTML = p.innerHTML.trim().split(/(<em>.*?<\/em>|\s+)/).filter(Boolean).map((w) => (/^\s+$/.test(w) ? ' ' : `<span class="w">${w}</span>`)).join('');
    if (!hasGsap || !window.ScrollTrigger || SHOT || reduce) return;
    gsap.fromTo($$('.w', p), { opacity: 0.12 }, { opacity: 1, stagger: 0.1, ease: 'none', scrollTrigger: { trigger: p, start: 'top 80%', end: 'bottom 50%', scrub: true } });
  }

  /* ---------------- START ---------------- */
  const fontsReady = document.fonts ? Promise.race([Promise.all([document.fonts.ready, document.fonts.load(`400 100px ${SERIF}`)]), new Promise((r) => setTimeout(r, 3000))]) : Promise.resolve();
  fontsReady.then(() => {
    build();
    bakeProcess();
    bakePrints();
    bakeFoot();
    introWords();
    let rz;
    addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { build(); window.ScrollTrigger && ScrollTrigger.refresh(); }, 200); });
    // scrolling on without washing: the print gets washed anyway
    if (window.ScrollTrigger && !SHOT) ScrollTrigger.create({ trigger: hero, start: 'top -25%', onEnter: wash });

    if (SHOT) {
      const sel = qs.get('shot');
      $$('main > section, footer').forEach((s) => { s.style.display = s.matches(sel) ? '' : 'none'; });
      document.body.style.marginTop = `${-Number(qs.get('off') || 0) * innerHeight}px`;
      build();
      const state = qs.get('state') || 'lay';
      S.visible = true;
      S.pointer = true;
      // a few strokes of sun, like someone played with it
      const strokes = [[0.3, 0.45], [0.42, 0.4], [0.55, 0.5], [0.66, 0.38], [0.72, 0.55]];
      if (state !== 'lay') {
        strokes.forEach((p) => { S.sun = p; S.down = true; for (let i = 0; i < 9; i++) expose(1 / 60); });
        S.down = false;
      }
      if (state === 'expose') { S.sun = [0.62, 0.42]; sunEl.style.transform = `translate(${0.62 * S.w}px, ${0.42 * S.h}px)`; sunEl.classList.add('is-on', 'is-down'); }
      if (state === 'wash') {
        S.washed = true; root.classList.add('is-washed');
        const ctx = S.exp.getContext('2d'); ctx.globalCompositeOperation = 'lighter'; evenOver(ctx, 0.6); ctx.globalCompositeOperation = 'source-over';
        S.wash = Number(qs.get('w') || 1);
        plantCanvas.style.opacity = 0;
        $$('.hero__title .ln > span').forEach((e) => { e.style.transform = 'none'; });
        $$('.hero__aside p, .hero__btns').forEach((e) => { e.style.opacity = 1; });
      }
      if (state === 'expose' || state === 'wash') { /* keep */ }
      cy.exposure(S.exp);
      meter();
      const ns = document.createElement('style');
      ns.textContent = '*,*::before,*::after{transition:none!important}' + (qs.has('nobar') ? '.bar{display:none}' : '');
      document.head.appendChild(ns);
      if (qs.has('dev')) $$('.print').slice(0, Number(qs.get('dev'))).forEach((li) => li.classList.add('is-dev'));
      if (qs.has('devs')) qs.get('devs').split(',').forEach((k) => $$('.print')[Number(k)].classList.add('is-dev'));
      if (qs.has('step')) {
        const i = Number(qs.get('step'));
        $$('.process__img').forEach((im, k) => im.classList.toggle('is-on', k <= i));
        $$('.step').forEach((s, k) => s.classList.toggle('is-on', k === i));
        $('.process__no').textContent = `0${i + 1} / 04`;
      }
      if (qs.has('strip')) {
        // the four steps side by side, for the case study
        const st = document.createElement('div');
        st.style.cssText = 'position:fixed;inset:0;z-index:99;background:#f3efe4;display:flex;gap:2.2vw;align-items:center;justify-content:center;padding:0 4vw';
        $$('.process__img').forEach((im, k) => {
          const f = document.createElement('figure');
          f.style.cssText = 'flex:1;margin:0';
          f.innerHTML = `<img src="${im.src}" style="width:100%;aspect-ratio:4/5;object-fit:cover;box-shadow:0 24px 50px -28px rgba(11,29,71,.5)"><figcaption style="margin-top:18px;font:400 clamp(28px,3vw,52px)/1 var(--serif);letter-spacing:-.03em;color:#0b1d47"><span style="font:500 11px/1 var(--sans);letter-spacing:.07em;display:block;margin-bottom:10px">0${k + 1}</span>${['Coat', 'Lay', 'Expose', 'Wash'][k]}</figcaption>`;
          st.appendChild(f);
        });
        document.body.appendChild(st);
      }
      updateBar();
      let n = 0;
      const still = () => { cy.draw({ wash: S.wash, seed: S.seed % 97, time: 3, border: 0 }); if (++n < 4) requestAnimationFrame(still); };
      requestAnimationFrame(still);
      return;
    }
    requestAnimationFrame(frame);
    if (hasGsap && !reduce) {
      gsap.from('.bar', { autoAlpha: 0, y: -10, duration: 1.2, ease: 'expo.out', delay: 0.2 });
      gsap.from(plantCanvas, { y: -innerHeight * 0.06, autoAlpha: 0, duration: 1.6, ease: 'power3.out' });
      gsap.from('.hero__before > *', { autoAlpha: 0, y: 16, duration: 1.2, ease: 'expo.out', stagger: 0.08, delay: 0.5 });
    }
  });
})();

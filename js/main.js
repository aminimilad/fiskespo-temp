(() => {
  const root = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const PHI = 1.618;

  /* ---------- ROLLING LINKS ---------- */
  $$('.topnav__links a, .hh--nav a, .hero > .hero__bar .hero__social a, .hero > .hero__bar .hero__down, .foot__info dd a, .foot__nav a').forEach((a) => {
    const t = a.textContent;
    a.innerHTML = `<span class="roll"><span data-t="${t}">${t}</span></span>`;
  });

  /* ---------- LETTER SPANS (for the glitch, as on the live page) ---------- */
  function splitInto(el, text) {
    el.innerHTML = '';
    for (const c of text) {
      const span = document.createElement('span');
      span.className = 'gl';
      span.textContent = c;
      span.dataset.c = c;
      el.appendChild(span);
    }
  }
  $$('.glitch:not(.clock)').forEach((el) => splitInto(el, el.textContent));

  /* ---------- MALMÖ CLOCK ---------- */
  const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' });
  let shown = '';
  const tick = () => {
    const t = fmt.format(new Date());
    if (t === shown) return;
    shown = t;
    $$('.clock').forEach((c) => (c.classList.contains('glitch') ? splitInto(c, t) : (c.textContent = t)));
  };
  tick();
  setInterval(tick, 1000);

  /* ---------- CHAR SPLIT (keeps <em>, words never break) ---------- */
  function splitChars(el) {
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
            const w = document.createElement('span');
            w.className = 'word';
            for (const c of part) {
              const ch = document.createElement('span');
              ch.className = 'char';
              ch.textContent = c;
              w.appendChild(ch);
            }
            frag.appendChild(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) walk(n);
      });
    };
    walk(el);
  }
  $$('[data-chars], [data-letters], .shuf').forEach(splitChars);
  // the S of "Studio" is mirrored, like the logo
  $$('.name').forEach((n) => n.querySelector('.char').classList.add('flip'));

  /* ---------- FIT: STUDIO MILAD fills the width (one line), or two centred lines on a phone ---------- */
  function fitName(el) {
    const box = el.parentElement;
    const cs = getComputedStyle(box);
    const avail = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    el.style.fontSize = '100px';
    el.style.width = 'max-content';
    const w = el.getBoundingClientRect().width;
    el.style.width = '';
    el.style.fontSize = (100 * avail * 0.995) / w + 'px';
  }
  const fitAll = () => $$('.name').forEach(fitName);
  fitAll();
  addEventListener('resize', fitAll);
  document.fonts && document.fonts.ready.then(() => { fitAll(); window.ScrollTrigger && ScrollTrigger.refresh(); });

  if (!window.gsap) { root.classList.remove('js'); return; }
  gsap.registerPlugin(ScrollTrigger);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- SMOOTH SCROLL ---------- */
  let lenis = null;
  if (window.Lenis && !reduce) {
    lenis = new Lenis({ lerp: 0.12, wheelMultiplier: 1 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  /* ---------- DEAD LINKS + ANCHORS ---------- */
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    e.preventDefault();
    const id = a.getAttribute('href');
    if (id === '#') return;                      // no projects or profiles yet
    const target = id === '#top' ? 0 : $(id);
    if (target === null) return;
    // art-yakushev: fade out, jump, fade in
    const jump = () => {
      if (lenis) lenis.scrollTo(target, { immediate: true, force: true });
      else scrollTo(0, target === 0 ? 0 : target.getBoundingClientRect().top + scrollY);
    };
    window.pageVeil ? window.pageVeil(jump) : jump();
  });

  /* ---------- PHONE MENU ---------- */
  const burger = $('.burger');
  const setMenu = (open) => {
    root.classList.toggle('menu-open', open);
    burger.setAttribute('aria-expanded', open);
    if (lenis) open ? lenis.stop() : lenis.start();
  };
  burger.addEventListener('click', () => setMenu(!root.classList.contains('menu-open')));
  // closes before the anchor handler above scrolls (this listener is nearer the link)
  $('.menu').addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });

  /* ---------- GRADIENTS ---------- */
  const heroG = window.createGradient($('.hero__gl'), { scale: 0.5 });
  const footG = window.createDance($('.foot__gl'), { scale: 0.22 });
  const t0 = performance.now();
  gsap.ticker.add(() => {
    const s = reduce ? 0 : (performance.now() - t0) / 1000;
    heroG && heroG.render(s);
    footG && footG.render(s * 1.8 + 12);     // the footer field dances faster than the hero
  });
  const movers = [heroG].filter(Boolean).map((g) => ({
    x: gsap.quickTo(g.state, 'mouseX', { duration: 2.2, ease: 'power3.out' }),
    y: gsap.quickTo(g.state, 'mouseY', { duration: 2.2, ease: 'power3.out' }),
  }));
  addEventListener('pointermove', (e) => movers.forEach((m) => { m.x(e.clientX / innerWidth); m.y(e.clientY / innerHeight); }));

  const chars = $$('.hero .name .char');
  // mirrored glyphs keep their mirror while GSAP owns the transform
  $$('.name .char.flip').forEach((c) => gsap.set(c, { scaleX: -1 }));
  gsap.set(['.hero > .hero__head', '.wordmark', '.hero > .hero__bar', '.hero > .rule'], { autoAlpha: 1 });
  // phones get art-yakushev's mobile intro: whole lines rise instead of single letters
  const phone = matchMedia('(max-width: 860px)').matches;

  if (reduce) {
    window.__introStarted = true;
    $$('.intro').forEach((el) => el.remove());
    if (heroG) heroG.state.intro = 1;
    $$('.shuf .char').forEach((c) => (c.style.opacity = 1));
    $$('.skills__group li').forEach((li) => li.classList.add('is-on'));
    $('.topnav__links').style.visibility = 'visible';
    $('.topnav .logo').style.visibility = 'visible';
    window.pageArrive && window.pageArrive();
    return;
  }

  /* ---------- INTRO ---------- */
  // the S—M title card plays, the black splits open, then the background breathes in
  // and STUDIO MILAD rises letter by letter from the centre, out of a blur
  lenis && lenis.stop();
  root.classList.add('is-loading');
  // on a first visit the title card's logo flies into the corner and becomes the nav logo
  const flying = !root.classList.contains('is-arriving') && !!$('.intro');
  const intro = gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } });
  if (heroG) intro.to(heroG.state, { intro: 1, duration: PHI, ease: 'power2.out' }, 0);
  if (phone) intro.from('.hero .name .word', { yPercent: 150, duration: 1.8, stagger: { each: 0.12 }, ease: 'expo.inOut' }, 0.2);
  else intro.from(chars, {
    yPercent: 150,
    filter: 'blur(10px)',
    duration: PHI,
    stagger: { each: 0.1 / PHI, from: 'center' },
  }, 1 / PHI);
  if (!flying) intro.from('.topnav .logo', {
    yPercent: 110, autoAlpha: 0, rotate: 6, transformOrigin: '0% 100%', filter: 'blur(8px)', duration: PHI,
  }, 1 / PHI ** 2);
  intro
    .from('.hero .tl__in', {
      yPercent: 110, autoAlpha: 0,
      rotate: 6,
      transformOrigin: '0% 100%',
      filter: 'blur(8px)',
      duration: PHI,
      stagger: 0.04,
    }, 1 / PHI ** 2)
    .from(['.hero > .hero__bar > :not(.hero__nav)', '.topnav__links a'], { autoAlpha: 0, duration: 1, ease: 'sine.out' }, PHI)
    .set('.topnav__links', { visibility: 'visible' }, PHI)
    .fromTo('.hero > .rule', { scaleX: 0 }, { scaleX: 1, duration: 1.4, ease: 'expo.inOut' }, PHI + 0.2)
    .add(() => $$('.hero > .hero__bar .gl').forEach((g, i) => distort(g, 0.3 + i * 0.035)), PHI)
    .add(startIdle);

  window.__introStarted = true;
  const reveal = () => {
    root.classList.remove('is-loading');
    lenis && lenis.start();
    intro.play();
  };
  if (root.classList.contains('is-arriving')) {
    // back from another page of the site: no loader; land on the linked section, then fade in
    $$('.intro').forEach((el) => el.remove());
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
      reveal();
      const target = location.hash.length > 1 && $(location.hash);
      if (target) {
        ScrollTrigger.refresh();
        if (lenis) lenis.scrollTo(target, { immediate: true, force: true });
        else target.scrollIntoView();
      }
      window.pageArrive && window.pageArrive();
    });
  } else {
    runIntro(document.fonts ? document.fonts.ready : Promise.resolve(), reveal);
  }

  function startIdle() {
    gsap.to('.grain', {
      x: () => gsap.utils.random(-80, 80), y: () => gsap.utils.random(-80, 80),
      duration: 0.08, repeat: -1, repeatRefresh: true, ease: 'steps(1)',
    });
    // now and then a few letters in the bar glitch
    (function glitch() {
      gsap.delayedCall(gsap.utils.random(0.8, 3), () => {
        const letters = $$('.hero > .hero__bar .gl').filter((g) => g.dataset.c.trim());
        const k = gsap.utils.random(1, 3, 1);
        for (let i = 0; i < k; i++) distort(gsap.utils.random(letters), gsap.utils.random(0.15, 0.45));
        glitch();
      });
    })();
  }

  /* ---------- LETTER DISTORTION (from the live page) ---------- */
  const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&/<>*+=?';
  function distort(g, duration) {
    if (!g || g.dataset.busy) return;
    g.dataset.busy = '1';
    g.style.width = g.getBoundingClientRect().width + 'px';
    g.style.textAlign = 'center';
    const r = gsap.utils.random;
    const tl = gsap.timeline({
      onComplete() {
        g.textContent = g.dataset.c;
        gsap.set(g, { clearProps: 'transform' });
        g.style.width = '';
        delete g.dataset.busy;
      },
    });
    for (let t = 0; t < duration; t += 0.05) {
      tl.call(() => {
        if (g.dataset.c.trim()) g.textContent = r(GLYPHS.split(''));
        gsap.set(g, { scaleX: Math.random() < 0.3 ? -1 : 1, skewX: r(-20, 20), scaleY: r(0.7, 1.4) });
      }, null, t);
    }
    tl.call(() => {}, null, duration);
  }

  /* ---------- HERO OUT ---------- */
  // everything in the hero leaves together (no overlap with the bar), the gradient stays
  // (the menu stays: it scrolls up with the page until the top of the screen catches it)
  gsap.fromTo(['.hero > .hero__head', '.wordmark', '.hero > .rule', '.hero > .hero__bar > :not(.hero__nav)'], { yPercent: 0, autoAlpha: 1 }, {
    yPercent: -18, autoAlpha: 0, ease: 'none', immediateRender: false,
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
  });
  // the menu (art-yakushev): one element. It starts under the line, scrolls up with the page,
  // and stays at the top of the screen once it gets there; scrolled back, it goes back down
  const navLinks = $('.topnav__links');
  const navSpot = $('.hero__nav');
  let navRest = 0;
  const measureNav = () => {
    navRest = navSpot.getBoundingClientRect().top + scrollY - navLinks.parentNode.getBoundingClientRect().top;
  };
  ScrollTrigger.addEventListener('refreshInit', () => gsap.set(navLinks, { y: 0 }));
  ScrollTrigger.addEventListener('refresh', measureNav);
  measureNav();
  gsap.ticker.add(() => gsap.set(navLinks, { y: Math.max(0, navRest - scrollY) }));
  // the logo comes in once the hero has gone
  ScrollTrigger.create({
    trigger: '.hero', start: 'bottom 20%',
    onToggle: (self) => $('.topnav').classList.toggle('is-on', self.isActive),
    endTrigger: '.foot__end', end: 'top 40%',
  });
  // both step aside on the closing screen, which has its own copy of the hero nav
  ScrollTrigger.create({
    trigger: '.foot__end', start: 'top 40%',
    onToggle: (self) => $('.topnav').classList.toggle('is-away', self.isActive),
  });

  /* ---------- ABOUT (art-yakushev, same values) ---------- */
  const mm = gsap.matchMedia();
  // the statement: letter by letter out of a blur, scrubbed
  // (desktop: per letter with blur, as art-yakushev; phones: per word, opacity only,
  //  since 100+ blurred layers can make iOS Safari run out of memory and reload)
  mm.add('(min-width: 861px) and (hover: hover)', () => {
    const titleChars = $$('.about__title .char');
    gsap.fromTo(titleChars, { opacity: 0, filter: 'blur(10px)' }, {
      opacity: 1, filter: 'blur(0px)', ease: 'power1.out', duration: 1, stagger: { amount: 0.8 },
      scrollTrigger: { trigger: '.about__title', start: 'top 80%', end: 'bottom 20%', scrub: 0.15 },
    });
  });
  mm.add('(max-width: 860px), (hover: none)', () => {
    gsap.fromTo($$('.about__title .word'), { opacity: 0.08 }, {
      opacity: 1, ease: 'none', stagger: { amount: 0.8 },
      scrollTrigger: { trigger: '.about__title', start: 'top 85%', end: 'bottom 45%', scrub: 0.15 },
    });
  });
  mm.add('(min-width: 861px)', () => {
    // info: out of a heavy blur
    gsap.fromTo('.about__info', { filter: 'blur(20px)', opacity: 0 }, {
      filter: 'blur(0px)', opacity: 1, ease: 'power1.out',
      scrollTrigger: { trigger: '.about__info', start: 'top 95%', end: 'bottom 90%', scrub: true },
    });
    // the photo drifts down slower than the page, the picture inside even slower
    gsap.timeline({ scrollTrigger: { trigger: '.about', start: 'top 90%', end: 'bottom -20%', scrub: 0.5 } })
      .to('.about__photo', { y: () => innerHeight * 0.32, ease: 'none' })
      .to('.about__img', { y: () => innerHeight * 0.22, ease: 'none' }, '<');
  });
  mm.add('(max-width: 860px)', () => {
    gsap.fromTo('.about__info', { y: 40, opacity: 0 }, {
      y: 0, opacity: 1, ease: 'power1.out',
      scrollTrigger: { trigger: '.about__info', start: 'top 100%', end: 'top 75%', scrub: true },
    });
    gsap.to('.about__img', {
      y: () => innerHeight * 0.08, ease: 'none',
      scrollTrigger: { trigger: '.about__photo', start: 'top bottom', end: 'bottom top', scrub: 0.5 },
    });
  });

  /* ---------- WORK ---------- */
  gsap.from('.section-title', {
    y: 40, autoAlpha: 0, duration: PHI, ease: 'expo.out', stagger: 0.15,
    scrollTrigger: { trigger: '.work', start: 'top 80%' },
  });

  // the list (luke-baffait): the title nearest the middle of the screen lights up and fills the preview;
  // the others slide right by their distance from the middle
  const wlItems = $$('.wl__item');
  const card = $('.wl__card');
  if (card && !phone) {
    const cover = $('.wl__cover', card);
        const pushX = wlItems.map((it) => gsap.quickTo(it, 'x', { duration: 0.6, ease: 'power2.out' }));
    let cur = -1;
    const activate = (i) => {
      if (i === cur) return;
      if (cur >= 0) wlItems[cur].classList.remove('is-on');
      const first = cur === -1;
      cur = i;
      if (i < 0) { gsap.to(card, { opacity: 0, duration: 0.25, ease: 'power2.in' }); return; }
      wlItems[i].classList.add('is-on');
      const fill = () => { cover.src = wlItems[i].dataset.img; card.href = wlItems[i].getAttribute('href'); };
      if (first) { fill(); gsap.to(card, { opacity: 1, duration: 0.4, ease: 'power2.out' }); }
      else gsap.to(card, { opacity: 0, duration: 0.18, ease: 'power2.in', onComplete: () => { fill(); gsap.to(card, { opacity: 1, duration: 0.3, ease: 'power2.out' }); } });
    };
    const onScroll = () => {
      const cy = innerHeight / 2;
      let best = -1, bestD = Infinity;
      wlItems.forEach((it, i) => {
        const r = it.getBoundingClientRect();
        const d = Math.abs(r.top + r.height / 2 - cy);
        pushX[i](Math.min(d / cy, 1) * 80);
        if (d < bestD) { bestD = d; best = i; }
      });
      activate(bestD < innerHeight * 0.45 ? best : -1);
    };
    if (lenis) lenis.on('scroll', onScroll); else addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    wlItems.forEach((it, i) => it.addEventListener('pointerenter', () => activate(i)));

    // tilt the card with the mouse, and a "See project" pill follows the cursor over it
    const pill = $('.wl__cursor');
    const px = gsap.quickTo(pill, 'left', { duration: 0.35, ease: 'power3.out' });
    const py = gsap.quickTo(pill, 'top', { duration: 0.35, ease: 'power3.out' });
    const ry = gsap.quickTo(card, 'rotationY', { duration: 0.8, ease: 'power3.out' });
    const rx = gsap.quickTo(card, 'rotationX', { duration: 0.8, ease: 'power3.out' });
    card.addEventListener('pointerenter', () => pill.classList.add('is-on'));
    card.addEventListener('pointerleave', () => { pill.classList.remove('is-on'); rx(0); ry(0); });
    card.addEventListener('pointermove', (e) => {
      px(e.clientX); py(e.clientY);
      const r = card.getBoundingClientRect();
      ry(((e.clientX - r.left) / r.width - 0.5) * 16);
      rx(-((e.clientY - r.top) / r.height - 0.5) * 16);
    });
  }

  /* ---------- SKILLS ---------- */
  // the big title comes out of a blur as you scroll to it
  gsap.fromTo('.skills__title span', { filter: 'blur(24px)', autoAlpha: 0.4, yPercent: 20 }, {
    filter: 'blur(0px)', autoAlpha: 1, yPercent: 0, ease: 'none', stagger: 0.15,
    scrollTrigger: { trigger: '.skills__intro', start: 'top 85%', end: 'bottom 45%', scrub: true },
  });
  // each skill lights up while it passes the middle of the screen
  $$('.skills__group li').forEach((li) => {
    ScrollTrigger.create({ trigger: li, start: 'top 62%', end: 'bottom 38%', toggleClass: 'is-on' });
  });
  // parallax (art-yakushev): the skills section slides up over the work section, which drifts back
  // and dims behind it; inside, the title rises slower than the page
  gsap.to('.work', {
    y: () => innerHeight * 0.4, autoAlpha: 0.2, ease: 'none',
    scrollTrigger: { trigger: '.skills', start: 'top bottom', end: 'top top', scrub: true, invalidateOnRefresh: true },
  });
  gsap.fromTo('.skills__intro', { yPercent: 35 }, {
    yPercent: -15, ease: 'none',
    scrollTrigger: { trigger: '.skills', start: 'top bottom', end: 'top -40%', scrub: true },
  });

  /* ---------- FOOTER ---------- */
  // portraits drift through the colour field, blurred: the red one first, the moment the footer
  // comes into view (held for 3 s), then the silhouette, then they keep taking turns
  const ghosts = $$('.foot__ghost');            // [red, silhouette]
  let ghostN = 0;
  function ghost(delay) {
    gsap.delayedCall(delay, () => {
      const first = ghostN === 0;
      const g = ghosts[ghostN++ % ghosts.length];
      gsap.timeline({ onComplete: () => ghost(gsap.utils.random(0.8, 1.8)) })
        .fromTo(g, { autoAlpha: 0, scale: 1.14, xPercent: gsap.utils.random(-5, 5) },
          { autoAlpha: g.classList.contains('foot__ghost--sil') ? 0.5 : 0.9, scale: 1.04, xPercent: 0, duration: 1.2, ease: 'sine.out' })
        .to(g, { autoAlpha: 0, scale: 1, duration: 1.2, ease: 'sine.in' }, first ? '+=3' : '+=1.2');
    });
  }
  ScrollTrigger.create({ trigger: '.foot', start: 'top 85%', once: true, onEnter: () => ghost(0) });

  gsap.from('.foot__info > div, .foot__nav, .foot__copy', {
    y: 24, autoAlpha: 0, filter: 'blur(8px)', duration: 1.2, ease: 'expo.out', stagger: 0.08,
    scrollTrigger: { trigger: '.foot__content', start: 'top 85%' },
  });

  // closing screen, as on art-yakushev: the name rises from the centre out,
  // then the small texts shuffle in letter by letter
  function shuffleIn(el, speed = 1, shuffleFor = 0.4) {
    const cs = $$('.char', el);
    const orig = cs.map((c) => c.textContent);
    let iv = null;
    const putBack = () => { clearInterval(iv); iv = null; cs.forEach((c, i) => (c.textContent = orig[i])); };
    const tl = gsap.timeline({ onComplete: putBack });
    tl.call(() => {
      putBack();
      iv = setInterval(() => {
        const s = orig.slice();
        for (let i = s.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [s[i], s[j]] = [s[j], s[i]]; }
        cs.forEach((c, i) => (c.textContent = s[i]));
      }, 100);
    }, null, 0);
    cs.forEach((c, i) => tl.call(() => (c.style.opacity = '1'), null, i * 0.04 * speed));
    tl.call(putBack, null, Math.max(shuffleFor, cs.length * 0.04 * speed));
    tl.to({}, { duration: 0.3 });
    return tl;
  }
  const endChars = $$('.foot__name .char');
  const end = gsap.timeline({ paused: true });
  end
    .from(phone ? $$('.foot__name .word') : endChars, phone
      ? { yPercent: 150, duration: 1.8, delay: 0.2, ease: 'expo.inOut', stagger: { each: 0.12 } }
      : { yPercent: 150, duration: 1.5, ease: 'expo.inOut', stagger: { from: 'center', each: 0.03 } }, 0)
    .fromTo('.foot__end .rule', { scaleX: 0 }, { scaleX: 1, duration: 1.4, ease: 'expo.inOut', immediateRender: true }, 1.3)
    .from('.foot__head .tl__in', {
      yPercent: 110, autoAlpha: 0, rotate: 6, transformOrigin: '0% 100%', filter: 'blur(8px)',
      duration: PHI, ease: 'expo.out', stagger: 0.04,
    }, 0.2)
    .from('.foot__head .hh--nav', { autoAlpha: 0, duration: 1, ease: 'sine.out' }, 0.8)
    .from('.foot__bar .clock', { autoAlpha: 0, duration: 0.6 }, 1.4);
  const shufs = $$('.foot__bar .shuf');
  [[0, 1.0, 0.6, 1.2], [1, 0.5, 0.7, 1.5], [2, 0.5, 0.7, 1.6], [3, 0.5, 0.7, 1.7], [4, 1.3, 0.7, 1.9]].forEach(([i, sp, d, at]) => {
    if (shufs[i]) end.add(() => shuffleIn(shufs[i], sp, d), at);
  });
  ScrollTrigger.create({
    trigger: '.foot__name', start: 'top 100%',
    onEnter: () => end.restart(),
    onLeaveBack: () => {
      end.pause(0);
      $$('.foot__bar .shuf .char').forEach((c) => (c.style.opacity = ''));
    },
  });

  /* ---------- INTRO: Studio Milad → S—M ---------- */
  // calm, like a console booting: the background breathes in, "Studio Milad" fades in out of a blur
  // on the golden line (the centre on phones), the count runs in the corner while the page loads;
  // then the other letters dissolve, the S (turning into its mirror) and the M glide into the S—M
  // mark, the dash and the © appear, and the mark moves into the corner as the nav logo
  function runIntro(whenReady, onReveal) {
    const el = $('.intro');
    const name = $('.intro__name');
    const svg = $('.intro__logo');
    const num = $('.intro__num');
    const q = (c) => svg.querySelector(c);
    const fs = parseFloat(getComputedStyle(name).fontSize);
    // the mark is sized so its S and M are exactly as tall as the name's capitals: the letters
    // only slide together, they never grow. Cap height and baseline come from the font's own metrics.
    const cs = getComputedStyle(name);
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = `${cs.fontWeight} ${fs}px ${cs.fontFamily}`;
    const mm = ctx.measureText('M');
    const capH = mm.actualBoundingBoxAscent;
    const asc = mm.fontBoundingBoxAscent || fs * 0.9;
    const desc = mm.fontBoundingBoxDescent || fs * 0.25;
    const baseInBox = (fs - (asc + desc)) / 2 + asc;    // baseline inside a line-height: 1 box
    svg.style.width = capH * 2094 / 712 + 'px';
    // centred by GSAP itself (a CSS translate would be folded into its x/y and lost mid-flight)
    gsap.set([name, svg], { xPercent: -50, yPercent: -50 });
    const load = { p: 0 };
    const show = () => { num.textContent = Math.round(load.p * 100); };
    show();

    const card = gsap.timeline();
    if (heroG) card.to(heroG.state, { intro: 1, duration: 3.2, ease: 'sine.inOut' }, 0.1);
    card
      .fromTo(num, { autoAlpha: 0 }, { autoAlpha: 1, duration: 1.6, ease: 'sine.out' }, 0.5)
      .to(load, { p: 0.9, duration: 3, ease: 'power1.inOut', onUpdate: show }, 0.3)
      .fromTo(name, { autoAlpha: 0 }, { autoAlpha: 1, duration: 2.2, ease: 'sine.inOut' }, 0.7);

    const done = new Promise((r) => card.eventCallback('onComplete', r));
    const ready = Promise.race([whenReady, new Promise((r) => setTimeout(r, 4000))]);
    Promise.all([done, ready]).then(morph);

    function morph() {
      const tl = gsap.timeline();
      tl.to(load, { p: 1, duration: 0.7, ease: 'power2.out', onUpdate: show }, 0)
        .to(num, { autoAlpha: 0, duration: 0.9, ease: 'sine.inOut' }, 0.9)
        .to(name.querySelectorAll('.in-r'), { autoAlpha: 0, duration: 1.1, ease: 'sine.inOut' }, 0.3);
      // each letter glides onto its shape in the mark (centre on centre, cap height on mark height)
      [[name.querySelector('.in-s'), q('.il-s'), 1, true], [name.querySelector('.in-m'), q('.il-m'), 1, false]]
        .forEach(([span, shape, em, mirror]) => {
          const a = span.getBoundingClientRect();
          const b = shape.getBoundingClientRect();
          const base = shape === q('.il-s') ? b.bottom - b.height * (16 / 744) : b.bottom;   // the S dips below the line
          tl.to(span, {
            x: b.left + b.width / 2 - (a.left + a.width / 2),
            y: base - (a.top + baseInBox),
            rotationY: mirror ? 180 : 0,
            transformPerspective: 800,
            duration: 1.5, ease: 'expo.inOut',
          }, 0.6);
        });
      tl.fromTo(svg, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.6, ease: 'sine.inOut' }, 1.7)
        .to(name.querySelectorAll('.in-s, .in-m'), { autoAlpha: 0, duration: 0.6, ease: 'sine.inOut' }, 1.7)
        .fromTo(q('.il-dash'), { attr: { x: 825, width: 0 } }, { attr: { x: 625, width: 400 }, duration: 1, ease: 'expo.inOut' }, 1.75)
        .fromTo(q('.il-c'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.8, ease: 'sine.out' }, 2.0)
        .add(fly, 2.5);
    }

    function fly() {
      const navLogo = $('.topnav .logo');
      const to = navLogo.querySelector('svg').getBoundingClientRect();
      const from = svg.getBoundingClientRect();
      const lands = to.width > 0;
      gsap.set(svg, { transformOrigin: '0% 0%' });
      const out = gsap.timeline({
        onComplete: () => {
          if (lands) gsap.set(navLogo, { autoAlpha: 1 });
          el.remove();
        },
      });
      out.add(onReveal, 0.35);
      if (lands) {
        out.to(svg, {
          x: to.left - from.left, y: to.top - from.top, scale: to.width / from.width,
          duration: 1.6, ease: 'expo.inOut',
        }, 0);
      } else {
        out.to(svg, { autoAlpha: 0, duration: 0.8, ease: 'sine.out' }, 0);
      }
    }
  }
})();

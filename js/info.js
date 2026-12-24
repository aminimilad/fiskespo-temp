/* INFO page (art-yakushev /info).
   Desktop: the page pins and the row of panels moves sideways as you scroll (Info + portrait, value and
   approach, the small room, the statement over the silhouette); after that it scrolls down into the
   footer, which is the front page's footer with the same animations. Phones: plain vertical scroll. */
(() => {
  const root = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const PHI = 1.618;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const phone = matchMedia('(max-width: 860px)').matches;

  /* rolling links, as on the other pages */
  $$('.topnav__links a, .foot__info dd a, .foot__nav a, .foot__head .hh--nav a').forEach((a) => {
    const t = a.textContent;
    a.innerHTML = `<span class="roll"><span data-t="${t}">${t}</span></span>`;
  });

  /* Malmö clock */
  const fmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Stockholm' });
  const tick = () => { const t = fmt.format(new Date()); $$('.in-clock, .clock').forEach((c) => { c.textContent = t; }); };
  tick(); setInterval(tick, 5000);

  /* phone menu */
  const burger = $('.burger');
  const setMenu = (open) => { root.classList.toggle('menu-open', open); burger.setAttribute('aria-expanded', open); };
  burger.addEventListener('click', () => setMenu(!root.classList.contains('menu-open')));
  $('.menu').addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });

  /* the small room: my projects, one after another */
  const slides = $$('.in-room img');
  let slide = 0;
  if (slides.length > 1) setInterval(() => {
    slides[slide].classList.remove('is-on');
    slide = (slide + 1) % slides.length;
    slides[slide].classList.add('is-on');
  }, 700);

  /* ---------- splitting ---------- */
  // words: every word (an <em> counts as one) in its own span, spaces kept between them
  function splitWords(el) {
    const out = [];
    [...el.childNodes].forEach((n) => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
          const w = document.createElement('span'); w.className = 'w'; w.textContent = part;
          frag.appendChild(w); out.push(w);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1 && n.tagName === 'EM') {
        // split the words inside the italic too, each keeping the italic
        n.textContent.split(/(\s+)/).forEach((part, i, all) => {
          if (!part) return;
          if (/^\s+$/.test(part)) { n.before(document.createTextNode(' ')); return; }
          const w = document.createElement('span'); w.className = 'w';
          const em = document.createElement('em'); em.textContent = part; w.appendChild(em);
          n.before(w); out.push(w);
        });
        n.remove();
      } else if (n.nodeType === 1) {
        out.push(...splitWords(n));                   // a wrapper (e.g. a line block): split what is inside
      }
    });
    return out;
  }
  // characters, for the footer (same as the front page: words never break)
  function splitChars(el) {
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
            const w = document.createElement('span'); w.className = 'word';
            for (const c of part) { const ch = document.createElement('span'); ch.className = 'char'; ch.textContent = c; w.appendChild(ch); }
            frag.appendChild(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) walk(n);
      });
    };
    walk(el);
  }
  $$('.foot [data-chars], .foot .shuf').forEach(splitChars);
  $$('.foot .name').forEach((n) => { const c = n.querySelector('.char'); c && c.classList.add('flip'); });

  // STUDIO MILAD fills the width, as on the front page
  function fitName(el) {
    const box = el.parentElement, cs = getComputedStyle(box);
    const avail = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    el.style.fontSize = '100px'; el.style.width = 'max-content';
    const w = el.getBoundingClientRect().width;
    el.style.width = ''; el.style.fontSize = (100 * avail * 0.995) / w + 'px';
  }
  const fitAll = () => $$('.foot .name').forEach(fitName);
  fitAll();
  addEventListener('resize', fitAll);

  const arrive = () => { window.pageArrive && window.pageArrive(); };
  if (!window.gsap || !window.ScrollTrigger) { $$('.shuf .char').forEach((c) => (c.style.opacity = 1)); arrive(); return; }
  gsap.registerPlugin(ScrollTrigger);
  $$('.name .char.flip').forEach((c) => gsap.set(c, { scaleX: -1 }));

  /* footer colour field */
  const footG = window.createDance && window.createDance($('.foot__gl'), { scale: 0.22 });
  const t0 = performance.now();
  gsap.ticker.add(() => { footG && footG.render(reduce ? 0 : (performance.now() - t0) / 1000 * 1.8 + 12); });

  if (reduce) { $$('.shuf .char').forEach((c) => (c.style.opacity = 1)); arrive(); return; }

  /* smooth scroll */
  let lenis = null;
  if (window.Lenis) {
    lenis = new Lenis({ lerp: 0.12 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    e.preventDefault();
    const id = a.getAttribute('href');
    const target = id === '#' || id === '#top' ? 0 : $(id);
    if (target === null) return;
    if (lenis) lenis.scrollTo(target, { duration: 1.8 });
    else scrollTo({ top: target === 0 ? 0 : target.getBoundingClientRect().top + scrollY, behavior: 'smooth' });
  });

  /* arrival: the title rises out of its mask, the small texts follow */
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
    fitAll(); ScrollTrigger.refresh();
    arrive();
    gsap.from('.in-mask > span', { yPercent: 105, duration: 1.5, ease: 'expo.out', delay: 0.15 });
    gsap.from('.in-intro__bio, .in-intro__time, .in-intro__mail, .in-intro__photo figcaption', { autoAlpha: 0, y: 20, duration: 1.2, ease: 'expo.out', stagger: 0.07, delay: 0.45 });
    gsap.from('.in-intro__photo img', { scale: 1.12, duration: 2, ease: 'expo.out' });
  });

  /* ---------- the panels ---------- */
  const reveals = $$('[data-reveal]').map((el) => ({ el, blur: el.dataset.reveal === 'blur', words: splitWords(el) }));
  // value + approach read as one text: split into letters, lit in one sweep through both
  const pairChars = [];
  reveals.filter((r) => !r.blur).forEach(({ words }) => words.forEach((w) => {
    const host = w.querySelector('em') || w;
    const text = host.textContent;
    host.textContent = '';
    for (const c of text) { const ch = document.createElement('span'); ch.className = 'c'; ch.textContent = c; host.appendChild(ch); pairChars.push(ch); }
  }));
  const track = $('.in-h__track');
  const mm = gsap.matchMedia();

  mm.add('(min-width: 861px)', () => {
    const dist = () => track.scrollWidth - innerWidth;
    // the row moves left while the page is pinned; the distance scrolled is the row's own extra width
    const row = gsap.to(track, {
      x: () => -dist(), ease: 'none',
      scrollTrigger: { trigger: '.in-h', start: 'top top', end: () => `+=${dist()}`, pin: true, scrub: 1, invalidateOnRefresh: true, anticipatePin: 1 },
    });
    // value / approach: one text, grey letters turn white one after another as the row moves
    gsap.fromTo(pairChars, { opacity: 0.22 }, {
      opacity: 1, ease: 'none', stagger: 0.1,
      scrollTrigger: { trigger: '.in-p--pair', containerAnimation: row, start: 'left 80%', end: 'right 75%', scrub: true },
    });
    // the statement: out of a blur, the process text after it
    reveals.filter((r) => r.blur).forEach(({ el, words }) => {
      gsap.fromTo(words, { opacity: 0, filter: 'blur(14px)' }, {
        opacity: 1, filter: 'blur(0px)', ease: 'power1.out', stagger: 0.1,
        scrollTrigger: { trigger: el.parentElement, containerAnimation: row, start: 'left 90%', end: 'left 5%', scrub: true },
      });
    });
    gsap.fromTo('.in-over__process', { opacity: 0, filter: 'blur(10px)' }, {
      opacity: 1, filter: 'blur(0px)', ease: 'none',
      scrollTrigger: { trigger: '.in-p--over', containerAnimation: row, start: 'left 40%', end: 'left 0%', scrub: true },
    });
    // the portrait and the silhouette drift a little inside their frames
    gsap.to('.in-intro__photo img', { xPercent: 8, ease: 'none', scrollTrigger: { trigger: '.in-p--intro', containerAnimation: row, start: 'left left', end: 'right left', scrub: true } });
    gsap.fromTo('.in-over__img img', { xPercent: -6, scale: 1.1 }, { xPercent: 0, scale: 1, ease: 'none', scrollTrigger: { trigger: '.in-p--over', containerAnimation: row, start: 'left right', end: 'left left', scrub: true } });
    gsap.fromTo('.in-room', { clipPath: 'inset(18% 18% 18% 18%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'none', scrollTrigger: { trigger: '.in-p--room', containerAnimation: row, start: 'left right', end: 'left 40%', scrub: true } });
  });

  mm.add('(max-width: 860px)', () => {
    gsap.fromTo(pairChars, { opacity: 0.22 }, {
      opacity: 1, ease: 'none', stagger: 0.1,
      scrollTrigger: { trigger: '.in-p--pair', start: 'top 80%', end: 'bottom 50%', scrub: true },
    });
    reveals.filter((r) => r.blur).forEach(({ el, words, blur }) => {
      gsap.fromTo(words, { opacity: blur ? 0.08 : 0.22 }, {
        opacity: 1, ease: 'none', stagger: 0.1,
        scrollTrigger: { trigger: el, start: 'top 85%', end: 'bottom 50%', scrub: true },
      });
    });
  });

  /* ---------- the footer, as on the front page ---------- */
  const ghosts = $$('.foot__ghost');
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
  if (ghosts.length) ScrollTrigger.create({ trigger: '.foot', start: 'top 85%', once: true, onEnter: () => ghost(0) });

  gsap.from('.foot__info > div, .foot__nav, .foot__copy', {
    y: 24, autoAlpha: 0, filter: 'blur(8px)', duration: 1.2, ease: 'expo.out', stagger: 0.08,
    scrollTrigger: { trigger: '.foot__content', start: 'top 85%' },
  });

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
  const end = gsap.timeline({ paused: true });
  end
    .from(phone ? $$('.foot__name .word') : $$('.foot__name .char'), phone
      ? { yPercent: 150, duration: 1.8, delay: 0.2, ease: 'expo.inOut', stagger: { each: 0.12 } }
      : { yPercent: 150, duration: 1.5, ease: 'expo.inOut', stagger: { from: 'center', each: 0.03 } }, 0)
    .fromTo('.foot__end .rule', { scaleX: 0 }, { scaleX: 1, duration: 1.4, ease: 'expo.inOut', immediateRender: true }, 1.3)
    .from('.foot__head .tl__in', { yPercent: 110, autoAlpha: 0, rotate: 6, transformOrigin: '0% 100%', filter: 'blur(8px)', duration: PHI, ease: 'expo.out', stagger: 0.04 }, 0.2)
    .from('.foot__head .hh--nav', { autoAlpha: 0, duration: 1, ease: 'sine.out' }, 0.8)
    .from('.foot__bar .clock', { autoAlpha: 0, duration: 0.6 }, 1.4);
  const shufs = $$('.foot__bar .shuf');
  [[0, 1.0, 0.6, 1.2], [1, 0.5, 0.7, 1.5], [2, 1.3, 0.7, 1.9]].forEach(([i, sp, d, at]) => {
    if (shufs[i]) end.add(() => shuffleIn(shufs[i], sp, d), at);
  });
  ScrollTrigger.create({
    trigger: '.foot__name', start: 'top 100%',
    onEnter: () => end.restart(),
    onLeaveBack: () => { end.pause(0); $$('.foot__bar .shuf .char').forEach((c) => (c.style.opacity = '')); },
  });
  // the fixed menu steps aside on the closing screen, which has its own copy of it
  ScrollTrigger.create({
    trigger: '.foot__end', start: 'top 40%',
    onToggle: (self) => $('.topnav').classList.toggle('is-away', self.isActive),
  });
})();

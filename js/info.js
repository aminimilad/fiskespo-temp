/* INFO page: smooth scroll, the clock, the phone menu, and the scroll animations:
   - the title rises out of its mask on arrival
   - the portrait moves slower than the page
   - [data-reveal] statements come out of a blur word by word as they scroll into view
   - [data-scrub] (the statement over the silhouette): the picture stays pinned while the words clear one
     after another and the text drifts up over it */
(() => {
  const root = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* rolling links, as on the other pages */
  $$('.topnav__links a').forEach((a) => {
    const t = a.textContent;
    a.innerHTML = `<span class="roll"><span data-t="${t}">${t}</span></span>`;
  });

  /* clock: Malmö time */
  const fmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Stockholm' });
  const tick = () => $$('.in-clock').forEach((c) => { c.textContent = fmt.format(new Date()); });
  tick(); setInterval(tick, 10000);

  /* phone menu */
  const burger = $('.burger');
  const setMenu = (open) => { root.classList.toggle('menu-open', open); burger.setAttribute('aria-expanded', open); };
  burger.addEventListener('click', () => setMenu(!root.classList.contains('menu-open')));
  $('.menu').addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });

  /* words: wrap every word (an <em> counts as one) in a span, keeping the spaces between them */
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
      } else {
        const w = document.createElement('span'); w.className = 'w';
        n.replaceWith(w); w.appendChild(n); out.push(w);
      }
    });
    return out;
  }

  const arrive = () => { window.pageArrive && window.pageArrive(); };
  if (reduce || !window.gsap || !window.ScrollTrigger) { arrive(); return; }
  gsap.registerPlugin(ScrollTrigger);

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
    const target = id === '#' ? 0 : $(id);
    if (target === null) return;
    if (lenis) lenis.scrollTo(target, { duration: 1.6 }); else scrollTo({ top: target === 0 ? 0 : target.offsetTop, behavior: 'smooth' });
  });

  /* arrival: the title rises, the intro text follows */
  const go = () => {
    arrive();
    gsap.from('.in-mask > span', { yPercent: 105, duration: 1.5, ease: 'expo.out', delay: 0.15 });
    gsap.from('.in-intro__row > *', { autoAlpha: 0, y: 24, duration: 1.2, ease: 'expo.out', stagger: 0.08, delay: 0.4 });
  };
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(go);

  /* the portrait moves slower than the page */
  gsap.fromTo('.in-photo img', { yPercent: -8 }, {
    yPercent: 8, ease: 'none',
    scrollTrigger: { trigger: '.in-photo', start: 'top bottom', end: 'bottom top', scrub: true },
  });

  /* statements: out of a blur, word by word, while they scroll into view */
  $$('[data-reveal]').forEach((el) => {
    const words = splitWords(el);
    gsap.fromTo(words, { filter: 'blur(10px)', autoAlpha: 0.12, yPercent: 18 }, {
      filter: 'blur(0px)', autoAlpha: 1, yPercent: 0, ease: 'none', stagger: 0.08,
      scrollTrigger: { trigger: el, start: 'top 88%', end: 'bottom 55%', scrub: true },
    });
  });

  /* the statement over the silhouette */
  const over = $('.in-over');
  const words = splitWords($('[data-scrub]'));
  const tl = gsap.timeline({ scrollTrigger: { trigger: over, start: 'top top', end: 'bottom bottom', scrub: true } });
  tl.fromTo('.in-over__text', { y: () => innerHeight * 0.32 }, { y: () => -innerHeight * 0.08, ease: 'none', duration: 1 }, 0)
    .fromTo(words, { filter: 'blur(18px)', autoAlpha: 0, x: 30 }, { filter: 'blur(0px)', autoAlpha: 1, x: 0, ease: 'power1.out', stagger: 0.035, duration: 0.25 }, 0.02)
    .fromTo('.in-over__img img', { scale: 1.15, yPercent: -8 }, { scale: 1, yPercent: 0, ease: 'none', duration: 1 }, 0);

  /* the list rows slide in */
  gsap.from('.in-list__rows li', {
    autoAlpha: 0, y: 30, duration: 1, ease: 'expo.out', stagger: 0.07,
    scrollTrigger: { trigger: '.in-list__rows', start: 'top 85%' },
  });
})();

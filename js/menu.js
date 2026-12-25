/* Phone menu (art-yakushev): the page stays where it is and blurs over (0 → 30px in 1.5 s), the big links
   rise in the upper half, and in the lower half the small texts glitch in letter by letter (shuffled
   letters that settle as each one appears). Closing runs it backwards: the letters glitch out from the
   end, the links drop away, the blur clears. Shared by every page; loaded after the page's own script,
   it swaps the burger and the menu for fresh elements so the older handlers no longer act on them. */
(() => {
  const root = document.documentElement;
  const oldMenu = document.querySelector('.menu');
  const oldBurger = document.querySelector('.burger');
  if (!oldMenu || !oldBurger) return;

  const links = [...oldMenu.querySelectorAll('a')].map((a) => ({ href: a.getAttribute('href'), text: a.textContent.trim() }));
  const menu = document.createElement('div');
  menu.className = 'mm';
  menu.id = 'menu';
  menu.setAttribute('aria-label', 'Menu');
  menu.setAttribute('data-lenis-prevent', '');
  menu.innerHTML = `
    <div class="mm__blur"></div>
    <div class="mm__wrap">
      <nav class="mm__big">${links.map((l) => `<a href="${l.href}"><span>${l.text}</span></a>`).join('')}</nav>
      <div class="mm__small">
        <div class="mm__group mm__g1"><p class="mm__grey" data-mm>Get in touch:</p><a href="mailto:miladvmini@gmail.com" data-mm>miladvmini@gmail.com</a></div>
        <div class="mm__group mm__g2"><a href="https://www.linkedin.com/in/milad-amini-99am/" target="_blank" rel="noopener" data-mm>LinkedIn</a></div>
      </div>
      <p class="mm__copy" data-mm>©2026 All Rights Reserved</p>
    </div>`;
  oldMenu.replaceWith(menu);
  const burger = oldBurger.cloneNode(true);
  oldBurger.replaceWith(burger);

  // every small text into letter spans (spaces stay plain text, so words still break normally)
  menu.querySelectorAll('[data-mm]').forEach((el) => {
    const text = el.textContent;
    el.textContent = '';
    for (const c of text) {
      if (c === ' ') { el.appendChild(document.createTextNode(' ')); continue; }
      const s = document.createElement('span');
      s.className = 'ch';
      s.textContent = c;
      s.dataset.l = c;
      el.appendChild(s);
    }
  });
  const chars = (sel) => [...menu.querySelectorAll(`${sel} .ch`)];
  const g1 = chars('.mm__g1'), g2 = chars('.mm__g2'), g3 = chars('.mm__copy');
  const big = [...menu.querySelectorAll('.mm__big span')];
  const blur = menu.querySelector('.mm__blur');
  const gsap = window.gsap;
  if (gsap) gsap.set(big, { yPercent: 110 });

  /* the glitch: letters shuffle among themselves every 100 ms while they appear (or vanish) one by one */
  const timers = new Set();
  function shuffler(list) {
    const orig = list.map((c) => c.dataset.l);
    let iv = null;
    return {
      start() {
        this.stop();
        iv = setInterval(() => {
          const s = orig.slice();
          for (let i = s.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [s[i], s[j]] = [s[j], s[i]]; }
          list.forEach((c, i) => { c.textContent = s[i]; });
        }, 100);
        timers.add(iv);
      },
      stop() { if (iv) { clearInterval(iv); timers.delete(iv); iv = null; } list.forEach((c, i) => { c.textContent = orig[i]; }); },
    };
  }
  function glitchIn(list, speed, dur) {
    const tl = gsap.timeline();
    if (!list.length) return tl;
    const sh = shuffler(list);
    list.forEach((c) => { c.style.opacity = '0'; });
    tl.call(() => sh.start(), null, 0);
    list.forEach((c, i) => tl.call(() => { c.style.opacity = '1'; }, null, i * 0.04 * speed));
    tl.call(() => sh.stop(), null, dur);
    tl.to({}, { duration: 0.3 });
    tl.eventCallback('onKill', () => sh.stop());
    return tl;
  }
  function glitchOut(list, speed, dur) {
    const tl = gsap.timeline();
    if (!list.length) return tl;
    const sh = shuffler(list);
    tl.call(() => sh.start(), null, 0);
    for (let i = 0; i < list.length; i++) {
      const c = list[list.length - 1 - i];
      tl.call(() => { c.style.opacity = '0'; }, null, i * 0.045 * speed);
    }
    tl.call(() => { sh.stop(); list.forEach((c) => { c.style.opacity = '0'; }); }, null, Math.max(dur, (list.length - 1) * 0.045 * speed + 0.01));
    tl.eventCallback('onKill', () => sh.stop());
    return tl;
  }

  let open = false, lockUntil = 0, tl = null, blurTl = null;
  const allChars = [...g1, ...g2, ...g3];
  const killAll = () => {
    tl && tl.kill(); blurTl && blurTl.kill();
    timers.forEach((t) => clearInterval(t)); timers.clear();
  };

  function show() {
    open = true;
    root.classList.add('menu-open');
    burger.setAttribute('aria-expanded', 'true');
    menu.style.display = 'block';
    if (!gsap) { allChars.forEach((c) => { c.style.opacity = '1'; }); return; }
    lockUntil = performance.now() + 1200;
    killAll();
    allChars.forEach((c) => { c.style.opacity = '0'; });
    blurTl = gsap.fromTo(blur, { backdropFilter: 'blur(0px)', webkitBackdropFilter: 'blur(0px)', opacity: 0 },
      { backdropFilter: 'blur(30px)', webkitBackdropFilter: 'blur(30px)', opacity: 1, duration: 1.4, ease: 'power3.out' });
    // the text comes in with the blur, not before it
    tl = gsap.timeline({ delay: 0.05 });
    tl.fromTo(big, { yPercent: 110 }, { yPercent: 0, duration: 1.2, ease: 'expo.out', stagger: 0.07 }, 0.05)
      .add(glitchIn(g1, 0.5, 1.2), 0.2)
      .add(glitchIn(g2, 0.3, 0.6), '<+0.4')
      .add(glitchIn(g3, 0.6, 0.6), '<+0.2');
  }

  function hide(fast) {
    open = false;
    root.classList.remove('menu-open');
    burger.setAttribute('aria-expanded', 'false');
    const done = () => { menu.style.display = ''; };
    if (!gsap || fast) { killAll(); if (gsap) gsap.set(big, { yPercent: 110 }); allChars.forEach((c) => { c.style.opacity = '0'; }); done(); return; }
    lockUntil = performance.now() + 900;
    killAll();
    const S = 1 / 3;
    tl = gsap.timeline();
    tl.add(glitchOut(g3, 0.8 * S, 0.7 * S), 0)
      .add(glitchOut(g2, 0.4 * S, 0.8 * S), '<+0.1')
      .add(glitchOut(g1, 0.6 * S, 1.5 * S), '<+0.167')
      .to(big, { yPercent: -110, duration: 0.7, ease: 'expo.in', stagger: { each: 0.05, from: 'end' } }, 0.05);
    blurTl = gsap.to(blur, { backdropFilter: 'blur(0px)', webkitBackdropFilter: 'blur(0px)', opacity: 0, duration: 0.9, ease: 'power2.inOut', delay: 0.1, onComplete: done });
  }

  burger.addEventListener('click', () => {
    if (performance.now() < lockUntil) return;
    open ? hide() : show();
  });
  // a link closes the menu at once, so the page (or the next one) is not seen through the blur
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) hide(true); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) hide(); });
  // back to a wider screen: no menu
  matchMedia('(min-width: 861px)').addEventListener('change', (e) => { if (e.matches && open) hide(true); });
})();

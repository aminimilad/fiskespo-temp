/* Contact page: the address rises line by line, the note and the form follow; the form is sent to the
   site's own mail function (api/contact.js) without leaving the page. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const page = $('.ct');
  if (!page) return;
  // the site's own sender (api/contact.js on Vercel); GitHub Pages has none, so it posts there too
  const API = 'https://milad.studio/api/contact';

  const gsap = window.gsap;
  if (gsap) {
    gsap.from('.ct-big a > *', { yPercent: 105, duration: 1.5, ease: 'expo.out', stagger: 0.08, delay: 0.15 });
    gsap.from('.ct-note, .ct-field, .ct-send', { autoAlpha: 0, y: 24, duration: 1.2, ease: 'expo.out', stagger: 0.06, delay: 0.55 });
  }

  /* the note's last line sits on the baseline of .com (a zero-size inline box marks where a baseline is) */
  const note = $('.ct-note');
  const wide = matchMedia('(min-width: 861px)');
  // measured with the rise-in's transform taken off for a moment, so it works while that runs
  const baseline = (el) => {
    const tf = el.style.transform;
    el.style.transform = 'none';
    const m = document.createElement('i');
    m.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
    el.appendChild(m);
    const y = m.getBoundingClientRect().top;
    m.remove();
    el.style.transform = tf;
    return y;
  };
  const alignNote = () => {
    if (!note) return;
    note.style.top = '';
    if (!wide.matches) return;
    const com = $('.ct-l4 span');
    note.style.top = (baseline(com) - baseline(note)) + 'px';
  };
  alignNote();
  if (document.fonts) document.fonts.ready.then(alignNote);
  addEventListener('resize', alignNote);

  /* hover over a line of the address: its letters glitch (random letters that settle one by one, left to right) */
  const POOL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ@.0123456789';
  $$('.ct-big a').forEach((a) => {
    const span = a.querySelector('span:not(.ct-arrow)');
    if (!span) return;
    const text = span.textContent;
    // letters are split only while glitching: separate letter boxes would lose the font's kerning
    let iv = 0;
    const run = () => {
      clearInterval(iv);
      span.textContent = '';
      const chars = [...text].map((c) => {
        const s = document.createElement('span');
        s.className = 'ch';
        span.appendChild(s);
        return { el: s, c };
      });
      const t0 = performance.now();
      const tick = () => {                                     // new random letters every 50 ms
        const t = performance.now() - t0;
        let busy = false;
        chars.forEach((o, i) => {
          if (t < 120 + i * 60) { o.el.textContent = POOL[(Math.random() * POOL.length) | 0]; busy = true; }   // each letter lands a little after the one before
          else o.el.textContent = o.c;
        });
        if (!busy) { clearInterval(iv); span.textContent = text; }
      };
      tick();
      iv = setInterval(tick, 50);
    };
    a.addEventListener('mouseenter', run);
  });

  const form = $('.ct-form');
  const send = $('.ct-send', form);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if ($('.ct-hp', form).value) return;                  // a bot filled the hidden field
    page.classList.remove('is-failed');
    const data = Object.fromEntries(new FormData(form));
    delete data._honey;
    const label = send.textContent;
    send.disabled = true;
    send.textContent = 'Please wait…';
    // if sending takes a while, say so, and give up after a minute
    const slow = setTimeout(() => { send.textContent = 'Still sending…'; }, 8000);
    const ctl = new AbortController();
    const cut = setTimeout(() => ctl.abort(), 60000);
    try {
      const res = await fetch(API, {
        method: 'POST',
        signal: ctl.signal,
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out.ok) throw new Error(out.error || res.status);
      page.classList.add('is-sent');
      if (window.ScrollTrigger) ScrollTrigger.refresh();
    } catch (err) {
      console.warn('Contact form:', err && err.message);
      page.classList.add('is-failed');
      send.disabled = false;
      send.textContent = label;
    } finally {
      clearTimeout(slow); clearTimeout(cut);
    }
  });
})();

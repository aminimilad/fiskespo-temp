/* Contact page: the address rises line by line, the note and the form follow; the form is sent with
   FormSubmit (formsubmit.co) straight to the inbox, without leaving the page. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const page = $('.ct');
  if (!page) return;
  const TO = 'miladvmini@gmail.com';

  const gsap = window.gsap;
  if (gsap) {
    gsap.from('.ct-big a > *', { yPercent: 105, duration: 1.5, ease: 'expo.out', stagger: 0.08, delay: 0.15 });
    gsap.from('.ct-note p, .ct-field, .ct-send', { autoAlpha: 0, y: 24, duration: 1.2, ease: 'expo.out', stagger: 0.06, delay: 0.55 });
  }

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
    // FormSubmit can take a minute to answer: say so, and give up after two
    const slow = setTimeout(() => { send.textContent = 'Still sending…'; }, 8000);
    const ctl = new AbortController();
    const cut = setTimeout(() => ctl.abort(), 120000);
    try {
      const res = await fetch(`https://formsubmit.co/ajax/${TO}`, {
        method: 'POST',
        signal: ctl.signal,
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          ...data,
          _subject: `New enquiry from ${data.name || 'the website'}`,
          _replyto: data.email,
          _template: 'table',
          _captcha: 'false',
        }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || String(out.success) !== 'true') throw new Error(out.message || res.status);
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

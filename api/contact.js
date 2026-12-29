/* The contact form's own mail sender (a Vercel function, no form service in between): it checks the
   fields and mails them to the inbox through Gmail. Set in Vercel, Settings → Environment Variables:
   GMAIL_USER (the Gmail address that sends and receives) and GMAIL_APP_PASSWORD (a Google app password). */
const nodemailer = require('nodemailer');

const ORIGINS = ['https://milad.studio', 'https://www.milad.studio', 'https://aminimilad.github.io'];
const clean = (v, max) => String(v == null ? '' : v).replace(/[\r\n]+/g, ' ').trim().slice(0, max);
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const recent = new Map();             // a few sends per address per warm instance, against floods

module.exports = async (req, res) => {
  const origin = req.headers.origin || '';
  if (ORIGINS.includes(origin) || /^http:\/\/localhost(:\d+)?$/.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });

  let b = req.body || {};
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  if (b._honey) return res.status(200).json({ ok: true });            // a bot filled the hidden field

  const name = clean(b.name, 200);
  const email = clean(b.email, 200);
  const organization = clean(b.organization, 256);
  const service = clean(b.service, 256);
  const message = String(b.message == null ? '' : b.message).trim().slice(0, 5000);
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !service) {
    return res.status(400).json({ ok: false, error: 'Please fill in name, email and service.' });
  }

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  const now = Date.now();
  const hits = (recent.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  if (hits.length >= 5) return res.status(429).json({ ok: false, error: 'Too many messages, try again later.' });
  hits.push(now); recent.set(ip, hits);

  const user = process.env.GMAIL_USER, pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) return res.status(500).json({ ok: false, error: 'Mail is not set up yet.' });

  const rows = [['Name', name], ['Email', email], ['Organization', organization || '–'], ['Service', service], ['Message', message || '–']];
  try {
    const mail = nodemailer.createTransport({ service: 'gmail', auth: { user, pass } });
    await mail.sendMail({
      from: `"milad.studio" <${user}>`,
      to: user,
      replyTo: `"${name.replace(/"/g, '')}" <${email}>`,
      subject: `New enquiry from ${name}`,
      text: rows.map(([k, v]) => `${k}: ${v}`).join('\n'),
      html: `<table cellpadding="6" style="font:15px/1.4 sans-serif">${rows.map(([k, v]) =>
        `<tr><td style="color:#888;vertical-align:top">${k}</td><td>${esc(v).replace(/\n/g, '<br>')}</td></tr>`).join('')}</table>`,
    });
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('contact mail failed:', err && err.message);
    return res.status(502).json({ ok: false, error: 'Could not send right now.' });
  }
};

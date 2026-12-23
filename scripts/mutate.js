// Each mutant must trip the named gate. Anchors are derived from the live record, never hard-coded to a state.
'use strict';
const fs = require('fs');
const path = require('path');
const { runGates } = require('./gates');

const stated = (r) => r.state === 'stated';

function mutations(register) {
  const edit = (file, fn) => (dir) => {
    const p = path.join(dir, file), before = fs.readFileSync(p, 'utf8'), after = fn(before);
    if (after === before) throw new Error(`anchor not found in ${file}`);
    fs.writeFileSync(p, after);
  };
  const append = (file, text) => edit(file, (s) => s + text);
  const inMain = (text) => edit('index.html', (s) => s.replace('</main>', `${text}</main>`));
  return [
    ['logo removed', 'logo-in-dist', (d) => fs.rmSync(path.join(d, 'brand/harrier-mark.png'))],
    ['broken stylesheet path', 'local-refs-resolve', edit('index.html', (s) => s.replace('href="style.css"', 'href="styles.css"'))],
    ['CA slot flipped', 'ca-slot', edit('index.html', (s) => stated(register.ca)
      ? s.replace('id="ca" data-copy-ca', 'id="ca" disabled data-copy-ca')
      : s.replace('id="ca" disabled', 'id="ca" data-copy-ca'))],
    ['own row state flipped', 'own-row-branch', edit('index.html', (s) => s.replace(`data-own data-state="${register.ca.state}"`, 'data-own data-state="other"'))],
    ['social link flipped', 'link-rule', edit('index.html', (s) => stated(register.x)
      ? s.replace(`href="${register.x.url}"`, '')
      : s.replace('<span data-social="X"', '<a data-social="X" href="https://x.com/nobody"'))],
    ['stray address', 'address-registry', inMain(`<p>${'Stray7' + 'A'.repeat(32)}</p>`)],
    ['stray 0x address', 'address-registry', inMain(`<p>0x${'ab'.repeat(20)}</p>`)],
    ['date injected', 'no-dates', inMain('<p>as of 12:30</p>')],
    ['hex literal', 'palette-literals', append('style.css', '\n.z { color: #123456; }\n')],
    ['ch unit', 'no-ch-units', append('style.css', '\n.z { max-width: 40ch; }\n')],
    ['reduced motion removed', 'reduced-motion', edit('style.css', (s) => s.replace('prefers-reduced-motion: reduce', 'prefers-reduced-motion: none'))],
    ['unused keyframes', 'keyframes-applied', append('motion.css', '\n@keyframes ghost { to { opacity: 0; } }\n')],
    ['motion fallback removed', 'motion-reduced', edit('motion.css', (s) => s.replace('.fx-canvas, .cursor-glow, .ca::before, .ca::after { display: none; }', ''))],
    ['offscreen pause removed', 'offscreen-pause', edit('motion.css', (s) => s.replace('animation-play-state: paused !important', 'animation-play-state: running'))],
    ['remote image', 'assets-local', inMain('<img src="https://example.com/a.png" alt="">')],
    ['section removed', 'new-sections', edit('index.html', (s) => s.replace('id="faq"', 'id="faqs"'))],
    ['community link flipped', 'community-link-rule', edit('index.html', (s) => stated(register.x)
      ? s.replace(`data-card="X" href="${register.x.url}"`, 'data-card="X"')
      : s.replace('data-card="X"', 'data-card="X" href="https://x.com/nobody"'))],
    ...(stated(register.ca) ? [] : [['live buy link', 'trade-inert', inMain('<a href="https://example.com">Buy</a>')]]),
    ['sound added', 'no-audio', inMain('<audio></audio>')],
    ['oversized asset', 'page-weight', (d) => fs.writeFileSync(path.join(d, 'brand/harrier-mark.png'), require('crypto').randomBytes(500000))],
    ['pump made serial', 'market-wiring', edit('app.js', (s) => s.replace('Promise.allSettled([dex, pump])', 'Promise.all([dex])'))]
  ];
}

function runMutations(dir, register, scratch) {
  return mutations(register).map(([name, gate, apply]) => {
    fs.rmSync(scratch, { recursive: true, force: true });
    fs.cpSync(dir, scratch, { recursive: true });
    try {
      apply(scratch);
      return { name, caught: runGates(scratch, register).some((r) => r.name === gate && !r.ok) };
    } catch (e) {
      return { name: `${name} (${e.message})`, caught: false };
    }
  });
}

module.exports = { runMutations };

'use strict';
const fs = require('fs');
const path = require('path');
const png = require('./png');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const stated = (r) => r.state === 'stated';
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const LOGO_OPAQUE = 'brand/LOGO HARRIER PNG.png';
const LOGO_CLEAR = 'brand/LOGO HARRIER PNG...png';

const ICON_X = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>';
const ICON_GH = '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg>';

// Link rule: the record stores the URL, the handle is derived, and only stated records get an href.
function social(record, label, icon) {
  if (stated(record) && /^https:\/\//.test(record.url || '')) {
    const handle = new URL(record.url).pathname.split('/').filter(Boolean)[0] || '';
    return `<a data-social="${label}" href="${esc(record.url)}" target="_blank" rel="noreferrer" aria-label="Harrier on ${label}${handle ? ` (${esc(handle)})` : ''}">${icon}</a>`;
  }
  return `<span data-social="${label}" role="img" aria-disabled="true" aria-label="${label}: not open yet">${icon}</span>`;
}

const icon = (d) => `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const tint = (d) => d.replace(/^<(\w+) /, '<$1 class="tint" ');
const CONTROLS = [
  ['Playbook', 'Spell out triggers for getting in, getting out. Pilots should obey, noting each choice.', '<path d="M12 6h20l6 6v30H12z"/><path d="M18 18h14M18 26h14M18 34h8"/>'],
  ['Territory', 'Choose which launch streams get scanned and which pools may receive buys.', '<circle cx="24" cy="24" r="17"/><circle cx="24" cy="24" r="8"/><path d="M24 24l12-12"/>'],
  ['Guardrails', 'Caps for order size, holdings, slippage, depth, losses per day. Stops try; they never promise.', '<path d="M24 5l16 6v12c0 10-7 17-16 20C15 40 8 33 8 23V11z"/><path d="M17 24l5 5 10-10"/>'],
  ['Hangar wallet', 'Separate wallets keep bad experiments away from remaining coins.', '<rect x="6" y="12" width="36" height="26" rx="4"/><path d="M30 22h12v8H30z"/>'],
  ['Logbook', 'Path, price, cost, signature: kept for each fill, losers too.', '<path d="M8 40V8M8 40h34"/><path d="M14 32l8-10 7 6 11-16"/>'],
  ['Cut power', 'Freeze new buys, or ground pilots for good. Grounded means zero signing.', '<circle cx="24" cy="27" r="10"/><path d="M24 6v18"/><path d="M34 12a17 17 0 1 1-20 0"/>'],
  ['Two temperaments', 'Literal playbook, adaptive model: choose one. Fences bind both.', '<path d="M6 24L20 10v28z"/><path d="M42 24L28 10v28z"/>'],
  ['Stuck alarms', 'When a sell finds no taker, the owner gets told, plus each attempt stays listed.', '<path d="M12 34V22a12 12 0 0 1 24 0v12z"/><path d="M8 34h32M20 40h8"/>']
];
const STATS = [
  ['stat-count', 'Boosted mints', 'Unique Solana entries, current boost feed.', ''],
  ['stat-vol', 'Day turnover', 'Volume summed for listed rows.', ''],
  ['stat-liq', 'Pooled depth', 'Liquidity summed for listed rows.', ''],
  ['stat-up', 'Climbing', 'Listed names showing a gain today.', ''],
  ['stat-top', 'Sharpest climb', 'Best day change among listed rows.', 'wide']
];
const ROUTE = [
  ['Perch', 'Limits come first: order size, slippage, budget, venues.'],
  ['Scan', 'A pilot watches launch feeds, pools, hunting trigger matches.'],
  ['Strike', 'A buy goes out only if every fence allows it.'],
  ['Return', 'Exits obey chosen markers, then both legs reach Logbook.']
];
const FAQ = [
  ['Can I run a pilot today?', 'No. Harrier remains under construction. So far only this site, price board included, works.'],
  ['Does Harrier have any token?', 'Once announced, its mint shows up top. Until then, treat every address claiming Harrier as fake.'],
  ['Where do board prices come from?', 'Your browser requests them from DexScreener, roughly each minute. Appearing there proves nothing about quality.'],
  ['Could pilots cause losses?', 'Yes. Prices gap, pools drain, sells fail. Limits narrow exposure but cannot remove it.'],
  ['Might someone request wallet secrets?', 'Never hand them over. Nobody from Harrier needs recovery words or private keys.'],
  ['What does Harrier charge?', 'Nothing has been announced about pricing.']
];
const BANDS = [['Launch feeds', 'Bonding curves', 'Open pools', 'Written fences'], ['Eyes high', 'Rules tight', 'Paper trail', 'Cut power']];
const LOOPS = [
  ['Compose the plan.', 'Triggers slot together ahead of takeoff.'],
  ['Thin the flock.', 'Weak candidates drop out early.'],
  ['Write it down.', 'Each fill gets one line.'],
  ['Stay with it.', 'Holdings stay watched after pools move.']
];

function communityCard(record, label, icon, text) {
  const body = `${icon}<h3>${label}</h3><p>${text}</p>`;
  if (stated(record) && /^https:\/\//.test(record.url || '')) {
    return `<a class="card spot comm ring" data-reveal data-card="${label}" href="${esc(record.url)}" target="_blank" rel="noreferrer">${body}<span class="pill">Open ↗</span></a>`;
  }
  return `<div class="card spot comm" data-reveal data-card="${label}" aria-disabled="true">${body}<span class="pill">Not announced yet</span></div>`;
}

function values(register) {
  const ca = register.ca, live = stated(ca);
  if (live && !BASE58.test(ca.value || '')) throw new Error('register.ca is stated but value is not a Solana address');
  const caText = live ? esc(ca.value) : 'Not announced yet';
  const caButton = live
    ? `<button type="button" class="ca-btn" id="ca" data-copy-ca aria-live="polite"><span class="ca-val mono">${caText}</span><span class="ca-hint" data-hint>Tap to copy</span></button>`
    : `<button type="button" class="ca-btn" id="ca" disabled aria-disabled="true"><span class="ca-val mono">· · · · ·</span><span class="ca-hint">Not announced yet</span></button>`;
  const caActions = live
    ? `<button type="button" class="btn btn-sm" data-copy-ca>Copy mint</button><a class="btn btn-sm" id="chart" href="https://dexscreener.com/solana/${caText}" target="_blank" rel="noreferrer">DexScreener chart ↗</a>`
    : '<button type="button" class="btn btn-sm" disabled>Copy mint</button><span class="btn btn-sm" id="chart" aria-disabled="true">DexScreener chart ↗</span>';
  const cell = (c, label, text) => `<div class="cell ${c}" data-label="${label}"><span>${text}</span></div>`;
  const ownRow = `<div class="mrow own spot" data-own data-state="${ca.state}"><div class="id"><span class="logo brandlogo"><img src="brand/harrier-mark.png" alt="Harrier logo"></span><div><span class="sym">HARRIER</span><span class="nm">${live ? 'Harrier' : '· · · · ·'}</span></div></div>`
    + ['price:Price', 'chg:24h', 'vol:Volume', 'liq:Liquidity'].map((s) => { const [c, l] = s.split(':'); return cell(c, l, '· · · · ·'); }).join('') + '</div>';
  return {
    domain: esc(register.domain.value),
    caState: ca.state, caButton, caText, caActions, ownRow,
    social: social(register.x, 'X', ICON_X) + social(register.github, 'GitHub', ICON_GH),
    navLinks: [['#markets', 'Board'], ['#control', 'Controls'], ['#walk', 'Sketches'], ['#follow', 'Sample'], ['#modes', 'Pilots'], ['#faq', 'FAQ']].map(([h, t]) => `<a href="${h}">${t}</a>`).join(''),
    controls: CONTROLS.map(([t, p, d]) => `<li class="card spot control" data-reveal>${icon(tint(d))}<h3>${t}</h3><p>${p}</p></li>`).join(''),
    stats: STATS.map(([id, t, p, c]) => `<div class="card spot stat ring ${c}" data-reveal><dt class="eyebrow">${t}</dt><dd class="stat-n" id="${id}">—</dd><dd><p id="${id}-note">${p}</p></dd></div>`).join(''),
    route: ROUTE.map(([t, p], i) => `<li><span class="node">${i + 1}</span><div><h3 class="h3">${t}</h3><p>${p}</p></div></li>`).join(''),
    bands: `<div class="band" aria-hidden="true">${BANDS.map((words, i) => `<div class="track${i ? ' back' : ''}">${[...words, ...words, ...words, ...words].map((t) => `<span>${t}</span>`).join('')}</div>`).join('')}</div>`,
    caCopy: live ? '<button type="button" class="btn btn-primary" data-copy-ca>Copy mint</button>' : '<button type="button" class="btn" disabled>Copy mint</button>',
    community: communityCard(register.x, 'X', ICON_X, 'Short notes and announcements will live here once a handle exists.')
      + communityCard(register.github, 'GitHub', ICON_GH, 'Source will live here once a repository is opened.'),
    faq: FAQ.map(([q, a], i) => `<div class="faq-item" data-reveal><h3><button type="button" id="faq-q${i}" aria-expanded="false" aria-controls="faq-a${i}"><span>${q}</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button></h3><div class="faq-a" id="faq-a${i}" role="region" aria-labelledby="faq-q${i}"><div><p>${a}</p></div></div></div>`).join(''),
    loops: LOOPS.map(([t, p], i) => `<li class="card spot loop l${i + 1}" data-reveal><div class="plate" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div><h3>${t}</h3><p>${p}</p></li>`).join(''),
    venues: register.venues.map((v) => `<li><div><div>${esc(v.value)}</div><small>${esc(v.kind)}</small></div><span class="pill">${stated(v) ? 'connected' : 'planned'}</span></li>`).join(''),
    bars: Array.from({ length: 12 }, (_, i) => `<i style="animation-delay:-${(i * 0.23).toFixed(2)}s"></i>`).join('')
  };
}

function build(register, outDir) {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(outDir, 'brand'), { recursive: true });
  const tokens = read('src/tokens.css');
  const hex = (name) => tokens.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`))[1];

  // Logo: the original file is copied verbatim; the on-page mark is cropped from the clear version.
  fs.copyFileSync(path.join(ROOT, LOGO_OPAQUE), path.join(outDir, 'brand/harrier-logo.png'));
  const clear = png.decode(fs.readFileSync(path.join(ROOT, LOGO_CLEAR)));
  const box = png.alphaBounds(clear);
  const mark = png.resizePremultiplied(clear, box, 960);
  fs.writeFileSync(path.join(outDir, 'brand/harrier-mark.png'), png.encodeRGBA(mark.w, mark.h, mark.px));

  // Favicon: outline traced from the logo's pixel grid, fitted into 32x32.
  const k = 30 / box.w, dy = (32 - box.h * k) / 2;
  const d = png.outlines(clear, box, 4).map((loop) => 'M' + loop.map(([x, y]) => `${(1 + x * k).toFixed(2)} ${(dy + y * k).toFixed(2)}`).join('L') + 'Z').join('');
  fs.writeFileSync(path.join(outDir, 'favicon.svg'),
    `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="${hex('ground')}"/><path fill="${hex('white')}" d="${d}"/></svg>\n`);

  const v = { ...values(register), markW: mark.w, markH: mark.h, themeColor: hex('ground') };
  const html = read('src/index.html').replace(/\{\{(\w+)\}\}/g, (m, key) => { if (!(key in v)) throw new Error(`unknown slot ${m}`); return v[key]; });
  fs.writeFileSync(path.join(outDir, 'index.html'), html);
  for (const f of ['tokens.css', 'style.css', 'motion.css', 'app.js', 'motion.js']) fs.copyFileSync(path.join(ROOT, 'src', f), path.join(outDir, f));
  const { ca, marketSource, x, github } = register;
  fs.writeFileSync(path.join(outDir, 'config.js'), `window.HARRIER = ${JSON.stringify({ ca, marketSource, x, github }, null, 1)};\n`);
}

module.exports = { build };

if (require.main === module) {
  const { runGates } = require('./gates');
  const { runMutations } = require('./mutate');
  const register = require('../src/register');
  const tmp = path.join(ROOT, '.gate');
  // Fixture for the stated branch: address-shaped, generated here, never shipped.
  const fixture = 'Fixture' + '1'.repeat(30) + 'Mint';
  const branches = [
    { label: 'ca absent', register: { ...register, ca: { state: 'absent', value: null } }, dir: path.join(tmp, 'absent') },
    { label: 'ca stated', register: { ...register, ca: { state: 'stated', value: fixture } }, dir: path.join(tmp, 'stated') }
  ];
  let failed = 0, gates = 0, mutations = 0;
  try {
    build(register, path.join(ROOT, 'dist'));
    console.log(`built dist/ (ca ${register.ca.state})`);
    for (const b of [{ label: 'dist', register, dir: path.join(ROOT, 'dist') }, ...branches]) {
      if (b.label !== 'dist') build(b.register, b.dir);
      const results = runGates(b.dir, b.register);
      gates = results.length;
      if (b.label === 'dist') console.log(results.weight);
      const bad = results.filter((r) => !r.ok);
      failed += bad.length;
      console.log(`[${b.label}] gates ${results.length - bad.length}/${results.length} passed`);
      bad.forEach((r) => console.log(`   FAIL ${r.name}: ${r.detail}`));
    }
    for (const b of branches) {
      const res = runMutations(b.dir, b.register, path.join(tmp, 'mutant'));
      mutations += res.length;
      const missed = res.filter((r) => !r.caught);
      failed += missed.length;
      console.log(`[${b.label}] mutations ${res.length - missed.length}/${res.length} caught`);
      missed.forEach((r) => console.log(`   MISSED ${r.name}`));
    }
  } finally {
    // only what this run made: the browser suite may still hold a profile folder in here
    for (const d of ['absent', 'stated', 'mutant']) fs.rmSync(path.join(tmp, d), { recursive: true, force: true });
    try { fs.rmdirSync(tmp); } catch (e) { /* not empty */ }
  }
  console.log(`gate count ${gates}, mutation runs ${mutations}, failures ${failed}`);
  process.exitCode = failed ? 1 : 0;
}

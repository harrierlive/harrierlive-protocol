'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

const ROOT = path.join(__dirname, '..');
const stated = (r) => r.state === 'stated';
const must = (cond, detail) => { if (!cond) throw new Error(detail); };

function walk(dir, skip = []) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => skip.includes(e.name) ? [] : e.isDirectory() ? walk(path.join(dir, e.name), skip) : [path.join(dir, e.name)]);
}
const visibleText = (html) => html.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/g, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, '\n');
const attrText = (html) => [...html.matchAll(/\b(?:alt|aria-label|title|content)="([^"]*)"/g)].map((m) => m[1]);
const jsStrings = (js) => [...js.matchAll(/'((?:[^'\\\n]|\\.)*)'|`([^`]*)`/g)].map((m) => m[1] ?? m[2]).filter((s) => /[a-z] [a-z]/i.test(s));
const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);

function runGates(dist, register) {
  const r = (f) => fs.readFileSync(path.join(dist, f), 'utf8');
  const results = [];
  let weight = '';
  const gate = (name, fn) => { try { fn(); results.push({ name, ok: true }); } catch (e) { results.push({ name, ok: false, detail: e.message }); } };
  const has = (f) => fs.existsSync(path.join(dist, f));
  const html = has('index.html') ? r('index.html') : '';
  const live = stated(register.ca);
  const css = () => r('style.css') + r('motion.css');
  const js = () => r('app.js') + '\n' + r('motion.js');

  gate('logo-in-dist', () => {
    for (const f of ['brand/harrier-logo.png', 'brand/harrier-mark.png']) {
      must(has(f) && fs.readFileSync(path.join(dist, f)).subarray(1, 4).toString() === 'PNG', `${f} missing or not PNG`);
    }
    must(/<img src="brand\/harrier-mark\.png"/.test(html), 'index.html does not show the mark by relative path');
    must(html.includes('href="brand/harrier-logo.png"'), 'index.html does not reference the copied logo');
  });
  gate('local-refs-resolve', () => {
    const missing = [...html.matchAll(/\b(?:src|href)="([^"#]+)"/g)].map((m) => m[1]).filter((u) => !/^[a-z]+:/.test(u) && !has(u));
    must(!missing.length, `unresolved: ${missing.join(', ')}`);
    must(![...html.matchAll(/\b(?:src|href)="\//g)].length, 'root-absolute path found');
  });
  gate('ca-slot', () => {
    const btn = html.match(/<button[^>]*id="ca"[^>]*>[\s\S]*?<\/button>/);
    must(btn, 'no CA slot');
    if (live) must(btn[0].includes(register.ca.value) && btn[0].includes('data-copy-ca') && !btn[0].includes('disabled'), 'stated CA not shown in full and copyable');
    else must(btn[0].includes('disabled') && !btn[0].includes('data-copy-ca') && !/dexscreener\.com\/solana\//.test(html), 'CA absent but slot or chart link is live');
  });
  gate('ca-at-top', () => must(html.indexOf('id="ca-slot"') > 0 && html.indexOf('id="ca-slot"') < html.indexOf('<main'), 'CA slot is not above the main content'));
  gate('own-row-branch', () => {
    must(html.includes(`data-own data-state="${register.ca.state}"`), 'own row does not follow the CA record');
    must(!/<a[^>]*data-own/.test(html), 'placeholder row is clickable');
    must(/data-own[^>]*>[\s\S]{0,120}brand\/harrier-mark\.png/.test(html), 'own row lacks brand logo');
  });
  gate('social-both-present', () => {
    for (const k of ['X', 'GitHub']) must((html.match(new RegExp(`data-social="${k}"`, 'g')) || []).length === 2, `${k} icon missing from header or footer`);
    must(html.indexOf('data-social="X"') < html.indexOf('<main'), 'social not in header');
  });
  gate('link-rule', () => {
    for (const [key, label] of [['x', 'X'], ['github', 'GitHub']]) {
      const rec = register[key];
      for (const m of html.matchAll(new RegExp(`<(\\w+) data-social="${label}"([^>]*)>`, 'g'))) {
        if (stated(rec)) must(m[1] === 'a' && m[2].includes(`href="${rec.url}"`), `${label} stated but not linked`);
        else must(m[1] !== 'a' && !m[2].includes('href'), `${label} not stated but has href`);
      }
    }
    must(!html.includes('href="#"'), 'empty href');
  });
  gate('address-registry', () => {
    // Every address-shaped string must be a stated registry value. The CA itself is exempt.
    const registry = new Set();
    JSON.stringify(register, (k, v) => { if (v && v.state === 'stated') Object.values(v).forEach((s) => registry.add(s)); return v; });
    if (live) registry.add(register.ca.value);
    const found = [];
    for (const f of walk(dist).filter((f) => /\.(html|js|css)$/.test(f))) {
      const text = fs.readFileSync(f, 'utf8');
      const hits = text.match(/(?<![A-Za-z0-9])(0x[0-9a-fA-F]{40}|(?=[1-9A-HJ-NP-Za-km-z]*\d)(?=[1-9A-HJ-NP-Za-km-z]*[A-Z])[1-9A-HJ-NP-Za-km-z]{32,44})(?![A-Za-z0-9])/g) || [];
      hits.filter((h) => !registry.has(h)).forEach((h) => found.push(`${path.basename(f)}:${h}`));
    }
    must(!found.length, `unregistered address: ${found.join(', ')}`);
  });
  gate('no-dates', () => {
    const text = [visibleText(html), ...attrText(html), ...jsStrings(js())].join('\n');
    const hit = text.match(/\b(19|20)\d{2}\b(?!ms)|\b\d{1,2}:\d{2}\b|\bas of\b|\bchecked\b|\bupdated\b|\b(January|February|March|April|June|July|August|September|October|November|December)\b|\b\d+\s?(s|sec|min|hours?|days?) ago\b/i);
    must(!hit, `date or clock string: ${hit && hit[0]}`);
    must(!/new Date\(|toLocaleDateString|toLocaleTimeString/.test(js()), 'a script formats a date');
  });
  gate('palette-literals', () => {
    const allowed = new Set(r('tokens.css').match(/#[0-9a-f]{6}\b/gi));
    for (const f of ['style.css', 'app.js', 'motion.css', 'motion.js']) must(!/#[0-9a-fA-F]{3,8}\b(?![-\w])|\brgba?\(|\bhsla?\(/.test(r(f).replace(/getElementById|#ticker/g, '')), `colour literal in ${f}`);
    for (const f of ['index.html', 'favicon.svg']) for (const h of r(f).match(/#[0-9a-fA-F]{6}\b/g) || []) must(allowed.has(h), `${h} in ${f} is not a token`);
  });
  gate('no-ch-units', () => must(!/[\d.]ch\b/.test(css() + r('tokens.css') + html), 'ch unit found'));
  gate('reduced-motion', () => {
    const block = r('style.css').split('@media (prefers-reduced-motion: reduce)')[1] || '';
    must(/animation:\s*none !important/.test(block) && /transition:\s*none !important/.test(block) && /\.mrow\.own \{ animation: none/.test(block), 'reduced-motion fallback incomplete');
  });
  gate('copy-originality', () => {
    const ref = new Set(JSON.parse(fs.readFileSync(path.join(__dirname, 'ref-bigrams.json'), 'utf8')));
    // Skipped: browser boilerplate (viewport, strict mode) and the platform name Pump.fun.
    const segs = [...visibleText(html).split('\n'), ...attrText(html).filter((s) => !s.startsWith('width=device-width')), ...jsStrings(js()).filter((s) => !/[<>${}=]|^\(|translate|px |^use strict$/.test(s))];
    const shared = new Set();
    for (const s of segs) {
      const w = s.replace(/&#x27;/g, "'").toLowerCase().replace(/’/g, "'").match(/[a-z0-9']+/g) || [];
      for (let i = 0; i + 1 < w.length; i++) if (`${w[i]} ${w[i + 1]}` !== 'pump fun' && ref.has(hash(`${w[i]} ${w[i + 1]}`))) shared.add(`${w[i]} ${w[i + 1]}`);
    }
    must(!shared.size, `shared 2-grams: ${[...shared].join(' | ')}`);
  });
  gate('favicon', () => must(/<svg[^>]*width="32" height="32"[\s\S]*<path /.test(r('favicon.svg')), 'favicon.svg is not a traced 32x32 SVG'));
  gate('market-wiring', () => {
    const js = r('app.js');
    must(/Promise\.allSettled\(\[dex, pump\]\)/.test(js), 'pump.fun not fetched in parallel');
    must(/visibilitychange/.test(js) && /60000/.test(js), 'polling rules missing');
    const cfg = JSON.parse(r('config.js').replace(/^window\.HARRIER = |;\s*$/g, ''));
    must(cfg.marketSource.state === register.marketSource.state && cfg.ca.state === register.ca.state, 'config does not match register');
  });
  gate('repo-hygiene', () => {
    const files = walk(ROOT, ['node_modules', '.git', '.gate', 'brand', 'reference', 'dist']);
    must(!files.some((f) => /CLAUDE\.md$|[\\/]\.claude[\\/]/i.test(f)), 'CLAUDE.md or .claude present');
    const ai = new RegExp(['co-authored' + '-by', 'generated (with|by) (cl' + 'aude|ai)', 'anthro' + 'pic'].join('|'), 'i');
    const bad = files.filter((f) => /\.(md|js|html|css|json)$|LICENSE$/.test(f) && ai.test(fs.readFileSync(f, 'utf8')));
    must(!bad.length, `attribution in ${bad.join(', ')}`);
  });
  gate('keyframes-applied', () => {
    const sheet = css().replace(/\/\*[\s\S]*?\*\//g, '');
    const names = [...sheet.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]);
    must(names.length, 'no keyframes found');
    const rules = [...sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
    const markup = html + js();
    const present = (selector) => selector.split(',').some((s) => (s.replace(/:[\w-]+\([^)]*\)|\[[^\]]*\]|::?[\w-]+/g, '').match(/[.#][\w-]+/g) || []).every((t) => new RegExp(`(?<![\\w-])${t.slice(1)}(?![\\w-])`).test(markup)));
    const idle = names.filter((n) => !rules.some(([, sel, body]) => new RegExp(`animation(-name)?:[^;]*(?<![\\w-])${n}(?![\\w-])`).test(body) && present(sel.trim())));
    must(!idle.length, `keyframes applied to no element: ${idle.join(', ')}`);
  });
  gate('motion-reduced', () => {
    const block = r('motion.css').split('@media (prefers-reduced-motion: reduce)')[1] || '';
    must(/\*, \*::before, \*::after \{ animation: none !important; transition: none !important; \}/.test(block), 'motion.css does not stop animations and transitions');
    must(/\.fx-canvas[^{]*\{ display: none; \}/.test(block), 'canvas not removed under reduced motion');
    must(/\.cursor-glow/.test(block) && /\.control[^{]*\{ transform: none !important/.test(block), 'glow or tilt has no fallback');
    const fx = r('motion.js');
    must(/prefers-reduced-motion: reduce/.test(fx) && /!still\(\)/.test(fx) && /cancelAnimationFrame/.test(fx), 'motion.js ignores the preference');
    must(/prefers-reduced-motion: reduce[\s\S]{0,40}return/.test(html), 'headline split ignores the preference');
  });
  gate('offscreen-pause', () => {
    const fx = r('motion.js');
    must(/IntersectionObserver/.test(fx) && /visibilitychange/.test(fx) && /heroSeen && !document\.hidden/.test(fx), 'canvas does not pause');
    must(/\.off[^{]*\{ animation-play-state: paused !important/.test(r('motion.css')), 'off-screen blocks keep animating');
    must((fx.match(/requestAnimationFrame\(loop\)/g) || []).length === 1, 'more than one effects loop');
  });
  gate('assets-local', () => {
    // The font stylesheet predates this gate and is the single allowed remote asset.
    const allowed = /^https:\/\/fonts\.googleapis\.com\/css2\?family=Inter[^"]*Playfair\+Display/;
    const remote = [...html.matchAll(/<(?:img|script|source|video|audio)\b[^>]*\bsrc="(https?:[^"]+)"/g), ...html.matchAll(/<link\b[^>]*rel="(?:stylesheet|preload|icon|apple-touch-icon)"[^>]*href="(https?:[^"]+)"/g)].map((m) => m[1]).filter((u) => !allowed.test(u));
    must(!remote.length, `remote asset: ${remote.join(', ')}`);
    must(!/url\(\s*['"]?https?:|@import|@font-face/.test(css()), 'stylesheet pulls a remote file');
  });
  gate('new-sections', () => {
    for (const id of ['control', 'route', 'walk', 'community', 'faq']) must(html.includes(`id="${id}"`), `section ${id} missing`);
    const cards = (html.match(/class="card spot control"/g) || []).length;
    must(cards >= 6 && cards <= 8, `feature grid has ${cards} cards`);
    const hops = (html.match(/<span class="node">/g) || []).length;
    must(hops >= 3 && hops <= 4, `route has ${hops} steps`);
    for (const id of ['stat-count', 'stat-vol', 'stat-liq', 'stat-up', 'stat-top']) must(new RegExp(`id="${id}">—<`).test(html), `${id} is not an empty live slot`);
    must((html.match(/class="faq-item"/g) || []).length >= 4 && /aria-expanded="false"/.test(html), 'FAQ incomplete');
  });
  gate('community-link-rule', () => {
    for (const [key, label] of [['x', 'X'], ['github', 'GitHub']]) {
      const found = [...html.matchAll(new RegExp(`<(\\w+) class="[^"]*comm[^"]*" data-reveal data-card="${label}"([^>]*)>`, 'g'))];
      must(found.length === 1, `${label} card missing`);
      const [, tag, attrs] = found[0];
      if (stated(register[key])) must(tag === 'a' && attrs.includes(`href="${register[key].url}"`), `${label} card not linked`);
      else must(tag !== 'a' && !attrs.includes('href'), `${label} card has a link while unstated`);
    }
  });
  gate('trade-inert', () => {
    if (live) return;
    const links = [...html.matchAll(/<a\b[^>]*href=[^>]*>([\s\S]*?)<\/a>/g)].map((m) => m[1].replace(/<[^>]+>/g, ' ')).filter((t) => /\b(buy|swap|trade now)\b/i.test(t));
    must(!links.length, `live trade link: ${links.join(', ')}`);
    must(!/data-copy-ca/.test(html), 'a copy control is live without a CA');
  });
  gate('no-audio', () => must(!/<audio|<video|AudioContext|new Audio\(/.test(html + js()), 'sound source present'));
  gate('page-weight', () => {
    const gz = (f) => zlib.gzipSync(fs.readFileSync(path.join(dist, f)), { level: 9 }).length;
    const sum = (list) => list.reduce((s, f) => s + gz(f), 0) / 1024;
    const script = ['config.js', 'app.js', 'motion.js'], style = ['tokens.css', 'style.css', 'motion.css'];
    const loaded = ['index.html', 'favicon.svg', 'brand/harrier-mark.png'];
    const total = sum([...script, ...style, ...loaded]);
    weight = `gzip KB: JS ${sum(script).toFixed(1)}, CSS ${sum(style).toFixed(1)}, HTML+images ${sum(loaded).toFixed(1)}, first load ${total.toFixed(1)}; og/touch logo ${sum(['brand/harrier-logo.png']).toFixed(1)}`;
    must(total < 400, `first load ${total.toFixed(1)} KB is over the 400 KB budget`);
  });
  results.weight = weight;
  return results;
}

module.exports = { runGates };

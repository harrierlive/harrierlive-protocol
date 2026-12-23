// Full gate suite: the build (static gates + mutations), then browser gates on both CA states at five widths.
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn, spawnSync } = require('child_process');
const { build } = require('./build');

const ROOT = path.join(__dirname, '..');
const TMP = path.join(ROOT, '.gate');
const SHOTS = process.env.HARRIER_SHOTS || '';
const WIDTHS = [[360, 780], [390, 844], [430, 932], [1366, 768], [1440, 900]];
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium']
  .find((p) => p && fs.existsSync(p));

function serve(dir) {
  const server = http.createServer((req, res) => {
    const file = path.join(dir, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!file.startsWith(dir) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

async function devtools() {
  const profile = path.join(TMP, `profile-${process.pid}`);
  const proc = spawn(browser, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  let page;
  for (let i = 0; i < 80 && !page; i++) {
    await sleep(250);
    try {
      const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
      page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
    } catch (e) { /* not ready yet */ }
  }
  if (!page) throw new Error('browser did not start');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let id = 0; const waiting = new Map(); const errors = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) { waiting.get(d.id)(d); waiting.delete(d.id); }
    else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description?.split('\n')[0]);
  };
  const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (body) => {
    const r = await send('Runtime.evaluate', { expression: `(async()=>{const nap=(ms)=>new Promise(r=>setTimeout(r,ms));${body}})()`, awaitPromise: true, returnByValue: true });
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception.description);
    return r.result.result.value;
  };
  const close = async () => {
    // ask the browser itself to quit: the launcher process may have handed over to another one
    await Promise.race([send('Browser.close'), sleep(3000)]);
    ws.close();
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F']); else proc.kill();
  };
  await send('Page.enable'); await send('Runtime.enable');
  return { send, evaluate, close, errors };
}

/* runs inside the page */
const MEASURE = `
  const W = document.documentElement.clientWidth;
  const shown = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  // page height is walked first so every reveal has played and every block has laid out
  for (let y = 0; y < document.body.scrollHeight; y += innerHeight * 0.7) { scrollTo({ top: y, behavior: 'instant' }); await nap(60); }
  await nap(1200);
  all('.faq-item button').forEach((b) => b.click()); await nap(600);
  // overflow: anything past either edge that no clipping or scrolling ancestor inside the page contains
  const contained = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { if (getComputedStyle(p).overflowX !== 'visible') { const r = p.getBoundingClientRect(); if (r.left > -1 && r.right < W + 1) return true; } } return false; };
  const over = all('body *').filter((e) => shown(e) && !e.classList.contains('cursor-glow')).filter((e) => { const r = e.getBoundingClientRect(); return (r.right > W + 1 || r.left < -1) && !contained(e); }).map((e) => e.tagName + '.' + (e.getAttribute('class') || '')).slice(0, 6);
  const small = all('a, button, [role="tab"]').filter(shown).filter((e) => e.offsetWidth < 44 || e.offsetHeight < 44).map((e) => e.textContent.trim().slice(0, 20) + ' ' + e.offsetWidth + 'x' + e.offsetHeight);
  const faqClosedGap = all('.faq-a.open').length;
  scrollTo({ top: 3000, behavior: 'instant' }); await nap(200);
  const bar = document.getElementById('ca').getBoundingClientRect();
  const caVisible = bar.top >= 0 && bar.bottom <= innerHeight && bar.right <= W + 1;
  scrollTo({ top: 0, behavior: 'instant' }); await nap(500);
  // frame pacing with the hero canvas on screen
  const gaps = await new Promise((done) => { const out = []; let last; const tick = (t) => { out.start = out.start ?? t; if (last) out.push(t - last); last = t; if (out.length < 60 && t - out.start < 6000) requestAnimationFrame(tick); else done(out); }; requestAnimationFrame(tick); });
  gaps.sort((a, b) => a - b);
  const canvas = document.querySelector('.fx-canvas');
  const running = canvas.dataset.running;
  scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }); await nap(500);
  const runningAway = canvas.dataset.running;
  return { overflow: over, small, caVisible, faqOpened: faqClosedGap, particles: Number(canvas.dataset.count), running, runningAway,
    frameMedian: +gaps[Math.floor(gaps.length * 0.5)].toFixed(1), frameP95: +gaps[Math.floor(gaps.length * 0.95)].toFixed(1), header: document.querySelector('.header').offsetHeight,
    social: all('.header [data-social], .comm').map((e) => (e.dataset.social || e.dataset.card) + ':' + e.tagName + (e.hasAttribute('href') ? ' href' : '')),
    images: all('img[src^="brand"]').every((i) => i.complete && i.naturalWidth > 0), ca: document.getElementById('ca').textContent.trim() };
`;
const PRELUDE = 'const all = (s) => [...document.querySelectorAll(s)];';

async function main() {
  const built = spawnSync(process.execPath, [path.join(__dirname, 'build.js')], { cwd: ROOT, stdio: 'inherit' });
  if (built.status !== 0) { process.exitCode = 1; return; }
  if (!browser) { console.log('browser gates NOT RUN: no Chrome or Edge found (set CHROME_PATH)'); process.exitCode = 1; return; }

  const register = require('../src/register');
  const fixture = 'Fixture' + '1'.repeat(33) + 'Mint'; // 44 characters, the widest a mint can be
  const branches = [
    ['absent', { ...register, ca: { state: 'absent', value: null } }],
    ['stated', { ...register, ca: { state: 'stated', value: fixture } }]
  ];
  let total = 0, failed = 0;
  const check = (name, ok, detail = '') => { total++; if (!ok) { failed++; console.log(`   FAIL ${name} ${detail}`); } };
  const page = await devtools();
  const view = (w, h) => page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 768 });
  const touch = (on) => page.send('Emulation.setTouchEmulationEnabled', { enabled: on });
  const prefer = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  const shot = async (name) => { if (SHOTS) fs.writeFileSync(path.join(SHOTS, `${name}.png`), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64')); };
  try {
    for (const [label, reg] of branches) {
      const dir = path.join(TMP, label);
      build(reg, dir);
      const server = await serve(dir);
      const url = `http://127.0.0.1:${server.address().port}/`;
      const load = async (wait) => {
        const stamp = String(Math.random());
        await page.send('Page.navigate', { url: `${url}?r=${stamp}` });
        // wait for this document to finish loading (scripts queue behind the font stylesheet), then let it settle
        for (let i = 0; i < 120; i++) {
          if (await page.evaluate(`return location.search === '?r=${stamp}' && document.readyState === 'complete';`).catch(() => false)) break;
          await sleep(250);
        }
        await sleep(wait);
      };

      for (const [w, h] of WIDTHS) {
        await view(w, h); await touch(w < 768); await prefer('no-preference'); await load(5000);
        await shot(`${label}-${w}`);
        const m = await page.evaluate(PRELUDE + MEASURE);
        const at = `[${label} ${w}]`;
        check(`${at} no-horizontal-overflow`, !m.overflow.length, m.overflow.join(', '));
        check(`${at} tap-targets-44`, !m.small.length, m.small.join(', '));
        check(`${at} ca-bar-visible`, m.caVisible);
        check(`${at} link-state`, m.social.length === 4 && m.social.every((s) => !s.includes('href')), m.social.join());
        check(`${at} brand-images`, m.images);
        check(`${at} canvas-pauses`, m.running === 'true' && m.runningAway === 'false', `${m.running}/${m.runningAway}`);
        console.log(`${at} header ${m.header}px, particles ${m.particles}, frame median ${m.frameMedian}ms p95 ${m.frameP95}ms, CA "${m.ca.slice(0, 44)}"`);
      }

      // intro: everything in the hero has finished within 1.6s of the page starting
      await view(1440, 900); await touch(false); await load(2500); // finished intro animations stay listed, so reading late is exact
      const intro = await page.evaluate(`
        const ends = document.querySelector('.hero').getAnimations({ subtree: true }).concat(document.querySelector('.brand').getAnimations({ subtree: true }))
          .filter((a) => ['word-in', 'logo-in', 'settle', 'rise-in'].includes(a.animationName)).map((a) => a.effect.getComputedTiming().endTime);
        return { count: ends.length, longest: Math.max(...ends) };`);
      check(`[${label}] intro-under-1600ms`, intro.count >= 8 && intro.longest <= 1600, `${intro.count} animations, ${intro.longest}ms`);
      console.log(`[${label}] intro: ${intro.count} animations, last ends at ${Math.round(intro.longest)}ms`);

      for (const [w, h] of [[390, 844], [1440, 900]]) {
        await view(w, h); await touch(w < 768); await prefer('reduce'); await load(4500);
        await shot(`${label}-reduced-${w}`);
        const q = await page.evaluate(`
          const all = (s) => [...document.querySelectorAll(s)];
          all('.faq-item button')[0].click();
          scrollTo({ top: 2400, behavior: 'instant' }); await nap(300);
          return { running: document.getAnimations().length, canvas: getComputedStyle(document.querySelector('.fx-canvas')).display, glow: !!document.querySelector('.cursor-glow.on'),
            faded: all('[data-reveal], .title, .title .w, .hero h1, .route li div').filter((e) => getComputedStyle(e).opacity !== '1').length,
            split: all('.w').length, draw: getComputedStyle(document.querySelector('.route')).getPropertyValue('--draw').trim(),
            answer: document.querySelector('.faq-a.open') ? document.querySelector('.faq-a.open').offsetHeight : 0 };`);
        check(`[${label} ${w}] reduced-motion-still`, q.running === 0 && q.canvas === 'none' && !q.glow && q.faded === 0 && q.answer > 20, JSON.stringify(q));
        console.log(`[${label} ${w}] reduced motion: ${q.running} animations, canvas ${q.canvas}, ${q.faded} faded nodes, ${q.split} split words, path ${q.draw}, FAQ answer ${q.answer}px`);
      }
      server.close();
    }
    check('no-script-exceptions', !page.errors.length, page.errors.join(' | '));
  } finally {
    await page.close();
    await sleep(800);
    // the browser can hold its profile for a moment after exit; never let cleanup hide a real failure
    try { fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 400 }); } catch (e) { console.log('note: temporary folder .gate could not be removed yet'); }
  }
  console.log(`browser checks ${total - failed}/${total} passed`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => process.exit());

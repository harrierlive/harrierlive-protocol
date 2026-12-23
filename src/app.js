(() => {
  'use strict';
  const R = window.HARRIER;
  const $ = (id) => document.getElementById(id);
  const all = (s) => [...document.querySelectorAll(s)];
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => motion.matches;
  const stated = (r) => !!r && r.state === 'stated';
  const DASH = '—';
  const WAIT = '· · · · ·';
  const MARK = 'brand/harrier-mark.png';

  /* ---------- contract copy (inert unless stated) ---------- */
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) {
      const a = el('textarea'); a.value = t; document.body.append(a); a.select();
      const ok = document.execCommand('copy'); a.remove(); return ok;
    }
  }
  if (stated(R.ca)) {
    all('[data-copy-ca]').forEach((b) => {
      const hint = b.querySelector('[data-hint]') || b;
      const idle = hint.textContent;
      let timer;
      b.addEventListener('click', async () => {
        const ok = await copyText(R.ca.value);
        hint.textContent = ok ? 'Copied ✓' : 'Select and copy by hand';
        b.dataset.copied = String(ok);
        clearTimeout(timer);
        timer = setTimeout(() => { hint.textContent = idle; delete b.dataset.copied; }, 1500);
      });
    });
  }

  /* ---------- damped-spring reveal ---------- */
  function springFrames(stiffness = 170, damping = 20) {
    let x = 0, v = 0; const dt = 1 / 60, out = [];
    for (let i = 0; i < 180; i++) {
      v += (stiffness * (1 - x) - damping * v) * dt; x += v * dt;
      out.push(x);
      if (Math.abs(1 - x) < 0.001 && Math.abs(v) < 0.01) break;
    }
    out.push(1);
    return out;
  }
  const spring = springFrames();
  const frames = spring.map((p) => ({ opacity: Math.min(1, Math.max(0, p)), transform: `translateY(${(1 - p) * 28}px)` }));
  if (!still() && 'IntersectionObserver' in window) {
    const targets = all('[data-reveal]');
    targets.forEach((t) => { t.style.opacity = '0'; });
    const io = new IntersectionObserver((entries) => {
      entries.filter((e) => e.isIntersecting).forEach((e, i) => {
        const t = e.target; io.unobserve(t);
        const a = t.animate(frames, { duration: spring.length * 1000 / 60, delay: i * 70, fill: 'backwards', easing: 'linear' });
        t.style.opacity = '';
        a.onfinish = () => a.cancel();
      });
    }, { rootMargin: '0px 0px -40px 0px' });
    targets.forEach((t) => io.observe(t));
    motion.addEventListener('change', () => { if (still()) targets.forEach((t) => { io.unobserve(t); t.style.opacity = ''; }); });
  }

  /* ---------- scroll progress, parallax, spotlight ---------- */
  const stage = $('stage');
  let queued = false;
  function onScroll() {
    queued = false;
    const max = document.documentElement.scrollHeight - innerHeight;
    $('progress').style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
    stage.style.setProperty('--sy', still() ? 0 : Math.min(scrollY, 700) / 10);
  }
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();
  addEventListener('pointermove', (e) => {
    const card = e.target.closest && e.target.closest('.spot');
    if (card) {
      const b = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - b.left}px`);
      card.style.setProperty('--my', `${e.clientY - b.top}px`);
    }
    if (!still()) {
      stage.style.setProperty('--px', (e.clientX / innerWidth - 0.5).toFixed(3));
      stage.style.setProperty('--py', (e.clientY / innerHeight - 0.5).toFixed(3));
    }
  }, { passive: true });

  /* ---------- walkthrough tabs ---------- */
  const scenes = [
    ['Draft', [['NAME', 'give the pilot a call sign'], ['STYLE', 'playbook or model'], ['RULES', 'write triggers, both directions']], 'Start by choosing call sign, temperament. Nothing trades yet.'],
    ['Fuel', [['WALLET', 'separate for each pilot'], ['SOL', 'only spare, losable coins'], ['BACK', 'withdraw leftovers freely']], 'Dedicated wallets keep experiments boxed off.'],
    ['Watch', [['OPEN', 'holdings, plus entry cost'], ['LIVE', 'unrealised swing'], ['STUCK', 'exits still waiting']], 'Single view: flying, landed, stuck.'],
    ['Pick', [['FEEDS', 'launch streams to scan'], ['POOLS', 'where orders may go'], ['SKIP', 'mints you distrust']], 'Narrow the sky: fewer places, fewer surprises.'],
    ['Fence', [['SIZE', 'maximum order size'], ['SLIP', 'worst price you accept'], ['LOSS', 'daily budget, then rest']], 'Fences come first. Pilots should halt there.']
  ];
  const tabs = $('tabs');
  function pickTab(i, focus) {
    [...tabs.children].forEach((t, k) => { t.setAttribute('aria-selected', String(k === i)); t.tabIndex = k === i ? 0 : -1; });
    $('panel').setAttribute('aria-labelledby', `tab-${i}`);
    $('screen').replaceChildren(...scenes[i][1].map(([k, v]) => { const d = el('div', 'line'); d.append(el('b', '', k), el('span', '', v)); return d; }));
    $('caption').textContent = scenes[i][2];
    if (focus) tabs.children[i].focus();
  }
  scenes.forEach(([name], i) => {
    const b = el('button', '', name); b.type = 'button'; b.id = `tab-${i}`; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'panel');
    b.addEventListener('click', () => pickTab(i));
    b.addEventListener('keydown', (e) => {
      const n = scenes.length;
      const to = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
      if (to !== undefined) { e.preventDefault(); pickTab(to, true); }
    });
    tabs.append(b);
  });
  pickTab(0);

  /* ---------- trade stepper ---------- */
  const shared = [
    ['Sighted', ['feed: fresh launch', 'mint: sample', 'curve: early'], 'neutral'],
    ['Screened', ['pool floor: passed', 'age limit: passed', 'skip list: clear'], 'accent'],
    ['Bought', ['size: 0.20 SOL (sample)', 'slip used: under cap', 'signature: sample'], 'pos'],
    ['Migrated', ['curve closed', 'pool opened elsewhere', 'holding intact'], 'warn'],
    ['Repriced', ['new path requested', 'cost compared with cap', 'result stored'], 'accent']
  ];
  const endings = {
    clean: [['Sold', ['gain marker touched', 'sell confirmed', 'costs listed'], 'warn'], ['Logged', ['entry and exit paired', 'net figure saved'], 'pos']],
    stuck: [['No buyer', ['sell attempt failed', 'no path inside your cap', 'retry scheduled'], 'neg'], ['Retried', ['fresh path requested', 'same cap applied', 'sell refused again'], 'neg'], ['Still held', ['still unsold', 'no price guaranteed'], 'neg'], ['Flagged', ['owner alerted', 'attempts listed for review'], 'warn']]
  };
  let branch = 'stuck', step = 0, playing = !still(), timer;
  const current = () => shared.concat(endings[branch]);
  function drawStep() {
    const list = current();
    [...$('steps').children].forEach((li, i) => { const b = li.firstChild; b.className = i === step ? `tone-${list[i][2]}` : '';
      if (i === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    $('receipt-title').textContent = list[step][0];
    $('receipt-lines').replaceChildren(...list[step][1].map((t) => el('li', '', t)));
    $('receipt-title').className = `pill tone-${list[step][2]}`;
  }
  function buildSteps() {
    $('steps').replaceChildren(...current().map(([name], i) => {
      const li = el('li'), b = el('button'); b.type = 'button';
      b.append(el('i', 'mono', String(i + 1)), name);
      b.addEventListener('click', () => { step = i; setPlaying(false); drawStep(); });
      li.append(b); return li;
    }));
    drawStep();
  }
  function setPlaying(on) {
    playing = on; clearInterval(timer);
    $('play').textContent = on ? 'Pause' : 'Play';
    $('play').setAttribute('aria-pressed', String(on));
    if (on) timer = setInterval(() => { step = (step + 1) % current().length; drawStep(); }, 2600);
  }
  $('play').addEventListener('click', () => setPlaying(!playing));
  $('next').addEventListener('click', () => { step = (step + 1) % current().length; drawStep(); });
  all('[data-branch]').forEach((b) => b.addEventListener('click', () => {
    branch = b.dataset.branch; step = 0;
    all('[data-branch]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    buildSteps();
  }));
  const calm = () => { $('play').disabled = still(); $('calm-note').hidden = !still(); if (still()) setPlaying(false); };
  buildSteps();
  setPlaying(playing);
  calm();
  motion.addEventListener('change', calm);

  /* loops run only while at least a quarter is on screen */
  if ('IntersectionObserver' in window) {
    const lo = new IntersectionObserver((es) => es.forEach((e) => { e.target.dataset.playing = String(e.intersectionRatio >= 0.25); }), { threshold: [0, 0.25, 0.5] });
    all('.loop').forEach((n) => lo.observe(n));
  }

  /* ---------- live market ---------- */
  const src = R.marketSource;
  const board = $('board');
  const ownRowEl = board.querySelector('[data-own]');
  const own = stated(R.ca) ? R.ca.value : null;

  const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });
  const fmtUsd = (v) => `$${compact.format(v)}`;
  function fmtPrice(v) {
    if (v >= 1) return `$${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
    const places = Math.min(12, Math.max(4, 3 - Math.floor(Math.log10(v || 1))));
    return `$${v.toFixed(places)}`;
  }
  const fmtPct = (v) => `${v > 0 ? '▲ +' : v < 0 ? '▼ ' : ''}${v.toFixed(2)}%`;
  const httpsUrl = (u) => (typeof u === 'string' && u.startsWith('https://') ? u : null);

  async function getJSON(url) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 12000);
    try {
      const res = await fetch(url, { signal: ctl.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally { clearTimeout(t); }
  }

  /* count from old to new, flash on change */
  function setValue(node, value, fmt) {
    if (value == null) { node.textContent = DASH; delete node.dataset.v; return; }
    const had = node.dataset.v !== undefined;
    const from = had ? Number(node.dataset.v) : 0;
    node.dataset.v = value;
    cancelAnimationFrame(node._raf);
    if (from === value && had) { node.textContent = fmt(value); return; }
    if (had && !still()) { node.classList.remove('flash'); void node.offsetWidth; node.classList.add('flash'); }
    if (still() || document.hidden) { node.textContent = fmt(value); return; }
    let start;
    const tick = (now) => {
      start = start ?? now;
      const p = Math.min(1, (now - start) / 700);
      node.textContent = fmt(p === 1 ? value : from + (value - from) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) node._raf = requestAnimationFrame(tick);
    };
    node._raf = requestAnimationFrame(tick);
  }

  /* logo chain: each URL in turn, then a letter tile */
  function setLogo(box, urls, letter) {
    const list = urls.filter(Boolean);
    const key = list.join('|') + letter;
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    let i = 0;
    const next = () => {
      if (i >= list.length) { box.classList.remove('brandlogo'); box.textContent = (letter || '?').slice(0, 1).toUpperCase(); return; }
      const url = list[i++];
      const img = el('img'); img.alt = ''; img.referrerPolicy = 'no-referrer';
      img.onerror = next; img.src = url;
      box.classList.toggle('brandlogo', url === MARK);
      box.replaceChildren(img);
    };
    next();
  }

  function makeRow(tag) {
    const row = el(tag, 'mrow spot');
    const id = el('div', 'id'), txt = el('div');
    txt.append(el('span', 'sym'), el('span', 'nm'));
    id.append(el('span', 'logo'), txt);
    row.append(id);
    [['price', 'Price'], ['chg', '24h'], ['vol', 'Volume'], ['liq', 'Liquidity']].forEach(([c, label]) => {
      const cell = el('div', `cell ${c}`); cell.dataset.label = label; cell.append(el('span')); row.append(cell);
    });
    return row;
  }
  function paint(row, d, logos) {
    row.querySelector('.sym').textContent = d.symbol || DASH;
    row.querySelector('.nm').textContent = d.name || DASH;
    setLogo(row.querySelector('.logo'), logos, d.symbol || d.name);
    setValue(row.querySelector('.price span'), d.price, fmtPrice);
    const chg = row.querySelector('.chg span');
    chg.className = d.change == null ? '' : d.change < 0 ? 'down' : 'up';
    setValue(chg, d.change, fmtPct);
    setValue(row.querySelector('.vol span'), d.volume, fmtUsd);
    setValue(row.querySelector('.liq span'), d.liquidity, fmtUsd);
    if (row.tagName === 'A' && d.url) { row.href = d.url; row.target = '_blank'; row.rel = 'noreferrer'; }
  }

  function fromPair(p) {
    return {
      symbol: p.baseToken?.symbol, name: p.baseToken?.name, price: num(p.priceUsd), change: num(p.priceChange?.h24),
      volume: num(p.volume?.h24), liquidity: num(p.liquidity?.usd), image: httpsUrl(p.info?.imageUrl),
      url: httpsUrl(p.url)?.startsWith('https://dexscreener.com/') ? p.url : null
    };
  }
  /* highest day volume first; prefer pairs where the mint is the base side so the price is its own */
  function bestPair(pairs, mint) {
    const sol = (pairs || []).filter((p) => p.chainId === 'solana');
    const base = sol.filter((p) => p.baseToken?.address === mint);
    return (base.length ? base : sol).sort((a, b) => (b.volume?.h24 || 0) - (a.volume?.h24 || 0))[0];
  }

  const skeleton = () => {
    const r = el('div', 'mrow skelrow'); r.setAttribute('aria-hidden', 'true');
    ['id', 'price', 'chg', 'vol', 'liq'].forEach((c) => { const cell = el('div', c); const s = el('span', 'skel'); s.style.width = c === 'id' ? '70%' : '60%'; if (c !== 'id' && c !== 'chg' && c !== 'vol') s.style.marginLeft = 'auto'; cell.append(s); r.append(cell); });
    return r;
  };
  for (let i = 0; i < 9; i++) board.append(skeleton());
  for (let i = 0; i < 8; i++) $('ticker').append(el('span', 'tick'));
  all('#ticker .tick').forEach((t) => { const s = el('span', 'skel'); s.style.width = '96px'; t.append(s); });

  const rows = new Map();   // mint -> row element
  const cache = new Map();  // mint -> last good data
  let lastTickerKey = '';
  let ownData = null, ownPump = null;

  async function loadOwn() {
    if (!own) return true;
    // Both sources start together; neither waits on the other.
    const dex = getJSON(src.pairs + own).then((j) => {
      const p = bestPair(j.pairs, own);
      if (!p) throw new Error('no pair');
      ownData = fromPair(p); paintOwn();
    });
    const pump = getJSON(src.pump + own).then((j) => { ownPump = j; paintOwn(); });
    const [d] = await Promise.allSettled([dex, pump]);
    if (!ownData) paintOwn();
    return d.status === 'fulfilled';
  }
  function paintOwn() {
    const d = ownData || { price: null, change: null, volume: null, liquidity: null };
    paint(ownRowEl, { ...d, symbol: d.symbol || ownPump?.symbol || 'HARRIER', name: d.name || ownPump?.name || 'Harrier' },
      [httpsUrl(ownPump?.image_uri), d.image, MARK]);
  }

  function drawTicker(list) {
    const key = list.map((d) => d.mint).join();
    const track = $('ticker');
    if (key !== lastTickerKey) {
      lastTickerKey = key;
      const make = (d) => {
        const t = el('span', 'tick'); t.dataset.mint = d.mint;
        t.append(el('span', 'logo'), el('b'), el('span', 'tp'), el('span', 'tc'));
        setLogo(t.firstChild, [d.image, d.icon], d.symbol);
        return t;
      };
      const copy = list.map(make); copy.forEach((n) => n.setAttribute('aria-hidden', 'true'));
      track.replaceChildren(...list.map(make), ...copy);
    }
    const by = new Map(list.map((d) => [d.mint, d]));
    [...track.children].forEach((t) => {
      const d = by.get(t.dataset.mint);
      t.querySelector('b').textContent = d.symbol || DASH;
      t.querySelector('.tp').textContent = d.price == null ? DASH : fmtPrice(d.price);
      const c = t.querySelector('.tc');
      c.textContent = d.change == null ? DASH : fmtPct(d.change);
      c.className = `tc ${d.change < 0 ? 'down' : 'up'}`;
    });
  }

  async function loadTrending() {
    const boosts = await getJSON(src.boosts);
    const seen = new Map();
    for (const b of boosts) {
      if (b.chainId !== 'solana') continue;
      const prev = seen.get(b.tokenAddress);
      if (!prev || (b.totalAmount || 0) > (prev.totalAmount || 0)) seen.set(b.tokenAddress, b);
    }
    const top = [...seen.values()].sort((a, b) => (b.totalAmount || 0) - (a.totalAmount || 0)).slice(0, 10);
    if (!top.length) throw new Error('empty feed');
    let failed = 0;
    const list = await Promise.all(top.map(async (b) => {
      const mint = b.tokenAddress;
      const icon = httpsUrl(b.icon);
      try {
        const p = bestPair(await getJSON(src.tokens + encodeURIComponent(mint)), mint);
        if (!p) throw new Error('no pair');
        const d = { ...fromPair(p), mint, icon };
        cache.set(mint, d); return d;
      } catch (e) {
        failed++;
        return cache.get(mint) || { mint, icon, symbol: null, name: null, price: null, change: null, volume: null, liquidity: null, image: null, url: null };
      }
    }));

    const shown = list.filter((d) => d.mint !== own).slice(0, 9);
    const first = !rows.size;
    board.querySelectorAll('.skelrow, .emptyrow').forEach((n) => n.remove());
    const keep = new Set(shown.map((d) => d.mint));
    rows.forEach((row, mint) => { if (!keep.has(mint)) { row.remove(); rows.delete(mint); } });
    shown.forEach((d, i) => {
      let row = rows.get(d.mint);
      if (!row) {
        row = makeRow(d.url ? 'a' : 'div'); row.dataset.mint = d.mint; rows.set(d.mint, row);
        if (!still()) { row.classList.add('fade-in'); row.style.animationDelay = `${first ? i * 60 : 0}ms`; }
      }
      paint(row, d, [d.image, d.icon]);
      if (board.children[i + 1] !== row) board.insertBefore(row, board.children[i + 1] || null);
    });
    drawTicker(list);
    setValue($('stat-count'), seen.size, (v) => String(Math.round(v)));
    const vols = list.filter((d) => d.mint !== own && d.volume != null).slice(0, 9);
    setValue($('stat-vol'), vols.length ? vols.reduce((s, d) => s + d.volume, 0) : null, fmtUsd);
    paintStrip(list.filter((d) => d.mint !== own).slice(0, 9));
    return failed;
  }

  /* further readings, all derived from the rows just fetched */
  function paintStrip(listed) {
    const deep = listed.filter((d) => d.liquidity != null);
    setValue($('stat-liq'), deep.length ? deep.reduce((s, d) => s + d.liquidity, 0) : null, fmtUsd);
    const moved = listed.filter((d) => d.change != null);
    setValue($('stat-up'), moved.length ? moved.filter((d) => d.change > 0).length : null, (v) => `${Math.round(v)}/${moved.length}`);
    const best = moved.reduce((a, d) => (!a || d.change > a.change ? d : a), null);
    setValue($('stat-top'), best ? best.change : null, (v) => `${v > 0 ? '+' : ''}${compact.format(Math.round(v * 10) / 10)}%`);
    $('stat-top-note').textContent = best && best.symbol ? `Best day change: ${best.symbol}.` : 'Best day change among listed rows.';
  }

  function status(state, text) { $('status').dataset.state = state; $('status-text').textContent = text; }

  const POLL = 60000;
  let pollTimer, fails = 0, busy = false;
  async function refresh() {
    if (busy || !stated(src)) return;
    clearTimeout(pollTimer); busy = true;
    const [trend, mine] = await Promise.allSettled([loadTrending(), loadOwn()]);
    busy = false;
    const trendOk = trend.status === 'fulfilled';
    const ownOk = mine.status === 'fulfilled' && mine.value;
    if (trendOk && ownOk && !trend.value) { fails = 0; $('err').textContent = ''; status('live', 'Market feed live'); }
    else {
      fails++;
      $('err').textContent = !trendOk ? (rows.size ? 'Source unreachable. Showing last good readings.' : 'Source unreachable. Retrying.')
        : !ownOk ? 'Harrier row awaiting data.' : 'Some tokens did not answer.';
      status('error', trendOk ? 'Feed partly live' : 'Feed retrying');
      if (!trendOk && !rows.size) {
        board.querySelectorAll('.skelrow').forEach((n) => n.remove());
        if (!board.querySelector('.emptyrow')) { const r = makeRow('div'); r.classList.add('emptyrow'); paint(r, { price: null, change: null, volume: null, liquidity: null }, []); board.append(r); }
        $('ticker').replaceChildren(el('span', 'tick', `${DASH} feed unavailable`));
        lastTickerKey = '';
      }
    }
    // exponential backoff while the whole feed is down; otherwise the normal cadence
    const wait = trendOk ? POLL : Math.min(POLL, 2000 * Math.pow(2, fails - 1));
    if (!document.hidden) pollTimer = setTimeout(refresh, wait);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearTimeout(pollTimer); else refresh();
  });
  if (own) paintOwn(); else setLogo(ownRowEl.querySelector('.logo'), [MARK], WAIT);
  refresh();
})();

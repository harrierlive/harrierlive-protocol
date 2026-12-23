(() => {
  'use strict';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const still = () => reduce.matches;
  const all = (s) => [...document.querySelectorAll(s)];
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const hasIO = 'IntersectionObserver' in window;

  /* ---------- off-screen blocks stop animating ---------- */
  if (hasIO) {
    const rest = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('off', !e.isIntersecting)), { rootMargin: '80px' });
    all('main > *, .footer').forEach((n) => rest.observe(n));
  }

  /* ---------- section titles, word by word ---------- */
  if (!still() && hasIO) {
    const seen = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('seen'); seen.unobserve(e.target); } }), { rootMargin: '0px 0px -40px 0px' });
    all('.title').forEach((t) => {
      const words = t.textContent.trim().split(/\s+/);
      t.replaceChildren(...words.flatMap((word, i) => {
        const s = document.createElement('span'); s.className = 'w'; s.style.setProperty('--i', i); s.textContent = word;
        return i ? [' ', s] : [s];
      }));
      seen.observe(t);
    });
  }

  /* ---------- FAQ ---------- */
  all('.faq-item button').forEach((b) => b.addEventListener('click', () => {
    const open = b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', String(open));
    document.getElementById(b.getAttribute('aria-controls')).classList.toggle('open', open);
  }));

  /* ---------- one shared frame loop: particles, cursor glow, tilt ---------- */
  const hero = document.querySelector('.hero');
  const canvas = document.querySelector('.fx-canvas');
  const ctx = canvas && canvas.getContext('2d');
  let dots = [], w = 0, h = 0, heroSeen = true, frame = 0, colors = null;
  const pointer = { x: -1e4, y: -1e4, inHero: false };
  const glow = { x: 0, y: 0, tx: 0, ty: 0, node: null };
  const tilts = new Map(); // card -> { x, y, tx, ty }

  const particlesOn = () => !!ctx && heroSeen && !document.hidden && !still();
  const cap = (width) => clamp(Math.round(width / 18), 22, 80);

  function size() {
    if (!ctx) return;
    const ratio = Math.min(2, devicePixelRatio || 1);
    w = hero.clientWidth; h = hero.clientHeight;
    canvas.width = w * ratio; canvas.height = h * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const css = getComputedStyle(document.documentElement);
    colors = { dot: css.getPropertyValue('--ice-300').trim(), line: css.getPropertyValue('--blue-500').trim() };
    const n = cap(w);
    dots = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * 0.28, vy: (Math.random() - 0.5) * 0.28, r: Math.random() * 1.5 + 0.6 }));
    canvas.dataset.count = n;
  }

  function drawParticles() {
    ctx.clearRect(0, 0, w, h);
    const reach = w < 640 ? 84 : 118;
    ctx.fillStyle = colors.dot; ctx.strokeStyle = colors.line; ctx.lineWidth = 1;
    for (let i = 0; i < dots.length; i++) {
      const p = dots[i];
      if (pointer.inHero) {
        const dx = pointer.x - p.x, dy = pointer.y - p.y, d = Math.hypot(dx, dy);
        if (d < 190 && d > 24) { p.vx += dx / d * 0.012; p.vy += dy / d * 0.012; }
      }
      p.vx *= 0.995; p.vy *= 0.995;
      if (Math.hypot(p.vx, p.vy) < 0.08) { p.vx += (Math.random() - 0.5) * 0.05; p.vy += (Math.random() - 0.5) * 0.05; }
      p.x = (p.x + p.vx * 2 + w) % w; p.y = (p.y + p.vy * 2 + h) % h; // two steps: drawn at half rate
      ctx.globalAlpha = 0.75;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.2832); ctx.fill();
      for (let j = i + 1; j < dots.length; j++) {
        const q = dots[j], d = Math.hypot(p.x - q.x, p.y - q.y);
        if (d < reach) { ctx.globalAlpha = (1 - d / reach) * 0.32; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); }
      }
    }
    ctx.globalAlpha = 1;
  }

  let drawn = 0;
  function loop(now) {
    frame = 0;
    let again = false;
    // particles redraw at about 30 per second, which halves their cost on weak graphics hardware
    if (particlesOn()) { if (now - drawn > 30) { drawn = now; drawParticles(); } again = true; }
    if (glow.node && !still()) {
      glow.x += (glow.tx - glow.x) * 0.14; glow.y += (glow.ty - glow.y) * 0.14;
      glow.node.style.transform = `translate3d(${glow.x.toFixed(1)}px, ${glow.y.toFixed(1)}px, 0)`;
      if (Math.abs(glow.tx - glow.x) + Math.abs(glow.ty - glow.y) > 0.5) again = true;
    }
    tilts.forEach((t, card) => {
      t.x += (t.tx - t.x) * 0.12; t.y += (t.ty - t.y) * 0.12;
      card.style.setProperty('--rx', `${t.x.toFixed(2)}deg`); card.style.setProperty('--ry', `${t.y.toFixed(2)}deg`);
      if (Math.abs(t.tx - t.x) + Math.abs(t.ty - t.y) > 0.02) again = true;
      else if (!t.tx && !t.ty) { card.style.removeProperty('--rx'); card.style.removeProperty('--ry'); tilts.delete(card); }
    });
    if (canvas) canvas.dataset.running = String(particlesOn());
    if (again) wake();
  }
  function wake() { if (!frame && !document.hidden) frame = requestAnimationFrame(loop); }
  function halt() {
    cancelAnimationFrame(frame); frame = 0;
    if (canvas) canvas.dataset.running = 'false';
  }

  size();
  if (hasIO && hero) new IntersectionObserver((es) => { heroSeen = es[0].isIntersecting; if (heroSeen) wake(); else if (canvas) canvas.dataset.running = 'false'; }).observe(hero);
  document.addEventListener('visibilitychange', () => { if (document.hidden) halt(); else wake(); });
  let lastWidth = innerWidth, resizeTimer;
  addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (innerWidth !== lastWidth) { lastWidth = innerWidth; size(); wake(); } onScroll(); }, 150); });
  wake();

  /* ---------- pointer-only effects: skipped on touch ---------- */
  if (fine.matches) {
    glow.node = document.createElement('div'); glow.node.className = 'cursor-glow'; glow.node.setAttribute('aria-hidden', 'true');
    document.body.append(glow.node);
    addEventListener('pointermove', (e) => {
      if (still()) return;
      glow.tx = e.clientX; glow.ty = e.clientY; glow.node.classList.add('on');
      const box = hero.getBoundingClientRect();
      pointer.x = e.clientX - box.left; pointer.y = e.clientY - box.top;
      pointer.inHero = pointer.y >= 0 && pointer.y <= box.height;
      wake();
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { glow.node.classList.remove('on'); pointer.inHero = false; });

    all('.control').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        if (still()) return;
        const b = card.getBoundingClientRect(), t = tilts.get(card) || { x: 0, y: 0 };
        t.ty = ((e.clientX - b.left) / b.width - 0.5) * 10;
        t.tx = -((e.clientY - b.top) / b.height - 0.5) * 10;
        tilts.set(card, t); wake();
      });
      card.addEventListener('pointerleave', () => { const t = tilts.get(card); if (t) { t.tx = 0; t.ty = 0; wake(); } });
    });

    all('.btn-primary').forEach((b) => {
      b.addEventListener('pointermove', (e) => {
        if (still()) return;
        const r = b.getBoundingClientRect();
        b.style.translate = `${((e.clientX - r.left - r.width / 2) * 0.22).toFixed(1)}px ${((e.clientY - r.top - r.height / 2) * 0.34).toFixed(1)}px`;
      });
      b.addEventListener('pointerleave', () => { b.style.translate = ''; });
    });
  }

  /* ---------- scroll-linked: parallax orbs, drawing path ---------- */
  const route = document.querySelector('.route');
  const steps = all('.route li');
  const orbs = all('.orb');
  let queued = 0;
  function onScroll() {
    queued = 0;
    // read every box first, then write, so layout is computed once
    const vh = innerHeight;
    const boxes = orbs.map((o) => o.parentElement.getBoundingClientRect());
    const rb = route && route.getBoundingClientRect();
    orbs.forEach((o, i) => {
      const b = boxes[i];
      if (still() || b.bottom < 0 || b.top > vh) return;
      o.style.setProperty('--par', `${((b.top + b.height / 2 - vh / 2) * Number(o.dataset.par)).toFixed(1)}px`);
    });
    if (route) {
      const p = still() ? 1 : clamp((vh * 0.88 - rb.top) / (rb.height + vh * 0.2), 0, 1);
      route.style.setProperty('--draw', p.toFixed(3));
      steps.forEach((li, i) => li.classList.toggle('on', p >= (i + 0.5) / (steps.length + 0.5)));
    }
  }
  addEventListener('scroll', () => { if (!queued) queued = requestAnimationFrame(onScroll); }, { passive: true });
  onScroll();

  reduce.addEventListener('change', () => {
    if (still()) {
      halt();
      if (ctx) ctx.clearRect(0, 0, w, h);
      tilts.forEach((t, card) => { card.style.removeProperty('--rx'); card.style.removeProperty('--ry'); });
      tilts.clear();
      all('.btn-primary').forEach((b) => { b.style.translate = ''; });
      all('.title').forEach((t) => t.classList.add('seen'));
    } else wake();
    onScroll();
  });
})();

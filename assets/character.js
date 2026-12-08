/* LIVINTER: the character layer. Attentive, calm, precise, warm.
   A greeting that knows the time of day, a first hello, a cursor that frames what you can use,
   headlines that come into focus, a chapter rail, and a page that moves with the reader. */
(() => {
  'use strict';
  if (!window.LV) return;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduce = LV.reduce, fine = matchMedia('(pointer: fine)').matches;
  const page = document.body.dataset.page;

  /* ---------------------------------------------------------------- the greeting follows the visitor's clock */
  const part = () => { const h = new Date().getHours(); return h >= 5 && h < 11 ? 'm' : h >= 11 && h < 18 ? 'd' : 'e'; };
  const greet = () => $$('[data-greet]').forEach((el) => { el.textContent = LV.t('greet.' + part()) + ' ' + LV.t(el.dataset.greet); });

  /* ---------------------------------------------------------------- first hello: once per visit, on the start page */
  let seen = false;
  try { seen = sessionStorage.getItem('lv-hello') === '1'; sessionStorage.setItem('lv-hello', '1'); } catch (e) { seen = true; }
  if (page === 'start' && !seen && !reduce) {
    const h = document.createElement('div');
    h.className = 'hello'; h.setAttribute('aria-hidden', 'true');
    h.innerHTML = '<svg viewBox="0 0 64 64"><g class="tri"><path class="f0" d="M36.65 12.25L58.35 49.84A5.37 5.37 0 0 1 53.70 57.89L10.30 57.89A5.37 5.37 0 0 1 5.65 49.84L27.35 12.25A5.37 5.37 0 0 1 36.65 12.25Z" fill="none" stroke="#F3F1EC" stroke-opacity="0.34" stroke-width="2.2"/><path class="f1" d="M35.20 20.93L50.11 46.76A3.69 3.69 0 0 1 46.91 52.29L17.09 52.29A3.69 3.69 0 0 1 13.89 46.76L28.80 20.93A3.69 3.69 0 0 1 35.20 20.93Z" fill="none" stroke="#F3F1EC" stroke-opacity="0.62" stroke-width="2.6"/><path class="f2" d="M33.74 29.61L41.86 43.68A2.01 2.01 0 0 1 40.12 46.69L23.88 46.69A2.01 2.01 0 0 1 22.14 43.68L30.26 29.61A2.01 2.01 0 0 1 33.74 29.61Z" fill="none" stroke="#7DE3E6" stroke-width="3.2"/></g></svg><p></p>';
    h.querySelector('p').textContent = LV.t('greet.' + part()) + '.';
    document.body.append(h);
    document.documentElement.classList.add('saying-hello');
    setTimeout(() => { h.classList.add('out'); document.documentElement.classList.remove('saying-hello'); }, 1500);
    setTimeout(() => h.remove(), 2400);
  }

  /* ---------------------------------------------------------------- headlines come into focus, word by word */
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('on'); io.unobserve(en.target); } }), { threshold: .35 }) : null;
  function split(el) {
    let n = 0;
    const walk = (node) => {
      Array.from(node.childNodes).forEach((c) => {
        if (c.nodeType === 3) {
          const parts = c.textContent.split(/(\s+)/), frag = document.createDocumentFragment();
          parts.forEach((p) => { if (!p) return; if (/^\s+$/.test(p)) frag.append(document.createTextNode(p)); else { const s = document.createElement('span'); s.className = 'w'; s.style.setProperty('--i', n++); s.textContent = p; frag.append(s); } });
          node.replaceChild(frag, c);
        } else if (c.nodeType === 1 && c.tagName !== 'BR') walk(c);
      });
    };
    walk(el);
    el.setAttribute('data-split', '');
    if (io) io.observe(el); else el.classList.add('on');
  }
  const heads = () => $$('.ch h1, .ch h2, .ph-hero h1, .sec .intro h2');

  /* ---------------------------------------------------------------- the frame cursor (desktop) */
  if (fine) {
    const ring = document.createElement('div'), dot = document.createElement('div');
    ring.className = 'cur'; dot.className = 'cur-dot';
    ring.setAttribute('aria-hidden', 'true'); dot.setAttribute('aria-hidden', 'true');
    document.body.append(ring, dot);
    document.documentElement.classList.add('cur-on');
    const st = { x: -100, y: -100, w: 28, h: 28, r: 9 }, tg = { x: -100, y: -100, w: 28, h: 28, r: 9 };
    let px = -100, py = -100, hover = null, shown = false;
    const SEL = 'a, button, label, summary, [role="radio"], input[type="checkbox"], input[type="radio"]';
    addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      px = e.clientX; py = e.clientY;
      dot.style.transform = `translate3d(${px}px,${py}px,0)`;
      if (!shown) { shown = true; st.x = px; st.y = py; ring.classList.add('in'); dot.classList.add('in'); }
      const t = e.target && e.target.closest ? e.target.closest(SEL) : null;
      if (t !== hover) { hover = t; ring.classList.toggle('wrap', !!t); dot.classList.toggle('small', !!t); }
    }, { passive: true });
    document.addEventListener('pointerleave', () => { shown = false; ring.classList.remove('in'); dot.classList.remove('in'); });
    addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      ring.classList.add('press');
      const rp = document.createElement('div'); rp.className = 'cur-rip'; rp.style.transform = `translate3d(${e.clientX - 14}px,${e.clientY - 14}px,0)`;
      document.body.append(rp); setTimeout(() => rp.remove(), 900);
    });
    addEventListener('pointerup', () => ring.classList.remove('press'));
    const k = reduce ? 1 : .2;
    (function loop() {
      if (hover && hover.isConnected) {
        const r = hover.getBoundingClientRect(), cs = getComputedStyle(hover), br = parseFloat(cs.borderTopLeftRadius) || 8;
        tg.w = r.width + 12; tg.h = r.height + 12; tg.x = r.left + r.width / 2; tg.y = r.top + r.height / 2; tg.r = Math.min(br + 5, tg.h / 2);
      } else { tg.w = 28; tg.h = 28; tg.x = px; tg.y = py; tg.r = 9; }
      for (const key of ['x', 'y', 'w', 'h', 'r']) st[key] += (tg[key] - st[key]) * k;
      ring.style.width = st.w.toFixed(1) + 'px'; ring.style.height = st.h.toFixed(1) + 'px'; ring.style.borderRadius = st.r.toFixed(1) + 'px';
      ring.style.transform = `translate3d(${(st.x - st.w / 2).toFixed(1)}px,${(st.y - st.h / 2).toFixed(1)}px,0)`;
      requestAnimationFrame(loop);
    })();
  }

  /* ---------------------------------------------------------------- the chapter rail (start page, desktop) */
  const chapters = $$('main > section, main > .any').map((s) => { const b = s.querySelector('.k b'), l = s.querySelector('.k span'); return b ? { s, n: b.textContent, l } : null; }).filter(Boolean);
  let rail = null;
  if (page === 'start' && chapters.length > 3) {
    rail = document.createElement('nav'); rail.className = 'rail';
    chapters.forEach((c) => {
      const a = document.createElement('a'); a.href = '#'; a.className = 'rail-i';
      a.innerHTML = '<span></span><b></b><i></i>'; a.querySelector('b').textContent = c.n;
      a.addEventListener('click', (e) => { e.preventDefault(); const r = c.s.getBoundingClientRect(); scrollTo({ top: scrollY + r.top + (c.s.classList.contains('any') ? 0 : Math.max(0, r.height / 2 - innerHeight / 2)), behavior: reduce ? 'auto' : 'smooth' }); });
      c.a = a; rail.append(a);
    });
    document.body.append(rail);
    const onScroll = () => {
      const mid = innerHeight / 2; let cur = null;
      chapters.forEach((c) => { const r = c.s.getBoundingClientRect(); if (r.top <= mid && r.bottom >= mid) cur = c; });
      chapters.forEach((c) => c.a.classList.toggle('on', c === cur));
      rail.classList.toggle('show', scrollY > innerHeight * .6);
    };
    addEventListener('scroll', onScroll, { passive: true }); onScroll();
  }

  /* ---------------------------------------------------------------- language passes: greeting, split headlines, rail labels */
  LV.onLang(() => {
    greet();
    heads().forEach(split);
    if (rail) { rail.setAttribute('aria-label', LV.t('rail')); chapters.forEach((c) => { c.a.querySelector('span').textContent = c.l ? c.l.textContent : ''; }); }
  });

  /* ---------------------------------------------------------------- soft scrolling with the mouse wheel: the page glides;
     on the start page each scene settles into its frame once you stop */
  if (fine && !reduce) {
    const root = document.documentElement;
    let target = scrollY, cur = scrollY, gliding = false, lastT = 0, idleT = 0;
    const max = () => root.scrollHeight - innerHeight;
    const keys = page === 'start'
      ? () => $$('[data-state]').map((el) => { const r = el.getBoundingClientRect(); return r.top + scrollY + r.height / 2 - innerHeight / 2; })
      : null;
    const step = (now) => {
      const dt = Math.min(.05, (now - lastT) / 1000) || .016; lastT = now;
      cur += (target - cur) * (1 - Math.pow(1 - .085, dt * 60));
      if (Math.abs(target - cur) < .4) { cur = target; gliding = false; }
      window.scrollTo(0, cur);
      if (gliding) requestAnimationFrame(step);
    };
    const start = () => { if (!gliding) { gliding = true; cur = scrollY; lastT = performance.now(); requestAnimationFrame(step); } };
    const settle = () => {
      if (!keys) return;
      const near = keys().reduce((b, k) => (Math.abs(k - target) < Math.abs(b - target) ? k : b), Infinity);
      const d = Math.abs(near - target);
      if (d < innerHeight * .22 && d > 3) { target = Math.max(0, Math.min(max(), near)); start(); }
    };
    addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.defaultPrevented || document.body.style.overflow === 'hidden') return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const tg = e.target;
      if (tg && tg.closest && tg.closest('textarea, select, .chat-b, [data-native-scroll]')) return;
      e.preventDefault();
      const d = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * innerHeight : e.deltaY;
      if (!gliding) target = scrollY;
      target = Math.max(0, Math.min(max(), target + d));
      start();
      clearTimeout(idleT); idleT = setTimeout(settle, 260);
    }, { passive: false });
    addEventListener('scroll', () => { if (!gliding) target = scrollY; }, { passive: true });
  }

  /* ---------------------------------------------------------------- keyboard: J and K move through the chapters */
  addEventListener('keydown', (e) => {
    const typing = e.target && e.target.closest && e.target.closest('input, textarea, select, [contenteditable]');
    if (typing || e.metaKey || e.ctrlKey || e.altKey || !rail) return;
    const k = (e.key || '').toLowerCase();
    if (k !== 'j' && k !== 'k') return;
    const mid = innerHeight / 2;
    let i = chapters.findIndex((c) => { const r = c.s.getBoundingClientRect(); return r.top <= mid && r.bottom >= mid; });
    if (i < 0) i = chapters.findIndex((c) => c.s.getBoundingClientRect().top > mid) - (k === 'j' ? 1 : 0);
    const c = chapters[Math.min(chapters.length - 1, Math.max(0, i + (k === 'j' ? 1 : -1)))];
    if (c) c.a.click();
  });

  /* ---------------------------------------------------------------- the page moves with you: drifting headlines, a ticker that follows your scroll */
  const track = $('.mq-track');
  const drift = !reduce && matchMedia('(min-width: 700px)').matches
    ? $$('.ch.mag .giant, .ch.mag .huge, .ch.mag .big, .ch.sub h1, .ph-hero h1, .sec .intro h2, .sec .statement').map((el, i) => ({ el, dir: (el.classList.contains('big') ? -1 : 1) * (i % 2 ? -1 : 1) }))
    : [];
  if (track || drift.length) {
    if (track) document.documentElement.classList.add('mq-js');
    let lastY = scrollY, lastT = performance.now(), v = 0, x = 0, dir = 1;
    const loop = (now) => {
      const t = now || performance.now(), dt = Math.min(.05, (t - lastT) / 1000) || .016; lastT = t;
      const raw = (scrollY - lastY) / dt; lastY = scrollY;
      v += (raw - v) * .12;
      if (Math.abs(v) > 30) dir = v > 0 ? 1 : -1;
      if (track && !reduce) {
        const half = track.scrollWidth / 2 || 1;
        x -= dir * (38 + Math.min(900, Math.abs(v) * .35)) * dt;
        if (x <= -half) x += half;
        if (x > 0) x -= half;
        track.style.transform = 'translate3d(' + x.toFixed(1) + 'px,0,0)';
      }
      const vh = innerHeight;
      for (const d of drift) {
        const r = d.el.getBoundingClientRect();
        if (r.bottom < -vh || r.top > vh * 2) continue;
        const pr = Math.max(-1, Math.min(1, (r.top + r.height / 2 - vh / 2) / vh));
        d.el.style.transform = 'translate3d(' + (pr * d.dir * 2.2).toFixed(3) + 'vw,0,0)';
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /* a word for the curious who open the console */
  try { console.log('%cLIVINTER%c  ' + LV.t('sig'), 'font:600 13px/2 Geist,system-ui;letter-spacing:.2em;color:#F3F1EC;background:#0B0D10;padding:4px 10px;border-radius:6px', 'font:12px Geist Mono,monospace;color:#7DE3E6'); } catch (e) { /* no console */ }
})();

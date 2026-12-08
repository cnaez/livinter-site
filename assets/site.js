/* LIVINTER: shared page logic. Language, navigation, menu, reveal on scroll, contact form. */
(() => {
  'use strict';
  /* Fill these in to show the contact links. Empty values stay hidden. */
  const CONFIG = { email: '', linkedin: '' };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const DICT = window.PAGE_T || { de: {}, en: {} };
  let lang = 'de';
  try { const s = localStorage.getItem('livinter-lang'); if (s === 'de' || s === 'en') lang = s; } catch (e) { /* storage blocked */ }
  const t = (k) => (DICT[lang] && DICT[lang][k] != null ? DICT[lang][k] : DICT.de[k]);
  const subs = [];
  window.LV = {
    get lang() { return lang; },
    t,
    onLang: (fn) => { subs.push(fn); },
    reduce: matchMedia('(prefers-reduced-motion: reduce)').matches,
    coarse: matchMedia('(pointer: coarse)').matches,
    small: matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 700
  };

  function apply() {
    document.documentElement.lang = lang;
    $$('[data-i]').forEach((el) => { const v = t(el.dataset.i); if (v != null) el.textContent = v; });
    $$('[data-i-html]').forEach((el) => { const v = t(el.dataset.iHtml); if (v != null) el.innerHTML = v; });
    $$('[data-ph]').forEach((el) => { const v = t(el.dataset.ph); if (v != null) el.placeholder = v; });
    $$('[data-i-aria]').forEach((el) => { const v = t(el.dataset.iAria); if (v != null) el.setAttribute('aria-label', v); });
    $$('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
    const title = t('meta.title'); if (title && document.body.dataset.page !== 'start') document.title = title;
    const o = $('#out'); if (o && o.dataset.k) o.textContent = t(o.dataset.k);
    subs.forEach((fn) => fn(lang));
  }
  $$('[data-lang]').forEach((b) => b.addEventListener('click', () => {
    lang = b.dataset.lang;
    try { localStorage.setItem('livinter-lang', lang); } catch (e) { /* storage blocked */ }
    apply();
  }));
  $$('[data-cfg]').forEach((el) => {
    const k = el.dataset.cfg, v = CONFIG[k];
    if (!v) return;
    el.href = k === 'email' ? 'mailto:' + v : v;
    el.hidden = false;
  });

  /* a link like kontakt.html?as=agency preselects who is writing */
  const as = new URLSearchParams(location.search).get('as');
  if (as) $$('input[name="as"]').forEach((r) => { if (r.value === as) r.checked = true; });

  /* navigation: the current page, a solid bar once scrolled, a contact button that steps aside near the contact form */
  const page = document.body.dataset.page;
  $$('[data-nav]').forEach((a) => { if (a.dataset.nav === page) a.setAttribute('aria-current', 'page'); });
  const nav = $('#nav'), fab = $('#fab'), formEl = $('#form');
  function onScroll() {
    nav.classList.toggle('solid', scrollY > 8);
    if (fab) {
      const nearForm = formEl && formEl.getBoundingClientRect().top < innerHeight * .9;
      fab.classList.toggle('on', scrollY > innerHeight * .6 && !nearForm);
    }
  }
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const menu = $('#menu'), menuBtn = $('#menu-btn');
  function openMenu() { menu.hidden = false; menuBtn.setAttribute('aria-expanded', 'true'); document.body.style.overflow = 'hidden'; $('#menu-x').focus(); }
  function closeMenu() { if (menu.hidden) return; menu.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); document.body.style.overflow = ''; }
  if (menu && menuBtn) {
    menuBtn.addEventListener('click', openMenu);
    $('#menu-x').addEventListener('click', () => { closeMenu(); menuBtn.focus(); });
    $$('#menu a').forEach((a) => a.addEventListener('click', closeMenu));
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { closeMenu(); menuBtn.focus(); } });
  }

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('seen'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -8% 0px', threshold: .12 });
    $$('.rv').forEach((el) => io.observe(el));
  } else $$('.rv').forEach((el) => el.classList.add('seen'));

  if (formEl) formEl.addEventListener('submit', (e) => {
    e.preventDefault();
    const n = $('#f-name').value.trim(), m = $('#f-mail').value.trim(), ok = $('#f-ok').checked;
    const mailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m), valid = n.length > 1 && mailOk && ok;
    const o = $('#out'); o.dataset.k = valid ? 'f.done' : 'f.err'; o.className = valid ? 'ok' : 'err'; o.textContent = t(o.dataset.k);
    if (!valid) { (n.length < 2 ? $('#f-name') : !mailOk ? $('#f-mail') : $('#f-ok')).focus(); return; }
    /* no server behind the form: it opens the visitor's own mail app with everything filled in */
    if (CONFIG.email) {
      const as = ($$('input[name="as"]').find((r) => r.checked) || {}).value || '', co = ($('#f-co') || {}).value || '', msg = ($('#f-msg') || {}).value || '';
      const body = [msg.trim(), '', n + (co.trim() ? ', ' + co.trim() : ''), m, as ? '(' + as + ')' : ''].join('\n').trim();
      location.href = 'mailto:' + CONFIG.email + '?subject=' + encodeURIComponent('Projektanfrage · ' + n) + '&body=' + encodeURIComponent(body);
    }
  });

  /* components register before this runs, so they get the first language pass too */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply); else setTimeout(apply, 0);
})();

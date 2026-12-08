/* LIVINTER: a fictional car to configure, and an advisor that knows what you configured. */
(() => {
  'use strict';
  const root = document.querySelector('[data-auto]');
  if (!root || !window.LVGL || !window.LV) return;
  const { clamp, lerp, TAU, rng, kit, program, attrib, glOpts, DOT_FS, objectCam, visible } = LVGL;
  const T = {
    de: {
      form: 'Form', color: 'Farbe', note: 'Fiktives Produkt, Beispielpreise.', v: ['Kompakt', 'SUV', 'Coupé'], c: ['Kreide', 'Bernstein', 'Glut', 'Eis'],
      chatT: 'Berater · Model 01', badge: 'Digitaler Assistent', ctx: 'Ihre Auswahl: Model 01 {v} · {c} · {p}',
      hello: 'Hallo, ich bin der digitale Berater für das Model 01. Ich sehe, was Sie eben konfiguriert haben. Was möchten Sie wissen?',
      n: 'Vorschau mit vorbereiteten Antworten zu einem fiktiven Produkt.',
      q: ['Wie viel Platz habe ich?', 'Was kostet meine Auswahl?', 'Wie weit komme ich?', 'Kann ich ihn probefahren?'],
      a1: ['Im Kompakt passen 380 Liter in den Kofferraum, mit umgeklappter Rückbank 1.250 Liter.', 'Der SUV bietet 520 Liter, mit umgeklappter Rückbank 1.600 Liter. Ein Kinderwagen passt quer hinein.', 'Das Coupé hat 310 Liter. Für den Wocheneinkauf reicht das, für einen Umzug eher nicht.'],
      a2: 'Ihr Model 01 {v} in {c} kostet {p}. Das sind Beispielpreise eines fiktiven Produkts.',
      a3: 'Mit dem {v} kommen Sie nach Norm etwa {r} Kilometer weit. Im Winter rechnen Sie besser mit einem Fünftel weniger.',
      a4: 'Gern. Ich frage für Samstag um 11 Uhr eine Probefahrt mit dem {v} in {c} an. Der Händler bestätigt per E-Mail.'
    },
    en: {
      form: 'Shape', color: 'Colour', note: 'Fictional product, example prices.', v: ['Compact', 'SUV', 'Coupé'], c: ['Chalk', 'Amber', 'Ember', 'Ice'],
      chatT: 'Advisor · Model 01', badge: 'Digital assistant', ctx: 'Your choice: Model 01 {v} · {c} · {p}',
      hello: 'Hi, I’m the digital advisor for the Model 01. I can see what you just configured. What would you like to know?',
      n: 'Preview with prepared answers about a fictional product.',
      q: ['How much space do I get?', 'What does my choice cost?', 'How far can I go?', 'Can I test drive it?'],
      a1: ['The Compact takes 380 litres in the boot, 1,250 with the rear seats folded.', 'The SUV offers 520 litres, 1,600 with the rear seats folded. A pram fits crosswise.', 'The Coupé has 310 litres. Enough for the weekly shop, less so for moving house.'],
      a2: 'Your Model 01 {v} in {c} costs {p}. These are example prices for a fictional product.',
      a3: 'The {v} goes about {r} kilometres on the standard cycle. In winter, plan for a fifth less.',
      a4: 'Sure. I’ll request a test drive of the {v} in {c} for Saturday at 11 am. The dealer confirms by email.'
    }
  };
  const t = () => T[LV.lang] || T.de;
  const loc = () => (LV.lang === 'de' ? 'de-DE' : 'en-GB');
  const fill = (s, o) => s.replace(/\{(\w)\}/g, (m, k) => (o[k] != null ? o[k] : m));
  const CFG = { v: 0, c: 0 };
  const BASE = [28900, 33400, 32100], ADD = [0, 590, 690, 490], RANGE = [420, 390, 450];
  const TINTS = [[.9, .86, .8], [1, .74, .42], [.97, .45, .27], [.62, .78, .98]];
  const vals = () => ({ v: t().v[CFG.v], c: t().c[CFG.c], p: new Intl.NumberFormat(loc(), { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(BASE[CFG.v] + ADD[CFG.c]), r: RANGE[CFG.v].toLocaleString(loc()) });
  const $ = (s) => root.querySelector(s), $$ = (s) => Array.from(root.querySelectorAll(s));

  /* ---------------------------------------------------------------- the cloud that morphs between body styles */
  const canvas = $('#cfg-canvas'), portal = $('#cfg-portal'), FLOOR = -.62;
  const carShape = (o) => (k) => {
    k.supE(0, 5.5, [0, -.17 + o.lift, 0], o.len, o.bh, .42, 4);
    k.supE(0, 2.6, [o.cx, o.lift + o.cy, 0], o.cl, o.ch, .37, 3, (p) => p[1] > o.lift + o.cy + .02);
    k.add(1, .3, () => [lerp(o.cx - o.cl * .7, o.cx + o.cl * .6, k.R()), lerp(o.lift + o.cy + .04, o.lift + o.cy + o.ch * .6, k.R()), lerp(-.25, .25, k.R())]);
    const wy = -.33 + o.lift * .5;
    for (const x of [-o.wx, o.wx]) for (const z of [-.43, .43]) {
      k.torusZ(0, .9, [x, wy, z], o.wr, .045);
      k.add(0, .25, () => { const a = Math.floor(k.R() * 5) / 5 * TAU + .3, s = k.R(); return [x + Math.cos(a) * s * o.wr * .75, wy + Math.sin(a) * s * o.wr * .75, z]; });
    }
    for (const z of [-.28, .28]) { k.ell(1, .25, [o.len - .02, -.13 + o.lift, z], .03, .035, .07); k.ell(1, .18, [-o.len + .01, -.12 + o.lift, z], .02, .03, .06); }
  };
  const builders = [
    { len: .92, bh: .17, lift: 0, cx: -.12, cy: 0, cl: .52, ch: .3, wx: .58, wr: .16 },
    { len: 1.0, bh: .22, lift: .08, cx: -.06, cy: .04, cl: .64, ch: .33, wx: .62, wr: .19 },
    { len: 1.04, bh: .15, lift: -.02, cx: .02, cy: -.03, cl: .46, ch: .23, wx: .64, wr: .16 }
  ].map(carShape);
  const C = { gl: null, n: LV.small ? 9000 : 14000, shapes: [], mix: 1, target: 0, U: {}, buf: {}, tint: TINTS[0].slice(), tintT: TINTS[0].slice() };
  function buildShapes() {
    const R = rng(7), n = C.n, np = Math.round(n * .1), ns = n - np;
    const pod = new Float32Array(np * 3), podT = new Float32Array(np).fill(4);
    for (let i = 0; i < np; i++) { const a = R() * TAU, rim = R() < .55, r = rim ? 1.1 + (R() - .5) * .012 : Math.sqrt(R()) * 1.1; pod[i * 3] = Math.cos(a) * r; pod[i * 3 + 1] = FLOOR - .02; pod[i * 3 + 2] = Math.sin(a) * r; }
    C.shapes = builders.map((fn) => {
      const k = kit(R); fn(k);
      const sp = new Float32Array(ns * 3), st = new Float32Array(ns);
      k.sample(ns, sp, st);
      let mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9, mnz = 1e9, mxz = -1e9;
      for (let i = 0; i < ns; i++) { const x = sp[i * 3], y = sp[i * 3 + 1], z = sp[i * 3 + 2]; mnx = Math.min(mnx, x); mxx = Math.max(mxx, x); mny = Math.min(mny, y); mxy = Math.max(mxy, y); mnz = Math.min(mnz, z); mxz = Math.max(mxz, z); }
      const cx = (mnx + mxx) / 2, cz = (mnz + mxz) / 2; let rmax = .01;
      for (let i = 0; i < ns; i++) rmax = Math.max(rmax, Math.hypot(sp[i * 3] - cx, sp[i * 3 + 2] - cz));
      const s = Math.min(1.06 / rmax, 1.5 / (mxy - mny));
      const p = new Float32Array(n * 3), ty = new Float32Array(n);
      p.set(pod); ty.set(podT);
      for (let i = 0; i < ns; i++) { const j = np + i; p[j * 3] = (sp[i * 3] - cx) * s; p[j * 3 + 1] = (sp[i * 3 + 1] - mny) * s + FLOOR; p[j * 3 + 2] = (sp[i * 3 + 2] - cz) * s; ty[j] = st[i]; }
      return { p, ty };
    });
    C.rnd = new Float32Array(n * 2); for (let i = 0; i < n * 2; i++) C.rnd[i] = R();
    C.A = C.B = C.shapes[0].p; C.TA = C.TB = C.shapes[0].ty;
  }
  function init() {
    let g = null;
    try { g = canvas.getContext('webgl', glOpts); } catch (e) { g = null; }
    if (!g) return;
    try {
      buildShapes();
      const vs = 'attribute vec3 aA; attribute vec3 aB; attribute vec2 aR; attribute float aTA; attribute float aTB;' +
        'uniform mat4 uVP; uniform float uMix,uRot,uClock,uSize,uDpr,uH; uniform vec3 uTint;' +
        'varying vec3 vC; varying float vA;' +
        'vec4 pal(float t){ if(t<0.5) return vec4(uTint,0.85); if(t<1.5) return vec4(0.72,0.95,0.96,1.0); if(t<2.5) return vec4(0.49,0.89,0.9,1.0); if(t<3.5) return vec4(0.56,0.8,0.64,0.85); return vec4(0.55,0.58,0.62,0.42); }' +
        'void main(){ float k=clamp(uMix*1.7-aR.x*0.7,0.0,1.0); k=k*k*(3.0-2.0*k);' +
        ' vec3 p=mix(aA,aB,k); float sw=sin(k*3.14159);' +
        ' p+=vec3(sin(aR.y*40.0+uClock*1.3),cos(aR.x*37.0+uClock),sin(aR.x*23.0+aR.y*11.0))*0.22*sw;' +
        ' p+=vec3(sin(uClock*0.6+aR.x*40.0),cos(uClock*0.5+aR.y*40.0),0.0)*0.004;' +
        ' float c=cos(uRot), s=sin(uRot); p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);' +
        ' vec4 q=uVP*vec4(p,1.0); gl_Position=q;' +
        ' vec4 P=mix(pal(aTA),pal(aTB),k); vC=mix(P.rgb,vec3(0.9,1.0,1.0),sw*0.45); vA=P.a;' +
        ' float d=max(q.w,0.05); gl_PointSize=clamp(uSize*uDpr*(0.55+aR.x*0.9)*uH/d*(1.0+sw*0.5),0.0,22.0*uDpr); }';
      const pr = program(g, vs, DOT_FS);
      g.useProgram(pr);
      ['uVP', 'uMix', 'uRot', 'uClock', 'uSize', 'uDpr', 'uH', 'uTint'].forEach((n) => { C.U[n] = g.getUniformLocation(pr, n); });
      C.buf.A = attrib(g, pr, 'aA', C.A, 3, g.DYNAMIC_DRAW); C.buf.B = attrib(g, pr, 'aB', C.B, 3, g.DYNAMIC_DRAW);
      C.buf.TA = attrib(g, pr, 'aTA', C.TA, 1, g.DYNAMIC_DRAW); C.buf.TB = attrib(g, pr, 'aTB', C.TB, 1, g.DYNAMIC_DRAW);
      attrib(g, pr, 'aR', C.rnd, 2);
      g.disable(g.DEPTH_TEST); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
      C.gl = g; size();
    } catch (e) { console.warn('configurator disabled', e); C.gl = null; }
  }
  function size() {
    if (!C.gl) return;
    const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300;
    C.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * C.dpr); canvas.height = Math.round(h * C.dpr);
    C.gl.viewport(0, 0, canvas.width, canvas.height);
    const c = objectCam(w, h, [0, .38, 3.7], [0, -.06, 0], 40); C.VP = c.VP; C.uH = c.uH;
  }
  function morphTo(i) {
    if (!C.gl || i === C.target) return;
    const g = C.gl, n = C.n, A = new Float32Array(n * 3), TA = new Float32Array(n);
    for (let j = 0; j < n; j++) {
      let k = clamp(C.mix * 1.7 - C.rnd[j * 2] * .7, 0, 1); k = k * k * (3 - 2 * k);
      for (let c = 0; c < 3; c++) A[j * 3 + c] = C.A[j * 3 + c] + (C.B[j * 3 + c] - C.A[j * 3 + c]) * k;
      TA[j] = k < .5 ? C.TA[j] : C.TB[j];
    }
    C.A = A; C.TA = TA; C.B = C.shapes[i].p; C.TB = C.shapes[i].ty; C.target = i; C.mix = 0;
    const up = (b, d) => { g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, d, g.DYNAMIC_DRAW); };
    up(C.buf.A, C.A); up(C.buf.B, C.B); up(C.buf.TA, C.TA); up(C.buf.TB, C.TB);
  }
  let clock = 0, last = performance.now(), started = false;
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now; clock += dt;
    if (!started && portal.getBoundingClientRect().top < innerHeight * 2) { started = true; init(); }
    if (C.gl && visible(portal)) {
      const g = C.gl, e = 1 - Math.pow(1 - .1, dt * 60);
      C.mix = Math.min(1, C.mix + dt / (LV.reduce ? .2 : 1.3));
      for (let i = 0; i < 3; i++) C.tint[i] += (C.tintT[i] - C.tint[i]) * e;
      g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT);
      g.uniformMatrix4fv(C.U.uVP, false, C.VP);
      g.uniform1f(C.U.uMix, C.mix); g.uniform1f(C.U.uRot, LV.reduce ? -.5 : -.5 + Math.sin(clock * .25) * .45); g.uniform1f(C.U.uClock, clock);
      g.uniform1f(C.U.uSize, .0145); g.uniform1f(C.U.uDpr, C.dpr); g.uniform1f(C.U.uH, C.uH); g.uniform3fv(C.U.uTint, C.tint);
      g.drawArrays(g.POINTS, 0, C.n);
    }
    requestAnimationFrame(frame);
  }

  /* ---------------------------------------------------------------- controls and advisor */
  const chatB = $('#chat-b'), chatC = $('#chat-c');
  let busy = false;
  function update() {
    const d = t(), x = vals();
    $$('[data-at]').forEach((el) => { const v = d[el.dataset.at]; if (typeof v === 'string') el.textContent = v; });
    $$('.seg [data-v]').forEach((b) => { const i = +b.dataset.v; b.textContent = d.v[i]; b.setAttribute('aria-checked', String(i === CFG.v)); });
    $$('.sw [data-c]').forEach((b) => { const i = +b.dataset.c; b.setAttribute('aria-label', d.c[i]); b.setAttribute('aria-checked', String(i === CFG.c)); });
    $('#cfg-name').textContent = 'Model 01 ' + x.v + ' · ' + x.c;
    $('#cfg-price').textContent = x.p;
    $('#cfg-tag').textContent = 'Model 01 · ' + x.v;
    $('#chat-ctx').textContent = fill(d.ctx, x);
  }
  function say(cls, text) {
    const m = document.createElement('p'); m.className = 'm ' + cls; m.textContent = text; chatB.append(m);
    while (chatB.children.length > 9) chatB.firstChild.remove();
    chatB.scrollTop = chatB.scrollHeight;
  }
  function reset() {
    const d = t();
    chatB.textContent = ''; say('a', d.hello);
    chatC.textContent = '';
    d.q.forEach((q, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = q; b.addEventListener('click', () => ask(i)); chatC.append(b); });
  }
  async function ask(i) {
    if (busy) return; busy = true;
    const d = t();
    say('u', d.q[i]);
    if (!LV.reduce) { const ty = document.createElement('div'); ty.className = 'typing'; ty.innerHTML = '<i></i><i></i><i></i>'; chatB.append(ty); chatB.scrollTop = chatB.scrollHeight; await new Promise((r) => setTimeout(r, 750)); ty.remove(); }
    say('a', fill(i === 0 ? d.a1[CFG.v] : d['a' + (i + 1)], vals()));
    busy = false;
  }
  $$('.seg [data-v]').forEach((b) => b.addEventListener('click', () => { CFG.v = +b.dataset.v; morphTo(CFG.v); update(); }));
  $$('.sw [data-c]').forEach((b) => b.addEventListener('click', () => { CFG.c = +b.dataset.c; C.tintT = TINTS[CFG.c].slice(); update(); }));
  LV.onLang(() => { update(); reset(); });
  addEventListener('resize', size, { passive: true });
  requestAnimationFrame((n) => { last = n; frame(n); });
})();

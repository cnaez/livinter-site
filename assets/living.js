/* LIVINTER: the living product.
   One cloud of light that is born, notices you, answers, appears on every surface and becomes any product.
   The ember point is the intelligence: it travels with the product into every form. */
(() => {
  'use strict';
  const canvas = document.getElementById('living');
  if (!canvas || !window.LVGL || !window.LV) return;
  const { clamp, lerp, ss, TAU, rng, kit, program, attrib, glOpts, viewProj } = LVGL;
  const N = LV.small ? 34000 : 84000;
  const FLOOR = -.62;

  /* ---------------------------------------------------------------- shape helpers */
  const len = (v) => Math.hypot(v[0], v[1], v[2]);
  const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (v) => { const l = len(v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  /* every helper returns [x, y, z, nx, ny, nz]: the normal lets the light model treat the dots as a real surface */
  function helpers(k) {
    const R = k.R, J = k.J;
    const face = (ty, w, o, u, v) => { const n = unit(crs(u, v)); k.add(ty, w * len(u) * len(v) * 3, () => { const s = R(), q = R(); return [o[0] + u[0] * s + v[0] * q, o[1] + u[1] * s + v[1] * q, o[2] + u[2] * s + v[2] * q, n[0], n[1], n[2]]; }); };
    const disc = (ty, w, c, r, rim, down) => {
      k.add(ty, w * r * r * 3, () => { const a = R() * TAU, q = Math.sqrt(R()) * r; return [c[0] + Math.cos(a) * q, c[1], c[2] + Math.sin(a) * q, 0, down ? -1 : 1, 0]; });
      if (rim) k.add(ty, rim * r * TAU, () => { const a = R() * TAU; return [c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r, Math.cos(a), 0, Math.sin(a)]; });
    };
    const ball = (ty, dens, c, r) => k.add(ty, dens * r * r * 12.6, () => { const u = R() * TAU, y = R() * 2 - 1, s = Math.sqrt(1 - y * y), d = [Math.cos(u) * s, y, Math.sin(u) * s]; return [c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r, d[0], d[1], d[2]]; });
    /* a tube along any curve C(s), s in [0,1]; rad may vary along it */
    const sweep = (ty, dens, C, rad) => {
      const M = 72, P = [], cum = [0];
      for (let i = 0; i <= M; i++) P.push(C(i / M));
      for (let i = 1; i <= M; i++) cum.push(cum[i - 1] + len(sub3(P[i], P[i - 1])));
      const Lt = cum[M] || 1e-6, rf = typeof rad === 'function' ? rad : () => rad, rAvg = (rf(0) + rf(.5) + rf(1)) / 3;
      k.add(ty, dens * Lt * rAvg * TAU, () => {
        const x = R() * Lt; let lo = 0, hi = M; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] < x) lo = m; else hi = m; }
        const f = (x - cum[lo]) / Math.max(1e-9, cum[hi] - cum[lo]), s = (lo + f) / M;
        const p = [P[lo][0] + (P[hi][0] - P[lo][0]) * f, P[lo][1] + (P[hi][1] - P[lo][1]) * f, P[lo][2] + (P[hi][2] - P[lo][2]) * f];
        const T = unit(sub3(P[hi], P[lo])), ref = Math.abs(T[1]) < .9 ? [0, 1, 0] : [1, 0, 0], N1 = unit(crs(T, ref)), N2 = crs(T, N1);
        const a = R() * TAU, n = [N1[0] * Math.cos(a) + N2[0] * Math.sin(a), N1[1] * Math.cos(a) + N2[1] * Math.sin(a), N1[2] * Math.cos(a) + N2[2] * Math.sin(a)], r = rf(s);
        return [p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r, n[0], n[1], n[2]];
      });
    };
    const tube = (ty, dens, a, b, r0, r1) => sweep(ty, dens, (s) => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s], r1 == null ? r0 : (s) => r0 + (r1 - r0) * s);
    const capsule = (ty, dens, a, b, r0, r1) => { tube(ty, dens, a, b, r0, r1); ball(ty, dens * .5, a, r0); ball(ty, dens * .5, b, r1 == null ? r0 : r1); };
    /* a cylinder along x, y or z with both caps */
    const cylAx = (ty, dens, c, ax, r, h) => {
      const P = (u, v, w) => ax === 'x' ? [c[0] + w, c[1] + u, c[2] + v] : ax === 'z' ? [c[0] + u, c[1] + v, c[2] + w] : [c[0] + u, c[1] + w, c[2] + v];
      k.add(ty, dens * TAU * r * h, () => { const a = R() * TAU, w = (R() - .5) * h, q = P(Math.cos(a) * r, Math.sin(a) * r, w), n = P(Math.cos(a), Math.sin(a), 0); return [q[0], q[1], q[2], n[0] - c[0], n[1] - c[1], n[2] - c[2]]; });
      for (const sg of [-1, 1]) k.add(ty, dens * Math.PI * r * r, () => { const a = R() * TAU, q0 = Math.sqrt(R()) * r, q = P(Math.cos(a) * q0, Math.sin(a) * q0, sg * h / 2), n = P(0, 0, sg); return [q[0], q[1], q[2], n[0] - c[0], n[1] - c[1], n[2] - c[2]]; });
      for (const sg of [-1, 1]) k.add(ty, dens * TAU * r * .012 * 9, () => { const a = R() * TAU, q = P(Math.cos(a) * r, Math.sin(a) * r, sg * h / 2), n = P(Math.cos(a) * .7, Math.sin(a) * .7, sg * .7); return [q[0], q[1], q[2], n[0] - c[0], n[1] - c[1], n[2] - c[2]]; });
    };
    /* a rounded box (superellipsoid), normal from the gradient */
    const sup = (ty, dens, c, a, b, cz, e) => k.add(ty, dens * 4 * (a * b + b * cz + a * cz) * 1.6, () => {
      const u = R() * TAU, y = R() * 2 - 1, s = Math.sqrt(1 - y * y), d = [Math.cos(u) * s, y, Math.sin(u) * s];
      const r = Math.pow(Math.pow(Math.abs(d[0] / a), e) + Math.pow(Math.abs(d[1] / b), e) + Math.pow(Math.abs(d[2] / cz), e), -1 / e);
      const q = [d[0] * r, d[1] * r, d[2] * r], gr = unit([Math.sign(q[0]) * Math.pow(Math.abs(q[0] / a), e - 1) / a, Math.sign(q[1]) * Math.pow(Math.abs(q[1] / b), e - 1) / b, Math.sign(q[2]) * Math.pow(Math.abs(q[2] / cz), e - 1) / cz]);
      return [c[0] + q[0], c[1] + q[1], c[2] + q[2], gr[0], gr[1], gr[2]];
    });
    /* a torus around the z axis, denser on the outside as a real surface is */
    const torus = (ty, dens, c, Rr, rr) => k.add(ty, dens * TAU * Rr * TAU * rr, () => {
      let u, v; for (let t = 0; t < 8; t++) { u = R() * TAU; v = R() * TAU; if (R() * (Rr + rr) < Rr + rr * Math.cos(v)) break; }
      const n = [Math.cos(v) * Math.cos(u), Math.cos(v) * Math.sin(u), Math.sin(v)];
      return [c[0] + (Rr + rr * Math.cos(v)) * Math.cos(u), c[1] + (Rr + rr * Math.cos(v)) * Math.sin(u), c[2] + rr * Math.sin(v), n[0], n[1], n[2]];
    });
    /* any parametric patch F(u,v); spread by true area; two-sided patches flip their normal towards the viewer in the shader */
    const surf = (ty, dens, F) => {
      const e = 1e-3, Fd = (u, v) => { const a = F(Math.min(1, u + e), v), b = F(Math.max(0, u - e), v), c2 = F(u, Math.min(1, v + e)), d = F(u, Math.max(0, v - e)); return crs(sub3(a, b), sub3(c2, d)); };
      let area = 0, mx = 0; for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) { const q = len(Fd((i + .5) / 24, (j + .5) / 24)); area += q; mx = Math.max(mx, q); }
      area /= 576; mx *= 1.3;
      k.add(ty, dens * area / (4 * e * e), () => {
        let u = 0, v = 0, c = [0, 1, 0]; for (let t = 0; t < 14; t++) { u = R(); v = R(); c = Fd(u, v); if (R() * mx < len(c)) break; }
        const p = F(u, v), n = unit(c); return [p[0], p[1], p[2], n[0], n[1], n[2]];
      });
    };
    /* outline of a rounded rectangle in the xy-plane (no normal: it is drawn as light, not as a surface) */
    const rrect = (ty, w, cx, cy, wd, ht, rad, z = 0) => {
      const sx = wd / 2 - rad, sy = ht / 2 - rad, per = 4 * (sx + sy) + TAU * rad;
      k.add(ty, w * per, () => {
        let d = R() * per;
        if (d < 2 * sx) return [cx - sx + d, cy + ht / 2 + J(.006), z]; d -= 2 * sx;
        if (d < 2 * sx) return [cx - sx + d, cy - ht / 2 + J(.006), z]; d -= 2 * sx;
        if (d < 2 * sy) return [cx + wd / 2 + J(.006), cy - sy + d, z]; d -= 2 * sy;
        if (d < 2 * sy) return [cx - wd / 2 + J(.006), cy - sy + d, z]; d -= 2 * sy;
        const a = d / rad, ccx = cx + (Math.cos(a) >= 0 ? sx : -sx), ccy = cy + (Math.sin(a) >= 0 ? sy : -sy);
        return [ccx + Math.cos(a) * rad, ccy + Math.sin(a) * rad, z + J(.004)];
      });
    };
    const cyl = (ty, w, c, r, h) => cylAx(ty, w * 1.4, [c[0], c[1] + h / 2, c[2]], 'y', r, h);
    /* a small glowing dot with a fixed weight (indicators, not surfaces) */
    const dot = (ty, w, c, r) => k.add(ty, w, () => { const u = R() * TAU, v = Math.acos(2 * R() - 1), q = r * Math.cbrt(R()); return [c[0] + Math.cos(u) * Math.sin(v) * q, c[1] + Math.cos(v) * q, c[2] + Math.sin(u) * Math.sin(v) * q]; });
    return { face, disc, cyl, cylAx, ball, dot, sweep, tube, capsule, sup, torus, surf, rrect };
  }
  function bbox(p, n) {
    let mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9, mnz = 1e9, mxz = -1e9;
    for (let i = 0; i < n; i++) { const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]; if (x < mnx) mnx = x; if (x > mxx) mxx = x; if (y < mny) mny = y; if (y > mxy) mxy = y; if (z < mnz) mnz = z; if (z > mxz) mxz = z; }
    return { mnx, mxx, mny, mxy, mnz, mxz };
  }
  /* scale and centre a shape; "floor" stands it on the floor, "center" centres it */
  function fit(p, n, W, Hh, mode) {
    const b = bbox(p, n), cx = (b.mnx + b.mxx) / 2, cz = (b.mnz + b.mxz) / 2, cy = (b.mny + b.mxy) / 2;
    const s = Math.min(W / Math.max(b.mxx - b.mnx, b.mxz - b.mnz, .01), Hh / Math.max(b.mxy - b.mny, .01));
    for (let i = 0; i < n; i++) {
      p[i * 3] = (p[i * 3] - cx) * s; p[i * 3 + 2] = (p[i * 3 + 2] - cz) * s;
      p[i * 3 + 1] = mode === 'floor' ? (p[i * 3 + 1] - b.mny) * s + FLOOR : (p[i * 3 + 1] - cy) * s;
    }
    return (q) => [(q[0] - cx) * s, mode === 'floor' ? (q[1] - b.mny) * s + FLOOR : (q[1] - cy) * s, (q[2] - cz) * s];
  }

  /* ---------------------------------------------------------------- the products */
  const carBuild = (k) => {
    const o = { len: .92, bh: .17, lift: 0, cx: -.12, cy: 0, cl: .52, ch: .3, wx: .58, wr: .16 };
    k.supE(0, 5.5, [0, -.17, 0], o.len, o.bh, .42, 4);
    k.supE(0, 2.6, [o.cx, o.cy, 0], o.cl, o.ch, .37, 3, (p) => p[1] > o.cy + .02);
    k.add(1, .3, () => [lerp(o.cx - o.cl * .7, o.cx + o.cl * .6, k.R()), lerp(o.cy + .04, o.cy + o.ch * .6, k.R()), lerp(-.25, .25, k.R())]);
    const wy = -.33;
    for (const x of [-o.wx, o.wx]) for (const z of [-.43, .43]) {
      k.torusZ(0, .9, [x, wy, z], o.wr, .045);
      k.add(0, .25, () => { const a = Math.floor(k.R() * 5) / 5 * TAU + .3, s = k.R(); return [x + Math.cos(a) * s * o.wr * .75, wy + Math.sin(a) * s * o.wr * .75, z]; });
    }
    for (const z of [-.28, .28]) { k.ell(1, .25, [o.len - .02, -.13, z], .03, .035, .07); k.ell(1, .18, [-o.len + .01, -.12, z], .02, .03, .06); }
  };
  /* a road bike: tubes swept along gentle curves, deep rims, a saddle, drop bars */
  const BB = [-.06, -.04], RA = [-.68, 0], FA = [.7, 0];
  const bez = (A, C, B) => (s) => { const u = 1 - s; return [0, 1, 2].map((i) => u * u * A[i] + 2 * u * s * C[i] + s * s * B[i]); };
  const bikeBuild = (k) => {
    const h = helpers(k), D = 1.6, P = k.part || (() => {}); P('frame');
    const T_ = (A, B, r0, r1, C) => h.sweep(0, D, bez(A, C || [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2], B), r1 == null ? r0 : (s) => r0 + (r1 - r0) * s);
    T_([BB[0], BB[1], 0], [-.26, .5, 0], .021);                    // seat tube
    T_([.5, .29, 0], [.45, .5, 0], .03, .026);                      // head tube
    T_([-.25, .47, 0], [.45, .47, 0], .022, .026, [.1, .49, 0]);    // top tube
    T_([BB[0], BB[1], 0], [.5, .29, 0], .04, .03, [.2, .1, 0]);     // down tube
    for (const z of [.045, -.045]) { T_([BB[0], BB[1], z * .6], [RA[0], RA[1], z * 1.15], .013, .009); T_([-.245, .45, z * .5], [RA[0], RA[1], z * 1.15], .011, .008, [-.46, .22, z]); }
    for (const z of [.035, -.035]) T_([.5, .29, z * .4], [FA[0], FA[1], z * 1.1], .014, .009, [.63, .16, z]);
    P('bar'); T_([.45, .5, 0], [.43, .6, 0], .016); T_([.43, .6, 0], [.55, .62, 0], .014);                                 // steerer and stem
    for (const sg of [-1, 1]) h.sweep(0, D, (s) => { if (s < .45) { const q = s / .45; return [.55, .625, sg * .21 * q]; } const q = (s - .45) / .55, a = q * Math.PI * .95; return [.55 + Math.sin(a) * .07, .625 - (1 - Math.cos(a)) * .055, sg * .21]; }, .011);
    P('saddle'); T_([-.26, .5, 0], [-.29, .63, 0], .012);                                                                   // seat post
    h.sup(0, D * 1.1, [-.31, .655, 0], .14, .022, .06, 2.6);                                                    // saddle
    for (const cx of [FA[0], RA[0]]) {
      P(cx > 0 ? 'front' : 'rear');
      h.torus(0, D * 1.15, [cx, 0, 0], .315, .03);                // deep rim
      h.torus(0, D * .9, [cx, 0, 0], .352, .02);                  // tyre
      h.cylAx(0, D, [cx, 0, 0], 'z', .028, .1);                   // hub
      k.add(0, .22, () => { const a = Math.floor(k.R() * 24) / 24 * TAU + (cx > 0 ? .07 : 0), s = k.R(), z = (k.R() < .5 ? -1 : 1) * .03 * (1 - s); return [cx + Math.cos(a) * lerp(.03, .29, s), Math.sin(a) * lerp(.03, .29, s), z]; });
    }
    P('drive'); h.torus(0, D, [BB[0], BB[1], .055], .1, .007); h.cylAx(0, D, [BB[0], BB[1], 0], 'z', .035, .12);
    for (const [sg, a] of [[1, -.9], [-1, 2.24]]) h.capsule(0, D, [BB[0], BB[1], sg * .065], [BB[0] + Math.cos(a) * .16, BB[1] + Math.sin(a) * .16, sg * .075], .012, .01);
  };
  /* the bike, taken apart: the very same points, each part sliding out along its own path */
  const BIKE_OFF = { frame: [0, 0, 0], front: [.4, .02, .32], rear: [-.4, .02, -.32], bar: [.1, .3, 0], saddle: [-.06, .32, 0], drive: [.02, -.15, .42] };
  const BIKE_ANC = [['front', [FA[0] + .1, .46, 0]], ['rear', [RA[0] - .1, .46, 0]], ['bar', [.62, .78, 0]], ['saddle', [-.32, .8, 0]], ['drive', [BB[0], -.26, .1]]];
  function exploded(build, seed, ref, offs, anc) {
    return product((k) => {
      let o = offs.frame;
      const kk = Object.assign({}, k, { part: (id) => { o = offs[id] || offs.frame; } });
      kk.add = (type, w, fn) => { const oo = o; k.add(type, w, () => { const q = fn(); q[0] += oo[0]; q[1] += oo[1]; q[2] += oo[2]; return q; }); };
      build(kk);
    }, seed, { tf: ref.tf, anchors: anc.map(([id, c]) => [c[0] + offs[id][0], c[1] + offs[id][1], c[2] + offs[id][2]]) });
  }
  const PART_IDS = ['frame', 'front', 'rear', 'bar', 'saddle', 'drive'];
  function tagParts(B, E) {
    const s = B.tf([1, 0, 0])[0] - B.tf([0, 0, 0])[0], O = PART_IDS.map((id) => BIKE_OFF[id].map((v) => v * s));
    for (let i = 0; i < B.nP + Math.round(N * .16); i++) {
      const dx = E.p[i * 3] - B.p[i * 3], dy = E.p[i * 3 + 1] - B.p[i * 3 + 1], dz = E.p[i * 3 + 2] - B.p[i * 3 + 2];
      let best = 0, bd = 1e9;
      O.forEach((o, k) => { const d = Math.min(Math.hypot(dx - o[0], dy - o[1], dz - o[2]), Math.hypot(dx - o[0], dy + o[1], dz - o[2])); if (d < bd) { bd = d; best = k; } });
      B.t[i] += best * .06; E.t[i] += best * .06;
    }
    BK.fa = B.tf([FA[0], FA[1], 0]); BK.ra = B.tf([RA[0], RA[1], 0]); BK.drive = B.tf([BB[0], BB[1], 0]); BK.s = s;
  }
  const BK = {};
  /* a lounge chair: one curved shell on a four-star swivel base, with a soft seat cushion */
  const chairBuild = (k) => {
    const h = helpers(k), D = 1.7;
    const prof = [[.5, .4], [.44, .37], [.2, .33], [-.12, .31], [-.36, .36], [-.48, .58], [-.56, .88], [-.62, 1.12]];
    const cr = (pts, s) => { const n = pts.length - 1, x = Math.min(n - 1e-6, s * n), i = Math.floor(x), t = x - i, P0 = pts[Math.max(0, i - 1)], P1 = pts[i], P2 = pts[i + 1], P3 = pts[Math.min(n, i + 2)];
      return [0, 1].map((j) => .5 * (2 * P1[j] + (-P0[j] + P2[j]) * t + (2 * P0[j] - 5 * P1[j] + 4 * P2[j] - P3[j]) * t * t + (-P0[j] + 3 * P1[j] - 3 * P2[j] + P3[j]) * t * t * t)); };
    const shell = (u, v) => {
      const q = cr(prof, v), back = ss(.4, .7, v), hw0 = lerp(.47, .4, back);
      const cap = v > .9 ? Math.sqrt(Math.max(0, 1 - Math.pow((v - .9) / .1, 2))) : v < .05 ? Math.sqrt(Math.max(0, 1 - Math.pow((.05 - v) / .05, 2))) : 1;
      const x = (u * 2 - 1), hw = hw0 * (.35 + .65 * cap), x4 = x * x * x * x;
      return [x * hw, q[1] + x4 * .07 * (1 - back), q[0] + x4 * .1 * back];
    };
    h.surf(14, D * 1.2, shell);
    /* the shell's edge, where the light catches its thickness */
    k.add(0, D * .6, () => { const R = k.R; let u, v; if (R() < .78) { u = R() < .5 ? 0 : 1; v = R(); } else { u = R(); v = R() < .4 ? 0 : 1; } const p = shell(u, v), p2 = shell(u, Math.min(1, v + .01)), p3 = shell(Math.min(1, u + .01), v), n = unit(crs(sub3(p3, p), sub3(p2, p))); return [p[0], p[1] - .008, p[2], n[0], n[1], n[2]]; });
    h.sup(0, D, [0, .39, .1], .4, .045, .34, 2.4);                // seat cushion
    h.cylAx(0, D, [0, .29, -.02], 'y', .13, .025);                // mounting plate
    h.cylAx(0, D, [0, .16, -.02], 'y', .035, .24);                // column
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + Math.PI / 4, e = [Math.cos(a) * .5, -.02, Math.sin(a) * .5 - .02]; h.sweep(0, D, bez([0, .05, -.02], [e[0] * .55, .03, e[2] * .55], e), (s) => .026 - .012 * s); h.ball(0, D, [e[0], -.035, e[2]], .02); }
  };
  /* a machine: an industrial robot arm with smooth joints and a gripper */
  const robotBuild = (k) => {
    const h = helpers(k), D = 1.6;
    h.cylAx(0, D, [0, -.58, 0], 'y', .32, .08);
    h.cylAx(0, D, [0, -.44, 0], 'y', .21, .2);
    h.cylAx(0, D, [0, -.26, 0], 'z', .145, .34);
    h.capsule(0, D, [0, -.26, 0], [.36, .32, 0], .105, .085);
    h.cylAx(0, D, [.36, .32, 0], 'z', .115, .27);
    h.capsule(0, D, [.36, .32, 0], [.9, .4, 0], .075, .058);
    h.ball(0, D, [.92, .4, 0], .068);
    h.cylAx(0, D, [1.0, .4, 0], 'x', .05, .05);
    h.sup(0, D, [1.08, .45, 0], .05, .012, .032, 6); h.sup(0, D, [1.08, .35, 0], .05, .012, .032, 6);
    h.ball(1, D * 2, [0, -.4, .212], .016);
  };
  function product(build, seed, o) {
    const nR = Math.round(N * .16), nF = Math.round(N * .05), nO = Math.round(N * .014), nB = Math.round(N * .005), nP = N - nR - nF - nO - nB;
    const k = kit(rng(seed)); build(k);
    const p = new Float32Array(N * 3), t = new Float32Array(N), n = new Float32Array(N * 3);
    k.sample(nP, p, t, 0, n);
    const tf = o && o.tf ? o.tf : fit(p, nP, 2.5, 1.45, 'floor');
    if (o && o.tf) for (let i = 0; i < nP; i++) { const q = tf([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]); p[i * 3] = q[0]; p[i * 3 + 1] = q[1]; p[i * 3 + 2] = q[2]; }
    let top = -1e9; for (let i = 0; i < nP; i++) top = Math.max(top, p[i * 3 + 1]);
    const R = rng(seed + 99);
    /* black glass: the product mirrored under the floor, fading with depth */
    for (let i = nP; i < nP + nR; i++) {
      const j = Math.floor(R() * nP);
      p[i * 3] = p[j * 3]; p[i * 3 + 1] = 2 * FLOOR - p[j * 3 + 1] - .004; p[i * 3 + 2] = p[j * 3 + 2];
      n[i * 3] = n[j * 3]; n[i * 3 + 1] = -n[j * 3 + 1]; n[i * 3 + 2] = n[j * 3 + 2]; t[i] = 15;
    }
    /* the floor: a faint disc and one fine ring of light */
    for (let i = nP + nR; i < nP + nR + nF; i++) {
      const a = R() * TAU, q = R(); let r, ty = 4;
      if (q < .35) { r = 1.18 + (R() - .5) * .008; ty = 10; } else r = Math.pow(R(), .5) * 1.25;
      p[i * 3] = Math.cos(a) * r; p[i * 3 + 1] = FLOOR - .006; p[i * 3 + 2] = Math.sin(a) * r; t[i] = ty;
    }
    const o0 = nP + nR + nF;
    for (let i = o0; i < o0 + nO; i++) { const u = R() * TAU, v = Math.acos(2 * R() - 1), r = .05 * Math.cbrt(R()); p[i * 3] = Math.cos(u) * Math.sin(v) * r; p[i * 3 + 1] = top + .3 + Math.cos(v) * r; p[i * 3 + 2] = Math.sin(u) * Math.sin(v) * r; t[i] = 2; }
    /* a thin beam: the intelligence connected to its product */
    for (let i = o0 + nO; i < N; i++) { p[i * 3] = (R() - .5) * .005; p[i * 3 + 1] = top + .03 + R() * .2; p[i * 3 + 2] = (R() - .5) * .005; t[i] = 9; }
    return { p, t, n, nP, nF: nR + nF, tf, anchors: o && o.anchors ? o.anchors.map(tf) : null };
  }
  /* today: the product exists only as paper. A brochure with its picture printed flat, data sheets fanned out
     behind it, loose pages drifting. Grey and still. */
  function paper(src) {
    const p = new Float32Array(N * 3), t = new Float32Array(N), n = new Float32Array(N * 3), R = rng(57), J = (j) => (R() - .5) * j;
    let i = 0;
    const sheet = (c, ax, ay, az, loose) => {
      const ca = Math.cos(ax), sa = Math.sin(ax), cb = Math.cos(ay), sb = Math.sin(ay), cc = Math.cos(az), sc = Math.sin(az);
      return (u, v, ty) => {
        if (i >= N) return;
        let x = u * cc - v * sc, y = u * sc + v * cc, z = 0;
        const y2 = y * ca - z * sa; z = y * sa + z * ca; y = y2;
        const x2 = x * cb + z * sb; z = -x * sb + z * cb; x = x2;
        p[i * 3] = c[0] + x; p[i * 3 + 1] = c[1] + y; p[i * 3 + 2] = c[2] + z;
        if (loose) { n[i * 3] = c[0]; n[i * 3 + 1] = c[1]; n[i * 3 + 2] = c[2]; }
        t[i] = ty; i++;
      };
    };
    const edge = (put, w, h, cnt) => { for (let q = 0; q < cnt; q++) { let d = R() * (w + h) * 2, u, v; if (d < w) { u = -w / 2 + d; v = h / 2; } else if ((d -= w) < w) { u = -w / 2 + d; v = -h / 2; } else if ((d -= w) < h) { u = -w / 2; v = -h / 2 + d; } else { d -= h; u = w / 2; v = -h / 2 + d; } put(u, v, 17); } };
    const text = (put, u0, u1, v0, v1, cnt, step, table) => {
      const rows = []; for (let v = v0; v > v1; v -= step) rows.push({ v, l: table ? 1 : .55 + R() * .45 });
      for (let q = 0; q < cnt; q++) {
        if (table && R() < .25) { put(u0 + Math.floor(R() * 4) / 3 * (u1 - u0), v1 + R() * (v0 - v1), 18); continue; }
        const r = rows[Math.floor(R() * rows.length)]; put(u0 + R() * r.l * (u1 - u0), r.v + J(.006), 18);
      }
    };
    /* the data sheets, fanned out behind */
    const fan = [[-.5, .35, -.7, -.1, .25, .12], [.45, .45, -.95, -.15, .5, -.1], [-.15, .55, -1.25, -.05, .1, .2], [.75, .1, -.55, -.2, .62, -.18], [-.85, .05, -.45, -.12, .05, .25]];
    const nFan = Math.round(N * .07);
    fan.forEach(([x, y, z, ax, ay, az]) => {
      const put = sheet([x, y, z], ax, ay, az, false), w = .95, h = w * 1.414, tb = R() < .6, s0 = i;
      edge(put, w, h, Math.round(nFan * .3));
      text(put, -w / 2 + .09, -w / 2 + .5, h / 2 - .1, h / 2 - .16, Math.round(nFan * .06), .06, false);
      text(put, -w / 2 + .09, w / 2 - .09, h / 2 - .26, -h / 2 + .1, nFan - (i - s0), tb ? .085 : .05, tb);
    });
    /* the brochure: the product, printed flat */
    const W0 = 2.55, H0 = 1.8, put0 = sheet([0, .14, .05], -.16, .3, .025, false), nB = Math.round(N * .4);
    edge(put0, W0, H0, Math.round(nB * .1));
    text(put0, -W0 / 2 + .12, -W0 / 2 + 1.2, H0 / 2 - .12, H0 / 2 - .2, Math.round(nB * .05), .07, false);
    /* a report page: a bar chart, a table, a column of small print */
    { const m = Math.round(nB * .62), BX = -W0 / 2 + .14, BW = 1.4, BY = -H0 / 2 + .22, bars = [.42, .66, .5, .82, .58, .9, .7, .76], bw = BW / bars.length;
      for (let q = 0; q < m; q++) {
        const r = R();
        if (r < .5) { const bi = Math.floor(R() * bars.length), h = bars[bi] * .78; put0(BX + bi * bw + bw * .18 + R() * bw * .64, BY + .02 + R() * h, 18); }
        else if (r < .58) put0(BX + R() * BW, BY, 17);
        else if (r < .64) put0(BX, BY + R() * .82, 17);
        else { const row = Math.floor(R() * 6), col = R(); put0(BX + col * BW, BY + .98 + row * .085 + (R() - .5) * .006, R() < .15 ? 17 : 18); }
      } }
    text(put0, W0 / 2 - .78, W0 / 2 - .12, H0 / 2 - .34, -H0 / 2 + .14, Math.round(nB * .23), .06, false);
    /* loose pages drifting around */
    const nLoose = LV.small ? 7 : 11, per = Math.round(N * .1 / nLoose);
    for (let g = 0; g < nLoose; g++) {
      const c = [(R() < .5 ? -1 : 1) * (1.5 + R() * 1.2), -.4 + R() * 1.9, -1.4 + R() * 1.8], w = .28 + R() * .08, h = w * 1.414, put = sheet(c, J(1.2), J(1.8), J(1), true), s0 = i;
      edge(put, w, h, Math.round(per * .4)); text(put, -w / 2 + .04, w / 2 - .04, h / 2 - .05, -h / 2 + .04, per - (i - s0), .028, false);
    }
    stars(p, t, i, R);
    return { p, t, n };
  }
  /* the same product, talking: the floor lifts into a ring that pulses with its voice */
  function talking(base) {
    const p = base.p.slice(), t = base.t.slice(), n = base.n ? base.n.slice() : null, R = rng(31);
    for (let i = base.nP; i < base.nP + base.nF; i++) { const a = R() * TAU, r = 1.42 + (R() - .5) * .03; p[i * 3] = Math.cos(a) * r; p[i * 3 + 1] = .02 + Math.sin(a) * r * .92; p[i * 3 + 2] = (R() - .5) * .03; t[i] = 5; }
    return { p, t };
  }
  function dust() {
    const p = new Float32Array(N * 3), t = new Float32Array(N), R = rng(3);
    for (let i = 0; i < N; i++) { const u = R() * TAU, v = Math.acos(2 * R() - 1), r = 2.4 + R() * 4; p[i * 3] = Math.cos(u) * Math.sin(v) * r; p[i * 3 + 1] = Math.cos(v) * r * .55; p[i * 3 + 2] = Math.sin(u) * Math.sin(v) * r - 1; t[i] = R() < .08 ? 1 : 3; }
    return { p, t };
  }
  /* ---------------------------------------------------------------- the story scenes */
  const nrm = (v) => { const l = len(v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  /* whatever is left over becomes far, faint stars */
  function stars(p, t, from, R) {
    for (let i = from; i < N; i++) { const u = R() * TAU, v = Math.acos(2 * R() - 1), r = 2.6 + R() * 4; p[i * 3] = Math.cos(u) * Math.sin(v) * r; p[i * 3 + 1] = Math.cos(v) * r * .55; p[i * 3 + 2] = Math.sin(u) * Math.sin(v) * r - 1; t[i] = 3; }
  }
  /* the mark in space: three rounded triangles, one inside the other, standing at three depths (the Resonanz
     frames, as triangles). Verlässlich outside, ehrlich in between, lebendig at the core (Ion). After the hero
     they separate into an exploded view, then the camera flies through them. */
  const KV = [[-.3, -.52], [.6, -.52], [-.3, 1.04]];
  const LAY = [{ s: .374, ty: 5, r: .021, z: .14, share: .11 }, { s: .687, ty: 7, r: .017, z: 0, share: .13 }, { s: 1, ty: 8, r: .014, z: -.16, share: .15 }];
  const TRI_ROUND = .3, COR_N = 11, COR_FAR = -16.5, COR_LEN = 13.5;
  /* a closed rounded triangle as a polyline (centre 0,0; apex up; circumradius rc) */
  function triPath(rc) {
    const V = [90, 210, 330].map((d) => [Math.cos(d * Math.PI / 180) * rc, Math.sin(d * Math.PI / 180) * rc]), rr = rc * .5 * TRI_ROUND, pts = [];
    for (let i = 0; i < 3; i++) {
      const p = V[i], a = V[(i + 2) % 3], b = V[(i + 1) % 3];
      const u = unit([a[0] - p[0], a[1] - p[1], 0]), v = unit([b[0] - p[0], b[1] - p[1], 0]), t = rr / Math.tan(Math.PI / 6);
      const t1 = [p[0] + u[0] * t, p[1] + u[1] * t], t2 = [p[0] + v[0] * t, p[1] + v[1] * t], bis = unit([u[0] + v[0], u[1] + v[1], 0]), cd = rr / Math.sin(Math.PI / 6);
      const cc = [p[0] + bis[0] * cd, p[1] + bis[1] * cd], a0 = Math.atan2(t1[1] - cc[1], t1[0] - cc[0]); let a1 = Math.atan2(t2[1] - cc[1], t2[0] - cc[0]);
      while (a1 - a0 > Math.PI) a1 -= TAU; while (a0 - a1 > Math.PI) a1 += TAU;
      for (let s = 0; s <= 10; s++) { const q = a0 + (a1 - a0) * s / 10; pts.push([cc[0] + Math.cos(q) * rr, cc[1] + Math.sin(q) * rr]); }
    }
    pts.push(pts[0]); return pts;
  }
  function mark() {
    const k = kit(rng(43)), R = k.R;
    const ring = (ty, share, rc, rad, z, flat) => {
      const P = triPath(rc), cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
      const Lt = cum[cum.length - 1];
      k.add(ty, share, () => {
        const x = R() * Lt; let lo = 0, hi = cum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] < x) lo = m; else hi = m; }
        const f = (x - cum[lo]) / Math.max(1e-9, cum[hi] - cum[lo]), q = [P[lo][0] + (P[hi][0] - P[lo][0]) * f, P[lo][1] + (P[hi][1] - P[lo][1]) * f];
        const T = unit([P[hi][0] - P[lo][0], P[hi][1] - P[lo][1], 0]), N1 = [T[1], -T[0], 0], a = R() * TAU, n = [N1[0] * Math.cos(a), N1[1] * Math.cos(a), Math.sin(a)];
        return flat ? [q[0] + n[0] * rad, q[1] + n[1] * rad, z + n[2] * rad] : [q[0] + n[0] * rad, q[1] + n[1] * rad, z + n[2] * rad, n[0], n[1], n[2]];
      });
    };
    LAY.forEach((l) => ring(l.ty, l.share, l.s, l.r, l.z));
    /* inside: a corridor of the same triangle, receding towards the living core. Thin, crisp lines; the shader
       moves them slowly towards you and shows them only once you are inside (markIn). */
    for (let j = 0; j < COR_N; j++) ring(16, .3 / COR_N, 1, .0032, COR_FAR + (j + .5) * COR_LEN / COR_N, true);
    k.add(3, .3, () => { const u = R() * TAU, v = Math.acos(2 * R() - 1), r = 2.6 + R() * 5; return [Math.cos(u) * Math.sin(v) * r, Math.cos(v) * r * .6, Math.sin(u) * Math.sin(v) * r - 1.5]; });
    const p = new Float32Array(N * 3), t = new Float32Array(N), n = new Float32Array(N * 3); k.sample(N, p, t, 0, n);
    /* label positions: the core's label at its lower right, the middle one above its tip, the outer one at its lower left */
    const anchors = LAY.map((l, li) => li === 1 ? [0, l.s + .2, l.z] : [(li === 0 ? .866 : -.866) * l.s + (li === 0 ? .2 : -.2), -.5 * l.s - .16, l.z]);
    return { p, t, n, fam: 'tri', anchors };
  }
  /* the arrival: light streaming out of the depth of the corridor */
  function warp() {
    const p = new Float32Array(N * 3), t = new Float32Array(N), R = rng(91);
    for (let i = 0; i < N; i++) {
      const z = -3 - Math.pow(R(), .7) * 26, an = R() * TAU, r = .35 + Math.pow(R(), .8) * 2.8;
      p[i * 3] = Math.cos(an) * r; p[i * 3 + 1] = Math.sin(an) * r; p[i * 3 + 2] = z;
      t[i] = R() < .12 ? 1 : (R() < .5 ? 8 : 3);
    }
    return { p, t };
  }
  /* today: a product explained on a dozen loose pages, none of them alive */
  function pages(landscape) {
    const p = new Float32Array(N * 3), t = new Float32Array(N), R = rng(51), J = (j) => (R() - .5) * j;
    const cols = landscape ? 5 : 3, rows = landscape ? 3 : 5, cells = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push([c, r]);
    for (let k = cells.length - 1; k > 0; k--) { const j = Math.floor(R() * (k + 1)); const x = cells[k]; cells[k] = cells[j]; cells[j] = x; }
    const W = landscape ? 5.4 : 2.5, Hh = landscape ? 2.6 : 4.2;
    const near = cells.slice(0, landscape ? 12 : 11).map(([c, r], k) => {
      const web = k % 3 === 0, w = web ? .95 + R() * .25 : .5 + R() * .2, h = web ? w * .64 : w * 1.41;
      return { w, h, web, x: ((c + .5) / cols - .5) * W + J(.35), y: ((r + .5) / rows - .5) * Hh + J(.25), z: -2.1 + R() * 2.6, ax: J(.6), ay: J(1.2), az: J(.45) };
    });
    const far = Array.from({ length: 8 }, (_, k) => {
      const web = k % 2 === 0, w = web ? 1.0 + R() * .3 : .55 + R() * .2, h = web ? w * .64 : w * 1.41;
      return { w, h, web, far: true, x: (R() - .5) * W * 1.5, y: (R() - .5) * Hh * 1.2, z: -5.6 + R() * 2.4, ax: J(.5), ay: J(1.0), az: J(.4) };
    });
    let i = 0;
    const draw = (sh, count) => {
      const ca = Math.cos(sh.ax), sa = Math.sin(sh.ax), cb = Math.cos(sh.ay), sb = Math.sin(sh.ay), cc = Math.cos(sh.az), sc = Math.sin(sh.az);
      const put = (u, v, ty) => {
        let x = u * cc - v * sc, y = u * sc + v * cc, z = 0;
        const y2 = y * ca - z * sa; z = y * sa + z * ca; y = y2;
        const x2 = x * cb + z * sb; z = -x * sb + z * cb; x = x2;
        p[i * 3] = sh.x + x; p[i * 3 + 1] = sh.y + y; p[i * 3 + 2] = sh.z + z; t[i] = sh.far ? 4 : ty; i++;
      };
      const hw = sh.w / 2, hh = sh.h / 2, nb = Math.floor(count * .3);
      for (let k = 0; k < nb; k++) { let d = R() * (sh.w + sh.h) * 2, u, v; if (d < sh.w) { u = -hw + d; v = hh; } else if ((d -= sh.w) < sh.w) { u = -hw + d; v = -hh; } else if ((d -= sh.w) < sh.h) { u = -hw; v = -hh + d; } else { d -= sh.h; u = hw; v = -hh + d; } put(u + J(.006), v + J(.006), 3); }
      /* a heading, an image on web pages, then lines of text */
      const st = []; let v = hh - .08;
      st.push({ v, l: .5, ty: 0, th: .022 }); v -= .08;
      if (sh.web) { st.push({ v: v - .1, l: .42, ty: 4, th: .2, block: true }); v -= .26; }
      while (v > -hh + .05) { st.push({ v, l: .55 + R() * .38, ty: 3, th: .008 }); v -= .052; }
      let tot = 0; st.forEach((q) => { tot += q.l * (q.block ? 6 : 1); });
      for (let k = nb; k < count; k++) {
        let x = R() * tot, q = st[0];
        for (const qq of st) { x -= qq.l * (qq.block ? 6 : 1); if (x <= 0) { q = qq; break; } }
        put(-hw + .05 + R() * q.l * (sh.w - .1), q.v + (q.block ? (R() - .5) * q.th : J(q.th)), q.ty);
      }
    };
    const perNear = Math.floor(N * .8 / near.length), perFar = Math.floor(N * .13 / far.length);
    near.forEach((sh) => draw(sh, perNear));
    far.forEach((sh) => draw(sh, perFar));
    stars(p, t, i, R);
    return { p, t };
  }
  /* one intelligence: a living core with a voice ring that pulses when it speaks */
  function core() {
    const k = kit(rng(61)), R = k.R, J = k.J, r0 = .52;
    const sph = (r, fill) => () => { const u = R() * TAU, v = Math.acos(2 * R() - 1), q = fill ? r * Math.cbrt(R()) : r + J(.012); return [Math.cos(u) * Math.sin(v) * q, Math.cos(v) * q, Math.sin(u) * Math.sin(v) * q]; };
    k.add(0, 30, sph(r0)); k.add(6, 14, sph(r0 * .92, true)); k.add(2, 5, sph(r0 * .22, true));
    k.add(5, 14, () => { const a = R() * TAU, r = r0 * 1.75 + J(.02); return [Math.cos(a) * r, .02 + Math.sin(a) * r, J(.02)]; });
    k.add(3, 9, () => { const a = R() * TAU, r = r0 * 2.4 + J(.02), z = Math.sin(a) * r; return [Math.cos(a) * r, z * Math.sin(.3), z * Math.cos(.3)]; });
    const ring = (ty, w, r, rx, rz) => k.add(ty, w, () => {
      const a = R() * TAU; let x = Math.cos(a) * r, y = Math.sin(a) * r, z = J(.012);
      const y2 = y * Math.cos(rx) - z * Math.sin(rx); z = y * Math.sin(rx) + z * Math.cos(rx); y = y2;
      return [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz), z];
    });
    ring(7, 6, r0 * 2.05, 1.15, .5); ring(8, 5, r0 * 2.75, 1.35, -.7);
    for (let st = 0; st < 10; st++) {
      const yv = 1 - 2 * (st + .5) / 10, rr = Math.sqrt(1 - yv * yv), an = st * 2.39996, dn = nrm([Math.cos(an) * rr, yv * .8, Math.sin(an) * rr]);
      k.add(11, 1.3, () => { const r = .62 + R() * 2.2; return [dn[0] * r + J(.01), dn[1] * r + J(.01), dn[2] * r + J(.01)]; });
    }
    k.add(3, 22, () => { const u = R() * TAU, v = Math.acos(2 * R() - 1), r = 2.6 + R() * 4; return [Math.cos(u) * Math.sin(v) * r, Math.cos(v) * r * .55, Math.sin(u) * Math.sin(v) * r - 1]; });
    const p = new Float32Array(N * 3), t = new Float32Array(N); k.sample(N, p, t);
    return { p, t };
  }
  /* the same intelligence in the middle, every surface around it: website, phone, chat, showroom. Each shows a different product. */
  function orbit(landscape, minis) {
    const k = kit(rng(17)), h = helpers(k), R = k.R, J = k.J;
    const F = landscape
      ? [{ id: 'web', x: -2.2, y: .02, w: 1.3, h: .86 }, { id: 'phone', x: -.95, y: 0, w: .5, h: .96 }, { id: 'chat', x: 1.0, y: .14, w: .9, h: .6 }, { id: 'show', x: 2.25, y: .12, w: 1.05, h: .66 }]
      : [{ id: 'web', x: -.66, y: .66, w: 1.12, h: .78 }, { id: 'phone', x: .74, y: .66, w: .52, h: .96 }, { id: 'chat', x: -.62, y: -.66, w: 1.02, h: .66 }, { id: 'show', x: .7, y: -.6, w: .98, h: .64 }];
    const C = landscape ? [0, .05] : [.04, 0], cr = landscape ? .24 : .16;
    const mini = (f, src, sc, dy) => k.add(0, 2.2 * f.w * f.h, () => { const j = Math.floor(R() * src.nP); return [f.x + src.p[j * 3] * sc, f.y + dy + (src.p[j * 3 + 1] - .1) * sc, src.p[j * 3 + 2] * sc * .25]; });
    const sph = (r, fill) => () => { const u = R() * TAU, v = Math.acos(2 * R() - 1), q = fill ? r * Math.cbrt(R()) : r; return [C[0] + Math.cos(u) * Math.sin(v) * q, C[1] + Math.cos(v) * q, Math.sin(u) * Math.sin(v) * q]; };
    k.add(0, 1.6, sph(cr)); k.add(6, .8, sph(cr * .9, true)); k.add(2, .35, sph(cr * .25, true));
    k.add(5, .9, () => { const a = R() * TAU, r = cr * 1.6; return [C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r, J(.01)]; });
    const anchors = {};
    for (const f of F) {
      anchors[f.id] = [f.x, f.y + f.h / 2 + .12, 0];
      /* a dotted beam from the core to the surface */
      const dx = f.x - C[0], dy = f.y - C[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
      const s0 = cr * 1.8, s1 = L - (Math.abs(ux) * f.w / 2 + Math.abs(uy) * f.h / 2) - .06, steps = Math.max(2, Math.round((s1 - s0) / .045));
      if (s1 > s0) k.add(9, .42 * (s1 - s0), () => { const s = s0 + Math.round(R() * steps) / steps * (s1 - s0); return [C[0] + ux * s + J(.006), C[1] + uy * s + J(.006), J(.006)]; });
      const rad = f.id === 'phone' ? .1 : f.id === 'chat' ? .14 : .05;
      h.rrect(3, 2.2, f.x, f.y, f.w, f.h, rad);
      h.rrect(8, .7, f.x, f.y, f.w, f.h, rad, -.16); h.rrect(8, .4, f.x, f.y, f.w, f.h, rad, -.32);
      h.dot(2, .12, [f.x + f.w / 2 - .09, f.y + f.h / 2 - .09, 0], .028, true);
      /* without a product: what each screen shows is text, answers and lists */
      const lines = (x0, y0, ws, dy, ty) => ws.forEach((w, i) => k.line(ty || 3, .6 * w, [x0, y0 - i * dy, 0], [x0 + w, y0 - i * dy, 0], .004));
      if (f.id === 'web') { k.line(3, 1.2, [f.x - f.w / 2, f.y + f.h / 2 - .1, 0], [f.x + f.w / 2, f.y + f.h / 2 - .1, 0], .004); for (let d = 0; d < 3; d++) h.dot(1, .03, [f.x - f.w / 2 + .07 + d * .05, f.y + f.h / 2 - .05, 0], .012, true); if (minis) mini(f, minis.web, .3, -.06); else { lines(f.x - f.w / 2 + .1, f.y + f.h / 2 - .24, [f.w * .55, f.w * .4], .07, 0); lines(f.x - f.w / 2 + .1, f.y + f.h / 2 - .44, [f.w * .7, f.w * .62, f.w * .66, f.w * .3], .055); h.rrect(1, .5, f.x - f.w / 2 + .22, f.y - f.h / 2 + .12, .24, .08, .03); } }
      if (f.id === 'phone') { k.line(3, .5, [f.x - .06, f.y + f.h / 2 - .06, 0], [f.x + .06, f.y + f.h / 2 - .06, 0], .004); if (minis) mini(f, minis.phone, .17, 0); else { h.rrect(3, .5, f.x - .05, f.y + .2, f.w * .62, .12, .04); h.rrect(1, .5, f.x + .06, f.y + .02, f.w * .55, .1, .04); h.rrect(3, .5, f.x - .05, f.y - .16, f.w * .62, .14, .04); } }
      if (f.id === 'chat') {
        k.line(3, 1, [f.x - f.w / 2 + .14, f.y - f.h / 2, 0], [f.x - f.w / 2 + .06, f.y - f.h / 2 - .14, 0], .004);
        k.line(3, 1, [f.x - f.w / 2 + .06, f.y - f.h / 2 - .14, 0], [f.x - f.w / 2 + .3, f.y - f.h / 2, 0], .004);
        k.line(1, 1.2, [f.x - f.w / 2 + .14, f.y + .1, 0], [f.x + f.w / 2 - .2, f.y + .1, 0], .006);
        k.line(1, 1, [f.x - f.w / 2 + .14, f.y - .03, 0], [f.x + f.w / 4, f.y - .03, 0], .006);
        for (let d = 0; d < 3; d++) h.dot(2, .1, [f.x - f.w / 2 + .17 + d * .09, f.y - .17, 0], .022, true);
      }
      if (f.id === 'show') { k.line(3, .8, [f.x, f.y - f.h / 2, 0], [f.x, f.y - f.h / 2 - .3, 0], .006); k.line(3, .8, [f.x - .25, f.y - f.h / 2 - .3, 0], [f.x + .25, f.y - f.h / 2 - .3, 0], .006); if (minis) mini(f, minis.show, .27, -.06); else { for (let r = 0; r < 4; r++) { const y = f.y + f.h / 2 - .14 - r * .13; h.dot(r === 0 ? 2 : 3, .05, [f.x - f.w / 2 + .1, y, 0], .016, true); k.line(3, .5, [f.x - f.w / 2 + .17, y, 0], [f.x - f.w / 2 + .17 + f.w * (.6 - r * .08), y, 0], .004); } } }
    }
    const p = new Float32Array(N * 3), t = new Float32Array(N);
    k.sample(N, p, t);
    const tf = fit(p, N, landscape ? 4.3 : 2.5, landscape ? 1.5 : 2.6, 'center');
    for (const id in anchors) anchors[id] = tf(anchors[id]);
    return { p, t, anchors };
  }
  /* in production: a globe of light with three live markets, connected */
  function globe() {
    const k = kit(rng(71)), R = k.R, J = k.J, D = Math.PI / 180;
    const ll = (la, lo) => [Math.cos(la * D) * Math.sin(lo * D), Math.sin(la * D), Math.cos(la * D) * Math.cos(lo * D)];
    k.add(3, 40, () => { const u = R() * TAU, y = R() * 2 - 1, s = Math.sqrt(1 - y * y); return [Math.cos(u) * s, y, Math.sin(u) * s]; });
    for (const la of [-60, -30, 0, 30, 60]) k.add(4, 3 * Math.cos(la * D), () => { const a = R() * TAU, c = Math.cos(la * D); return [Math.cos(a) * c, Math.sin(la * D), Math.sin(a) * c]; });
    for (let lo = 0; lo < 180; lo += 30) k.add(4, 3, () => { const a = R() * TAU; return [Math.cos(a) * Math.sin(lo * D), Math.sin(a), Math.cos(a) * Math.cos(lo * D)]; });
    const M = [ll(20, -24), ll(6, 6), ll(30, 22)];
    for (const m of M) {
      k.add(2, 1.6, () => { const u = R() * TAU, v = Math.acos(2 * R() - 1), q = .045 * Math.cbrt(R()); return [m[0] * 1.01 + Math.cos(u) * Math.sin(v) * q, m[1] * 1.01 + Math.cos(v) * q, m[2] * 1.01 + Math.sin(u) * Math.sin(v) * q]; });
      const e1 = nrm([m[2], 0, -m[0]]), e2 = [m[1] * e1[2] - m[2] * e1[1], m[2] * e1[0] - m[0] * e1[2], m[0] * e1[1] - m[1] * e1[0]];
      k.add(1, 1.1, () => { const a = R() * TAU, r = .11; return [m[0] * 1.01 + (e1[0] * Math.cos(a) + e2[0] * Math.sin(a)) * r, m[1] * 1.01 + (e1[1] * Math.cos(a) + e2[1] * Math.sin(a)) * r, m[2] * 1.01 + (e1[2] * Math.cos(a) + e2[2] * Math.sin(a)) * r]; });
    }
    for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) k.add(12, 2.6, () => { const s = R(), q = nrm([lerp(M[a][0], M[b][0], s), lerp(M[a][1], M[b][1], s), lerp(M[a][2], M[b][2], s)]), lift = 1.01 + .3 * Math.sin(Math.PI * s); return [q[0] * lift + J(.006), q[1] * lift + J(.006), q[2] * lift + J(.006)]; });
    k.add(7, 6, () => { const a = R() * TAU, r = 1.5 + J(.02), z = Math.sin(a) * r; return [Math.cos(a) * r, z * Math.sin(.28), z * Math.cos(.28)]; });
    k.add(6, 7, () => { const u = R() * TAU, y = R() * 2 - 1, sq = Math.sqrt(1 - y * y), q = 1.04 + R() * .05; return [Math.cos(u) * sq * q, y * q, Math.sin(u) * sq * q]; });
    k.add(3, 16, () => { const u = R() * TAU, v = Math.acos(2 * R() - 1), r = 2.6 + R() * 4; return [Math.cos(u) * Math.sin(v) * r, Math.cos(v) * r * .55, Math.sin(u) * Math.sin(v) * r - 1]; });
    const p = new Float32Array(N * 3), t = new Float32Array(N); k.sample(N, p, t);
    return { p, t };
  }
  /* the LIVINTER logo drawn in light: the mark and the wordmark, from the same vectors as the site logo */
  const WORD = [["M0 0L5.6 0L5.6 34.4L22 34.4L22 40L0 40Z", false], ["M30 0L35.6 0L35.6 40L30 40Z", false], ["M44 0L50 0L58 29.1L66 0L72 0L61 40L55 40Z", false], ["M81 0L86.6 0L86.6 40L81 40Z", false], ["M96 0L102.2 0L116.4 28.7L116.4 0L122 0L122 40L115.8 40L101.6 11.3L101.6 40L96 40Z", false], ["M129 0L155 0L155 5.6L144.8 5.6L144.8 40L139.2 40L139.2 5.6L129 5.6Z", false], ["M163 0L184 0L184 5.6L168.6 5.6L168.6 17.2L182 17.2L182 22.8L168.6 22.8L168.6 34.4L184 34.4L184 40L163 40Z", false], ["M194 0H207A10.5 10.5 0 0 1 207 21H199.6V40H194ZM199.6 5.6V15.4H207A4.9 4.9 0 0 0 207 5.6Z", true], ["M204.5 21L210.8 21L218.5 40L212.2 40Z", false]];
  function logo(landscape) {
    const cw = 1240, ch = 352, c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const g = c.getContext('2d');
    g.translate(16, 9); g.scale(5.2, 5.2); g.lineJoin = 'round';
    g.strokeStyle = '#00f'; g.lineWidth = 2.2; g.stroke(new Path2D('M36.65 12.25L58.35 49.84A5.37 5.37 0 0 1 53.70 57.89L10.30 57.89A5.37 5.37 0 0 1 5.65 49.84L27.35 12.25A5.37 5.37 0 0 1 36.65 12.25Z'));
    g.strokeStyle = '#0f0'; g.lineWidth = 2.6; g.stroke(new Path2D('M35.20 20.93L50.11 46.76A3.69 3.69 0 0 1 46.91 52.29L17.09 52.29A3.69 3.69 0 0 1 13.89 46.76L28.80 20.93A3.69 3.69 0 0 1 35.20 20.93Z'));
    g.strokeStyle = '#f00'; g.lineWidth = 3.2; g.stroke(new Path2D('M33.74 29.61L41.86 43.68A2.01 2.01 0 0 1 40.12 46.69L23.88 46.69A2.01 2.01 0 0 1 22.14 43.68L30.26 29.61A2.01 2.01 0 0 1 33.74 29.61Z'));
    g.save(); g.translate(88, 19); g.scale(.65, .65); g.fillStyle = '#fff';
    for (const [d, eo] of WORD) g.fill(new Path2D(d), eo ? 'evenodd' : 'nonzero');
    g.restore();
    const img = g.getImageData(0, 0, cw, ch).data, px = [], red = [];
    for (let y = 0; y < ch; y += 2) for (let x = 0; x < cw; x += 2) {
      const i = (y * cw + x) * 4; if (img[i + 3] < 128) continue;
      const r = img[i], gg = img[i + 1], bb = img[i + 2];
      if (r > 200 && gg > 200) px.push(x, y, 0); else if (r > 200) red.push(x, y); else if (gg > 200) px.push(x, y, 7); else if (bb > 200) px.push(x, y, 8);
    }
    const p = new Float32Array(N * 3), t = new Float32Array(N), R = rng(23), Wd = landscape ? 3.3 : 2.5, nRed = Math.round(N * .07);
    for (let i = 0; i < N; i++) {
      let x, y, ty;
      if (i < nRed) { const j = Math.floor(R() * (red.length / 2)) * 2; x = red[j]; y = red[j + 1]; ty = 2; } else { const j = Math.floor(R() * (px.length / 3)) * 3; x = px[j]; y = px[j + 1]; ty = px[j + 2]; }
      p[i * 3] = (x + R() * 2 - cw / 2) / cw * Wd; p[i * 3 + 1] = -(y + R() * 2 - ch / 2) / cw * Wd; p[i * 3 + 2] = (R() - .5) * .08; t[i] = ty;
    }
    return { p, t };
  }

  /* ---------------------------------------------------------------- states and how each one sits on screen */
  const S = {};
  let landscape = innerWidth >= innerHeight;
  function buildStates() {
    S.dust = dust();
    S.bike = product(bikeBuild, 8);
    S.chair = product(chairBuild, 9);
    S.robot = product(robotBuild, 10);
    S.alive = S.bike; S.bike.fam = 'bike';
    S.explode = exploded(bikeBuild, 8, S.bike, BIKE_OFF, BIKE_ANC); S.explode.fam = 'bike';
    S.paper = paper(S.bike);
    S.bikeTalk = S.bike;
    tagParts(S.bike, S.explode);
    S.mark = S.markOpen = S.markIn = mark(); S.warp = warp();
    S.pages = pages(landscape);
    S.core = core(); S.coreTalk = S.core;
    S.orbit = orbit(landscape, null); S.surf = S.orbitLow = S.orbit;
    S.globe = globe();
    S.word = logo(landscape);
  }
  const VIEW = {
    dust: { scL: 1, scP: 1, sxL: 0, syL: 0, sxP: 0, syP: 0, follow: 0, yaw: 0, ptr: .5 },
    car: { scL: .8, scP: 1, sxL: .34, syL: -.02, sxP: 0, syP: -.5, follow: .55, yaw: -.55, ptr: .6 },
    talk: { scL: .74, scP: .9, sxL: .3, syL: 0, sxP: 0, syP: .16, follow: .35, yaw: -.4, ptr: .5 },
    ring: { scL: .72, scP: .8, sxL: .34, syL: 0, sxP: 0, syP: -.46, follow: .4, yaw: -.45, ptr: .55 },
    surf: { scL: .74, scP: 1, sxL: 0, syL: -.5, sxP: 0, syP: -.3, follow: .1, yaw: 0, ptr: .4 },
    bike: { scL: .8, scP: 1, sxL: .34, syL: -.02, sxP: 0, syP: -.5, follow: .5, yaw: -.5, ptr: .6 },
    chair: { scL: .74, scP: .95, sxL: .34, syL: -.02, sxP: 0, syP: -.5, follow: .5, yaw: -.6, ptr: .6 },
    robot: { scL: .8, scP: 1, sxL: .34, syL: -.02, sxP: 0, syP: -.5, follow: .5, yaw: -.4, ptr: .6 },
    word: { scL: .9, scP: 1, sxL: 0, syL: .44, sxP: 0, syP: .38, follow: .08, yaw: 0, ptr: .5 },
    mark: { scL: 1.0, scP: 1.2, sxL: .3, syL: .02, sxP: 0, syP: -.46, follow: .5, yaw: -.42, ptr: .5, idle: .16, f: 4.4 },
    markOpen: { scL: .82, scP: 1.02, sxL: 0, syL: .22, sxP: 0, syP: .26, follow: .22, yaw: .78, ptr: .4, ez: 5.2, idle: .08, f: 5.0 },
    markIn: { scL: 1.0, scP: 1.0, sxL: 0, syL: 0, sxP: 0, syP: .05, follow: .06, yaw: .02, ptr: 0, ez: -2.2, ey: .02, f: 3.2, idle: .02 },
    pages: { scL: .92, scP: 1.15, sxL: .18, syL: 0, sxP: 0, syP: -.28, follow: .35, yaw: -.15, ptr: .6 },
    paper: { scL: .78, scP: 1.06, sxL: .3, syL: .02, sxP: 0, syP: -.4, follow: .35, yaw: -.12, ptr: .7 },
    alive: { scL: .76, scP: 1, sxL: .38, syL: .02, sxP: 0, syP: -.5, follow: .5, yaw: -.5, ptr: .6 },
    bikeTalk: { scL: .72, scP: .66, sxL: .36, syL: .02, sxP: 0, syP: .44, follow: .4, yaw: -.42, ptr: .5 },
    explode: { scL: .64, scP: .94, sxL: .36, syL: .04, sxP: 0, syP: -.36, follow: .3, yaw: -.62, ptr: .5, ez: 5.0 },
    core: { scL: .82, scP: .86, sxL: .34, syL: 0, sxP: 0, syP: -.5, follow: .4, yaw: -.2, ptr: .55 },
    coreTalk: { scL: .7, scP: .5, sxL: .3, syL: 0, sxP: 0, syP: .14, follow: .4, yaw: -.2, ptr: .5 },
    orbit: { scL: .74, scP: 1, sxL: 0, syL: -.5, sxP: 0, syP: -.3, follow: .1, yaw: 0, ptr: .4 },
    orbitLow: { scL: .64, scP: .86, sxL: 0, syL: -.7, sxP: 0, syP: -.5, follow: .1, yaw: 0, ptr: .4 },
    globe: { scL: .84, scP: .86, sxL: .34, syL: 0, sxP: 0, syP: -.52, follow: .35, yaw: -.15, ptr: .5 }
  };

  VIEW.warp = VIEW.mark;

  /* ---------------------------------------------------------------- GL */
  let gl = null; const U = {}, buf = {};
  try { gl = canvas.getContext('webgl', glOpts); } catch (e) { gl = null; }
  function init() {
    if (!gl) { document.documentElement.classList.add('no-gl'); return; }
    try {
      buildStates();
      const vs = 'attribute vec3 aA; attribute vec3 aB; attribute vec2 aR; attribute vec2 aT; attribute vec3 aNA; attribute vec3 aNB;' +
        'uniform mat4 uVP; uniform float uStag,uMix,uYaw,uClock,uSize,uDpr,uH,uAsp,uPtrOn,uRip,uTalk,uScale,uSwirl,uVel,uFocus,uPitch,uPulse,uScan,uRead; uniform vec2 uPtr,uRipC,uSpin; uniform vec4 uLn[3]; uniform vec4 uLd[3]; uniform float uTurn,uLW,uLA,uRipIn,uCor,uVtx,uIgn,uSpinA; uniform vec2 uHi,uAxM; uniform vec4 uAx; uniform vec3 uShift; uniform vec3 uEye;' +
        'varying vec3 vC; varying float vA; varying float vBl;' +
        'vec3 air(vec3 p,float t){ return vec3(sin(p.y*1.7+t*0.21)+sin(p.z*2.3-t*0.17+1.3), sin(p.z*1.9+t*0.19)+sin(p.x*1.3-t*0.23+2.1), sin(p.x*2.1+t*0.15+0.7)+sin(p.y*1.1+t*0.25)); }' +
        'float corZ(float z){ return -16.5+mod(z+16.5+uClock*0.3,13.5); }' +
        'vec4 pal(float t){ if(t<0.5) return vec4(0.95,0.94,0.92,0.85); if(t<1.5) return vec4(0.72,0.95,0.96,1.0); if(t<2.5) return vec4(0.49,0.89,0.9,1.0); if(t<3.5) return vec4(0.6,0.63,0.67,0.5); if(t<4.5) return vec4(0.5,0.56,0.62,0.4); if(t<5.5) return vec4(0.55,0.9,0.92,0.9); if(t<6.5) return vec4(0.4,0.75,0.78,0.3); if(t<7.5) return vec4(0.96,0.95,0.93,0.92); if(t<8.5) return vec4(0.86,0.88,0.9,0.42); if(t<9.5) return vec4(0.72,0.95,0.96,0.9); if(t<10.5) return vec4(0.86,0.9,0.92,0.5); if(t<11.5) return vec4(0.6,0.92,0.94,0.85); if(t<12.5) return vec4(0.72,0.95,0.96,1.0); if(t<13.5) return vec4(0.66,0.7,0.75,0.85); if(t<14.5) return vec4(0.95,0.94,0.92,0.85); if(t<15.5) return vec4(0.9,0.92,0.95,0.2); if(t<16.5) return vec4(0.9,0.93,0.95,0.7); if(t<17.5) return vec4(0.8,0.81,0.83,0.62); return vec4(0.56,0.59,0.64,0.46); }' +
        'void main(){ float ld=(aT.y>4.5&&aT.y<5.5)?0.0:((aT.y>6.5&&aT.y<7.5)?0.3:((aT.y>7.5&&aT.y<8.5)?0.6:0.45));' +
        ' float sr=mix(aR.x,clamp(length(aB.xy)/1.4,0.0,1.0)*0.85+aR.x*0.15,uIgn); float k=clamp(uMix*(1.0+0.6*uStag+0.9*uRipIn)-sr*0.6*uStag-ld*0.9*uRipIn,0.0,1.0); k=k*k*(3.0-2.0*k);' +
        ' vec3 nn=mix((aT.x>16.5&&aT.x<18.5)?vec3(0.0):aNA,(aT.y>16.5&&aT.y<18.5)?vec3(0.0):aNB,k); float hn=length(nn);' +
        ' vec3 pA=aA, pB=aB; if(aT.x>15.5&&aT.x<16.5) pA.z=corZ(pA.z); if(aT.y>15.5&&aT.y<16.5) pB.z=corZ(pB.z); vec3 p=mix(pA,pB,k); float vtxG=0.0; if(uVtx>0.0){ float e=sin(k*3.14159)*uVtx; float rv=length(p.xy); float an=e*(2.2+3.2/(0.22+rv)); float cv=cos(an), sv=sin(an); p.xy=vec2(cv*p.x-sv*p.y, sv*p.x+cv*p.y)*(1.0-0.3*e); p.z*=1.0-0.85*e; float tl=e*1.05; p.yz=vec2(cos(tl)*p.y-sin(tl)*p.z, sin(tl)*p.y+cos(tl)*p.z); vtxG=e*(1.0-smoothstep(0.04,0.75,rv)); } float sw=sin(k*3.14159)*uSwirl;' +
        ' p+=vec3(sin(aR.y*40.0+uClock*1.1),cos(aR.x*37.0+uClock*0.9),sin(aR.x*23.0+aR.y*11.0))*0.38*sw;' +
        ' float ty=k<0.5?aT.x:aT.y; float fl=1.0; float cz=0.0; if(ty>16.5&&ty<18.5){ vec3 pv=k<0.5?aNA:aNB; vec3 dv=p-pv; float an=0.3*sin(uClock*0.7+pv.x*5.0+pv.y*3.0+pv.z*2.0)*step(0.0001,dot(pv,pv)); float c3=cos(an), s3=sin(an); dv.xz=vec2(c3*dv.x-s3*dv.z, s3*dv.x+c3*dv.z); p=pv+dv; p.y+=0.018*sin(uClock*0.55+pv.x*3.0)*step(0.0001,dot(pv,pv)); } if(ty>15.5&&ty<16.5){ cz=k<0.5?pA.z:pB.z; fl=smoothstep(-16.5,-11.5,cz)*(1.0-smoothstep(-6.2,-3.4,cz))*uCor; }' +
        ' float amb=(ty>2.5&&ty<4.5)?1.0:0.0; p+=air(p*mix(1.5,0.5,amb)+aR.x*0.35,uClock)*mix(0.0042,0.055,amb);' +
        ' p+=vec3(sin(uClock*0.9+aR.x*61.0),cos(uClock*0.8+aR.y*53.0),sin(uClock*0.7+aR.x*29.0))*0.0011;' +
        ' if(ty>4.5&&ty<5.5){ float a=atan(p.y-0.02,p.x); p.xy*=1.0+uTalk*0.07*sin(a*9.0+uClock*9.0)+uTalk*0.03*sin(uClock*14.0); }' +
        ' if(ty>1.5&&ty<2.5){ p.y+=sin(uClock*1.6)*0.02; }' +
        ' float lg=0.0; if(uLW>0.0&&((ty>4.5&&ty<5.5)||(ty>6.5&&ty<8.5))){ vec4 L=uLn[2]; if(ty<5.5) L=uLn[0]; else if(ty<7.5) L=uLn[1];' +
        ' p.xy*=1.0+L.y*uLW; p.z+=L.z*uLW; lg=L.w*uLW; float ct=cos(uTurn*uLW), st=sin(uTurn*uLW); p.xy=vec2(ct*p.x-st*p.y, st*p.x+ct*p.y); }' +
        ' if((ty>6.5&&ty<8.5)||(ty>4.5&&ty<5.5&&uLW>0.0)){ float rr=length(p.xy); p.xy*=1.0+0.016*sin(uClock*1.7-rr*4.0); }' +
        ' if(ty>14.5&&ty<15.5){ fl*=exp(-max(0.0,-0.62-p.y)*3.4); }' +
        ' float pl=lg*0.75; if(((ty>6.5&&ty<8.5)||(ty>4.5&&ty<5.5&&uLW>0.0))&&uPulse>0.0){ float ang=atan(p.y,p.x); pl=max(pl,pow(max(0.0,sin(ang+p.z*2.4-uClock*1.1)),36.0)*uPulse); }' +
                ' if(uIgn>0.0) pl=max(pl,uIgn*smoothstep(0.45,0.8,k)*(1.0-smoothstep(0.8,1.0,k))*0.9);' +
        ' if(ty>8.5&&ty<9.5){ float r2=length(p.xy); pl=max(pl,pow(max(0.0,sin(r2*9.0-uClock*3.2)),14.0)*uPulse); }' +
        ' if(ty>9.5&&ty<10.5){ float rf=length(p.xz); p.xz*=1.0+0.035*sin(uClock*1.7-rf*4.0); float ag=atan(p.z,p.x); pl=max(pl,pow(max(0.0,sin(ag*2.0-uClock*1.2+rf*3.0)),30.0)*uPulse); }' +
        ' if(ty>10.5&&ty<11.5){ float r=length(p); vec3 dr=p/max(r,0.0001); float r3=0.62+mod(r-0.62-uClock*0.35,2.2); p=dr*r3; fl=smoothstep(2.82,2.3,r3)*smoothstep(0.6,0.72,r3); pl=max(pl,smoothstep(1.1,0.62,r3)*0.6*uPulse); }' +
        ' if(ty>11.5&&ty<12.5){ pl=max(pl,pow(max(0.0,sin(p.x*7.0-uClock*2.4)),16.0)*uPulse); }' +
        ' if(ty<0.5) pl=max(pl,pow(max(0.0,sin(p.y*2.6-uClock*1.3)),40.0)*uScan*0.7);' +
        ' if(ty<0.5||(ty>2.5&&ty<4.5)) pl=max(pl,pow(max(0.0,sin(p.x*1.1-uClock*0.9)),30.0)*uRead*0.6);' +
        ' float sa=sin(uClock*0.15)*0.45*uSpin.x+sin(uClock*0.05)*0.6*uSpin.y; if(sa!=0.0){ float cs2=cos(sa), sn2=sin(sa); p.xz=vec2(cs2*p.x-sn2*p.z, sn2*p.x+cs2*p.z); }' +
        ' if((ty>1.5&&ty<2.5)||(ty>5.5&&ty<6.5)){ float l=length(p); if(l<0.5){ float an=uClock*(0.9-l*1.2); float cs=cos(an), sn=sin(an); p.xz=vec2(cs*p.x-sn*p.z, sn*p.x+cs*p.z); } }' +
        ' float pid=-1.0; if(ty<0.5) pid=floor(ty/0.06+0.5); else if(ty>14.5&&ty<15.5) pid=floor((ty-15.0)/0.06+0.5); if(uSpinA!=0.0&&pid>0.5&&pid<2.5){ bool rf=ty>14.5; vec2 c2=pid<1.5?vec2(uAx.x,rf?uAxM.x:uAx.y):vec2(uAx.z,rf?uAxM.y:uAx.w); float sa2=rf?uSpinA:-uSpinA; vec2 d2=p.xy-c2; p.xy=c2+vec2(cos(sa2)*d2.x-sin(sa2)*d2.y, sin(sa2)*d2.x+cos(sa2)*d2.y); } if(uHi.y>0.0&&pid>-0.5&&(abs(pid-uHi.x)<0.5||(uHi.x>8.5&&pid>0.5&&pid<2.5))) pl=max(pl,uHi.y*(0.3+0.7*pow(max(0.0,sin(p.x*6.0+p.y*4.0-uClock*4.2)),2.0))); if(uTalk>0.0&&ty>1.5&&ty<2.5) pl=max(pl,uTalk*0.8*(0.5+0.5*sin(uClock*11.0))); p=(p+uShift)*uScale; float c=cos(uYaw), s=sin(uYaw); p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z); float cp=cos(uPitch), sp=sin(uPitch); p=vec3(p.x,cp*p.y-sp*p.z,sp*p.y+cp*p.z);' +
        ' nn=vec3(c*nn.x+s*nn.z,nn.y,-s*nn.x+c*nn.z); nn=vec3(nn.x,cp*nn.y-sp*nn.z,sp*nn.y+cp*nn.z);' +
        ' float dl=length(p-vec3(-2.4,2.3,2.8)); float lit=clamp(4.4/(1.0+0.075*dl*dl)*0.55,0.45,1.22); float lam=dot(p/max(length(p),0.0001),vec3(-0.53,0.6,0.6)); lit*=mix(1.0,0.42+0.85*(lam*0.5+0.5),(1.0-amb)*smoothstep(0.08,0.6,length(p))*(1.0-smoothstep(0.15,0.8,hn)));' +
        ' vec4 q=uVP*vec4(p,1.0);' +
        ' vec2 nd=q.xy/q.w; vec2 dd=(nd-uPtr)*vec2(uAsp,1.0); float f=exp(-dot(dd,dd)*9.0)*uPtrOn;' +
        ' nd+=normalize(dd+vec2(0.0001))/vec2(uAsp,1.0)*f*0.11;' +
        ' if(ty>1.5&&ty<2.5){ nd+=(uPtr-nd)*0.035*uPtrOn; }' +
        ' vec2 rd=(nd-uRipC)*vec2(uAsp,1.0); float rl=length(rd); float rg=exp(-pow((rl-uRip*1.8)*7.0,2.0))*(1.0-clamp(uRip,0.0,1.0));' +
        ' nd+=normalize(rd+vec2(0.0001))/vec2(uAsp,1.0)*rg*0.05; nd.y+=uVel*(aR.y-0.5)*0.07; q.xy=nd*q.w; gl_Position=q;' +
        ' vec4 P=mix(pal(aT.x),pal(aT.y),k); P.rgb=mix(P.rgb,vec3(0.49,0.89,0.9),vtxG*0.85); P.a*=1.0+vtxG*0.7; vC=mix(P.rgb,vec3(0.9,1.0,1.0),clamp(sw*0.5+f*0.7+rg*0.8,0.0,1.0)); vA=P.a*fl;  if(ty>2.5&&ty<3.5) vA*=0.62+0.38*sin(uClock*1.7+aR.y*60.0); vC*=mix(vec3(1.0),vec3(0.86,0.97,1.0),aR.y*0.6); vA*=mix(1.0,lit,0.62); vC*=mix(vec3(0.84,0.9,1.0),vec3(1.0,0.99,0.97),clamp(lit-0.45,0.0,1.0)); float glint=step(0.955,aR.y)*pow(max(0.0,sin(aR.x*311.0+uYaw*11.0+uPitch*9.0+uClock*0.3)),28.0)*clamp(lit,0.6,1.3);' +
        ' if(hn>0.15){ vec3 Nn=nn/hn; vec3 Vv=normalize(uEye-p); float nv=dot(Nn,Vv); if(ty>13.5&&ty<14.5&&nv<0.0){ Nn=-Nn; nv=-nv; }' +
        ' vec3 Ld=normalize(vec3(-0.55,0.62,0.56)); float nl=dot(Nn,Ld); float dif=clamp((nl+0.3)/1.3,0.0,1.0); float rim=pow(1.0-abs(nv),3.0); float spc=pow(max(dot(reflect(-Ld,Nn),Vv),0.0),26.0);' +
        ' float face=mix(0.18,1.0,smoothstep(-0.3,0.18,nv)); float wN=smoothstep(0.15,0.8,hn); float shd=(0.14+0.92*dif+0.6*rim+1.1*spc)*face;' +
        ' vA*=mix(1.0,shd,wN); vC=mix(vC, vC*mix(vec3(0.7,0.8,0.94),vec3(1.04,1.01,0.97),dif)+vec3(0.6,0.62,0.62)*spc, wN); }' +
        ' float big=(ty>1.5&&ty<2.5)?1.6:1.0;' +
        ' float d=max(q.w,0.05); float nf=smoothstep(0.35,1.35,d); float bl=clamp(abs(d-uFocus)*0.3-0.15,0.0,1.6); if(ty>14.5&&ty<15.5) bl=max(bl,0.55); if(ty>15.5&&ty<16.5){ bl*=0.22; vC=mix(vC,vec3(0.49,0.89,0.9),1.0-smoothstep(-15.5,-8.5,cz)); } vBl=clamp(bl*0.5,0.0,1.0); vA*=1.0/(1.0+bl*1.5); vA*=clamp(1.3-d*0.065,0.45,1.0)*(0.72+0.5*aR.x*aR.x); vA+=glint*0.8; vC=mix(vC,vec3(1.0),glint*0.6); vC=mix(vC,vec3(0.62,1.0,1.0),pl*0.85); vA=max(vA,pl*0.95);' +
        ' float ps=uSize*uDpr*(0.42+pow(aR.x,3.0)*1.55)*(1.0+glint*0.7)*uH/d*big*(1.0+sw*0.4+f*0.9+rg)*(1.0+bl*0.95)*(1.0+pl*1.4); float mn=1.12*uDpr; float ps0=ps; if(ps<mn){ vA*=ps*ps/(mn*mn); ps=mn; } if(ty>15.5&&ty<16.5) vA=fl*(0.45+0.55*aR.x)*clamp(ps0/mn,0.45,1.0); vA*=nf; gl_PointSize=min(ps,16.0*uDpr); }';
      /* the dot: soft and round; out of focus it turns into a bokeh disc with a faint rim */
      const fs = 'precision mediump float; varying vec3 vC; varying float vA; varying float vBl;' +
        'void main(){ vec2 c=gl_PointCoord-0.5; float r=length(c); if(r>0.5) discard; float a=exp(-r*r*mix(26.0,9.0,vBl))*vA; a+=smoothstep(0.5,0.44,r)*smoothstep(0.3,0.44,r)*vBl*0.2*vA; gl_FragColor=vec4(vC*a,a*0.5); }';
      const pr = program(gl, vs, fs); U.pr = pr;
      gl.useProgram(pr);
      ['uVP', 'uStag', 'uMix', 'uYaw', 'uClock', 'uSize', 'uDpr', 'uH', 'uAsp', 'uPtrOn', 'uRip', 'uTalk', 'uScale', 'uSwirl', 'uVel', 'uFocus', 'uPitch', 'uPulse', 'uScan', 'uRead', 'uSpin', 'uLn', 'uLd', 'uTurn', 'uLW', 'uLA', 'uRipIn', 'uCor', 'uVtx', 'uIgn', 'uSpinA', 'uHi', 'uAxM', 'uAx', 'uShift', 'uEye', 'uPtr', 'uRipC'].forEach((n) => { U[n] = gl.getUniformLocation(pr, n); });
      buf.A = attrib(gl, pr, 'aA', S.dust.p, 3, gl.DYNAMIC_DRAW); buf.B = attrib(gl, pr, 'aB', S.dust.p, 3, gl.DYNAMIC_DRAW);
      buf.T = attrib(gl, pr, 'aT', new Float32Array(N * 2), 2, gl.DYNAMIC_DRAW);
      buf.NA = attrib(gl, pr, 'aNA', ZERO3, 3, gl.DYNAMIC_DRAW); buf.NB = attrib(gl, pr, 'aNB', ZERO3, 3, gl.DYNAMIC_DRAW);
      const R = rng(1), rnd = new Float32Array(N * 2); for (let i = 0; i < N * 2; i++) rnd[i] = R();
      attrib(gl, pr, 'aR', rnd, 2);
      gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      try { post = postInit(); } catch (e) { post = null; }
      try { kal = kalInit(); } catch (e) { console.warn('kaleidoscope off', e); kal = null; }
      try { motes = LV.reduce ? null : motesInit(); } catch (e) { console.warn('motes off', e); motes = null; }
    } catch (e) { console.warn('living product disabled', e); gl = null; document.documentElement.classList.add('no-gl'); }
  }
  /* ---------------------------------------------------------------- the kaleidoscope: three mirrors fold the plane into an endless pattern */
  let kal = null;
  function kalInit() {
    const loc = Math.min(gl.getParameter(gl.MAX_VERTEX_ATTRIBS), 16) - 1;
    const sh = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const fsrc = `precision highp float;
uniform vec2 uA,uB,uC,uMv; uniform float uT,uK,uSeed,uPx;
const float PI=3.14159265;
float h1(float n){ return fract(sin(n*127.1+uSeed*17.13)*43758.5453); }
vec2 hexCell(vec2 p){ vec2 r=vec2(1.0,1.7320508); vec2 h=r*0.5; vec2 a=mod(p,r)-h; vec2 b=mod(p-h,r)-h; return dot(a,a)<dot(b,b)?a:b; }
vec2 fold(vec2 p){ float a=atan(p.y,p.x); float r=length(p); a=mod(a,PI/3.0); a=abs(a-PI/6.0); return r*vec2(cos(a),sin(a)); }
float seg(vec2 p, vec2 a, vec2 b){ vec2 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.0,1.0); return length(pa-ba*h); }
vec3 content(vec2 q){
  vec3 col=vec3(0.0);
  vec2 drift=uMv*0.22+vec2(uT*0.012,-uT*0.008);
  for(int i=0;i<30;i++){
    float fi=float(i);
    vec2 c=vec2(fract(h1(fi)+drift.x*(0.6+h1(fi+3.0))+uT*0.01*(h1(fi+7.0)-0.5)), fract(h1(fi+11.0)+drift.y*(0.7+h1(fi+5.0))))*vec2(0.5,0.3);
    float d=length(q-c); float sz=0.003+0.016*pow(h1(fi+2.0),3.0);
    vec3 tint=h1(fi+9.0)<0.28?vec3(0.49,0.89,0.9):vec3(0.95,0.94,0.92);
    col+=tint*exp(-d*d/(sz*sz))*(1.1+0.5*sin(uT*1.7+fi));
  }
  float th=seg(q, vec2(0.04+0.05*sin(uT*0.21+uMv.x),0.02), vec2(0.42,0.18+0.06*cos(uT*0.17+uMv.y)));
  col+=vec3(0.95,0.94,0.92)*exp(-th*th/0.000012)*0.55;
  float th2=seg(q, vec2(0.12,0.24), vec2(0.36+0.05*sin(uT*0.3),0.03));
  col+=vec3(0.49,0.89,0.9)*exp(-th2*th2/0.000006)*0.6;
  return col;
}
float edge(vec2 p, vec2 a, vec2 b){ vec2 e=b-a; vec2 n=normalize(vec2(-e.y,e.x)); return abs(dot(p-a,n)); }
void main(){
  vec2 p=gl_FragCoord.xy; vec2 e1=uB-uA, e2=uC-uA; float det=e1.x*e2.y-e1.y*e2.x; vec2 d=p-uA;
  float s=(d.x*e2.y-d.y*e2.x)/det, t=(e1.x*d.y-e1.y*d.x)/det;
  float inside=step(0.0,s)*step(0.0,t)*step(s+t,1.0);
  float dS=edge(p,uA,uB), dL=edge(p,uC,uA), dH=edge(p,uB,uC);
  vec3 pat=content(fold(hexCell(vec2(s*0.5,t*0.866)*3.2+uMv*0.35)));
  vec3 col=vec3(0.043,0.051,0.063)*0.9*inside+pat*inside; float a=0.9*inside;
  float bH=inside*(1.0-smoothstep(uPx*7.0-1.0,uPx*7.0,dH)), bL=inside*(1.0-smoothstep(uPx*4.6-1.0,uPx*4.6,dL)), bS=inside*(1.0-smoothstep(uPx*2.6-1.0,uPx*2.6,dS));
  col=mix(col,vec3(0.95,0.94,0.92),bH); col=mix(col,vec3(0.55,0.58,0.62),bL*(1.0-bH)); col=mix(col,vec3(0.49,0.89,0.9),bS*(1.0-bH)*(1.0-bL));
  a=max(a,max(bH,max(bL,bS)));
  float gl2=(1.0-inside)*exp(-min(min(dS,dL),dH)/(uPx*12.0))*0.22; col+=vec3(0.49,0.89,0.9)*gl2; a=max(a,gl2);
  col=1.0-exp(-col*1.3);
  gl_FragColor=vec4(col,a)*uK;
}`;
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 aP; void main(){ gl_Position=vec4(aP,0.0,1.0); }'));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fsrc));
    gl.bindAttribLocation(pr, loc, 'aP'); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    const u = {}; ['uA', 'uB', 'uC', 'uMv', 'uT', 'uK', 'uSeed', 'uPx'].forEach((n) => { u[n] = gl.getUniformLocation(pr, n); });
    const buf = gl.createBuffer(), arr = new Float32Array(6);
    return {
      draw(V, k, t, mv, seed) {
        /* V: the three corners in device pixels (y up). The drawn triangle is a little larger, for the edges and the glow. */
        const cx = (V[0][0] + V[1][0] + V[2][0]) / 3, cy = (V[0][1] + V[1][1] + V[2][1]) / 3, w = canvas.width, h = canvas.height;
        const hyp = Math.hypot(V[2][0] - V[1][0], V[2][1] - V[1][1]), pad = hyp * .08;
        V.forEach((v, i) => { const dx = v[0] - cx, dy = v[1] - cy, l = Math.hypot(dx, dy) || 1; arr[i * 2] = (v[0] + dx / l * pad) / w * 2 - 1; arr[i * 2 + 1] = (v[1] + dy / l * pad) / h * 2 - 1; });
        gl.useProgram(pr); gl.viewport(0, 0, w, h);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        gl.uniform2f(u.uA, V[0][0], V[0][1]); gl.uniform2f(u.uB, V[1][0], V[1][1]); gl.uniform2f(u.uC, V[2][0], V[2][1]);
        gl.uniform2f(u.uMv, mv[0], mv[1]); gl.uniform1f(u.uT, t); gl.uniform1f(u.uK, k); gl.uniform1f(u.uSeed, seed); gl.uniform1f(u.uPx, hyp / 300);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.disableVertexAttribArray(loc); gl.useProgram(U.pr);
      }
    };
  }

  /* ---------------------------------------------------------------- dust close to the lens: a few large, soft, faint discs.
     They drift on their own, slide with the pointer and move faster than the scene when you scroll, so the room has air in it. */
  let motes = null;
  function motesInit() {
    const loc = Math.min(gl.getParameter(gl.MAX_VERTEX_ATTRIBS), 16) - 2, n = LV.small ? 34 : 64;
    const sh = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec4 aM; uniform float uT,uScr,uDpr,uK; uniform vec2 uOff; varying float vA; varying float vS;' +
      'void main(){ float z=aM.z; float x=aM.x*2.4-1.2+sin(uT*0.05*(0.5+aM.w)+aM.w*6.28)*0.08+uOff.x*(0.03+0.09*z);' +
      ' float y=aM.y*2.6-1.3+uT*0.01*(0.4+z)+uScr*(0.18+0.55*z)+uOff.y*(0.03+0.09*z); y=mod(y+1.3,2.6)-1.3;' +
      ' gl_Position=vec4(x,y,0.0,1.0); gl_PointSize=(12.0+52.0*z*z)*uDpr;' +
      ' vA=(0.008+0.02*z)*smoothstep(1.3,1.05,abs(y))*smoothstep(1.25,1.0,abs(x))*(0.8+0.2*sin(uT*0.6+aM.w*30.0))*uK; vS=fract(aM.w*7.3); }'));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, 'precision mediump float; varying float vA; varying float vS;' +
      'void main(){ vec2 c=gl_PointCoord-0.5; float r=length(c); if(r>0.5) discard; float a=smoothstep(0.5,0.3,r)*(0.6+0.4*smoothstep(0.1,0.42,r))*vA;' +
      ' vec3 col=mix(vec3(0.95,0.94,0.92),vec3(0.55,0.9,0.92),vS*0.7); gl_FragColor=vec4(col*a,a*0.5); }'));
    gl.bindAttribLocation(pr, loc, 'aM'); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    const u = {}; ['uT', 'uScr', 'uDpr', 'uK', 'uOff'].forEach((k) => { u[k] = gl.getUniformLocation(pr, k); });
    const R = rng(77), a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { a[i * 4] = R(); a[i * 4 + 1] = R(); a[i * 4 + 2] = Math.pow(R(), 1.6); a[i * 4 + 3] = R(); }
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW);
    return {
      draw(t, scr, off, k) {
        gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0);
        gl.uniform1f(u.uT, t); gl.uniform1f(u.uScr, scr); gl.uniform1f(u.uDpr, dpr); gl.uniform1f(u.uK, k); gl.uniform2f(u.uOff, off[0], off[1]);
        gl.drawArrays(gl.POINTS, 0, n);
        gl.disableVertexAttribArray(loc); gl.useProgram(U.pr);
      }
    };
  }

  /* ---------------------------------------------------------------- after the points: glow and a touch of lens */
  let post = null;
  function postInit() {
    const loc = Math.min(gl.getParameter(gl.MAX_VERTEX_ATTRIBS), 16) - 1;
    const link = (fsrc) => {
      const sh = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
      const p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 aP; varying vec2 vUv; void main(){ vUv=aP*0.5+0.5; gl_Position=vec4(aP,0.0,1.0); }'));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, 'precision mediump float; varying vec2 vUv;' + fsrc));
      gl.bindAttribLocation(p, loc, 'aP'); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {}; ['uT', 'uB', 'uPx', 'uDir', 'uBloom', 'uCA', 'uHdr'].forEach((n) => { u[n] = gl.getUniformLocation(p, n); });
      return { p, u };
    };
    const down = link('uniform sampler2D uT; uniform vec2 uPx; void main(){ gl_FragColor=(texture2D(uT,vUv+uPx*vec2(-1.0,-1.0))+texture2D(uT,vUv+uPx*vec2(1.0,-1.0))+texture2D(uT,vUv+uPx*vec2(-1.0,1.0))+texture2D(uT,vUv+uPx*vec2(1.0,1.0)))*0.25; }');
    const blur = link('uniform sampler2D uT; uniform vec2 uDir; void main(){ vec4 c=texture2D(uT,vUv)*0.227; c+=texture2D(uT,vUv+uDir*1.385)*0.316; c+=texture2D(uT,vUv-uDir*1.385)*0.316; c+=texture2D(uT,vUv+uDir*3.231)*0.07; c+=texture2D(uT,vUv-uDir*3.231)*0.07; gl_FragColor=c; }');
    const comp = link('uniform sampler2D uT; uniform sampler2D uB; uniform float uBloom; uniform float uCA; uniform float uHdr; void main(){ vec2 d=vUv-0.5; float e=dot(d,d)*4.0; vec4 r=texture2D(uT,vUv+d*uCA*e); vec4 g=texture2D(uT,vUv); vec4 b=texture2D(uT,vUv-d*uCA*e); vec3 col=vec3(r.r,g.g,b.b); float a=max(g.a,max(r.a,b.a)); vec4 bl=texture2D(uB,vUv)*uBloom; col+=bl.rgb; if(uHdr>0.5){ col=1.0-exp(-col*1.35); } a=clamp(max(min(a,1.0),max(col.r,max(col.g,col.b))*0.92),0.0,1.0); gl_FragColor=vec4(col,a); }');
    const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const hf = gl.getExtension('OES_texture_half_float'), hfl = gl.getExtension('OES_texture_half_float_linear');
    gl.getExtension('EXT_color_buffer_half_float');
    const P = { loc, down, blur, comp, quad, t: {}, HF: hf ? hf.HALF_FLOAT_OES : 0, linHF: !!hfl, hdr: false };
    P.size = () => {
      const mk = (w, h, hdr) => {
        const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, hdr ? P.HF : gl.UNSIGNED_BYTE, null);
        const flt = hdr && !P.linHF ? gl.NEAREST : gl.LINEAR;
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, flt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, flt);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return { t, f, w, h, ok };
      };
      for (const k in P.t) { gl.deleteTexture(P.t[k].t); gl.deleteFramebuffer(P.t[k].f); }
      const w = canvas.width, h = canvas.height, qw = Math.max(1, w >> 2), qh = Math.max(1, h >> 2);
      const free = () => { for (const k in P.t) { gl.deleteTexture(P.t[k].t); gl.deleteFramebuffer(P.t[k].f); } P.t = {}; };
      const tryHdr = !!P.HF;
      P.t = { scene: mk(w, h, tryHdr), a: mk(qw, qh, tryHdr && P.linHF), b: mk(qw, qh, tryHdr && P.linHF) };
      P.ok = P.t.scene.ok && P.t.a.ok && P.t.b.ok; P.hdr = tryHdr && P.ok;
      if (!P.ok) { free(); P.t = { scene: mk(w, h, false), a: mk(qw, qh, false), b: mk(qw, qh, false) }; P.ok = P.t.scene.ok && P.t.a.ok && P.t.b.ok; P.hdr = false; }
    };
    P.pass = (prog, target, tex, set) => {
      gl.useProgram(prog.p); gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.f : null);
      gl.viewport(0, 0, target ? target.w : canvas.width, target ? target.h : canvas.height);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(prog.u.uT, 0);
      if (set) set(prog.u);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    P.run = (bloom, ca) => {
      gl.disable(gl.BLEND); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const T = P.t;
      P.pass(down, T.a, T.scene.t, (u) => gl.uniform2f(u.uPx, 1 / T.scene.w, 1 / T.scene.h));
      for (let k = 0; k < 2; k++) {
        P.pass(blur, T.b, T.a.t, (u) => gl.uniform2f(u.uDir, (1 + k) / T.a.w, 0));
        P.pass(blur, T.a, T.b.t, (u) => gl.uniform2f(u.uDir, 0, (1 + k) / T.a.h));
      }
      P.pass(comp, null, T.scene.t, (u) => { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, T.a.t); gl.uniform1i(u.uB, 1); gl.uniform1f(u.uBloom, bloom); gl.uniform1f(u.uCA, ca); gl.uniform1f(u.uHdr, P.hdr ? 1 : 0); });
      gl.disableVertexAttribArray(loc); gl.activeTexture(gl.TEXTURE0);
      gl.useProgram(U.pr); gl.enable(gl.BLEND);
    };
    return P;
  }

  let pairA = '', pairB = '';
  const TT = new Float32Array(N * 2), ZERO3 = new Float32Array(N * 3);
  function setPair(a, b) {
    if (a === pairA && b === pairB) return;
    const up = (bf, d) => { gl.bindBuffer(gl.ARRAY_BUFFER, bf); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); };
    for (let i = 0; i < N; i++) { TT[i * 2] = S[a].t[i]; TT[i * 2 + 1] = S[b].t[i]; }
    up(buf.A, S[a].p); up(buf.B, S[b].p); up(buf.T, TT); up(buf.NA, S[a].n || ZERO3); up(buf.NB, S[b].n || ZERO3);
    pairA = a; pairB = b;
  }

  /* ---------------------------------------------------------------- the scroll timeline: every [data-state] marks a pose */
  let markers = [], W = innerWidth, H = innerHeight, dpr = 1;
  function measure() {
    W = innerWidth; H = innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, LV.small ? 1.75 : 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    if (gl) gl.viewport(0, 0, canvas.width, canvas.height);
    if (gl && post) { try { post.size(); } catch (e) { post = null; } }
    markers = Array.from(document.querySelectorAll('[data-state]')).map((el) => { const r = el.getBoundingClientRect(); return { el, s: el.dataset.state, c: r.top + scrollY + r.height / 2, ptr: el.dataset.ptr ? +el.dataset.ptr : null, label: el.dataset.label || null, line: el.dataset.line || null }; }).sort((a, b) => a.c - b.c);
    const l = W >= H;
    if (gl && S.chair && l !== landscape) { landscape = l; S.orbit = S.surf = S.orbitLow = orbit(landscape, null); S.pages = pages(landscape); S.word = logo(landscape); pairA = pairB = ''; }
  }

  /* ---------------------------------------------------------------- input: pointer, touch, ripple */
  const ptr = { x: 0, y: 0, on: 0, onT: 0, rip: 9, ripC: [0, 0], t0: -1e9 };
  let lastIn = performance.now(), lastPing = 0, turn = 0, turnT = 0, triW = 0, kalW = 0, kalSeed = 0, kalSeedS = 0;
  const LS = [0, 1, 2].map(() => ({ slide: 0, stretch: 0, lift: 0, glow: 0 }));
  const lnBuf = new Float32Array(12), ldBuf = new Float32Array(12);
  ['pointermove', 'pointerdown', 'scroll', 'keydown', 'touchstart', 'wheel'].forEach((ev) => addEventListener(ev, () => { lastIn = performance.now(); }, { passive: true }));
  const toNdc = (e) => [e.clientX / W * 2 - 1, 1 - e.clientY / H * 2];
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) { [ptr.x, ptr.y] = toNdc(e); ptr.onT = 1; } }, { passive: true });
  document.addEventListener('pointerleave', () => { ptr.onT = 0; });
  addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') ptr.onT = 0; });
  addEventListener('pointerdown', (e) => {
    const tg = e.target; if (tg && tg.closest && tg.closest('a,button,input,textarea,label,.talk,.nav,.menu')) return;
    ptr.ripC = toNdc(e); ptr.t0 = performance.now();
    /* a click sends a ripple through the light */
    if (e.pointerType !== 'mouse') { [ptr.x, ptr.y] = ptr.ripC; ptr.onT = 1; }
  });

  /* ---------------------------------------------------------------- it answers */
  const talkB = document.getElementById('talk-b'), talkC = document.getElementById('talk-c');
  let talkUntil = 0, talk = 0, busy = false;
  const demo = { hi: -1, hiW: 0, hiT: 0, zoom: 0, zoomT: 0, focus: [0, 0, 0], spinV: 0, spinT: 0, spinA: 0 };
  /* what the bike does with each answer: light the frame, look at the drivetrain, roll, or nothing at all */
  const REACT = { 1: { hi: 0 }, 2: { hi: 5, zoom: 1, focus: 'drive' }, 3: { hi: 9, spin: 1 }, 4: {} };
  function say(cls, text, x) {
    const m = document.createElement('div'); m.className = 'm ' + cls;
    if (x && x.lang) { const l = document.createElement('span'); l.className = 'm-lang'; l.textContent = x.lang; m.append(l); }
    const p = document.createElement('p'); p.textContent = text; m.append(p);
    if (x && (x.src || x.act)) {
      const f = document.createElement('span'); f.className = 'm-foot';
      if (x.src) { const s = document.createElement('span'); s.className = 'm-src'; s.textContent = x.src; f.append(s); }
      if (x.act) { const a = document.createElement('a'); a.className = 'm-act'; a.href = 'kontakt.html'; a.textContent = x.act; f.append(a); }
      m.append(f);
    }
    talkB.append(m); while (talkB.children.length > 4) talkB.firstChild.remove();
  }
  function talkReset() {
    if (!talkB) return;
    talkB.textContent = ''; say('a', LV.t('chat.hello'));
    talkC.textContent = '';
    ['q1', 'q2', 'q3', 'q4', 'q5'].filter((q) => LV.t('chat.' + q)).forEach((q, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = LV.t('chat.' + q); b.addEventListener('click', () => ask(i + 1)); talkC.append(b); });
  }
  async function ask(i) {
    if (busy) return; busy = true;
    say('u', LV.t('chat.q' + i));
    const r = REACT[i] || {};
    demo.hi = r.hi != null ? r.hi : demo.hi; demo.hiT = r.hi != null ? 1 : 0; demo.zoomT = r.zoom || 0; demo.spinT = r.spin || 0;
    if (r.focus && BK[r.focus]) demo.focus = BK[r.focus];
    talkUntil = performance.now() + (LV.reduce ? 600 : 3200);
    if (!LV.reduce) { const ty = document.createElement('div'); ty.className = 'typing'; ty.innerHTML = '<i></i><i></i><i></i>'; talkB.append(ty); await new Promise((r) => setTimeout(r, 800)); ty.remove(); }
    say('a', LV.t('chat.a' + i), { src: LV.t('chat.s' + i), act: LV.t('chat.x' + i), lang: LV.t('chat.l' + i) });
    busy = false;
  }

  /* ---------------------------------------------------------------- labels that follow the surfaces and the products */
  const labels = Array.from(document.querySelectorAll('[data-surf]')), triL = Array.from(document.querySelectorAll('[data-tri]')), partL = Array.from(document.querySelectorAll('[data-part]'));
  const anyLabel = document.getElementById('any-label'), anyLine = document.getElementById('any-line');
  function project(M, q) {
    const x = M[0] * q[0] + M[4] * q[1] + M[8] * q[2] + M[12], y = M[1] * q[0] + M[5] * q[1] + M[9] * q[2] + M[13], w = M[3] * q[0] + M[7] * q[1] + M[11] * q[2] + M[15];
    return [(x / w * .5 + .5) * W, (.5 - y / w * .5) * H];
  }

  /* ---------------------------------------------------------------- frame */
  let pitch = 0, clock = 0, last = performance.now(), yaw = -.55, scale = 1, introT0 = performance.now(), lastAny = '';
  let lastSH = 0, sY = scrollY, vel = 0;
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now; clock += dt;
    /* layout can settle late (fonts, viewport changes): re-measure when the page size changes */
    const sh = document.documentElement.scrollHeight;
    if (sh !== lastSH || innerHeight !== H || innerWidth !== W) { lastSH = sh; measure(); }
    const prevY = sY; sY = LV.reduce ? scrollY : sY + (scrollY - sY) * (1 - Math.pow(1 - .16, dt * 60));
    if (Math.abs(scrollY - sY) > H * 3) sY = scrollY;
    vel += (clamp((sY - prevY) / Math.max(dt, .001) / H, -4, 4) - vel) * (1 - Math.pow(1 - .12, dt * 60));
    const c = sY + H * .5;
    let i = 0; while (i < markers.length - 1 && markers[i + 1].c <= c) i++;
    const m0 = markers[i], m1 = markers[Math.min(i + 1, markers.length - 1)];
    let t = m0 && m1 && m1 !== m0 ? clamp((c - m0.c) / (m1.c - m0.c), 0, 1) : 0;
    if (m0 && c < m0.c) t = 0;
    const te = ss(.1, .9, t);
    let a = m0 ? m0.s : 'dust', b = m1 ? m1.s : 'dust', mix = te;
    const fromWarp = markers[0] && markers[0].s === 'mark' && S.warp;
    const intro = LV.reduce || document.hidden ? 1 : clamp((now - introT0) / (fromWarp ? 3200 : 2600), 0, 1);
    if (intro < 1 && i === 0 && t < .05) { a = fromWarp ? 'warp' : 'dust'; b = m0 ? m0.s : 'dust'; mix = intro; }
    if (gl && S[a] && S[b]) setPair(a, b);

    const near = te < .5 ? m0 : m1;
    if (anyLabel && near) { const lb = near.label || ''; if (lb !== lastAny) { lastAny = lb; anyLabel.textContent = lb ? LV.t(lb) : ''; anyLabel.classList.toggle('on', !!lb); if (anyLine) { anyLine.textContent = near.line ? LV.t(near.line) : ''; anyLine.classList.toggle('on', !!near.line); } } }

    const VA = VIEW[a], VB = VIEW[b], L = landscape;
    const vmix = mix;
    const sx = lerp(L ? VA.sxL : VA.sxP, L ? VB.sxL : VB.sxP, vmix), sy = lerp(L ? VA.syL : VA.syP, L ? VB.syL : VB.syP, vmix);
    const follow = lerp(VA.follow, VB.follow, vmix), yawBase = lerp(VA.yaw, VB.yaw, vmix);
    const pA = m0 && m0.ptr != null && !(intro < 1 && i === 0) ? m0.ptr : VA.ptr, pB = m1 && m1.ptr != null ? m1.ptr : VB.ptr;
    const ptrStrength = lerp(pA, pB, vmix);
    ptr.on += (ptr.onT * ptrStrength - ptr.on) * (1 - Math.pow(1 - .08, dt * 60));
    const idleAmp = lerp(VA.idle != null ? VA.idle : .25, VB.idle != null ? VB.idle : .25, vmix);
    const idle = LV.reduce ? 0 : Math.sin(clock * .3) * idleAmp * (1 - ptr.on);
    const yawT = yawBase + (ptr.onT ? ptr.x * follow : idle);
    yaw += (yawT - yaw) * (1 - Math.pow(1 - .05, dt * 60));
    const pitchT = ptr.onT ? -ptr.y * follow * .45 : (LV.reduce ? 0 : Math.cos(clock * .23) * .2 * idleAmp * (1 - ptr.on));
    pitch += (pitchT - pitch) * (1 - Math.pow(1 - .05, dt * 60));
    scale = lerp(L ? VA.scL : VA.scP, L ? VB.scL : VB.scP, vmix) * (1 + (LV.reduce ? 0 : Math.sin(clock * 1.2) * .012));
    const talking = now < talkUntil, ringW = (a === 'ring' ? 1 - mix : 0) + (b === 'ring' ? mix : 0);
    talk += (Math.max(talking ? 1 : 0, LV.reduce ? 0 : ringW * .32) - talk) * (1 - Math.pow(1 - .08, dt * 60));
    const rip = (now - ptr.t0) / 900;

    if (gl && S[a]) {
      const aspect = W / H, fovY = aspect >= 1 ? 38 * Math.PI / 180 : clamp(2 * Math.atan(Math.tan(23 * Math.PI / 180) / aspect), .6, 1.45);
      const breath = LV.reduce || S[a] === S[b] || (S[a] && S[b] && S[a].fam && S[a].fam === S[b].fam) ? 0 : Math.sin(Math.PI * vmix);
      const ez = lerp(VA.ez || 4.6, VB.ez || 4.6, vmix) + breath * .85;
      const ey = lerp(VA.ey != null ? VA.ey : .35, VB.ey != null ? VB.ey : .35, vmix);
      const M = viewProj([0, ey, ez], [0, ey - .35, ez - 4.6], fovY, aspect, sx, sy);
      const usePost = post && post.ok;
      if (usePost) { gl.bindFramebuffer(gl.FRAMEBUFFER, post.t.scene.f); gl.viewport(0, 0, canvas.width, canvas.height); }
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniformMatrix4fv(U.uVP, false, M);
      const yawU = yaw + breath * .42;
      gl.uniform1f(U.uMix, mix); gl.uniform1f(U.uYaw, yawU); gl.uniform1f(U.uClock, clock);
      gl.uniform1f(U.uSize, LV.small ? .0108 : .0088); gl.uniform1f(U.uDpr, dpr); gl.uniform1f(U.uH, H / (2 * Math.tan(fovY / 2))); gl.uniform1f(U.uAsp, aspect);
      gl.uniform1f(U.uPtrOn, ptr.on); gl.uniform2f(U.uPtr, ptr.x, ptr.y);
      gl.uniform1f(U.uRip, rip); gl.uniform2f(U.uRipC, ptr.ripC[0], ptr.ripC[1]);
      gl.uniform1f(U.uTalk, talk); gl.uniform1f(U.uScale, scale * (1 + (demo.zoomS || 0) * .9)); const related = S[a] === S[b] || (S[a].fam && S[b] && S[a].fam === S[b].fam);
      const pr2 = (x, y) => (a === x && b === y) || (a === y && b === x), vtx = !LV.reduce && pr2('paper', 'core') ? 1 : 0, ign = !LV.reduce && (pr2('coreTalk', 'alive') || pr2('core', 'alive')) ? 1 : 0;
      gl.uniform1f(U.uVtx, vtx); gl.uniform1f(U.uIgn, ign);
      gl.uniform1f(U.uSwirl, LV.reduce || related || vtx || ign ? 0 : 1); gl.uniform1f(U.uStag, related ? .14 : 1);
      if (!LV.reduce && !document.hidden && now - lastIn > 6500 && now - lastPing > 7000 && now - ptr.t0 > 3000) { lastPing = now; ptr.t0 = now; ptr.ripC = [M[12] / M[15], M[13] / M[15]]; }
      const wOf = (names) => { const A = names.includes(a), Bq = names.includes(b); return A && Bq ? 1 : A ? 1 - mix : Bq ? mix : 0; };
      const hyp = Math.hypot(ez, ey), focus = lerp(VA.f || hyp, VB.f || hyp, vmix);
      gl.uniform1f(U.uVel, LV.reduce ? 0 : vel); gl.uniform1f(U.uFocus, focus); gl.uniform1f(U.uPitch, pitch); gl.uniform1f(U.uPulse, LV.reduce ? 0 : 1);
      gl.uniform1f(U.uScan, LV.reduce ? 0 : wOf(['chair', 'bike', 'robot', 'alive', 'explode', 'bikeTalk'])); gl.uniform1f(U.uRead, LV.reduce ? 0 : wOf(['pages']));
      gl.uniform2f(U.uSpin, LV.reduce ? 0 : wOf(['globe']), LV.reduce ? 0 : wOf(['dust']));
      /* the three layers: a slow ripple travels outward, the layer under the pointer lifts towards you,
         and after the hero they separate in depth (an exploded view) */
      triW = wOf(['mark', 'markOpen', 'markIn']);
      const spreadW = wOf(['markOpen', 'markIn']), SPREAD = [.95, 0, -.95], kk = 1 - Math.pow(1 - .08, dt * 60);
      const o0 = project(M, [0, 0, 0]), oE = project(M, [0, .5 * scale, 0]), radPx = Math.max(20, Math.hypot(oE[0] - o0[0], oE[1] - o0[1]));
      const pdn = Math.hypot(((ptr.x + 1) / 2 * W - o0[0]), ((1 - ptr.y) / 2 * H - o0[1])) / radPx;
      LAY.forEach((l, li) => {
        const st = LS[li];
        const prox = LV.reduce ? 0 : Math.exp(-Math.pow((pdn - l.s * 1.45) / .32, 2)) * ptr.on;
        const tX = (LV.reduce ? 0 : Math.sin(clock * .9 - li * 1.1) * .014) + prox * .035, tL = spreadW * SPREAD[li] + prox * .1;
        st.stretch += (tX - st.stretch) * kk; st.lift += (tL - st.lift) * kk; st.glow += (prox - st.glow) * kk;
        lnBuf.set([0, st.stretch, st.lift, st.glow], li * 4);
      });
      kalW = 0;
      gl.uniform1f(U.uRipIn, intro < 1 && a !== 'mark' ? 1 : 0); gl.uniform1f(U.uCor, wOf(['markIn']));
      const wT = wOf(['bikeTalk']), on = wT > .9 ? 1 : 0, ke = 1 - Math.pow(1 - .06, dt * 60);
      demo.hiW += (demo.hiT * on - demo.hiW) * ke; demo.zoom += (demo.zoomT * on - demo.zoom) * ke; demo.spinV += ((LV.reduce ? 0 : demo.spinT * on * 5) - demo.spinV) * ke; demo.spinA = (demo.spinA + demo.spinV * dt) % (Math.PI * 2);
      gl.uniform2f(U.uHi, demo.hi, demo.hiW * wT); gl.uniform1f(U.uSpinA, demo.spinV > .001 ? demo.spinA : 0);
      if (BK.fa) { gl.uniform4f(U.uAx, BK.fa[0], BK.fa[1], BK.ra[0], BK.ra[1]); gl.uniform2f(U.uAxM, 2 * FLOOR - BK.fa[1] - .004, 2 * FLOOR - BK.ra[1] - .004); }
      const zf = demo.zoom * wT; demo.zoomS = zf; gl.uniform3f(U.uShift, -demo.focus[0] * zf, -demo.focus[1] * zf, -demo.focus[2] * zf); gl.uniform3f(U.uEye, 0, ey, ez);
      gl.uniform4fv(U.uLn, lnBuf); gl.uniform4fv(U.uLd, ldBuf); gl.uniform1f(U.uTurn, turn); gl.uniform1f(U.uLW, LV.reduce ? 0 : triW); gl.uniform1f(U.uLA, 1);
      gl.drawArrays(gl.POINTS, 0, N);
      if (motes) motes.draw(clock, sY / H, [ptr.x * ptr.on, ptr.y * ptr.on], 1);
      if (usePost) post.run(LV.small ? .75 : .9, .0016 + Math.min(.01, Math.abs(vel) * .004));
      /* the live kaleidoscope between the three mirrors, exactly inside the projected frame */
      if (kal && kalW > .01) {
        kalSeedS += (kalSeed - kalSeedS) * (1 - Math.pow(1 - .05, dt * 60));
        const cK = Math.cos(yawU), sK = Math.sin(yawU), cP = Math.cos(pitch), sP = Math.sin(pitch);
        const V = KV.map((v) => { const r0 = [(cK * v[0]) * scale, v[1] * scale, (-sK * v[0]) * scale], sp = project(M, [r0[0], cP * r0[1] - sP * r0[2], sP * r0[1] + cP * r0[2]]); return [sp[0] * dpr, (H - sp[1]) * dpr]; });
        kal.draw(V, kalW, clock, [ptr.x * ptr.on, ptr.y * ptr.on], kalSeedS);
      }

      /* callouts on the open Triade */
      const tw = wOf(['markOpen']);
      triL.forEach((el) => {
        const q0 = S.markOpen && S.markOpen.anchors[+el.dataset.tri];
        const li = +el.dataset.tri, sc1 = 1 + LS[li].stretch, q = q0 && [q0[0] * sc1, q0[1] * sc1, q0[2] + LS[li].lift];
        if (!q || tw < .8) { if (el.style.opacity !== '0') el.style.opacity = '0'; return; }
        const cy = Math.cos(yawU), syw = Math.sin(yawU), r0 = [(cy * q[0] + syw * q[2]) * scale, q[1] * scale, (-syw * q[0] + cy * q[2]) * scale], cpt = Math.cos(pitch), spt = Math.sin(pitch), pq = [r0[0], cpt * r0[1] - spt * r0[2], spt * r0[1] + cpt * r0[2]];
        const sp = project(M, pq);
        const hw2 = (el.offsetWidth || 120) / 2 + 10; sp[0] = Math.min(W - hw2, Math.max(hw2, sp[0])); el.style.transform = `translate3d(${sp[0].toFixed(1)}px,${sp[1].toFixed(1)}px,0) translate(-50%,-50%)`;
        el.style.opacity = String(Math.min(1, (tw - .8) * 5));
      });
      /* part labels on the bike, once it has come apart */
      const pw = wOf(['explode']);
      partL.forEach((el) => {
        const q = S.explode && S.explode.anchors && S.explode.anchors[+el.dataset.part];
        if (!q || pw < .85) { if (el.style.opacity !== '0') el.style.opacity = '0'; return; }
        const cy = Math.cos(yawU), syw = Math.sin(yawU), r0 = [(cy * q[0] + syw * q[2]) * scale, q[1] * scale, (-syw * q[0] + cy * q[2]) * scale], cpt = Math.cos(pitch), spt = Math.sin(pitch), pq = [r0[0], cpt * r0[1] - spt * r0[2], spt * r0[1] + cpt * r0[2]];
        const sp = project(M, pq), hw2 = (el.offsetWidth || 110) / 2 + 10; sp[0] = Math.min(W - hw2, Math.max(hw2, sp[0]));
        el.style.transform = `translate3d(${sp[0].toFixed(1)}px,${sp[1].toFixed(1)}px,0) translate(-50%,-50%)`;
        el.style.opacity = String(Math.min(1, (pw - .85) * 6.7));
      });
      /* surface labels sit on their frames once the surfaces have formed */
      const isO = (q) => q === 'orbit' || q === 'surf' || q === 'orbitLow', sw = isO(a) && isO(b) ? 1 : isO(a) ? 1 - mix : isO(b) ? mix : 0;
      labels.forEach((el) => {
        const q = S.orbit && S.orbit.anchors[el.dataset.surf];
        if (!q || sw < .92) { if (el.style.opacity !== '0') el.style.opacity = '0'; return; }
        const cy = Math.cos(yawU), syw = Math.sin(yawU), r0 = [(cy * q[0] + syw * q[2]) * scale, q[1] * scale, (-syw * q[0] + cy * q[2]) * scale], cpt = Math.cos(pitch), spt = Math.sin(pitch), pq = [r0[0], cpt * r0[1] - spt * r0[2], spt * r0[1] + cpt * r0[2]];
        const sp = project(M, pq);
        el.style.transform = `translate3d(${sp[0].toFixed(1)}px,${sp[1].toFixed(1)}px,0) translate(-50%,-100%)`;
        el.style.opacity = '1';
      });
    }
    requestAnimationFrame(frame);
  }

  LV.onLang(() => { talkReset(); labels.forEach((el) => { el.textContent = LV.t('s.' + el.dataset.surf); }); triL.forEach((el) => { el.textContent = LV.t('tri.' + el.dataset.tri); }); partL.forEach((el) => { el.textContent = LV.t('pt.' + el.dataset.part); }); lastAny = '#'; });
  addEventListener('resize', measure, { passive: true });
  addEventListener('load', measure);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  if ('ResizeObserver' in window) new ResizeObserver(() => measure()).observe(document.body);
  init();
  measure();
  requestAnimationFrame((n) => { last = n; introT0 = n; frame(n); });
})();

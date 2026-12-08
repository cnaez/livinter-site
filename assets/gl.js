/* LIVINTER: shared WebGL helpers. Seeded randomness, point sampling, programs and cameras. */
window.LVGL = (() => {
  'use strict';
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, k) => a + (b - a) * k;
  const ss = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const TAU = Math.PI * 2;

  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }

  /* primitives are weighted samplers; sample() spreads N points over them */
  function kit(R) {
    const prims = [];
    const J = (j) => (R() - .5) * j;
    const add = (type, w, fn) => prims.push({ type, w, fn });
    const seg = (a, b, j = .008) => () => { const u = R(); return [lerp(a[0], b[0], u) + J(j), lerp(a[1], b[1], u) + J(j), lerp(a[2], b[2], u) + J(j)]; };
    const line = (type, w, a, b, j) => add(type, w * Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), seg(a, b, j));
    const edges = (mn, mx, type, w) => {
      const [x0, y0, z0] = mn, [x1, y1, z1] = mx;
      const P = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
      [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]].forEach(([a, b]) => line(type, w, P[a], P[b]));
    };
    const ell = (type, w, c, rx, ry, rz) => add(type, w, () => { const u = R() * TAU, v = Math.acos(2 * R() - 1); return [c[0] + Math.cos(u) * Math.sin(v) * rx, c[1] + Math.cos(v) * ry, c[2] + Math.sin(u) * Math.sin(v) * rz]; });
    const torusZ = (type, w, c, Rr, rr) => add(type, w, () => { const u = R() * TAU, v = R() * TAU; return [c[0] + (Rr + rr * Math.cos(v)) * Math.cos(u), c[1] + (Rr + rr * Math.cos(v)) * Math.sin(u), c[2] + rr * Math.sin(v)]; });
    const supE = (type, w, c, a, b, cz, n, keep) => add(type, w, () => {
      for (let k = 0; k < 24; k++) {
        const u = R() * TAU, v = Math.acos(2 * R() - 1), d = [Math.cos(u) * Math.sin(v), Math.cos(v), Math.sin(u) * Math.sin(v)];
        const r = Math.pow(Math.pow(Math.abs(d[0] / a), n) + Math.pow(Math.abs(d[1] / b), n) + Math.pow(Math.abs(d[2] / cz), n), -1 / n);
        const p = [c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r];
        if (!keep || keep(p)) return p;
      }
      return c.slice();
    });
    function sample(N, pos, typ, off = 0, nrm) {
      let total = 0; const cum = [];
      for (const pr of prims) { total += pr.w; cum.push(total); }
      for (let i = 0; i < N; i++) {
        const pick = R() * total; let lo = 0, hi = cum.length - 1;
        while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < pick) lo = m + 1; else hi = m; }
        const pr = prims[lo], p = pr.fn(), j = off + i;
        pos[j * 3] = p[0]; pos[j * 3 + 1] = p[1]; pos[j * 3 + 2] = p[2]; typ[j] = pr.type;
        if (nrm) { nrm[j * 3] = p[3] || 0; nrm[j * 3 + 1] = p[4] || 0; nrm[j * 3 + 2] = p[5] || 0; }
      }
    }
    return { R, J, add, seg, line, edges, ell, torusZ, supE, sample };
  }

  function program(g, vs, fs) {
    const sh = (type, src) => { const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s)); return s; };
    const pr = g.createProgram();
    g.attachShader(pr, sh(g.VERTEX_SHADER, vs)); g.attachShader(pr, sh(g.FRAGMENT_SHADER, fs)); g.linkProgram(pr);
    if (!g.getProgramParameter(pr, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(pr));
    return pr;
  }
  function attrib(g, pr, name, data, size, usage) {
    const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, data, usage || g.STATIC_DRAW);
    const l = g.getAttribLocation(pr, name); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, size, g.FLOAT, false, 0, 0);
    return b;
  }
  const glOpts = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false };
  /* the shared point look; no uniforms in the fragment stage, so precisions never clash */
  const DOT_FS = 'precision mediump float; varying vec3 vC; varying float vA;' +
    'void main(){ vec2 c=gl_PointCoord-0.5; float r=length(c); if(r>0.5) discard; float a=smoothstep(0.5,0.06,r)*vA; gl_FragColor=vec4(vC*a,a*0.5); }';

  const v3 = { sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] };
  function viewProj(eye, target, fovy, aspect, sx = 0, sy = 0) {
    const f = v3.norm(v3.sub(target, eye)), s = v3.norm(v3.cross(f, [0, 1, 0])), u = v3.cross(s, f);
    const V = [s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -v3.dot(s, eye), -v3.dot(u, eye), v3.dot(f, eye), 1];
    const n = .05, fa = 60, tf = 1 / Math.tan(fovy / 2);
    const P = [tf / aspect, 0, 0, 0, 0, tf, 0, 0, -sx, -sy, (fa + n) / (n - fa), -1, 0, 0, 2 * fa * n / (n - fa), 0];
    const M = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let sum = 0; for (let k = 0; k < 4; k++) sum += P[k * 4 + r] * V[c * 4 + k]; M[c * 4 + r] = sum; }
    return M;
  }
  function objectCam(w, h, eye, tgt, fovDeg) {
    const aspect = w / h, fov = fovDeg * Math.PI / 180;
    const f = aspect < .9 ? fov * (1 + (.9 - aspect) * .9) : fov;
    return { VP: viewProj(eye, tgt, f, aspect), uH: h / (2 * Math.tan(f / 2)) };
  }
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };
  return { clamp, lerp, ss, TAU, rng, kit, program, attrib, glOpts, DOT_FS, v3, viewProj, objectCam, visible };
})();

/* ZbsFx — the zbs.kz section effects ("приколюхи") as one mountable library. Canvas 2D, plain JS, no dependencies.

   ZbsFx.mount(host, canvas, textEl, id, opts) → { destroy() }
     host    — the element the effect lives in; the canvas is sized to it (CSS: canvas absolute, inset 0, 100%×100%)
     canvas  — a <canvas> inside host
     textEl  — a text block the effect should keep clear of (left column on wide screens, above on narrow ones),
               or null for none
     id      — 'sphere' (hero of the home page), 'surface' (storage), 'facets' (personal data, 22.11; was 'profile'),
               'ribbons' (payments, 22.11; was 'chip'), 'mesh' (information security), 'racks' (servers),
               'threads' (telecom), 'tunnel' (virtualisation, 22.11; was 'layers'; 'profile', 'chip', 'layers' remain),
               'flow' (data centres), 'field' (support); scroll decorations: 'traces', 'pixels', 'stairs',
               'cables', 'decrypt', 'defrag'. ('drops', 'print' are shelved.)
     opts    — { decor:true }  the effect fills its own box: no text block, no fade overlay (used on every FINAL page)
               { card:true }   inside a card of the solutions scene: compact sizes, size read from layout so the
                               card may be scaled by a transform, sideways travel of the card felt as sideways scroll
               { invert:true } ('pixels', 'stairs') the band at the END of a dark section: navy above, white below
               { hole:true }   ('pixels', 'stairs') the band INTO a dark section whose ground lies under the band:
                               navy cells are left see-through so that ground (glow, grain) shows in them
               { rows:4 }      ('pixels', 'stairs') rows of cells (default 6)
               { top:1 }       ('pixels') the first row starts this far below the box top, not on the bottom edge
               { sp:[[a,b],…], spMax } ('pixels') own scroll window: highest of the ramps (top at a·vh → +1 per b·vh), capped
               { light:canvas } with hole: the ground of the section ABOVE (light: paper + gradient; with invert: the
                               dark section's foot); the cells that are still that section are painted from it
               { spill:0.5 }   (20.11, Alexandr: the effects may reach past any invisible border) the canvas is larger than
                               its box by this share of the box's larger side on every side; the effect still lays itself
                               out in the box, but what it draws past the box's edge is shown, not cut off
               { anchors:() => ({ cols:[x…], target:x }) } ('traces') where the wiring leaves from (x of each block
                               of the section above, px from the box's left) and where it drops to (x of the next
                               heading); without it the lines start from three default points
               { theme:{…} } appearance only (09.11): colours, line weight, dot size, mono face — see TH below
   The effect reacts to the cursor, clicks/taps and scroll by itself (listeners on host and window) and pauses
   while off screen. Scroll decorations are scrubbed by their own position in the viewport: 0 while the box's top
   is at the bottom of the screen, 1 once it has risen to a quarter of the way down. */
(function () {
// ---- (12.11) GL2D — the effects that make thousands of drawing calls a frame draw through WebGL ----------------
// Inside the Claude Design canvas every call on a 2D canvas costs ~40 µs, and some effects make thousands a frame
// («Нити», «Кабели», «Стойки», «Дорожки», «Дефрагментация», «Профиль»), so they crawled there. Those (see GLFX in
// mount) draw through WebGL; the rest stay on the 2D canvas, where their few calls cost less than turning their
// thousands of dots and curves into triangles in JavaScript would. GL2D is a stand-in for the small part of the Canvas 2D API
// these effects use: the effects keep their drawing code, and GL2D turns their paths, strokes, rectangles and text
// into triangles collected over the whole frame and drawn with ONE WebGL call (a few more only where a clip or an
// image changes). How it stays faithful to Canvas 2D:
//   • painter's order and translucency: every fill or stroke gets its own depth, a little nearer than the one
//     before; the depth test lets a later shape cover an earlier one but stops a shape from painting the same
//     pixel twice — so a translucent stroke whose pieces overlap at its joints is blended once, as in Canvas 2D;
//   • edges: the canvas is multisampled; strokes thinner than a device pixel are drawn one pixel wide and fainter
//     in proportion, as Canvas 2D's coverage does;
//   • text: each character is rasterised once per font and colour into a texture and then stamped;
//   • clip(): the clip shape is written to the stencil buffer.
// Each such effect has its own WebGL context on its own canvas, so the browser shows its frame directly. (12.11, first
// take: one shared context for the whole page, each effect copying its corner onto its own canvas — that copy
// stalled the graphics pipeline once per effect per frame, and scrolling the solutions carousel juddered.) A browser
// keeps only ~16 WebGL contexts per page, so WebGL is used by at most GLMAX effects at once; past that, or if a
// context is lost, the effect falls back to a plain 2D canvas.
// Where WebGL is missing the effects get the plain 2D context, through a thin wrapper that understands the
// recorded paths below — nothing breaks, it is just slower inside the canvas viewer.
class P2D { // a Path2D that records its commands, so both GL2D and the plain 2D fallback can use it
  constructor() { this.c = []; this.r = null; }
  moveTo(x, y) { this.c.push(0, x, y); this.r = null; }
  lineTo(x, y) { this.c.push(1, x, y); this.r = null; }
  arc(x, y, rad, a0, a1, ccw) { this.c.push(2, x, y, rad, a0, a1, ccw ? 1 : 0); this.r = null; }
  rect(x, y, w, h) { this.c.push(3, x, y, w, h); this.r = null; }
  roundRect(x, y, w, h, rr) { this.c.push(4, x, y, w, h, Array.isArray(rr) ? rr[0] : (rr || 0)); this.r = null; }
  closePath() { this.c.push(5); this.r = null; }
  real() { // a native Path2D with the same commands, for the 2D fallback
    if (this.r) return this.r;
    const p = new window.Path2D(), c = this.c;
    for (let i = 0; i < c.length;) {
      const op = c[i++];
      if (op === 0) { p.moveTo(c[i], c[i + 1]); i += 2; }
      else if (op === 1) { p.lineTo(c[i], c[i + 1]); i += 2; }
      else if (op === 2) { p.arc(c[i], c[i + 1], c[i + 2], c[i + 3], c[i + 4], !!c[i + 5]); i += 6; }
      else if (op === 3) { p.rect(c[i], c[i + 1], c[i + 2], c[i + 3]); i += 4; }
      else if (op === 4) { if (p.roundRect) p.roundRect(c[i], c[i + 1], c[i + 2], c[i + 3], c[i + 4]); else p.rect(c[i], c[i + 1], c[i + 2], c[i + 3]); i += 5; }
      else p.closePath();
    }
    return this.r = p;
  }
}
const Path2D = P2D;
function plain2D(cv) { // the native 2D context, taught to take P2D paths
  const t = cv.getContext('2d'); if (!t) return null;
  // (19.11) called with no path, a method must get no argument at all: stroke(undefined) is an error in 2D
  const pathFn = k => (...a) => a.length && a[0] instanceof P2D ? t[k](a[0].real(), ...a.slice(1)) : a.length && a[0] !== undefined ? t[k](...a) : t[k]();
  const fill = pathFn('fill'), stroke = pathFn('stroke'), clip = pathFn('clip');
  return new Proxy(t, {
    get(o, k) { if (k === 'fill') return fill; if (k === 'stroke') return stroke; if (k === 'clip') return clip; const v = o[k]; return typeof v === 'function' ? v.bind(o) : v; },
    set(o, k, v) { o[k] = v; return true; }
  });
}
const GLCOL = new Map();
function glColor(s) { // CSS colour → [r, g, b, a] in 0..1
  let c = GLCOL.get(s); if (c) return c;
  let m;
  if (s[0] === '#') { const h = s.slice(1), v = h.length === 3 ? h.split('').map(q => q + q).join('') : h; c = [parseInt(v.slice(0, 2), 16) / 255, parseInt(v.slice(2, 4), 16) / 255, parseInt(v.slice(4, 6), 16) / 255, v.length >= 8 ? parseInt(v.slice(6, 8), 16) / 255 : 1]; }
  else if ((m = /rgba?\(([^)]+)\)/.exec(s))) { const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat); c = [p[0] / 255, p[1] / 255, p[2] / 255, p.length > 3 ? p[3] : 1]; }
  else if (s === 'transparent') c = [0, 0, 0, 0];
  else { const k = document.createElement('canvas').getContext('2d'); k.fillStyle = s; return GLCOL.set(s, glColor(k.fillStyle)).get(s); }
  if (GLCOL.size < 8000) GLCOL.set(s, c);
  return c;
}
let GLN = 0; const GLMAX = 12; // WebGL contexts made by the effects on this page, and the most allowed
function glCreate(c, onLost) {
  if (GLN >= GLMAX) return null;
  let gl = null;
  try { gl = c.getContext('webgl', { alpha:true, premultipliedAlpha:true, antialias:true, depth:true, stencil:true, preserveDrawingBuffer:false }); } catch (e) { gl = null; }
  if (!gl) return null;
  const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const pr = gl.createProgram();
  try {
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec3 p;attribute vec4 c;attribute vec2 u;uniform vec2 r;varying vec4 vc;varying vec2 vu;void main(){vc=c;vu=u;gl_Position=vec4(p.x/r.x*2.0-1.0,1.0-p.y/r.y*2.0,p.z,1.0);}'));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, 'precision mediump float;uniform sampler2D t;varying vec4 vc;varying vec2 vu;void main(){gl_FragColor=vu.x<0.0?vc:texture2D(t,vu)*vc;}'));
  } catch (e) { console.error(e); return null; }
  gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  const L = k => gl.getAttribLocation(pr, k), lp = L('p'), lc = L('c'), lu = L('u');
  gl.enableVertexAttribArray(lp); gl.vertexAttribPointer(lp, 3, gl.FLOAT, false, 36, 0);
  gl.enableVertexAttribArray(lc); gl.vertexAttribPointer(lc, 4, gl.FLOAT, false, 36, 12);
  gl.enableVertexAttribArray(lu); gl.vertexAttribPointer(lu, 2, gl.FLOAT, false, 36, 28);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.enable(gl.SCISSOR_TEST);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  // the text atlas is made on the first character drawn (none of the WebGL effects draws text today)
  const AT = document.createElement('canvas'); AT.width = 1; AT.height = 1;
  const atTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, atTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, AT);
  const R = { dead:false, c, gl, uR:gl.getUniformLocation(pr, 'r'), AT, ax:AT.getContext('2d'), atTex, glyphs:new Map(), atX:0, atY:0, atRow:0, atDirty:false, imgTex:new WeakMap(), V:new Float32Array(9 * 16384) };
  GLN++;
  c.addEventListener('webglcontextlost', e => { e.preventDefault(); if (R.dead) return; R.dead = true; GLN--; if (onLost) setTimeout(onLost, 0); });
  return R;
}
function makeGL2D(cv, onLost) {
  const R0 = glCreate(cv, onLost); if (!R0) return null;
  const gl = R0.gl, uR = R0.uR, SC = R0.c;
  // the vertex store (shared): x, y, depth, r, g, b, a (premultiplied), u, v
  let V = R0.V, nv = 0, zi = 0;
  const grow = need => { if (need > V.length) { let n = V.length; while (n < need) n *= 2; const nb = new Float32Array(n); nb.set(V.subarray(0, nv * 9)); V = R0.V = nb; } };
  let cr = 0, cg = 0, cb = 0, ca = 0, z = 0, gr = null;
  const vtx = (x, y, u, v) => {
    let r = cr, g = cg, b = cb, a = ca;
    if (gr) { const q = gr.at(x, y); a = q[3] * S.ga; r = q[0] * a; g = q[1] * a; b = q[2] * a; }
    const o = nv * 9; V[o] = x; V[o + 1] = y; V[o + 2] = z; V[o + 3] = r; V[o + 4] = g; V[o + 5] = b; V[o + 6] = a; V[o + 7] = u; V[o + 8] = v; nv++;
  };
  const tri = (ax_, ay, bx, by, qx, qy) => { if ((nv + 3) * 9 > V.length) grow((nv + 3) * 9); vtx(ax_, ay, -1, 0); vtx(bx, by, -1, 0); vtx(qx, qy, -1, 0); };
  const newShape = (style, alphaScale) => {
    zi++; z = 1 - zi / 524288; if (z < -0.999) { flush(); gl.clear(gl.DEPTH_BUFFER_BIT); zi = 1; z = 1 - zi / 524288; }
    if (style && typeof style === 'object' && style.at) { gr = style; ca = 1; return; }
    gr = null; const c = glColor(style); const a = c[3] * S.ga * (alphaScale === undefined ? 1 : alphaScale);
    cr = c[0] * a; cg = c[1] * a; cb = c[2] * a; ca = a;
  };
  const mkS = () => ({ a:1, b:0, c:0, d:1, e:0, f:0, fs:'#000', ss:'#000', lw:1, cap:'butt', join:'miter', ga:1, font:'10px sans-serif', ta:'start', tb:'alphabetic', clips:0 });
  let S = mkS(); const stack = [], clipList = [];
  let sub = [], cur = null;
  const scl = () => Math.sqrt(Math.abs(S.a * S.d - S.b * S.c)) || 1;
  const startSub = (x, y) => { cur = [x, y]; cur.closed = false; sub.push(cur); };
  const P = {
    moveTo(x, y) { startSub(S.a * x + S.c * y + S.e, S.b * x + S.d * y + S.f); },
    lineTo(x, y) { const X = S.a * x + S.c * y + S.e, Y = S.b * x + S.d * y + S.f; if (!cur) startSub(X, Y); else cur.push(X, Y); },
    arc(x, y, r, a0, a1, ccw) {
      let da = a1 - a0;
      if (!ccw) { if (da >= Math.PI * 2) da = Math.PI * 2; else if (da < 0) da = da % (Math.PI * 2) + Math.PI * 2; }
      else { if (da <= -Math.PI * 2) da = -Math.PI * 2; else if (da > 0) da = da % (Math.PI * 2) - Math.PI * 2; }
      const rd = r * scl(), step = rd > 0.6 ? 2 * Math.acos(Math.max(-1, 1 - 0.2 / rd)) : Math.PI / 2;
      const n = Math.max(4, Math.min(256, Math.ceil(Math.abs(da) / step)));
      for (let i = 0; i <= n; i++) {
        const a = a0 + da * i / n, ux = x + r * Math.cos(a), uy = y + r * Math.sin(a), X = S.a * ux + S.c * uy + S.e, Y = S.b * ux + S.d * uy + S.f;
        if (i === 0 && !cur) startSub(X, Y); else cur.push(X, Y);
      }
    },
    rect(x, y, w, h) { P.moveTo(x, y); P.lineTo(x + w, y); P.lineTo(x + w, y + h); P.lineTo(x, y + h); P.closePath(); },
    roundRect(x, y, w, h, rr) {
      let r = Array.isArray(rr) ? rr[0] : (rr || 0); r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
      if (!r) return P.rect(x, y, w, h);
      P.moveTo(x + r, y); P.lineTo(x + w - r, y); P.arc(x + w - r, y + r, r, -Math.PI / 2, 0); P.lineTo(x + w, y + h - r);
      P.arc(x + w - r, y + h - r, r, 0, Math.PI / 2); P.lineTo(x + r, y + h); P.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
      P.lineTo(x, y + r); P.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5); P.closePath();
    },
    closePath() { if (cur) { cur.closed = true; const x = cur[0], y = cur[1]; cur = null; startSub(x, y); } }
  };
  const replay = p => {
    const keep = sub, kc = cur; sub = []; cur = null;
    const c = p.c;
    for (let i = 0; i < c.length;) {
      const op = c[i++];
      if (op === 0) { P.moveTo(c[i], c[i + 1]); i += 2; } else if (op === 1) { P.lineTo(c[i], c[i + 1]); i += 2; }
      else if (op === 2) { P.arc(c[i], c[i + 1], c[i + 2], c[i + 3], c[i + 4], !!c[i + 5]); i += 6; }
      else if (op === 3) { P.rect(c[i], c[i + 1], c[i + 2], c[i + 3]); i += 4; }
      else if (op === 4) { P.roundRect(c[i], c[i + 1], c[i + 2], c[i + 3], c[i + 4]); i += 5; }
      else P.closePath();
    }
    const o = sub; sub = keep; cur = kc; return o;
  };
  const fillRing = s => {
    const n = s.length >> 1; if (n < 3) return;
    let sg = 0, conv = true, area = 0;
    for (let i = 0; i < n; i++) {
      const i1 = (i + 1) % n, i2 = (i + 2) % n;
      const cz = (s[2 * i1] - s[2 * i]) * (s[2 * i2 + 1] - s[2 * i1 + 1]) - (s[2 * i1 + 1] - s[2 * i + 1]) * (s[2 * i2] - s[2 * i1]);
      if (cz > 1e-9) { if (sg < 0) conv = false; sg = sg || 1; } else if (cz < -1e-9) { if (sg > 0) conv = false; sg = sg || -1; }
      area += s[2 * i] * s[2 * i1 + 1] - s[2 * i1] * s[2 * i + 1];
    }
    if (conv) { grow((nv + 3 * n) * 9); for (let i = 1; i < n - 1; i++) tri(s[0], s[1], s[2 * i], s[2 * i + 1], s[2 * i + 2], s[2 * i + 3]); return; }
    const idx = []; for (let i = 0; i < n; i++) idx.push(i);
    const ccw = area > 0, X = i => s[2 * i], Y = i => s[2 * i + 1];
    let guard = 0;
    while (idx.length > 3 && guard++ < 10000) {
      let cut = false;
      for (let k = 0; k < idx.length; k++) {
        const a = idx[(k + idx.length - 1) % idx.length], b = idx[k], c = idx[(k + 1) % idx.length];
        const cz = (X(b) - X(a)) * (Y(c) - Y(a)) - (Y(b) - Y(a)) * (X(c) - X(a));
        if (ccw ? cz <= 0 : cz >= 0) continue;
        let inside = false;
        for (const q of idx) {
          if (q === a || q === b || q === c) continue;
          const d1 = (X(b) - X(a)) * (Y(q) - Y(a)) - (Y(b) - Y(a)) * (X(q) - X(a)), d2 = (X(c) - X(b)) * (Y(q) - Y(b)) - (Y(c) - Y(b)) * (X(q) - X(b)), d3 = (X(a) - X(c)) * (Y(q) - Y(c)) - (Y(a) - Y(c)) * (X(q) - X(c));
          if (ccw ? (d1 > 0 && d2 > 0 && d3 > 0) : (d1 < 0 && d2 < 0 && d3 < 0)) { inside = true; break; }
        }
        if (inside) continue;
        tri(X(a), Y(a), X(b), Y(b), X(c), Y(c)); idx.splice(k, 1); cut = true; break;
      }
      if (!cut) break;
    }
    if (idx.length === 3) tri(X(idx[0]), Y(idx[0]), X(idx[1]), Y(idx[1]), X(idx[2]), Y(idx[2]));
  };
  const disc = (x, y, r) => { const n = Math.max(8, Math.min(48, Math.ceil(r * 2.2))); grow((nv + 3 * n) * 9); let px = x + r, py = y; for (let i = 1; i <= n; i++) { const a = i / n * Math.PI * 2, qx = x + r * Math.cos(a), qy = y + r * Math.sin(a); tri(x, y, px, py, qx, qy); px = qx; py = qy; } };
  const strokeSub = (s, hw) => {
    let n = s.length >> 1; if (n < 2) return;
    const closed = !!s.closed;
    const q = []; for (let i = 0; i < n; i++) { const x = s[2 * i], y = s[2 * i + 1]; const m = q.length; if (m && Math.abs(q[m - 2] - x) < 1e-4 && Math.abs(q[m - 1] - y) < 1e-4) continue; q.push(x, y); }
    if (closed && q.length > 4 && Math.abs(q[0] - q[q.length - 2]) < 1e-4 && Math.abs(q[1] - q[q.length - 1]) < 1e-4) q.length -= 2;
    n = q.length >> 1;
    if (n < 2) return; // zero-length subpaths draw nothing, as in Canvas 2D
    const segs = closed ? n : n - 1;
    grow((nv + segs * 18 + 64) * 9);
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % n;
      let ax_ = q[2 * i], ay = q[2 * i + 1], bx = q[2 * j], by = q[2 * j + 1];
      const dx = bx - ax_, dy = by - ay, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, nx = -uy * hw, ny = ux * hw;
      if (!closed && S.cap === 'square') { if (i === 0) { ax_ -= ux * hw; ay -= uy * hw; } if (i === segs - 1) { bx += ux * hw; by += uy * hw; } }
      tri(ax_ + nx, ay + ny, bx + nx, by + ny, bx - nx, by - ny); tri(ax_ + nx, ay + ny, bx - nx, by - ny, ax_ - nx, ay - ny);
    }
    const J = S.join;
    for (let k = closed ? 0 : 1; k < (closed ? n : n - 1); k++) {
      const i = (k - 1 + n) % n, j = (k + 1) % n, x = q[2 * k], y = q[2 * k + 1];
      if (J === 'round') { disc(x, y, hw); continue; }
      const d1x = x - q[2 * i], d1y = y - q[2 * i + 1], d2x = q[2 * j] - x, d2y = q[2 * j + 1] - y;
      const l1 = Math.hypot(d1x, d1y) || 1, l2 = Math.hypot(d2x, d2y) || 1;
      const n1x = -d1y / l1, n1y = d1x / l1, n2x = -d2y / l2, n2y = d2x / l2;
      const cz = d1x * d2y - d1y * d2x, sgn = cz > 0 ? -1 : 1;
      const ax_ = x + sgn * n1x * hw, ay = y + sgn * n1y * hw, bx = x + sgn * n2x * hw, by = y + sgn * n2y * hw;
      tri(x, y, ax_, ay, bx, by);
      if (J === 'miter') {
        const mx = n1x + n2x, my = n1y + n2y, ml = Math.hypot(mx, my);
        if (ml > 1e-6) { const cosH = ml / 2, len = hw / cosH; if (len / hw <= 10) { const px = x + sgn * mx / ml * len, py = y + sgn * my / ml * len; tri(ax_, ay, px, py, bx, by); } }
      }
    }
    if (!closed && S.cap === 'round') { disc(q[0], q[1], hw); disc(q[2 * n - 2], q[2 * n - 1], hw); }
  };
  // text: characters rasterised once into the shared atlas
  const AT = R0.AT, ax = R0.ax, glyphs = R0.glyphs, atTex = R0.atTex;
  let boundTex = atTex;
  const glyph = (text, font, color, ta, tb, R) => {
    const key = font + '|' + color + '|' + ta + '|' + tb + '|' + R + '|' + text;
    let g = glyphs.get(key); if (g) return g;
    if (AT.width < 2048) { AT.width = 2048; AT.height = 2048; }
    ax.setTransform(1, 0, 0, 1, 0, 0); ax.font = font; ax.textAlign = 'left'; ax.textBaseline = 'alphabetic';
    const m = ax.measureText(text), asc = Math.ceil(m.actualBoundingBoxAscent || 12) + 2, desc = Math.ceil(m.actualBoundingBoxDescent || 4) + 2;
    const lft = Math.ceil(m.actualBoundingBoxLeft || 0) + 2, wid = Math.ceil(Math.max(m.width, (m.actualBoundingBoxRight || 0))) + lft + 2;
    const pw = Math.ceil(wid * R) + 2, ph = Math.ceil((asc + desc) * R) + 2;
    if (R0.atX + pw > AT.width) { R0.atX = 0; R0.atY += R0.atRow + 1; R0.atRow = 0; }
    if (R0.atY + ph > AT.height) { glyphs.clear(); ax.setTransform(1, 0, 0, 1, 0, 0); ax.clearRect(0, 0, AT.width, AT.height); R0.atX = 0; R0.atY = 0; R0.atRow = 0; }
    ax.setTransform(R, 0, 0, R, R0.atX + 1 + lft * R, R0.atY + 1 + asc * R); ax.fillStyle = color; ax.fillText(text, 0, 0);
    let ox = lft; if (ta === 'center') ox += m.width / 2; else if (ta === 'right' || ta === 'end') ox += m.width;
    const fa = m.fontBoundingBoxAscent || m.actualBoundingBoxAscent || 8, fd = m.fontBoundingBoxDescent || m.actualBoundingBoxDescent || 2;
    let oy = asc; if (tb === 'middle') oy = asc - (fa - fd) / 2; else if (tb === 'top' || tb === 'hanging') oy = asc - fa; else if (tb === 'bottom' || tb === 'ideographic') oy = asc + fd;
    g = { u0:R0.atX / AT.width, v0:R0.atY / AT.height, u1:(R0.atX + pw) / AT.width, v1:(R0.atY + ph) / AT.height, w:pw / R, h:ph / R, ox:ox + 1 / R, oy:oy + 1 / R };
    R0.atX += pw + 1; R0.atRow = Math.max(R0.atRow, ph); R0.atDirty = true;
    glyphs.set(key, g); return g;
  };
  const useTex = t => { if (t !== boundTex) { flush(); gl.bindTexture(gl.TEXTURE_2D, t); boundTex = t; } };
  const quadTex = (x0, y0, x1, y1, u0, v0, u1, v1) => {
    const T = (x, y) => [S.a * x + S.c * y + S.e, S.b * x + S.d * y + S.f];
    const p0 = T(x0, y0), p1 = T(x1, y0), p2 = T(x1, y1), p3 = T(x0, y1);
    grow((nv + 6) * 9);
    vtx(p0[0], p0[1], u0, v0); vtx(p1[0], p1[1], u1, v0); vtx(p2[0], p2[1], u1, v1);
    vtx(p0[0], p0[1], u0, v0); vtx(p2[0], p2[1], u1, v1); vtx(p3[0], p3[1], u0, v1);
  };
  const imgTex = R0.imgTex;
  // this effect's corner of the shared canvas, and its state there
  let w0 = 1, h0 = 1;
  const drawClips = () => {
    gl.clear(gl.STENCIL_BUFFER_BIT);
    if (!clipList.length) { gl.disable(gl.STENCIL_TEST); return; }
    gl.enable(gl.STENCIL_TEST); gl.colorMask(false, false, false, false); gl.depthMask(false); gl.disable(gl.DEPTH_TEST);
    clipList.forEach((tris, lvl) => {
      gl.stencilFunc(gl.EQUAL, lvl, 0xff); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
      gl.bufferData(gl.ARRAY_BUFFER, tris, gl.STREAM_DRAW); gl.drawArrays(gl.TRIANGLES, 0, tris.length / 9);
    });
    gl.colorMask(true, true, true, true); gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
    gl.stencilFunc(gl.EQUAL, clipList.length, 0xff); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
  };
  function begin() { // claim the shared canvas for this frame: size, region, state, a clean slate
    w0 = Math.max(1, cv.width); h0 = Math.max(1, cv.height);
    const y0 = SC.height - h0;
    gl.viewport(0, y0, w0, h0); gl.scissor(0, y0, w0, h0); gl.uniform2f(uR, w0, h0);
    gl.bindTexture(gl.TEXTURE_2D, boundTex);
    gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clearStencil(0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    nv = 0; zi = 0; clipList.length = 0; S.clips = 0; stack.length = 0; gl.disable(gl.STENCIL_TEST);
  }
  function flush() {
    if (R0.dead || !nv) return;
    if (R0.atDirty && boundTex === atTex) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, AT); R0.atDirty = false; }
    gl.bufferData(gl.ARRAY_BUFFER, V.subarray(0, nv * 9), gl.STREAM_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, nv); nv = 0;
  }
  function present() { flush(); } // the browser shows this canvas's frame as it is
  const fillSubs = subs => { for (const s of subs) if (s.length > 4) fillRing(s); };
  class Grad { constructor(x0, y0, x1, y1) { this.x0 = x0; this.y0 = y0; this.dx = x1 - x0; this.dy = y1 - y0; this.st = []; this.m = null; }
    addColorStop(o, c) { this.st.push([o, glColor(c)]); this.st.sort((p, q) => p[0] - q[0]); }
    at(x, y) {
      const m = this.m, ux = m.ia * (x - m.e) + m.ic * (y - m.f), uy = m.ib * (x - m.e) + m.id * (y - m.f);
      const L2 = this.dx * this.dx + this.dy * this.dy || 1; let t = ((ux - this.x0) * this.dx + (uy - this.y0) * this.dy) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const st = this.st; if (!st.length) return [0, 0, 0, 0]; if (t <= st[0][0]) return st[0][1]; if (t >= st[st.length - 1][0]) return st[st.length - 1][1];
      for (let i = 1; i < st.length; i++) if (t <= st[i][0]) { const a = st[i - 1], b = st[i], k = (t - a[0]) / ((b[0] - a[0]) || 1); return a[1].map((v, n) => v + (b[1][n] - v) * k); }
      return st[st.length - 1][1];
    } }
  const ctx2 = {
    canvas:cv, isGL:true,
    get fillStyle() { return S.fs; }, set fillStyle(v) { S.fs = v; },
    get strokeStyle() { return S.ss; }, set strokeStyle(v) { S.ss = v; },
    get lineWidth() { return S.lw; }, set lineWidth(v) { if (v > 0) S.lw = v; },
    get lineCap() { return S.cap; }, set lineCap(v) { S.cap = v; },
    get lineJoin() { return S.join; }, set lineJoin(v) { S.join = v; },
    get globalAlpha() { return S.ga; }, set globalAlpha(v) { if (v >= 0 && v <= 1) S.ga = v; },
    get font() { return S.font; }, set font(v) { S.font = v; },
    get textAlign() { return S.ta; }, set textAlign(v) { S.ta = v; },
    get textBaseline() { return S.tb; }, set textBaseline(v) { S.tb = v; },
    setTransform(a, b, c, d, e, f) { S.a = a; S.b = b; S.c = c; S.d = d; S.e = e; S.f = f; },
    translate(x, y) { S.e += S.a * x + S.c * y; S.f += S.b * x + S.d * y; },
    scale(x, y) { S.a *= x; S.b *= x; S.c *= y; S.d *= y; },
    rotate(t) { const c = Math.cos(t), s = Math.sin(t), a = S.a, b = S.b; S.a = a * c + S.c * s; S.b = b * c + S.d * s; S.c = S.c * c - a * s; S.d = S.d * c - b * s; },
    save() { stack.push(Object.assign({}, S)); },
    restore() { const s = stack.pop(); if (!s) return; const had = S.clips; S = s; if (S.clips < had) { flush(); clipList.length = S.clips; drawClips(); } },
    beginPath() { sub = []; cur = null; },
    moveTo:P.moveTo, lineTo:P.lineTo, arc:P.arc, rect:P.rect, roundRect:P.roundRect, closePath:P.closePath,
    fill(p) { const subs = p instanceof P2D ? replay(p) : sub; newShape(S.fs); fillSubs(subs); },
    stroke(p) {
      const subs = p instanceof P2D ? replay(p) : sub; let w = S.lw * scl(), as = 1;
      if (w < 1) { as = w; w = 1; }
      newShape(S.ss, as); for (const s of subs) strokeSub(s, w / 2);
    },
    fillRect(x, y, w, h) {
      newShape(S.fs);
      const T = (px, py) => [S.a * px + S.c * py + S.e, S.b * px + S.d * py + S.f], a = T(x, y), b = T(x + w, y), c = T(x + w, y + h), d = T(x, y + h);
      tri(a[0], a[1], b[0], b[1], c[0], c[1]); tri(a[0], a[1], c[0], c[1], d[0], d[1]);
    },
    strokeRect(x, y, w, h) { const ks = sub, kc = cur; sub = []; cur = null; P.rect(x, y, w, h); ctx2.stroke(); sub = ks; cur = kc; },
    clearRect() { begin(); }, // effects clear only the whole canvas, at the start of a frame
    clip(p) {
      const subs = p instanceof P2D ? replay(p) : sub;
      flush(); const keepN = nv; newShape('#000'); fillSubs(subs);
      const tris = V.slice(keepN * 9, nv * 9); nv = keepN; zi--;
      clipList.push(tris); S.clips = clipList.length; drawClips();
    },
    fillText(text, x, y) {
      const R = Math.max(1, Math.min(4, scl() * 1.25)), rq = Math.round(R * 4) / 4;
      const g = glyph(String(text), S.font, S.fs, S.ta, S.tb, rq);
      useTex(atTex); newShape('#fff'); cr = cg = cb = ca = S.ga;
      quadTex(x - g.ox, y - g.oy, x - g.ox + g.w, y - g.oy + g.h, g.u0, g.v0, g.u1, g.v1);
    },
    drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh) {
      if (dx === undefined) { if (sw === undefined) { dx = sx; dy = sy; dw = img.width; dh = img.height; } else { dx = sx; dy = sy; dw = sw; dh = sh; } sx = 0; sy = 0; sw = img.width; sh = img.height; }
      let t = imgTex.get(img);
      if (!t) { t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.bindTexture(gl.TEXTURE_2D, boundTex); imgTex.set(img, t); }
      useTex(t); newShape('#fff'); cr = cg = cb = ca = S.ga;
      quadTex(dx, dy, dx + dw, dy + dh, sx / img.width, sy / img.height, (sx + sw) / img.width, (sy + sh) / img.height);
    },
    createLinearGradient(x0, y0, x1, y1) { const g = new Grad(x0, y0, x1, y1); const det = S.a * S.d - S.b * S.c || 1; g.m = { ia:S.d / det, ib:-S.b / det, ic:-S.c / det, id:S.a / det, e:S.e, f:S.f }; return g; },
    measureText(t) { ax.font = S.font; return ax.measureText(t); },
    flush() { if (!R0.dead) present(); },
    retex(img) { const t = imgTex.get(img); if (t) { gl.deleteTexture(t); imgTex.delete(img); if (boundTex === t) boundTex = atTex; } }
  };
  return ctx2;
}

'use strict';
function mount(host, cv, textEl, id, opts) {
// opts.card (05.11): the effect fills a card of a scroll scene — no text block, compact sizes, no fade, its
// size read from layout (the card may be scaled by a transform), and the card's travel felt as scroll
const card = !!(opts && opts.card);
// opts.decor (05.11): a decoration further down a page — fills its own box, no text block, no fade
const decor = !!(opts && opts.decor), boxed = card || decor;
// opts.reveal (05.11): the canvas lies over the next section and is see-through where it has opened
const reveal = !!(opts && opts.reveal);
// opts.invert (05.11): a square band at the END of a dark section — from navy above into the white section below
const invert = !!(opts && opts.invert);
// opts.hole (19.11, Alexandr): a band that ENTERS a dark section with a living ground (glow and grain) — the band
// paints only the light cells and the flashes and leaves the navy cells see-through, so the dark section's own ground,
// laid under the band, shows in the cubes. Timing as a plain divider (unlike a reveal, it covers no content)
const hole = !!(opts && opts.hole);
// opts.light (19.11, Alexandr): with hole, a canvas stretched over the band's box holding the light section's ground
// (paper + its gradient, opaque, low resolution); the light cells are painted from it instead of flat paper, so they
// read as part of the light section above. The page redraws it every frame
const LIGHT = hole && opts.light && opts.light.getContext ? opts.light : null;
// (20.11) opts.spill: OX is the margin (CSS px) by which the canvas reaches past its box on every side; the drawing's
// origin stays the box's top left, so every transform below carries + OX
const SPILL = opts && opts.spill || 0;
let OX = 0;
// (26.11, Alexandr: the section after a solution header is blue too, and the header's effect «simply ends natively at
// the bottom of the header, cutting nothing»; then: «think the ending over for every page — go by the effect itself, not
// by the content under it, which will still change») opts.end: the effect is not a field cut by the box any more. It
// ends by its own logic — its last row, its last thread, the tips of its ribbons, its front row of blocks — and that
// ending lies at least ENDM above the box's bottom, with room for the effect's own motion, so the box never cuts it.
// ENDB: the lowest an effect's ending may reach
const ENDO = !!(opts && opts.end) && !card;
// (26.11, Alexandr: «the home page has a gradient for this, but give it the same darkening under the content as the
// solution pages, so the text reads with ease») opts.dim: the darkening of the effect's pieces under the header's
// content (dimBuild) without the solution header's ending
const DIMO = !!(opts && opts.dim) && !card;
let ENDM = 0, ENDB = 0;
// (26.11, Alexandr: «I like how far below the content the effects end now; see that it is of that order on every page
// and every screen — not in pixels but in the composition, the way the gap from the bar to the title is measured in
// capital lines; and think what happens when the reader narrows the window and the logos wrap onto more lines»)
// ENDB is set from the header's own content and type, not from the box: the bottom of the text column (the last row
// of vendor logos, or the button where there are none) plus END_TTL title sizes (--ttl, read from the title). The box
// is a little taller than that (css: padding-bottom = END_TTL·--ttl + 40px), so ENDM is the room left for motion.
// Measured again on every resize: when the logos wrap, the header grows and the ending follows them down
const END_TTL = 1.1;
function endMeasure() {
  if (!ENDO) return;
  const hero = host.closest('.hero') || host.parentElement, col = hero && hero.querySelector('.hero__text'), h1 = hero && hero.querySelector('#h1');
  if (!col || !h1) { ENDM = clamp(H * 0.06, 28, 48); ENDB = H - ENDM; return; }
  // the title size is the page's --ttl (a probe as tall as it), not the title's own font size: on a phone a long title
  // is shrunk to fit its line, and the header's spacing (css) follows --ttl as well
  let pr = hero.querySelector(':scope > .fx-ttl');
  if (!pr) { pr = document.createElement('div'); pr.className = 'fx-ttl'; pr.setAttribute('aria-hidden', 'true'); pr.style.cssText = 'position:absolute;left:0;top:0;width:0;height:var(--ttl);visibility:hidden;pointer-events:none'; hero.appendChild(pr); }
  const hb = host.getBoundingClientRect(), cb = col.getBoundingClientRect().bottom - hb.top, ttl = pr.offsetHeight || parseFloat(getComputedStyle(h1).fontSize) || 48;
  ENDB = Math.min(H - 12, cb + (cur && cur.endK || END_TTL) * ttl); ENDM = H - ENDB;
}
const TAU = Math.PI * 2;
const CHUNKS = 8; // a merged drop wobbles as a soft body of this many liquid chunks
// drop count from the area the drops live in (px², CSS pixels). Calibrated on Alexandr's two references:
// ~272 000 px² (laptop browser window, narrow layout) → 6 drops; ~130 000 px² (phone) → 4 drops.
// A strictly constant density cannot hit both (45k vs 33k px² per drop), so the count grows as area^0.55:
// smooth, and a big monitor gets more drops but not proportionally more crowding
const DROPS_REF = 6, AREA_REF = 272000, AREA_EXP = 0.55;
const WOBBLE = 0.4; // how much of the impact the wobble keeps (1 = full strength)
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
// opts.theme (09.11): APPEARANCE ONLY — every colour, line weight, dot size and the monospace face of every effect
// is read from here, so each design direction styles the effects as its own; behaviour code is untouched.
//   ink     — the line/dot colour (was navy)          hot    — the activity colour (was blue)
//   ground  — the box fill; null = transparent (the section's own background shows through)
//   paper   — fill of solid objects drawn over lines (chip plate, rack tops, the ЦОД block, layer sheets, nodes)
//   paper2, paper3 — the two pale tints (rack sides, free squares)
//   inkGain, hotGain — multiply every ink / hot alpha (dark grounds want more)
//   weight  — multiplies every line width          dot — multiplies the main dot radii
//   mono    — the face of the text-based effects (profile, decrypt)
//   fade    — strength of the fade toward the text block (default: each effect's own; 0 = none, for live grounds)
const TH = Object.assign({ ink:'#122E56', hot:'#3B8EEB', ground:'#FFFFFF', paper:'#FFFFFF', paper2:'#EEF2F8', paper3:'#DCE3EE',
  inkGain:1, hotGain:1, weight:1, dot:1, mono:'"IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace' }, (opts && opts.theme) || {});
const MONO = TH.mono;
const C = { navy:TH.ink, blue:TH.hot, coral:'#FF8562', ground:TH.ground };
const LW = TH.weight, DT = TH.dot;
const rgbOf = hex => { const h = hex.replace('#', ''); const v = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)]; };
const INK = rgbOf(TH.ink).join(','), HOT = rgbOf(TH.hot).join(','), PAP = rgbOf(TH.paper);
const tc = new Map();
const tone = (base, gain, a) => { const k = base + a; let s = tc.get(k); if (!s) { s = `rgba(${base},${Math.min(1, +a * gain).toFixed(3)})`; if (tc.size < 4000) tc.set(k, s); } return s; };
const fxInk = a => tone(INK, TH.inkGain, a), fxHot = a => tone(HOT, TH.hotGain, a);
const mix = (t) => { const H2 = rgbOf(TH.hot); return `rgb(${PAP.map((p, i) => Math.round(p + (H2[i] - p) * t)).join(',')})`; };

// (12.11) the effects that make thousands of 2D calls a frame draw through WebGL; the rest stay on the 2D canvas
const GLFX = new Set(['threads', 'cables', 'racks', 'traces', 'defrag', 'chip', 'pixels', 'profile']);
let ctx = (GLFX.has(id) && makeGL2D(cv, () => toPlain())) || plain2D(cv);
// a lost WebGL context: the effect carries on, on a fresh 2D canvas in place of the old one
function toPlain() {
  if (dead) return;
  const n = document.createElement('canvas'); n.setAttribute('aria-hidden', 'true');
  cv.replaceWith(n); cv = n; ctx = plain2D(cv); lastSz = ''; resize(true);
}

let W = 1, H = 1, DPR = 1, mobile = false;
let tr = { l:0, t:0, r:0, b:0 };
const P = { px:0, py:0, sx:0, sy:0, inside:false, last:-1e9, speed:0, idle:true, seeded:false };
let time = 0;
let SP = 0; // how far the box has travelled up the viewport (scroll-driven effects)

/* ---------- concept 2: spring mesh with packets ---------- */
const Mesh = {
  id:'mesh', name:'Сеть',
  h1:'Инфраструктура, которая держит удар',
  desc:'Сетка узлов на пружинах. Курсор давит на сеть, по ней бегут пакеты, после возмущения она возвращается в форму. Клик пускает волну.',
  hint:'Наведите курсор · клик — волна · прокрутка — встряхнуть',
  fade:0.86, waves:[],
  resize() {
    const s = this.s = mobile ? 30 : 38;
    this.cols = Math.ceil(W / s) + 3; this.rows = Math.ceil(H / s) + 3;
    // in a card the net is a finished piece of netting: whole cells only, its last nodes its own edge (05.11)
    if (card) { this.cols = Math.max(3, Math.floor((W - 32) / s) + 1); this.rows = Math.max(3, Math.floor((H - 32) / s) + 1); }
    // (26.11, end) the net ends at its own last row: it starts a cell above the box, and its last row is the lowest
    // that clears ENDB with room for the pointer's push. The hem is straight at rest and gives like the rest of the net
    const hemmed = ENDO && !card;
    if (hemmed) this.rows = Math.floor((ENDB - 8 + s) / s) + 1; // (26.11) nearer the shared end line
    // (26.11) slid by less than a cell so the hem row lands on its line exactly, following it smoothly as it moves
    const ox = (W - (this.cols - 1) * s) / 2, oy = hemmed ? (ENDB - 8) - (this.rows - 1) * s : (H - (this.rows - 1) * s) / 2;
    const n = this.cols * this.rows;
    ['hx','hy','x','y','vx','vy','dsp','sx','sy','svx','svy','rx','ry'].forEach(k => this[k] = new Float32Array(n));
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
      const i = r * this.cols + c;
      this.hx[i] = this.x[i] = ox + c * s; this.hy[i] = this.y[i] = oy + r * s;
    }
    this.packets = [];
    const m = mobile ? 6 : 11;
    for (let k = 0; k < m; k++) this.packets.push(this.spawn(true));
    this.waves = [];
  },
  spawn(anywhere) {
    const hor = Math.random() < 0.6;
    const lines = hor ? this.rows : this.cols, len = hor ? this.cols : this.rows;
    const dir = Math.random() < 0.5 ? 1 : -1;
    return { hor, dir, len, line: 1 + ((Math.random() * (lines - 2)) | 0),
      pos: anywhere ? Math.random() * (len - 1) : (dir > 0 ? 0 : len - 1),
      sp: 1.6 + Math.random() * 2.4 };
  },
  node(p, k) { return p.hor ? p.line * this.cols + k : k * this.cols + p.line; },
  frame(dt) {
    const f = Math.min(3, dt * 60);
    const { hx, hy, x, y, vx, vy, dsp, cols, rows, sx, sy, svx, svy } = this;
    const n = hx.length;
    const Rt = P.idle ? (mobile ? 170 : 250) : (mobile ? 120 : 160);
    this.Rc = this.Rc ? this.Rc + (Rt - this.Rc) * Math.min(1, dt * 2) : Rt;
    const R = this.Rc, R2 = R * R, px = P.sx, py = P.sy;
    const str = (P.idle ? 1.15 : 1.5) + Math.min(1.5, P.speed * 0.03);
    const damp = Math.pow(0.87, f);
    for (const w of this.waves) { w.r += 620 * dt; w.life -= dt / 1.6; }
    this.waves = this.waves.filter(w => w.life > 0);
    for (let i = 0; i < n; i++) {
      let ax = (hx[i] - x[i]) * 0.05, ay = (hy[i] - y[i]) * 0.05;
      const dx = x[i] - px, dy = y[i] - py, d2 = dx * dx + dy * dy;
      if (d2 < R2 && d2 > 0.01) {
        const d = Math.sqrt(d2), q = 1 - d / R, p = q * q * str;
        ax += dx / d * p; ay += dy / d * p;
      }
      for (const w of this.waves) {
        const wx = hx[i] - w.x, wy = hy[i] - w.y, d = Math.hypot(wx, wy), g = Math.abs(d - w.r);
        if (g < 34 && d > 0.1) { const p = (1 - g / 34) * 1.0 * w.life; ax += wx / d * p; ay += wy / d * p; }
      }
      vx[i] = (vx[i] + ax * f) * damp; vy[i] = (vy[i] + ay * f) * damp;
      x[i] += vx[i] * f; y[i] += vy[i] * f;
      dsp[i] = Math.hypot(x[i] - hx[i], y[i] - hy[i]);
      // the scroll shake lives in its own offset field with the same spring: it moves the mesh but never
      // counts as displacement, so it doesn't light the mesh up
      svx[i] = (svx[i] - sx[i] * 0.05 * f) * damp; svy[i] = (svy[i] - sy[i] * 0.05 * f) * damp;
      sx[i] += svx[i] * f; sy[i] += svy[i] * f;
      this.rx[i] = x[i] + sx[i]; this.ry[i] = y[i] + sy[i];
    }
    const X = this.rx, Y = this.ry;
    const B = [new Path2D(), new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    const bucket = d => d < 1.2 ? 0 : d < 4 ? 1 : d < 9 ? 2 : d < 16 ? 3 : 4;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (c < cols - 1) { const j = i + 1, b = B[bucket(Math.max(dsp[i], dsp[j]))]; b.moveTo(X[i], Y[i]); b.lineTo(X[j], Y[j]); }
      if (r < rows - 1) { const j = i + cols, b = B[bucket(Math.max(dsp[i], dsp[j]))]; b.moveTo(X[i], Y[i]); b.lineTo(X[j], Y[j]); }
    }
    const st = [fxInk(0.085),fxInk(0.15),fxHot(0.30),fxHot(0.48),fxHot(0.72)];
    ctx.lineWidth = LW * (1);
    for (let k = 0; k < 5; k++) { ctx.strokeStyle = st[k]; ctx.stroke(B[k]); }
    const dots = new Path2D(), hot = new Path2D();
    for (let i = 0; i < n; i++) {
      if (dsp[i] > 3) { const rr = DT * (1.3 + Math.min(dsp[i], 24) * 0.07); hot.moveTo(X[i] + rr, Y[i]); hot.arc(X[i], Y[i], rr, 0, TAU); }
      else dots.rect(X[i] - 0.8 * DT, Y[i] - 0.8 * DT, 1.6 * DT, 1.6 * DT);
    }
    ctx.fillStyle = fxInk(0.22); ctx.fill(dots);
    ctx.fillStyle = C.blue; ctx.fill(hot);
    for (const p of this.packets) {
      if (!reduce) p.pos += p.dir * p.sp * dt;
      if (p.pos < 0 || p.pos > p.len - 1) { Object.assign(p, this.spawn(false)); continue; }
      const pt = u => {
        u = clamp(u, 0, p.len - 1);
        const a = Math.floor(u), b = Math.min(p.len - 1, a + 1), t = u - a;
        const ia = this.node(p, a), ib = this.node(p, b);
        return [X[ia] + (X[ib] - X[ia]) * t, Y[ia] + (Y[ib] - Y[ia]) * t];
      };
      const h = pt(p.pos), t1 = pt(p.pos - p.dir * 0.5), t2 = pt(p.pos - p.dir);
      ctx.strokeStyle = fxHot(0.35); ctx.lineWidth = LW * (1.6);
      ctx.beginPath(); ctx.moveTo(t2[0], t2[1]); ctx.lineTo(t1[0], t1[1]); ctx.lineTo(h[0], h[1]); ctx.stroke();
      ctx.fillStyle = C.blue; ctx.beginPath(); ctx.arc(h[0], h[1], 2.4, 0, TAU); ctx.fill();
    }
    ctx.lineWidth = LW * (1);
    if (card && this.waves.length) { // in a card the click's ring runs only over the net
      const { hx: gx, hy: gy, cols: gc, rows: gr } = this, last = gc * gr - 1;
      ctx.save(); ctx.beginPath(); ctx.rect(gx[0], gy[0], gx[last] - gx[0], gy[last] - gy[0]); ctx.clip();
    }
    for (const w of this.waves) {
      ctx.strokeStyle = fxHot((0.16 * w.life).toFixed(3));
      ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, TAU); ctx.stroke();
    }
    if (card && this.waves.length) ctx.restore();
  },
  scroll(d) {
    const { hx, hy, svy, svx } = this;
    const hits = [];
    for (let k = 0; k < 4; k++) hits.push({
      x: Math.random() * W, y: Math.random() * H,
      r: 70 + Math.random() * 190, s: (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random()),
      a: Math.random() * TAU
    });
    for (let i = 0; i < svy.length; i++) {
      let w = 0.35, sxx = 0;
      for (const h of hits) {
        const dx = hx[i] - h.x, dy = hy[i] - h.y, g = Math.exp(-(dx * dx + dy * dy) / (h.r * h.r)) * h.s;
        w += g; sxx += g * Math.cos(h.a);
      }
      w += (Math.random() - 0.5) * 0.5;
      svy[i] -= d * 0.09 * w; svx[i] += d * 0.05 * sxx;
    }
  },
  hscroll(d) {
    // sideways: the net is dragged along and its nodes lag behind the way it went, unevenly, then spring back
    const { hx, hy, svy, svx } = this;
    for (let i = 0; i < svx.length; i++) {
      const w = 0.7 + 0.3 * Math.sin(hy[i] * 0.021 + hx[i] * 0.004);
      svx[i] += d * 0.07 * w; svy[i] += d * 0.012 * Math.sin(hx[i] * 0.03 + hy[i] * 0.017);
    }
  },
  click(x, y) { this.waves.push({ x, y, r:0, life:1 }); if (this.waves.length > 4) this.waves.shift(); }
};

/* effect area to the right of (or below) the hero text */
function area() {
  if (boxed) return { x0:16, x1:W - 16, y0:20, y1:H - 20, cx:W / 2, cy:H / 2, S:Math.max(160, Math.min(W - 32, H - 40)) };
  if (mobile) {
    const y0 = tr.b + 28, y1 = H - 48;
    return { x0:16, x1:W - 16, y0, y1, cx:W / 2, cy:(y0 + y1) / 2, S:Math.max(200, Math.min(W - 32, y1 - y0)) };
  }
  const x0 = tr.r + 40, x1 = W - 32, y0 = H * 0.1, y1 = H * 0.9;
  return { x0, x1, y0, y1, cx:(x0 + x1) / 2, cy:H * 0.5, S:Math.max(260, Math.min(600, (x1 - x0) * 0.85, H * 0.82)) };
}

/* ---------- concept 4: threads of light bending around the cursor ---------- */
const Threads = {
  id:'threads', name:'Нити',
  h1:'Каналы данных, которые не рвутся',
  desc:'Нити света текут по полю и огибают курсор. Клик дёргает их, как струны: по нитям бежит волна и затухает.',
  hint:'Наведите курсор · клик — дёрнуть нити · прокрутка — встряхнуть',
  fade:0, // the bundle starts clear of the text, nothing to fade
  resize() {
    this.n = mobile ? 16 : 26; this.step = mobile ? 12 : 14;
    this.m = Math.ceil(W / this.step) + 3;
    // the threads are a bundle running between two connectors: they leave one port, spread out and gather into
    // the other, pinned at both (05.11 in the cards; 05.11 Alexandr: the same in the section itself)
    // opts.bleed (19.11, P17 hero of «Телекоммуникационное оборудование»): no connectors — the threads run from
    // past the left edge of the screen to past the right one, the shape of the first «Нити» (before 05.11). Their
    // pinned ends lie three steps off the screen, so nothing on screen is held. Cards keep the bundle.
    const wide = this.wide = !!(opts && opts.bleed) && !card;
    if (wide) { this.xL = -3 * this.step; this.m = Math.ceil(W / this.step) + 7; this.xs = this.step; }
    else { const ar = area(), a = card ? 30 : ar.x0 + 12, b = card ? W - 30 : ar.x1 - 12;
      this.xL = a; this.m = Math.ceil((b - a) / this.step) + 1; this.xs = (b - a) / (this.m - 1); }
    let y0 = mobile ? tr.b + 40 : H * 0.14, y1 = mobile ? H - 50 : H * 0.88;
    this.cy = (y0 + y1) / 2;
    // (19.11, hero) two more threads above and two below at the same spacing, so a shaken edge doesn't show where the
    // threads run out; the original threads keep their accents (io shifts the accent count)
    this.io = 0;
    if (wide) { const sp = (y1 - y0) / (this.n - 1); y0 -= 2 * sp; y1 += 2 * sp; this.n += 4; this.io = 2; }
    // (26.11, end) the bundle ends in its own lowest thread, which keeps clear of ENDB by its widest wave and a pluck
    if (ENDO) y1 = Math.min(y1, ENDB - 14); // (26.11) nearer the shared end line
    this.base = []; this.ph = []; this.amp = [];
    for (let i = 0; i < this.n; i++) {
      this.base.push(y0 + (y1 - y0) * i / (this.n - 1));
      this.ph.push(Math.random() * TAU); this.amp.push(6 + Math.random() * 12);
    }
    this.d = new Float32Array(this.n * this.m); this.v = new Float32Array(this.n * this.m);
    this.mx = new Float32Array(this.n);
    this.sh = 0; this.shv = 0; this.rings = [];
  },
  // (19.11) the page hitting its top: one soft pluck per gesture, the rest of the push swallowed (see draw()); the
  // impact also absorbs three quarters of the sway the fling itself gave the threads, so they settle instead of thrashing
  bump(d) {
    const now = performance.now() / 1000, fresh = !this.bt || now - this.bt > 0.3;
    this.bt = now;
    if (!fresh) return;
    const ls = this.ls, vin = ls && now - ls.t < 0.2 ? ls.v : 0, A = clamp(Math.max(vin, Math.abs(d) * 0.25) / 40, 0.15, 1);
    const { n, m, v } = this;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const k = i * m + j; v[k] = v[k] * 0.25 + A * 0.5 * (0.6 + 0.4 * Math.sin(j * 0.23 + i * 1.3)); }
  },
  env(x) { // 0 at the connectors, 1 across the middle — the bundle gathers into each port
    if (this.wide) return 1;
    const u = clamp((x - this.xL) / (this.xs * (this.m - 1)), 0, 1);
    return Math.pow(Math.sin(Math.PI * u), 0.6);
  },
  yb(i, x) {
    const t = time, e = this.env(x); x -= 90 * Math.tanh((this.sh || 0) / 90);
    const y = this.base[i] + Math.sin(x * 0.006 + t * 0.6 + this.ph[i]) * this.amp[i]
      + Math.sin(x * 0.013 - t * 0.9 + this.ph[i] * 2) * this.amp[i] * 0.4;
    return e === 1 ? y : this.cy + (y - this.cy) * e;
  },
  hscroll(d) {
    // sideways the threads are pulled along their own length: their bends keep their place on the screen,
    // slide back along the threads and catch up (a critically damped spring), the ripples on them sliding too
    this.sh += d * 0.8;
    const { n, m, v } = this;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) v[i * m + j] += d * 0.012 * Math.sin(j * 0.31 + i * 0.9);
  },
  frame(dt) {
    { const w = 3.2, x = this.sh, c = this.shv + w * x, e = Math.exp(-w * dt); this.sh = (x + c * dt) * e; this.shv = (this.shv - w * c * dt) * e; }
    const { n, m, step, d, v } = this;
    const R = mobile ? 90 : 130, R2 = R * R, px = P.sx, py = P.sy;
    const str = P.idle ? 0.5 : 1.1 + Math.min(1, P.speed * 0.02);
    const f = Math.min(3, dt * 60), steps = Math.max(1, Math.ceil(f)), sf = f / steps;
    const rings = this.rings = (this.rings || []).filter(g => (g.r += 900 * dt) < g.far + 80);
    for (let s = 0; s < steps; s++) {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < m; j++) {
          const k = i * m + j, x = this.xL + j * this.xs;
          if (j === 0 || j === m - 1) { d[k] = 0; v[k] = 0; continue; }
          const y = this.yb(i, x) + d[k];
          let a = -d[k] * 0.02;
          const l = j > 0 ? d[k - 1] : 0, r = j < m - 1 ? d[k + 1] : 0;
          a += (l + r - 2 * d[k]) * 0.22;
          const dx = x - px, dy = y - py, dd = dx * dx + dy * dy;
          if (dd < R2) { const q = 1 - Math.sqrt(dd) / R; a += (dy >= 0 ? 1 : -1) * q * q * str * 2.4; }
          v[k] = (v[k] + a * sf) * Math.pow(0.9, sf);
        }
        for (let j = 0; j < m; j++) { const k = i * m + j; d[k] += v[k] * sf; }
      }
    }
    ctx.lineWidth = LW * (1);
    for (let i = 0; i < n; i++) {
      let mx = 0;
      ctx.beginPath();
      for (let j = 0; j < m; j++) {
        const k = i * m + j, x = this.xL + j * this.xs, yb = this.yb(i, x), rg = this.rings.length ? this.ring(x, yb) : 0;
        const y = yb + (d[k] + rg) * this.env(x);
        const ad = Math.abs(d[k] + rg); if (ad > mx) mx = ad;
        if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      this.mx[i] += (mx - this.mx[i]) * 0.2;
      const e = clamp(this.mx[i] / 18, 0, 1), accent = (i - this.io + 6) % 6 === 2;
      ctx.strokeStyle = e > 0.08
        ? fxHot((0.22 + 0.55 * e).toFixed(3))
        : accent ? fxHot(0.30) : fxInk(0.17);
      ctx.lineWidth = LW * (accent || e > 0.3 ? 1.4 : 1);
      ctx.stroke();
    }
    if (!this.wide) { // the two connectors the bundle runs between
      const xr = this.xL + this.xs * (m - 1), hh = 9;
      ctx.fillStyle = TH.paper; ctx.strokeStyle = fxInk(0.55); ctx.lineWidth = LW * (1.4);
      for (const [x0, x1] of [[this.xL - 10, this.xL + 1], [xr - 1, xr + 10]]) { ctx.fillRect(x0, this.cy - hh, x1 - x0, hh * 2); ctx.strokeRect(x0, this.cy - hh, x1 - x0, hh * 2); }
    }
  },
  scroll(d) {
    const { n, m, v } = this;
    { const now = performance.now() / 1000, ls = this.ls, keep = ls && now - ls.t < 0.2 ? ls.v * 0.8 : 0; this.ls = { v:Math.max(Math.abs(d), keep), t:now }; }
    // (19.11) a fling no longer piles kick on kick without end: the scroll can drive a thread point up to 4 px/frame
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++)
      v[i * m + j] = clamp(v[i * m + j] - d * 0.06 * (0.6 + 0.4 * Math.sin(j * 0.23 + i * 1.3)), -4, 4);
  },
  ring(x, y) { // the click rings' swell at a point of a thread, px (one full sine cycle 150 px wide, up first)
    let o = 0;
    for (const g of this.rings) {
      const sg = Math.hypot(x - g.x, y - g.y) - g.r, w = 75;
      if (sg > -w && sg < w) o -= Math.sin(Math.PI * sg / w) * 0.5 * (1 + Math.cos(Math.PI * sg / w)) * 30 * (1 - 0.6 * g.r / g.far) * Math.min(1, g.r / 120);
    }
    return o;
  },
  click(cx, cy) {
    // (19.11) besides the pluck under the click, a ring runs out from the click across the whole effect: where its
    // front crosses a thread, the thread makes one smooth swell, up then down (drawn over the simulation, see ring())
    const far = Math.max(Math.hypot(cx, cy), Math.hypot(W - cx, cy), Math.hypot(cx, H - cy), Math.hypot(W - cx, H - cy));
    this.rings.push({ x:cx, y:cy, r:0, far }); if (this.rings.length > 3) this.rings.shift();
    const { n, m, v } = this;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const x = this.xL + j * this.xs, y = this.yb(i, x) + this.d[i * m + j], dy = y - cy;
      if (Math.abs(dy) > 140) continue;
      v[i * m + j] += (dy >= 0 ? 1 : -1) * 10 * Math.exp(-(((x - cx) / 70) ** 2)) * (1 - Math.abs(dy) / 140);
    }
  }
};

/* ---------- concept 6: jelly dot sphere (pseudo-3D) ---------- */
const Sphere = {
  id:'sphere', name:'Сфера',
  h1:'Гибкая защита для сложной инфраструктуры',
  desc:'Сфера из точек, псевдо-3D без движка. Поверхность упруго выгибается к курсору, как желе, и возвращается. Если провести по ней курсором, она раскручивается, потом замедляется до обычной скорости, но продолжает вращаться в новую сторону. Клик пускает по поверхности волну из точки, куда кликнули.',
  hint:'Наведите курсор на сферу · клик — волна от точки · прокрутка — встряхнуть',
  fade:0.86, yaw:0, pitch:0, auto:0,
  drag:true, // (20.11) a finger dragged over it acts as the cursor does (see touchAt)
  resize() {
    // (05.11, Alexandr) the dots keep one density whatever the sphere's size: their number follows the sphere's
    // area (∝ radius²), calibrated on the phone sphere (~520 dots at a radius of ~136 px)
    // opts.place (10.11, P17 home hero): the page decides where the sphere sits and how big it is — { cx, cy, R } in px
    const pl = opts && opts.place ? opts.place(W, H) : null;
    const a = area(), Rs = pl ? pl.R : a.S * 0.38;
    const N = this.N = clamp(Math.round(0.028 * Rs * Rs), 300, pl ? 6000 : 3200);
    if (!this.u || this.u.length !== N * 3) {
      this.u = new Float32Array(N * 3); this.b = new Float32Array(N); this.bv = new Float32Array(N);
      this.px = new Float32Array(N); this.py = new Float32Array(N); this.pz = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const y = 1 - 2 * (i + 0.5) / N, r = Math.sqrt(1 - y * y), th = i * 2.399963;
        this.u[i * 3] = Math.cos(th) * r; this.u[i * 3 + 1] = y; this.u[i * 3 + 2] = Math.sin(th) * r;
      }
    }
    this.cx = pl ? pl.cx : a.cx; this.cy = pl ? pl.cy : a.cy; this.Rs = Rs;
    // (10.11) warm weather: three soft patches drift over the surface and breathe in and out; where one is strong the
    // dots turn the hot colour (yellow on blueprint) without any cursor. Each has its own slow orbit in the sphere's
    // own frame, so it rides the spin and also crawls across the surface
    if (!this.heat) this.heat = [0, 1, 2].map(k => ({ p1:Math.random() * TAU, p2:Math.random() * TAU, p3:Math.random() * TAU,
      w1:0.05 + 0.03 * k, w2:0.09 + 0.04 * k, w3:0.16 + 0.05 * k, x:0, y:0, z:0, s:0 }));
    this.t = this.t || 0; this.nextWave = this.nextWave || 1.2;
  },
  frame(dt) {
    // the page may move the sphere (layout settling, fonts loading): follow its placement every frame
    if (opts && opts.place) { const pl = opts.place(W, H); if (pl) { this.cx = pl.cx; this.cy = pl.cy; this.Rs = pl.R; } }
    this.t += dt;
    for (const h of this.heat) {
      const lat = 0.75 * Math.sin(this.t * h.w1 + h.p1), lon = this.t * h.w2 + h.p2, cl = Math.cos(lat);
      h.x = cl * Math.cos(lon); h.y = Math.sin(lat); h.z = cl * Math.sin(lon);
      h.s = reduce ? 0.6 : 0.5 + 0.5 * Math.sin(this.t * h.w3 + h.p3);
    }
    // (10.11) now and then a wave starts by itself from a point on the visible side, like a click nobody made
    if (!reduce && (this.nextWave -= dt) <= 0) {
      this.nextWave = 2.4 + Math.random() * 2.6;
      const cand = [];
      for (let i = 0; i < this.N; i += 7) if (this.pz[i] < -0.35) cand.push(i);
      if (cand.length) {
        const j = cand[(Math.random() * cand.length) | 0], u0 = this.u;
        this.waves = this.waves || [];
        this.waves.push({ ux:u0[j * 3], uy:u0[j * 3 + 1], uz:u0[j * 3 + 2], t:0, amp:0.75 });
        if (this.waves.length > 4) this.waves.shift();
      }
    }
    const { N, u, b, bv, Rs } = this, f = Math.min(3, dt * 60);
    const HE = this.heat;
    const ny = clamp((P.sy - this.cy) / (Rs * 2), -1, 1);
    const k = reduce ? 1 : Math.min(1, dt * 3);
    // (10.11) the big placed sphere fills most of the hero, so the hand is always over it: it tilts and spins far
    // less from the cursor, or the whole screen swims
    const big = !!(opts && opts.place);
    this.pitch += (ny * (big ? 0.16 : 0.5) - this.pitch) * k;
    if (this.spin === undefined) this.spin = 0.18;
    const pdx = this.lpx === undefined ? 0 : clamp(P.px - this.lpx, -40, 40);
    this.lpx = P.px;
    if (!P.idle && Math.hypot(P.px - this.cx, P.py - this.cy) < Rs * 1.8) this.spin = big ? clamp(this.spin + pdx * 0.0025, -0.8, 0.8) : clamp(this.spin + pdx * 0.012, -4, 4);
    const cruise = reduce ? 0 : 0.18, dir = this.spin >= 0 ? 1 : -1;
    this.spin += (dir * cruise - this.spin) * Math.min(1, dt * (big ? 1.4 : 0.8));
    this.yaw += this.spin * dt;
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const sig = Rs * 0.42, gain = P.idle ? 0.16 : 0.3, D = 3.2;
    this.waves = (this.waves || []).filter(w => (w.t += dt) < 1.0);
    const back = new Path2D(), F = [new Path2D(), new Path2D(), new Path2D()], hot = new Path2D(), warm = new Path2D();
    for (let i = 0; i < N; i++) {
      const ux = u[i * 3], uy = u[i * 3 + 1], uz = u[i * 3 + 2];
      const x1 = ux * cy - uz * sy, z1 = ux * sy + uz * cy;
      const y2 = uy * cp + z1 * sp, z2 = -uy * sp + z1 * cp;
      let tgt = 0;
      if (z2 < 0.15) {
        const p0 = D / (D + z2), sx0 = this.cx + x1 * Rs * p0, sy0 = this.cy - y2 * Rs * p0;
        const dd = Math.hypot(sx0 - P.sx, sy0 - P.sy);
        tgt = gain * Math.exp(-((dd / sig) ** 2)) * clamp(0.15 - z2, 0, 1);
      }
      for (const w of this.waves) {
        // angular distance from the clicked point; the ring travels to the far side in ~1.6 s
        const ang = Math.acos(clamp(ux * w.ux + uy * w.uy + uz * w.uz, -1, 1));
        const g = Math.abs(ang - w.t * 4.2), life = 1 - w.t / 1.0;
        if (g < 0.35) bv[i] += (1 - g / 0.35) * 0.012 * (w.amp || 1) * life * life * f;
      }
      bv[i] = (bv[i] + (tgt - b[i]) * 0.07 * f) * Math.pow(0.88, f);
      b[i] += bv[i] * f;
      const s = 1 + b[i], X = x1 * s, Y = y2 * s, Z = z2 * s, p = D / (D + Z);
      const sx = this.cx + X * Rs * p, sy2 = this.cy - Y * Rs * p;
      this.px[i] = sx; this.py[i] = sy2; this.pz[i] = Z;
      if (Z > 0) { back.rect(sx - 0.6 * DT, sy2 - 0.6 * DT, 1.2 * DT, 1.2 * DT); continue; }
      let heat = 0;
      for (let k = 0; k < 3; k++) { const h = HE[k], c = ux * h.x + uy * h.y + uz * h.z; if (c > 0.8) heat = Math.max(heat, h.s * Math.exp(-(1 - c) * 22)); }
      const front = clamp(-Z, 0, 1), rr = DT * Math.max(0.5, 0.9 + 1.5 * front + b[i] * 4 + heat * 0.5);
      const tgtPath = (b[i] > 0.035 || heat > 0.6) ? hot : heat > 0.3 ? warm : F[front < 0.35 ? 0 : front < 0.7 ? 1 : 2];
      tgtPath.moveTo(sx + rr, sy2); tgtPath.arc(sx, sy2, rr, 0, TAU);
    }
    ctx.fillStyle = fxInk(0.13); ctx.fill(back);
    const fc = [fxInk(0.32),fxInk(0.55),fxInk(0.82)];
    for (let q = 0; q < 3; q++) { ctx.fillStyle = fc[q]; ctx.fill(F[q]); }
    ctx.fillStyle = fxHot(0.55); ctx.fill(warm);
    ctx.fillStyle = C.blue; ctx.fill(hot);
  },
  scroll(d) {
    const { u, bv, N } = this;
    for (let i = 0; i < N; i++) bv[i] += d * 0.00028 * u[i * 3 + 1] + Math.abs(d) * 0.00008 * (1 - Math.abs(u[i * 3 + 1]));
  },
  click(x, y) {
    // the visible point nearest to the click is where the wave starts
    let best = -1, bd = Infinity;
    for (let i = 0; i < this.N; i++) {
      if (this.pz[i] > 0.05) continue;
      const d = Math.hypot(this.px[i] - x, this.py[i] - y);
      if (d < bd) { bd = d; best = i; }
    }
    if (best < 0) return;
    const u = this.u;
    this.waves.push({ ux:u[best * 3], uy:u[best * 3 + 1], uz:u[best * 3 + 2], t:0 });
    if (this.waves.length > 4) this.waves.shift();
  }
};

/* ---------- concept: rippling dot surface (pseudo-3D plane) ---------- */
const Surface = {
  id:'surface', name:'Поверхность',
  h1:'Вся сложность — под поверхностью',
  desc:'Плоскость из точек в перспективе, псевдо-3D без движка. Курсор ведёт по ней, как пальцем по воде: расходятся волны, гребни подсвечиваются синим. Клик роняет каплю.',
  hint:'Ведите курсором по поверхности · клик — капля · прокрутка — встряхнуть',
  fade:0.86,
  resize() {
    // opts.bleed (10.11, P17 hero of «Системы хранения данных»): the sheet runs past the box on the left, the right and
    // the top, so none of its edges shows: it is wide enough that even its far rows overhang both sides, it reaches
    // further back, its far rows sit above the box's top and fade out into the distance
    const bleed = this.bleed = !!(opts && opts.bleed) && !card;
    // (12.11, Alexandr) everything done for the hero's motion and yellowing — the slow swells, the two-state yellow,
    // the calm hand, the drop and its rings — holds for the card of the solutions scene too; only the sheet's
    // geometry (no visible edges) stays the hero's own. 'wet' marks that shared behaviour, 'bleed' the geometry.
    // fi/fk scale the swells' and the drop's sizes in grid cells to the card's smaller grid, so they look the same
    // there relative to what is seen
    const wet = this.wet = bleed || card;
    this.fi = card ? 2 : 1; this.fk = card ? 1.5 : 1;
    const ar = area();
    this.cx = ar.cx; this.F = (ar.x1 - ar.x0) * 0.62;
    this.z0 = 1.15; this.z1 = bleed ? 5.2 : 3.6; this.camH = 0.85;
    // half-width of the sheet in plane units: 1.6 as designed; with bleed, enough that the far row overhangs by 12%
    this.xr = bleed ? Math.max(1.6, 1.12 * (W / 2) * this.z1 / this.F) : 1.6;
    const nx = this.nx = Math.round((mobile ? 40 : 64) * (bleed ? Math.min(3.2, this.xr / 1.6) : 1)), nz = this.nz = (mobile ? 26 : 38) + (bleed ? 14 : 0), n = nx * nz;
    this.h = new Float32Array(n); this.v = new Float32Array(n); this.t = new Float32Array(n);
    this.rx = new Float32Array(n); this.ry = new Float32Array(n); this.heat = new Float32Array(n); this.hs = new Float32Array(n);
    // (12.11, wet) a click's waves live in a water of their own (see frame)
    this.h2 = new Float32Array(wet ? n : 0); this.v2 = new Float32Array(wet ? n : 0); this.t2 = new Float32Array(wet ? n : 0);
    // (12.11, bleed) the click's water is open at its edges: a soft band along the sides and the far edge (all off
    // screen) and a thin one along the near edge swallows the rings that reach them, so they leave the sheet instead
    // of bouncing back and rippling on for seconds. In the card, whose pool shows all its edges, the band is narrow,
    // so a ring fades out as it reaches the pool's rim
    this.sp = new Float32Array(wet ? n : 0);
    const sb = bleed ? 16 : 4, sn = bleed ? 3 : 2;
    if (wet) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const e = Math.min(i / sb, (nx - 1 - i) / sb, (nz - 1 - k) / sb, k / sn, 1);
      this.sp[k * nx + i] = 0.04 * (1 - e) * (1 - e);
    }
    // in a card the whole sheet fits: its near edge stops short of the card's sides, so it reads as a pool
    if (card) this.F = Math.min(this.F, (W / 2 - 18) * this.z0 / 1.6);
    this.hin = 0; this.hprev = 0;
    this.hz = ar.y0 + (ar.y1 - ar.y0) * 0.08 - this.camH * this.F / this.z1 * 0.0;
    let top = bleed ? -H * 0.04 : ar.y0 + (ar.y1 - ar.y0) * 0.12, bottom = ar.y1 - (ar.y1 - ar.y0) * 0.04;
    // (26.11, end) the sheet ends in its own near row, riding the swells; it stays clear of ENDB by the swells' reach
    // (26.11, Alexandr: «a little lower — it ends right where the logos do») the sheet's near edge at the end band
    if (ENDO && bleed) bottom = ENDB - 16;
    // in a card the narrower sheet is shortened in the same proportion and centred, so its rows stay as close
    // as in the section instead of stretching over the card's height (05.11)
    if (card) { const F0 = (ar.x1 - ar.x0) * 0.62, k = this.F / F0, mid = (top + bottom) / 2, hh = (bottom - top) * k / 2; top = mid - hh; bottom = mid + hh; }
    const yTop = this.camH * this.F / this.z1, yBot = this.camH * this.F / this.z0;
    this.sc = (bottom - top) / (yBot - yTop); this.hz = top - yTop * this.sc;
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const j = k * nx + i, z = this.z0 + (this.z1 - this.z0) * k / (nz - 1), x = (i / (nx - 1) - 0.5) * 2 * this.xr;
      this.rx[j] = this.cx + x * this.F / z; this.ry[j] = this.hz + this.camH * this.F / z * this.sc;
    }
  },
  drop(px, py, amt, rad, into) {
    const { rx, ry } = this, v = into || this.v, sm = this.wet;
    for (let j = 0; j < v.length; j++) {
      const dx = rx[j] - px, dy = (ry[j] - py) * 1.6, d2 = dx * dx + dy * dy;
      if (d2 < rad * rad) {
        // (12.11, bleed) a smooth, rounded push instead of a cone: the cone's sharp tip started the dot-to-dot buzz
        let w = 1 - Math.sqrt(d2) / rad; if (sm) w = w * w * (3 - 2 * w);
        v[j] -= amt * w;
      }
    }
  },
  frame(dt) {
    const { nx, nz, h, v, t, rx, ry } = this, n = h.length;
    const f = Math.min(3, dt * 60), steps = Math.max(1, Math.ceil(f)), sf = f / steps;
    if (card) this.slosh();
    // (12.11, bleed) the hand stirs harder and wider, so more of the sheet around it turns yellow
    const hb = this.wet ? 1.2 : 1, hr = this.wet ? 1.15 : 1;
    if (!P.idle) this.drop(P.sx, P.sy, (0.004 + Math.min(0.02, P.speed * 0.0012)) * f * hb, (mobile ? 50 : 70) * hr);
    else this.drop(P.sx, P.sy, 0.0018 * f * hb, (mobile ? 40 : 55) * hr);
    // (12.11, bleed, second take) the water is never still, but it is calm: two long swells roll slowly through the
    // sheet (periods of ~13 s and ~18 s), lifting it high and letting it down. They are drawn on top of the simulated
    // water, not fed into it, so they stay slow and smooth; their crests warm to yellow, slowly, band by band
    this.st = (this.st || 0) + (reduce ? 0 : dt);
    // (12.11, bleed) the water is stepped twice: the hand's water as before, and a second, separate water that only
    // a click disturbs. (12.11, third take) A click used to push the water down at a speed; with the hand's thick,
    // viscous water that only made a dent that spread out and sank away — it was felt as a press at the point and
    // nothing more. Now a click shapes the water itself like a drop does: a hollow with a raised rim around it
    // (see hat), in a water that hardly loses its motion (0.999 a frame) and is barely pulled back to rest (0.001),
    // so the hollow splits into rings that run across the whole hero, yellow on their crests, and leave it through
    // the open edges. (12.11, fourth take) The first drop was narrow and fell into thin water (viscosity 0.03): its
    // finest ripples, a few dots wide, trailed behind the rings and tangled the dots — "the dots go crazy". Now the
    // drop is wide and smooth (it starts long waves only) and the water a little thicker (0.25), which smothers
    // the dot-wide ripples while the long rings run on. The hand cannot be given the same water: under a
    // hand that keeps pressing, it sinks and buzzes. Both are drawn as one surface
    const step = (h, v, t, keep, mass, vc, hc, sp, vis) => {
      for (let s = 0; s < steps; s++) {
        for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
          const j = k * nx + i;
          const a = (i > 0 ? h[j - 1] : h[j]) + (i < nx - 1 ? h[j + 1] : h[j]) + (k > 0 ? h[j - nx] : h[j]) + (k < nz - 1 ? h[j + nx] : h[j]);
          // (05.11) a touch of viscosity: a dot moving against its neighbours is slowed, so the finest ripple —
          // the dot-to-dot chatter that used to build up and buzz — dies out, while the long waves keep going
          const b = (i > 0 ? v[j - 1] : v[j]) + (i < nx - 1 ? v[j + 1] : v[j]) + (k > 0 ? v[j - nx] : v[j]) + (k < nz - 1 ? v[j + nx] : v[j]);
          t[j] = (a / 4 - h[j]) * 0.5 - h[j] * mass + (b / 4 - v[j]) * vis;
        }
        const damp = Math.pow(keep, sf);
        // the water can never be thrown out of shape: speed and height saturate softly,
        // so taps and fling-scrolls on a phone pile up into bigger waves but never tear the surface apart
        for (let j = 0; j < n; j++) {
          v[j] = clamp((v[j] + t[j] * sf) * damp * (sp ? 1 - sp[j] * sf : 1), -vc, vc);
          h[j] = hc * Math.tanh((h[j] + v[j] * sf) / hc);
        }
      }
    };
    step(h, v, t, 0.975, 0.015, 0.03, 0.13, null, this.wet ? 0.6 : 0.35);
    if (this.wet) step(this.h2, this.v2, this.t2, 0.999, 0.001, 0.4, 0.5, this.sp, 0.25);
    const G = [new Path2D(), new Path2D(), new Path2D()], hot = new Path2D(), low = new Path2D();
    const far = [new Path2D(), new Path2D(), new Path2D()], warm = new Path2D(), bleed = this.bleed, wet = this.wet, fi = this.fi, fk = this.fk;
    // (10.11, bleed) the hand warms the water: wherever the sheet is disturbed — the hollow under the hand, the rings
    // running out of it, the crests — the dots turn yellow. (12.11) Only two states, the plain dot or full yellow, no
    // half-tones (they read as grey); and the warmth is held: it rises at once and fades slowly, so a dot near the
    // threshold no longer flickers between the two
    const HT = this.heat, cool = Math.pow(0.93, f);
    // (12.11, bleed) what is drawn is the water seen through a short low-pass: the simulation's finest mode swings sign
    // from one frame to the next, and drawn as is it reads as a buzz under the hand. The drawn height follows the
    // simulated one within a few frames, so waves keep their shape but the frame-to-frame flutter is gone. The click's water
    // has no such flutter and is drawn as it is, so its rings stay sharp, but through a soft limiter (0.04·tanh):
    // near the drop the water rises and falls so far that neighbouring rows of dots would cross and tangle; the
    // limiter keeps the hollow and the first rings deep but never past the point where rows cross, and leaves the
    // farther, lower rings as they are
    const HS = this.hs, lp = Math.min(1, 0.2 * f);
    for (let k = 0; k < nz; k++) {
      const depth = 1 - k / (nz - 1), z = this.z0 + (this.z1 - this.z0) * k / (nz - 1);
      // with bleed the farthest quarter of the rows dissolves into the distance instead of ending in a line
      const fog = bleed ? clamp(depth / 0.28, 0, 1) : 1;
      for (let i = 0; i < nx; i++) {
        const j = k * nx + i;
        if (bleed && (rx[j] < -8 || rx[j] > W + 8)) continue;
        const sw = wet ? 0.034 * Math.sin(i * 0.11 * fi + k * 0.16 * fk - this.st * 0.48) + 0.02 * Math.sin(-i * 0.07 * fi + k * 0.23 * fk - this.st * 0.35 + 1.3) : 0;
        const hh = wet ? (HS[j] += (h[j] - HS[j]) * lp) + 0.04 * Math.tanh(this.h2[j] / 0.04) : h[j];
        const y = ry[j] - (hh + sw) * this.F / z * this.sc * 0.9;
        if (bleed && y < -8) continue;
        const r = DT * (0.7 + depth * 1.5);
        let p;
        if (wet) {
          const a = Math.max(Math.abs(hh), sw > 0.03 ? (sw - 0.03) * 1.6 : 0);
          HT[j] = a > HT[j] ? a : HT[j] * cool;
          // (12.11, Alexandr) in the card every dot is white: the far rows used to fade through two greys, and the
          // steps between them read as bands across the pool
          p = HT[j] > 0.016 ? hot : fog < 1 ? far[fog < 0.34 ? 0 : fog < 0.67 ? 1 : 2] : G[card ? 2 : depth < 0.33 ? 0 : depth < 0.66 ? 1 : 2];
        } else p = h[j] > 0.035 ? hot : h[j] < -0.035 ? low : G[depth < 0.33 ? 0 : depth < 0.66 ? 1 : 2];
        p.moveTo(rx[j] + r, y); p.arc(rx[j], y, r, 0, TAU);
      }
    }
    // (26.11, Alexandr: «the same as the servers» — draw the header's pieces darker so the text reads, no tint on top)
    // in the full-width header the white dots are drawn at a little over half their strength; the yellow stays
    const col = bleed ? [fxInk(0.13),fxInk(0.24),fxInk(0.38)] : [fxInk(0.22),fxInk(0.42),fxInk(0.66)];
    for (let q = 0; q < 3; q++) { ctx.fillStyle = col[q]; ctx.fill(G[q]); }
    if (bleed) { const fc = [fxInk(0.025), fxInk(0.06), fxInk(0.095)]; for (let q = 0; q < 3; q++) { ctx.fillStyle = fc[q]; ctx.fill(far[q]); } }
    ctx.fillStyle = fxInk(bleed ? 0.12 : 0.2); ctx.fill(low);
    ctx.fillStyle = C.blue; ctx.fill(hot);
  },
  scroll(d) {
    const { nx, nz, v } = this;
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++)
      v[k * nx + i] += (d * 0.00016 * (k / (nz - 1) - 0.5) + d * 0.00005 * Math.sin(i * 0.35 + k * 0.2)) * (mobile ? 0.5 : 1);
  },
  // sideways the water sloshes across the plane, not front to back — and, like water in a carried tray, it
  // answers the change of speed, not the speed: a steady glide leaves it calm instead of winding it up (05.11)
  hscroll(d) { this.hin += d; },
  slosh() {
    const vel = this.hin; this.hin = 0;
    const acc = clamp(vel - this.hprev, -8, 8); this.hprev = vel;
    if (Math.abs(acc) < 0.05) return;
    const { nx, nz, v } = this;
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++)
      v[k * nx + i] += acc * (0.0011 * (i / (nx - 1) - 0.5) + 0.00025 * Math.sin(k * 0.4 + i * 0.15)) * (mobile ? 0.6 : 1);
  },
  // (12.11, bleed, third take) a click is a drop: a hollow with a raised rim, shaped straight into the click's water
  hat(px, py, A, R) {
    const { rx, ry, h2 } = this;
    for (let j = 0; j < h2.length; j++) {
      const dx = rx[j] - px, dy = (ry[j] - py) * 1.6, q = (dx * dx + dy * dy) / (R * R);
      if (q < 9) h2[j] -= A * (1 - q) * Math.exp(-q);
    }
  },
  click(x, y) {
    if (this.wet) { this.hat(x, y, 0.5, card ? W * 0.14 : (mobile ? 60 : 90) * 2.2); return; }
    this.drop(x, y, mobile ? 0.12 : 0.2, mobile ? 60 : 90);
  }
};

/* ---------- concept: compass needle field ---------- */
const Field = {
  id:'field', name:'Поле',
  h1:'Всё направлено на вашу задачу',
  desc:'Поле из стрелок-компасов. Издалека они плывут по слабому течению, рядом с курсором разворачиваются к нему с упругим доворотом и становятся длиннее. Клик меняет полярность: стрелки отворачиваются волной.',
  hint:'Наведите курсор · клик — сменить полярность · прокрутка — встряхнуть',
  fade:0.86, pol:1,
  resize() {
    const s = this.s = mobile ? 22 : 26;
    this.cols = Math.ceil(W / s) + 1; this.rows = Math.ceil(H / s) + 1;
    const n = this.cols * this.rows;
    this.ang = new Float32Array(n); this.av = new Float32Array(n); this.pl = new Float32Array(n).fill(this.pol);
    for (let i = 0; i < n; i++) this.ang[i] = Math.random() * TAU;
  },
  frame(dt) {
    const { s, cols, rows, ang, av, pl } = this, f = Math.min(3, dt * 60);
    const R = mobile ? 200 : 300, t = time;
    this.wind = (this.wind || 0) * Math.exp(-2.2 * dt); const wv = Math.min(0.9, Math.abs(this.wind));
    const G = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    const tips = new Path2D();
    // in a card the needles fill a square field, whole needles only (05.11, Alexandr: a square, not a circle)
    const Rf = card ? Math.min(W, H) / 2 - s * 0.7 : 0, fcx = W / 2, fcy = H / 2;
    // (26.11, end) the field ends at its own last row of needles, the lowest whose needle clears ENDB
    const yEnd = ENDO ? ENDB - s * 0.5 : Infinity;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c, x = c * s + s / 2 + (card ? (W % s) / 2 - s / 2 : 0), y = r * s + s / 2 + (card ? (H % s) / 2 - s / 2 : 0);
      if (card && (Math.abs(x - fcx) > Rf || Math.abs(y - fcy) > Rf)) continue;
      if (y > yEnd) continue;
      const dx = P.sx - x, dy = P.sy - y, d = Math.hypot(dx, dy);
      const q = clamp(1 - d / R, 0, 1);
      if (pl[i] !== this.pol && this.waveR !== undefined && Math.hypot(x - this.wx, y - this.wy) < this.waveR) pl[i] = this.pol;
      const flow = Math.sin(x * 0.004 + t * 0.25) * 1.4 + Math.cos(y * 0.005 - t * 0.2) * 1.1;
      let toward = Math.atan2(dy, dx) + (pl[i] < 0 ? Math.PI : 0);
      let tgt = q > 0.02 ? toward : flow;
      if (q > 0.02 && q < 0.35) { // blend
        const w = (q - 0.02) / 0.33;
        const a1 = flow, a2 = toward;
        const dd = Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1));
        tgt = a1 + dd * w;
      }
      if (wv > 0.01) { // sideways travel: the needles away from the cursor swing like vanes into the wind
        const wa = this.wind > 0 ? 0 : Math.PI, ww = wv * (1 - q) * (0.75 + 0.25 * Math.sin(i * 7.31));
        tgt += Math.atan2(Math.sin(wa - tgt), Math.cos(wa - tgt)) * ww;
      }
      let diff = Math.atan2(Math.sin(tgt - ang[i]), Math.cos(tgt - ang[i]));
      av[i] = (av[i] + diff * 0.06 * f) * Math.pow(0.84, f);
      ang[i] += av[i] * f;
      const len = (s * 0.26) + q * s * 0.36;
      const ca = Math.cos(ang[i]) * len, sa = Math.sin(ang[i]) * len;
      const g = q < 0.05 ? 0 : q < 0.3 ? 1 : q < 0.6 ? 2 : 3;
      G[g].moveTo(x - ca, y - sa); G[g].lineTo(x + ca, y + sa);
      if (g >= 2) { tips.moveTo(x + ca + 1.6, y + sa); tips.arc(x + ca, y + sa, 1.6, 0, TAU); }
    }
    if (this.waveR !== undefined) { this.waveR += 700 * dt; if (this.waveR > Math.hypot(W, H)) this.waveR = undefined; }
    const col = [fxInk(0.18),fxInk(0.38),fxHot(0.6),fxHot(0.95)];
    ctx.lineCap = 'round';
    for (let k = 0; k < 4; k++) { ctx.strokeStyle = col[k]; ctx.lineWidth = LW * (k >= 2 ? 1.6 : 1.2); ctx.stroke(G[k]); }
    ctx.lineCap = 'butt';
    ctx.fillStyle = C.blue; ctx.fill(tips);
  },
  scroll(d) {
    const { av } = this;
    for (let i = 0; i < av.length; i++) {
      const sg = Math.sin(i * 12.9898) > 0 ? 1 : -1;
      av[i] += d * 0.007 * sg * (0.5 + 0.5 * Math.abs(Math.sin(i * 78.233)));
    }
  },
  hscroll(d) { this.wind = clamp((this.wind || 0) + d * 0.045, -1.4, 1.4); }, // carried left, the wind blows right
  click(x, y) { this.pol = -this.pol; this.waveR = 0; this.wx = x; this.wy = y; }
};

/* ---------- concept: halftone metaballs with gravity and merging ---------- */
const Drops = {
  id:'drops', name:'Капли',
  h1:'Решения, которые подстраиваются под ваш ландшафт',
  desc:'Жидкие капли, нарисованные полутоновым растром. Капли слабо притягиваются друг к другу: чем ближе, тем сильнее, а дальше определённого расстояния не тянутся вовсе. Столкнувшись, сливаются в одну, побольше. Капли боятся курсора: разбегаются от него, тем резвее, чем ближе он и чем быстрее к ним движется, а потом снова подтягиваются друг к другу. Клик пускает по всему полю волну: капли, до которых она докатилась, в испуге бросаются прочь от точки клика.',
  hint:'Подведите курсор к каплям · клик — волна, капли разбегаются · прокрутка — встряхнуть',
  fade:0.86, spawnT:0,
  resize() {
    const s = this.s = mobile ? 9 : 10;
    this.cols = Math.ceil(W / s); this.rows = Math.ceil(H / s);
    const ar = this.ar = area();
    if (!this.blobs) {
      this.blobs = [];
      for (let k = 0; k < Math.round(this.minDrops()); k++)
        this.blobs.push(this.mk(ar.x0 + Math.random() * (ar.x1 - ar.x0), ar.y0 + Math.random() * (ar.y1 - ar.y0)));
    } else for (const b of this.blobs) { b.x = clamp(b.x, ar.x0, ar.x1); b.y = clamp(b.y, ar.y0, ar.y1); }
  },
  // how many drops the scene keeps: follows the area of the drops' surface (not the screen); recomputed every
  // frame from the current area, so resizing the window or turning the phone updates it on the fly
  minDrops() {
    const ar = this.ar, a = Math.max(1, (ar.x1 - ar.x0) * (ar.y1 - ar.y0));
    return clamp(DROPS_REF * Math.pow(a / AREA_REF, AREA_EXP), 2, 14); // fractional on purpose
  },
  mk(x, y, vx, vy, r) {
    const S = this.ar.S;
    return { x, y, vx: vx ?? (Math.random() - 0.5) * 30, vy: vy ?? (Math.random() - 0.5) * 30, r: r ?? S * (0.035 + Math.random() * 0.04) };
  },
  spawnEdge() {
    // pick the point on the edge of the effect area that is farthest from every existing drop
    const ar = this.ar, w = ar.x1 - ar.x0, h = ar.y1 - ar.y0, per = 2 * (w + h), N = 64;
    let best = null, bestD = -Infinity;
    for (let k = 0; k < N; k++) {
      let t = (k + Math.random() * 0.5) / N * per, x, y;
      if (t < w) { x = ar.x0 + t; y = ar.y0; }
      else if ((t -= w) < h) { x = ar.x1; y = ar.y0 + t; }
      else if ((t -= h) < w) { x = ar.x1 - t; y = ar.y1; }
      else { t -= w; x = ar.x0; y = ar.y1 - t; }
      let dmin = Infinity;
      for (const b of this.blobs) dmin = Math.min(dmin, Math.hypot(b.x - x, b.y - y) - (b.r + this.ar.S * 0.06) * 1.15);
      // never right next to the cursor: a drop would only be born to flee
      if (P.inside) dmin = Math.min(dmin, Math.hypot(P.px - x, P.py - y) - this.ar.S * 0.3);
      if (dmin > bestD) { bestD = dmin; best = [x, y]; }
    }
    if (!best || bestD < 0) return false; // no free spot outside every halo: try again later
    const [x, y] = best, cx = (ar.x0 + ar.x1) / 2, cy = (ar.y0 + ar.y1) / 2;
    const an = Math.atan2(cy - y, cx - x) + (Math.random() - 0.5) * 0.8, sp = 30 + Math.random() * 20;
    this.blobs.push(this.mk(x, y, Math.cos(an) * sp, Math.sin(an) * sp));
  },
  merge(a, b) {
    // the heavier drop survives
    const s = a.r >= b.r ? a : b, o = s === a ? b : a;
    const ms = s.r * s.r, mo = o.r * o.r, m = ms + mo;
    const srx = s.x + (s.ox || 0), sry = s.y + (s.oy || 0), orx = o.x + (o.ox || 0), ory = o.y + (o.oy || 0);
    const svx = (s.vx || 0) + (s.ovx || 0), svy = (s.vy || 0) + (s.ovy || 0);
    const ovx_ = (o.vx || 0) + (o.ovx || 0), ovy_ = (o.vy || 0) + (o.ovy || 0);
    {
      s.x = (s.x * ms + o.x * mo) / m; s.y = (s.y * ms + o.y * mo) / m;
      // the child keeps moving on the parents' averaged course, weighted by mass:
      // direction of their combined momentum (the heavier parent's heading if the momenta cancel),
      // speed = mass-weighted average of the parents' speeds, so a merge never brings the drop to a halt
      const px_ = s.vx * ms + o.vx * mo, py_ = s.vy * ms + o.vy * mo;
      const spd = (Math.hypot(s.vx, s.vy) * ms + Math.hypot(o.vx, o.vy) * mo) / m;
      const heavy = ms >= mo ? s : o;
      const dir = Math.hypot(px_, py_) / m > 3 ? Math.atan2(py_, px_) : Math.atan2(heavy.vy, heavy.vx);
      s.vx = Math.cos(dir) * spd; s.vy = Math.sin(dir) * spd; s.h = dir;
      s.ox = ((s.ox || 0) * ms + (o.ox || 0) * mo) / m; s.oy = ((s.oy || 0) * ms + (o.oy || 0) * mo) / m;
      s.ovx = ((s.ovx || 0) * ms + (o.ovx || 0) * mo) / m; s.ovy = ((s.ovy || 0) * ms + (o.ovy || 0) * mo) / m;
      // the flight from the cursor is shared the same way
      s.fx = ((s.fx || 0) * ms + (o.fx || 0) * mo) / m; s.fy = ((s.fy || 0) * ms + (o.fy || 0) * mo) / m;
    }
    // wobble: the new drop is a soft body made of liquid chunks. Each parent becomes chunks that start where
    // the parent was and keep its own velocity (a parent still wobbling brings its chunks along), every chunk
    // is pulled toward a slot on a small ring around the centre, so the impact itself shapes the wobble
    const cx = s.x + (s.ox || 0), cy = s.y + (s.oy || 0);
    const nvx = s.vx + (s.ovx || 0), nvy = s.vy + (s.ovy || 0);
    const pieces = [];
    const addParent = (p, px, py, pvx, pvy, n) => {
      const pm = p.r * p.r;
      if (p.chunks && p.chunks.length) {
        let tm = 0; for (const ch of p.chunks) tm += ch.m;
        for (const ch of p.chunks) pieces.push({ x:px + ch.x - cx, y:py + ch.y - cy, vx:pvx + ch.vx - nvx, vy:pvy + ch.vy - nvy, m:ch.m * pm / tm });
        return;
      }
      const ring = p.r * (n > 1 ? 0.42 : 0), a0 = Math.random() * TAU;
      for (let k = 0; k < n; k++) {
        const an = a0 + k / n * TAU + Math.random() * 0.3;
        pieces.push({ x:px - cx + Math.cos(an) * ring, y:py - cy + Math.sin(an) * ring, vx:pvx - nvx, vy:pvy - nvy, m:pm / n });
      }
    };
    const ns = clamp(Math.round(CHUNKS * ms / m), 1, CHUNKS - 1);
    addParent(s, srx, sry, svx, svy, ns); addParent(o, orx, ory, ovx_, ovy_, CHUNKS - ns);
    // keep the body light: fuse the two closest chunks until there are CHUNKS of them
    while (pieces.length > CHUNKS) {
      let bi = 0, bj = 1, bd = Infinity;
      for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) {
        const d = (pieces[i].x - pieces[j].x) ** 2 + (pieces[i].y - pieces[j].y) ** 2;
        if (d < bd) { bd = d; bi = i; bj = j; }
      }
      const a = pieces[bi], b = pieces[bj], mm = a.m + b.m;
      a.x = (a.x * a.m + b.x * b.m) / mm; a.y = (a.y * a.m + b.y * b.m) / mm;
      a.vx = (a.vx * a.m + b.vx * b.m) / mm; a.vy = (a.vy * a.m + b.vy * b.m) / mm; a.m = mm;
      pieces.splice(bj, 1);
    }
    // each chunk takes the free slot on the rest ring closest to where it starts
    const slots = pieces.length, taken = new Array(slots).fill(false);
    for (const ch of pieces) {
      const an = Math.atan2(ch.y, ch.x); let best = 0, bd = Infinity;
      for (let q = 0; q < slots; q++) {
        if (taken[q]) continue;
        const sa = q / slots * TAU, d = Math.abs(Math.atan2(Math.sin(an - sa), Math.cos(an - sa)));
        if (d < bd) { bd = d; best = q; }
      }
      taken[best] = true; ch.slot = best / slots * TAU;
    }
    // an off-centre hit sets the ring of slots spinning
    let Lm = 0, Im = 0;
    for (const ch of pieces) { Lm += ch.m * (ch.x * ch.vy - ch.y * ch.vx); Im += ch.m * (ch.x * ch.x + ch.y * ch.y); }
    // the wobble keeps the shape of the impact but only a fraction of its strength:
    // every chunk starts closer to its slot and slower, and the spin is scaled the same way
    const rest0 = Math.sqrt(m) * 0.42;
    for (const ch of pieces) {
      const sx = Math.cos(ch.slot) * rest0, sy = Math.sin(ch.slot) * rest0;
      ch.x = sx + (ch.x - sx) * WOBBLE; ch.y = sy + (ch.y - sy) * WOBBLE; ch.vx *= WOBBLE; ch.vy *= WOBBLE;
    }
    s.chunks = pieces; s.phi = 0; s.om = Im > 1 ? clamp(Lm / Im, -6, 6) * WOBBLE : 0; s.chunkT = 0;
    s.r = Math.sqrt(m); s.dying = false; // a drop that was drying up comes back to life when it merges
    const i = this.blobs.indexOf(o); if (i >= 0) this.blobs.splice(i, 1);
  },
  frame(dt) {
    const { s, cols, rows, ar } = this, B = this.blobs, S = ar.S;
    const rMin = S * 0.035;
    // the cursor: drops are afraid of it. Its velocity is tracked, a hand rushing at a drop scares it more
    const here = P.inside && P.hasClient !== false, cu = this.cu || (this.cu = { mvx:0, mvy:0 });
    if (here) {
      if (dt > 0 && cu.lx !== undefined) {
        const k = Math.min(1, dt * 10);
        cu.mvx += ((P.px - cu.lx) / dt - cu.mvx) * k; cu.mvy += ((P.py - cu.ly) / dt - cu.mvy) * k;
      }
      cu.lx = P.px; cu.ly = P.py;
    } else { cu.lx = undefined; cu.mvx = cu.mvy = 0; }
    if (!reduce) {
      // gravity: falls off as ~1/d^1.6, so it is felt across the whole area;
      // pull grows with the attracting drop's size, reach grows with it too and fades to exactly zero at its edge;
      // inertia grows with size, so big drops are harder to push off course
      // softened at close range so drops can slingshot past each other instead of always crashing
      const G = 5890 * (S / 600), reach = r => S * 0.65 + r * 4, soft = (S * 0.15) ** 2;
      const ref = S * 0.06, gr = b => b.r;
      // a bigger drop still pulls harder, but the gap between small and big is gentle (∝ r^0.6)
      const pull = r => G * Math.pow(ref, 1.2) * Math.pow(r / ref, 0.6);
      const L = B;
      for (const b of L) b.k = clamp(Math.pow(ref / b.r, 0.9), 0.15, 1.6);
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
        const a = L[i], b = L[j], dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, d = Math.sqrt(d2);
        if (d < 0.5) continue;
        const Rb = reach(gr(b)), Ra = reach(gr(a)), q = Math.pow(d2 + soft, 0.8);
        if (d < Rb) { const ai = pull(gr(b)) * (1 - (d / Rb) ** 2) / q * a.k; a.vx += dx / d * ai * dt; a.vy += dy / d * ai * dt; }
        if (d < Ra) { const aj = pull(gr(a)) * (1 - (d / Ra) ** 2) / q * b.k; b.vx -= dx / d * aj * dt; b.vy -= dy / d * aj * dt; }
      }
      // little drag, so momentum carries drops into slingshots and near-orbits
      const damp = Math.pow(0.9, dt), cap = 230;
      // fear: inside a radius around the cursor a drop is pushed straight away from it, harder the closer it is
      // and the faster the cursor comes at it; light drops startle more than heavy ones. The flight is a separate
      // velocity that calms down within a second or two, so the drops' own courses and gravity take over again
      const fearR = S * 0.3, calm = Math.pow(0.25, dt), fcap = 460;
      for (const b of B) {
        b.fx = b.fx || 0; b.fy = b.fy || 0;
        if (here) {
          const dx = b.x + (b.ox || 0) - P.px, dy = b.y + (b.oy || 0) - P.py, d = Math.hypot(dx, dy) + 1, R = fearR + b.r;
          if (d < R) {
            const f = 1 - d / R, nx = dx / d, ny = dy / d;
            const rush = Math.max(0, cu.mvx * nx + cu.mvy * ny);
            const acc = (1100 * (S / 600) * f * f + rush * 3 * f) * b.k;
            b.fx += nx * acc * dt; b.fy += ny * acc * dt;
            // and it turns its own heading away from the cursor too
            const away = Math.atan2(ny, nx), dh = Math.atan2(Math.sin(away - (b.h || 0)), Math.cos(away - (b.h || 0)));
            b.h = (b.h || 0) + dh * Math.min(1, f * dt * 4);
          }
        }
        b.fx *= calm; b.fy *= calm;
        const fs = Math.hypot(b.fx, b.fy); if (fs > fcap) { b.fx *= fcap / fs; b.fy *= fcap / fs; }
      }
      for (const b of B) {
        b.h = (b.h ?? Math.random() * TAU) + (Math.random() - 0.5) * 1.6 * dt;
        b.vx += Math.cos(b.h) * 5 * b.k * dt; b.vy += Math.sin(b.h) * 5 * b.k * dt;
        b.vx *= damp; b.vy *= damp;
        let sp = Math.hypot(b.vx, b.vy);
        const vmin = clamp(22 * b.k, 8, 22);
        if (sp < vmin) { if (sp < 0.01) { b.vx = Math.cos(b.h); b.vy = Math.sin(b.h); sp = 1; } b.vx *= vmin / sp; b.vy *= vmin / sp; }
        else if (sp > cap) { b.vx *= cap / sp; b.vy *= cap / sp; }
        b.x += (b.vx + b.fx) * dt; b.y += (b.vy + b.fy) * dt;
        if (b.x < ar.x0 && b.vx < 0 || b.x > ar.x1 && b.vx > 0) b.vx *= -0.8;
        if (b.y < ar.y0 && b.vy < 0 || b.y > ar.y1 && b.vy > 0) b.vy *= -0.8;
        // a cornered drop slides along the edge instead of bouncing back at the cursor
        if (b.x < ar.x0 && b.fx < 0 || b.x > ar.x1 && b.fx > 0) b.fx *= -0.3;
        if (b.y < ar.y0 && b.fy < 0 || b.y > ar.y1 && b.fy > 0) b.fy *= -0.3;
      }
      // merge when the drops get close: centers nearer than the sum of their radii
      let again = true, guard = 0;
      while (again && guard++ < 40) {
        again = false;
        const M = B;
        search: for (let i = 0; i < M.length; i++) for (let j = i + 1; j < M.length; j++) {
          const a = M[i], b = M[j];
          const dx = (b.x + (b.ox || 0)) - (a.x + (a.ox || 0)), dy = (b.y + (b.oy || 0)) - (a.y + (a.oy || 0));
          if (Math.hypot(dx, dy) < (a.r + b.r) * 1.0) { this.merge(a, b); again = true; break search; }
        }
      }
      // the bigger the drop, the faster it shrinks back toward the smallest size
      const shrink = r => Math.min(0.6, 0.022 * r / (S * 0.06));
      for (const b of B) if (!b.dying && b.r > rMin) b.r -= (b.r - rMin) * Math.min(1, dt * shrink(b.r));
      // the surface got smaller (window resized): after a moment the smallest extra drops quietly dry up
      for (let i = B.length - 1; i >= 0; i--) {
        const b = B[i];
        if (!b.dying) continue;
        b.r -= Math.max(b.r, rMin) * dt * 1.2;
        if (b.r < 1.5) B.splice(i, 1);
      }
      // keep the density: when drops merge away, new ones float in from the edges
      // the target is fractional (e.g. 2.4 drops): below its whole part a drop comes at once, the "extra" drop
      // comes after a pause that is longer the smaller the fraction, so on average the scene holds the exact density
      const T = this.minDrops(), whole = Math.floor(T), frac = T - whole;
      const live = B.filter(b => !b.dying);
      if (live.length > Math.ceil(T)) {
        this.overT = (this.overT || 0) + dt;
        if (this.overT > 1.5) { this.overT = 0; live.reduce((m, b) => b.r < m.r ? b : m).dying = true; }
      } else this.overT = 0;
      const wait = live.length < whole ? 0.25 : live.length < T ? 0.25 + 8 * (1 - frac) : Infinity;
      if (wait < Infinity) { this.spawnT += dt; if (this.spawnT > wait) { this.spawnT = 0; this.spawnEdge(); } }
      else this.spawnT = 0;
    }
    for (const b of B) if (b.chunks) this.stepChunks(b, dt, S);
    for (const b of B) {
      b.ox = b.ox || 0; b.oy = b.oy || 0; b.ovx = b.ovx || 0; b.ovy = b.ovy || 0;
      // heavier drops swing back slower (spring stiffness falls with mass)
      const kk = 60 * clamp(S * 0.06 / b.r, 0.25, 1.8);
      b.ovx += -b.ox * kk * dt; b.ovy += -b.oy * kk * dt;
      const dmp = Math.pow(0.12, dt); b.ovx *= dmp; b.ovy *= dmp;
      b.ox = clamp(b.ox + b.ovx * dt, -70, 70); b.oy = clamp(b.oy + b.ovy * dt, -70, 70);
    }
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      const a = B[i], b = B[j];
      const dx = (b.x + b.ox) - (a.x + a.ox), dy = (b.y + b.oy) - (a.y + a.oy), d = Math.hypot(dx, dy);
      if (d < 1 || d > (a.r + b.r) * 0.9) continue;
      const nx = dx / d, ny = dy / d, rv = (b.ovx - a.ovx) * nx + (b.ovy - a.ovy) * ny;
      if (rv >= 0) continue;
      const ma = a.r * a.r, mb = b.r * b.r, J = -1.6 * rv / (1 / ma + 1 / mb);
      a.ovx -= J / ma * nx; a.ovy -= J / ma * ny; b.ovx += J / mb * nx; b.ovy += J / mb * ny;
    }
    // click waves roll across the whole field; a drop panics the moment the front reaches it
    const WV = this.waves || (this.waves = []), wSpeed = S * 1.5, wLife = 1.7;
    for (const w of WV) {
      w.t += dt;
      const front = w.t * wSpeed;
      for (const b of B) {
        if (!w.scare || w.t <= 0 || w.hit.has(b)) continue;
        const dx = b.x + (b.ox || 0) - w.x, dy = b.y + (b.oy || 0) - w.y, d = Math.hypot(dx, dy) + 1;
        if (d - b.r > front) continue;
        w.hit.add(b);
        if (reduce) continue;
        const nx = dx / d, ny = dy / d, k = clamp(Math.pow(S * 0.06 / b.r, 0.9), 0.15, 1.6);
        const f = 1 - 0.45 * clamp(d / (S * 1.6), 0, 1); // far drops still flee, a bit less wildly
        b.fx = (b.fx || 0) + nx * 520 * f * k; b.fy = (b.fy || 0) + ny * 520 * f * k;
        b.ovx = (b.ovx || 0) + nx * 220 * f * k; b.ovy = (b.ovy || 0) + ny * 220 * f * k;
        b.h = Math.atan2(ny, nx);
      }
    }
    this.waves = WV.filter(w => w.t < wLife);
    const rings = this.waves.filter(w => w.t > 0).map(w => ({ x:w.x, y:w.y, r:w.t * wSpeed, a:w.a * (1 - w.t / wLife) }));
    const src = [];
    for (const b of B) {
      const cx = b.x + (b.ox || 0), cy = b.y + (b.oy || 0);
      if (b.chunks) {
        // chunk masses are rescaled to the drop's current size (it keeps shrinking while it wobbles)
        let tm = 0; for (const ch of b.chunks) tm += ch.m;
        const f = b.r * b.r / tm;
        for (const ch of b.chunks) src.push({ x:cx + ch.x, y:cy + ch.y, m:ch.m * f });
      } else src.push({ x:cx, y:cy, m:b.r * b.r });
    }
    const n = src.length, bx = new Float32Array(n), byy = new Float32Array(n), br = new Float32Array(n);
    src.forEach((q, k) => { bx[k] = q.x; byy[k] = q.y; br[k] = q.m; });
    const L = [null, new Path2D(), new Path2D(), new Path2D()], maxR = s * 0.5, ringW = s * 2.6;
    for (let r = 0; r < rows; r++) {
      const y = r * s + s / 2;
      for (let c = 0; c < cols; c++) {
        const x = c * s + s / 2;
        let fv = 0;
        for (let k = 0; k < n; k++) { const dx = x - bx[k], dy = y - byy[k]; fv += br[k] / (dx * dx + dy * dy + 1); }
        // a faint ripple of halftone dots runs through the empty field
        for (const q of rings) {
          const g_ = Math.abs(Math.hypot(x - q.x, y - q.y) - q.r);
          if (g_ < ringW) fv += q.a * (1 - g_ / ringW);
        }
        if (fv < 0.25) continue;
        let rad, g;
        if (fv < 1) { rad = 0.7 + (fv - 0.25) / 0.75 * maxR * 0.55; g = 1; }
        else { rad = Math.min(maxR, maxR * (0.55 + (fv - 1) * 0.25)); g = fv < 1.25 ? 2 : 3; }
        L[g].moveTo(x + rad, y); L[g].arc(x, y, rad, 0, TAU);
      }
    }
    const col = ['', fxHot(0.45), C.blue, C.navy];
    for (let k = 1; k < 4; k++) { ctx.fillStyle = col[k]; ctx.fill(L[k]); }
  },
  stepChunks(b, dt, S) {
    // the soft body rings out: springs pull chunks to their slots, the slot ring spins down;
    // after ~2 s the ring quietly closes in and the drop becomes a single source again
    b.chunkT += dt;
    const close = clamp((b.chunkT - 2) / 1.5, 0, 1);
    if (close >= 1) { b.chunks = null; return; }
    b.phi += b.om * dt; b.om *= Math.pow(0.35, dt);
    const rest = b.r * 0.42 * (1 - close * close * (3 - 2 * close));
    // big drops ring slower and longer, small ones faster and shorter
    const size = clamp(b.r / (S * 0.06), 0.5, 4);
    const w = 11 / Math.pow(size, 0.75), k = w * w, damp = Math.pow(Math.pow(clamp(0.08 + 0.05 * size, 0.08, 0.3), dt), 0.25);
    const C_ = b.chunks, sub = 4, h = dt / sub, lim = b.r * 1.1;
    for (let it = 0; it < sub; it++) {
      for (const ch of C_) {
        const sx = Math.cos(ch.slot + b.phi) * rest, sy = Math.sin(ch.slot + b.phi) * rest;
        ch.vx -= (ch.x - sx) * k * h; ch.vy -= (ch.y - sy) * k * h;
        // chunks also pull gently on each other, like surface tension, so the blob stays one piece
        for (const o of C_) {
          if (o === ch) continue;
          const dx = o.x - ch.x, dy = o.y - ch.y, d = Math.hypot(dx, dy) + 0.001, pull = (d - rest) * k * 0.08;
          ch.vx += dx / d * pull * h; ch.vy += dy / d * pull * h;
        }
      }
      for (const ch of C_) {
        ch.vx *= damp; ch.vy *= damp;
        ch.x += ch.vx * h; ch.y += ch.vy * h;
        const d = Math.hypot(ch.x, ch.y);
        if (d > lim) { ch.x *= lim / d; ch.y *= lim / d; }
      }
    }
  },
  scroll(d) {
    // balls on a tray: the jolt slides every drop off its path; light ones fly further
    // the jolt moves a drop inversely to its mass: light drops fly far, heavy ones barely shift
    const ref = this.ar.S * 0.06;
    for (const b of this.blobs) {
      const k = clamp(Math.pow(ref / b.r, 1.4), 0.08, 2.2);
      b.ovy = (b.ovy || 0) - d * 2.4 * (0.85 + Math.random() * 0.3) * k;
      b.ovx = (b.ovx || 0) + d * 0.9 * (Math.random() - 0.5) * k;
    }
  },
  click(x, y) {
    // a click sends waves across the whole field: a light leading ring and a fainter one behind it
    // (a drop panics once, on the first front that reaches it)
    if (!this.waves) this.waves = [];
    this.waves.push({ x, y, t:0, a:0.62, scare:true, hit:new Set() }, { x, y, t:-0.22, a:0.38, scare:false });
    if (this.waves.length > 6) this.waves.splice(0, this.waves.length - 6);
  }
};


/* ================= new section effects (04.11) ================= */

/* ---------- Серверные решения: isometric blocks that take the load ---------- */
// An isometric field of server blocks with status lights. On their own the blocks breathe: two slow waves of
// load roll across the field in drifting directions. Blocks under the cursor rise as if taking the load, their
// lights get busy; a click sends a load wave through the rows. Scroll is felt through inertia, at once: each
// scroll step jolts every block in proportion to the scroll, but unevenly — the jolt is shaped by a wave
// pattern across the field (its direction, wavelength and offset drawn anew for every scroll gesture, and
// sliding along as the scroll goes on), and each block has its own stiffness, so the field sways in waves
// that never repeat.
// opts.bleed (19.11, P17 hero of «Серверные решения»): the field is no longer a diamond in the middle — it runs past
// the left, right and bottom edges of the section, and its far edge is one straight row of blocks across the whole
// width (Alexandr's sketch), at the height where the diamond's top corner was; the rows below sit staggered by half
// a block, as isometric rows do. The blocks keep the diamond's size. Blocks wholly off the canvas are simulated but
// not drawn. The field is a list of cells (ci, cj) in back-to-front order, for the diamond and for this field alike.
// Bump (19.11): when the page hits its top and the wheel / trackpad keeps pushing (momentum, rubber band), that
// push no longer jolts the blocks over and over. The first push of a gesture kicks one damped spring instead —
// the blocks squash and spring back with a couple of soft overshoots, the impact running down from the far rows
// to the near ones; the rest of the gesture's push is swallowed. Its strength comes from the speed the page hit
// the top with. The squash is drawn on top of the simulation (heights × (1 + spring)), so it is clean and coherent.
// (26.11) the server blocks' faces under the header's content: a shade darker each (top, left, right)
const RKD = ['#000000', '#000000', '#000000']; // (26.11) toward black
const rkMix = (a, b, t) => { const p = rgbOf(a), q = rgbOf(b); return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t)).join(',')})`; };
const Racks = {
  id:'racks', fade:0.86, dimSelf:true, dimFace:0.35, // (26.11) colours each block whole by dimAt at its top face (see dimAt)
  resize() {
    const ar = area(), n0 = mobile ? 7 : 9;
    const bleed = this.bleed = !!(opts && opts.bleed) && !card;
    const Wa = ar.x1 - ar.x0, Ha = ar.y1 - ar.y0;
    // (26.11, Alexandr: «make each cube larger») in the full-width header the blocks are half as large again: the header
    // got as tall as its content and its blocks had shrunk with it (~35 px at 1440 instead of ~45)
    const s = this.s = Math.min(Wa / (1.732 * n0) * 0.96, Ha / (n0 + 2.2)) * (bleed ? 1.5 : 1);
    this.a = s * 0.866; this.b = s * 0.5;
    this.cx = ar.cx; this.cy0 = ar.cy - n0 * this.b + s * 0.95;
    // on a phone the diamond's top sat mid-screen; a full-width field starts near the top, as on a laptop (~15%)
    if (bleed && mobile) this.cy0 = H * 0.15 + s * 0.45;
    // (26.11, Alexandr: «the columns go all the way up and hide under the top bar») a full-width field has no top row in
    // view: it starts whole rows above the box (the lattice stays where it was), so the blocks run on under the bar
    if (bleed) this.cy0 -= Math.ceil((this.cy0 + 2.6 * s) / (2 * this.b)) * 2 * this.b;
    // cells, back to front (a row is one value of i + j: one height on the screen)
    const CI = [], CJ = [];
    if (bleed) {
      // rows down to where even the bottom row's tallest block no longer reaches into view; columns past both edges
      const R = Math.ceil((H + 2.6 * s - this.cy0) / this.b), D = Math.ceil(Math.max(this.cx, W - this.cx) / this.a) + 2;
      for (let r = 0; r <= R; r++) for (let d = -D - ((D + r) & 1); d <= D; d += 2) { CI.push((r + d) / 2); CJ.push((r - d) / 2); }
    } else {
      for (let sum = 0; sum <= 2 * (n0 - 1); sum++) for (let i = Math.max(0, sum - n0 + 1); i <= Math.min(n0 - 1, sum); i++) { CI.push(i); CJ.push(sum - i); }
    }
    this.ci = Float32Array.from(CI); this.cj = Float32Array.from(CJ); this.n = n0;
    const N = CI.length;
    this.h = new Float32Array(N); this.v = new Float32Array(N); this.base = new Float32Array(N);
    this.kk = new Float32Array(N);
    for (let k = 0; k < N; k++) { this.base[k] = 0.32 + Math.random() * 0.22; this.h[k] = this.base[k]; this.kk[k] = 0.8 + Math.random() * 0.45; }
    this.waves = []; this.gest = null; this.kicks = this.kicks || [];
  },
  pt(u, v, z) { return [this.cx + (u - v) * this.a, this.cy0 + (u + v) * this.b - z * this.s]; },
  // the bump spring: ~1.8 Hz, damping 0.3 — squash, an overshoot up of about a third, a small one down, rest in ~1.2 s
  SW:TAU * 1.8, SZ:0.3,
  spring(tau) { // unit impulse response, peak 1, negative first (a squash)
    if (tau <= 0) return 0;
    const w = this.SW, z = this.SZ, wd = w * Math.sqrt(1 - z * z);
    if (!this.spk) { const tp = Math.atan(wd / (z * w)) / wd; this.spk = Math.exp(-z * w * tp) * Math.sin(wd * tp); }
    return -Math.exp(-z * w * tau) * Math.sin(wd * tau) / this.spk;
  },
  bump(d) {
    const now = performance.now() / 1000, fresh = !this.bt || now - this.bt > 0.3;
    this.bt = now;
    if (!fresh) return; // the rest of this gesture's push against the top is swallowed
    const ls = this.ls, vin = ls && now - ls.t < 0.2 ? ls.v : 0;
    const A = clamp(Math.max(vin, Math.abs(d) * 0.25) / 40, 0.18, 1);
    this.kicks.push({ t:time, A }); if (this.kicks.length > 4) this.kicks.shift();
    // the impact absorbs most of the blocks' own sway, so the squash reads as one clean spring, not a shiver
    const { v } = this; for (let k = 0; k < v.length; k++) v[k] *= 0.35;
  },
  frame(dt) {
    const { h, v, base, s, ci, cj } = this, f = Math.min(3, dt * 60);
    const R = mobile ? 120 : 170, gg = 0.13;
    // (19.11) in the hero a click's wave runs out to the farthest corner of the screen and only then dies, fading to
    // 55% on the way; in the card it keeps its old short life
    for (const w of this.waves) { if (w.L) { w.r += 9 * dt; w.life = 1 - w.r / w.L; } else { w.r += 7.5 * dt; w.life -= dt / 1.6; } }
    this.waves = this.waves.filter(w => w.life > 0);
    // breathing: two slow travelling waves whose directions drift
    const a1 = time * 0.05, a2 = 2.1 - time * 0.037, c1 = Math.cos(a1) * 0.62, s1 = Math.sin(a1) * 0.62, c2 = Math.cos(a2) * 0.41, s2 = Math.sin(a2) * 0.41;
    ctx.lineJoin = 'round'; ctx.lineWidth = LW * (1);
    const kicks = this.kicks = this.kicks.filter(kk => time - kk.t < 3);
    const yTop = this.cy0, DL = 0.26 / Math.max(1, H - yTop); // the impact reaches the bottom of the screen 0.26 s later
    // (26.11, end) the field ends in its front row of blocks: the last row of cells whose base clears ENDB. In the iso
    // grid a row alternates between two rows of cells, so the front is the sawtooth of the blocks' own bottom corners.
    // Blocks in front of it are not built
    // (26.11, Alexandr: «draw the cubes from darker pieces, so the text reads more easily — no tint on top, the pieces
    // themselves darker; as dark as it can go while it still sits naturally next to the other headers») In the
    // full-width header the faces lie close to the ground's own navy (the top a shade below it, the sides barely above
    // it) and the edges and status lights are drawn at about half their strength; the yellow of a raised block stays
    const dk = this.bleed && !card;
    const FT = dk ? '#083F6D' : TH.paper, F2 = dk ? '#0A4879' : TH.paper2, F3 = dk ? '#0C4D80' : TH.paper3;
    const eS = dk ? 0.13 : 0.28, eT = dk ? 0.165 : 0.35, eL = dk ? 0.1 : 0.22;
    let RD = null;
    if (ENDO && this.bleed) {
      const D = Math.ceil(Math.max(this.cx, W - this.cx) / this.a) + 2, R = Math.floor((ENDB - this.cy0) / this.b) - 2; RD = new Map();
      for (let d = -D; d <= D; d++) RD.set(d, ((R + d) & 1) ? R - 1 : R);
    }
    for (let k = 0; k < ci.length; k++) {
      {
        const i = ci[k], j = cj[k], sum = i + j;
        if (RD) { const rd = RD.get(i - j); if (rd !== undefined && sum > rd) continue; }
        // off-canvas blocks: keep them moving, skip the drawing (with bleed most of the field is off the canvas)
        const xm = this.cx + (i - j) * this.a, yb = this.cy0 + (sum + 2) * this.b;
        const off = this.bleed && (xm + this.a < 0 || xm - this.a > W || yb - (h[k] * 1.3 + 0.1) * s - this.b * 2 > H || yb < 0);
        const c = this.pt(i + 0.5, j + 0.5, h[k]);
        const q = clamp(1 - Math.hypot(c[0] - P.sx, c[1] - P.sy) / R, 0, 1);
        const br = reduce ? 0 : 0.13 * (0.5 + 0.5 * Math.sin(time * 1.05 - (i * c1 + j * s1))) + 0.08 * (0.5 + 0.5 * Math.sin(time * 0.71 - (i * c2 + j * s2) + 1.3));
        let tgt = base[k] + br + 1.15 * q * q * (P.idle ? 0.7 : 1);
        for (const w of this.waves) {
          const gap = Math.abs(Math.hypot(i + 0.5 - w.i, j + 0.5 - w.j) - w.r);
          if (gap < 0.9) v[k] += (1 - gap / 0.9) * 0.05 * (w.L ? 0.55 + 0.45 * w.life : w.life) * f;
        }
        v[k] = (v[k] + (tgt - h[k]) * 0.05 * this.kk[k] * f) * Math.pow(0.86, f);
        h[k] = clamp(h[k] + v[k] * f, 0.08, 2.6);
        if (off) continue;
        let sq = 0;
        for (const kk of kicks) sq += kk.A * this.spring(time - kk.t - (yb - yTop) * DL);
        const H_ = Math.max(0.05, h[k] * (1 + 0.6 * clamp(sq, -1.15, 1))), u0 = i + gg, u1 = i + 1 - gg, v0 = j + gg, v1 = j + 1 - gg;
        const T = [this.pt(u0, v0, H_), this.pt(u1, v0, H_), this.pt(u1, v1, H_), this.pt(u0, v1, H_)];
        const B1 = this.pt(u1, v1, 0), B2 = this.pt(u0, v1, 0), B3 = this.pt(u1, v0, 0);
        const lift = clamp((h[k] - base[k]) / 1.1, 0, 1);
        // (26.11) a block under the header's content is drawn from darker pieces, as far as dimAt at its top face says
        // (16 steps, so the colours stay few); it regains its own as it leaves
        let cT = FT, cL2 = F2, cR3 = F3, kS = eS, kT = eT, kL = eL, rkLv = 0;
        if (dk && DIMR.length) {
          const mb = Math.round(dimAt((T[0][0] + T[2][0]) / 2, (T[0][1] + T[2][1]) / 2) * 16) / 16;
          if (mb > 0) { /* (26.11, «toward black»): the opaque faces 35% of the way to black, the edges and lights (light lines) 70% of the way, as in every effect */ const mk = mb * (typeof window.ZBS_DIMF === 'number' ? window.ZBS_DIMF : this.dimFace); cT = rkMix(FT, RKD[0], mk); cL2 = rkMix(F2, RKD[1], mk); cR3 = rkMix(F3, RKD[2], mk); rkLv = Math.round(mb * NL); const a = 1; kS = eS * a; kT = eT * a; kL = eL * a; }
        }
        // left face (v = v1)
        ctx.beginPath(); ctx.moveTo(B2[0], B2[1]); ctx.lineTo(B1[0], B1[1]); ctx.lineTo(T[2][0], T[2][1]); ctx.lineTo(T[3][0], T[3][1]); ctx.closePath();
        ctx.fillStyle = cL2; ctx.fill(); ctx.strokeStyle = rkLv ? dimStyle(fxInk(kS), rkLv) : fxInk(kS); ctx.stroke();
        // right face (u = u1)
        ctx.beginPath(); ctx.moveTo(B3[0], B3[1]); ctx.lineTo(B1[0], B1[1]); ctx.lineTo(T[2][0], T[2][1]); ctx.lineTo(T[1][0], T[1][1]); ctx.closePath();
        ctx.fillStyle = cR3; ctx.fill(); ctx.stroke();
        // top
        ctx.beginPath(); ctx.moveTo(T[0][0], T[0][1]); for (let q2 = 1; q2 < 4; q2++) ctx.lineTo(T[q2][0], T[q2][1]); ctx.closePath();
        ctx.fillStyle = lift > 0.05 ? mix(lift * 0.55) : cT;
        ctx.fill(); ctx.strokeStyle = rkLv ? dimStyle(lift > 0.3 ? fxHot(0.8) : fxInk(kT), rkLv) : lift > 0.3 ? fxHot(0.8) : fxInk(kT); ctx.stroke();
        // status lights on the right face: one row per unit of height, busier under load
        const rowsL = Math.max(1, Math.floor(h[k] * 3.2)), act = 0.12 + 0.8 * q + 0.4 * lift;
        for (let r = 0; r < rowsL; r++) {
          const z = (r + 0.6) / (rowsL + 0.4) * H_;
          for (let e = 0; e < 3; e++) {
            const vv = v0 + (v1 - v0) * (0.25 + e * 0.22), p = this.pt(u1, vv, z);
            const seed = Math.sin(k * 12.9898 + r * 78.233 + e * 37.719 + Math.floor(time * (2 + 6 * q)) * 4.1) * 43758.5453;
            const on = seed - Math.floor(seed) < act;
            ctx.fillStyle = rkLv ? dimStyle(on ? C.blue : fxInk(kL), rkLv) : on ? C.blue : fxInk(kL);
            ctx.fillRect(p[0] - 0.9 * DT, p[1] - 0.9 * DT, 1.8 * DT, 1.8 * DT);
          }
        }
      }
    }
  },
  scroll(d) {
    // inertia: every block is jolted right now, by the scroll itself, through this gesture's wave pattern
    const now = performance.now() / 1000, R = Math.random;
    { const ls = this.ls, keep = ls && now - ls.t < 0.2 ? ls.v * 0.8 : 0; this.ls = { v:Math.max(Math.abs(d), keep), t:now }; }
    let g = this.gest;
    if (!g || now - g.last > 0.3) {
      const an = R() * TAU, fr = 0.45 + R() * 0.7;
      g = this.gest = { cx:Math.cos(an) * fr, cy:Math.sin(an) * fr, ph:R() * TAU, depth:0.75 + R() * 0.25, last:now };
    }
    g.last = now; g.ph += Math.abs(d) * 0.035;
    const { v, ci, cj } = this;
    for (let k = 0; k < v.length; k++) {
      const m = 1 - g.depth * (0.5 + 0.5 * Math.sin(ci[k] * g.cx + cj[k] * g.cy + g.ph));
      v[k] = Math.min(0.11, v[k] + Math.abs(d) * 0.0032 * m);
    }
  },
  hscroll(d) {
    // sideways: no new random wave — one ripple rolls across the screen, the way the card travels, gentler
    this.hph = (this.hph || 0) + d * 0.05;
    const { v, ci, cj } = this;
    for (let k = 0; k < v.length; k++) {
      const m = 0.5 + 0.5 * Math.sin((ci[k] - cj[k]) * 0.7 + this.hph);
      v[k] = Math.min(0.08, v[k] + Math.abs(d) * 0.0016 * m * m);
    }
  },
  click(x, y) {
    // find the block under the click (nearest centre) and start the wave there
    let bi = 0, bj = 0, bd = Infinity;
    for (let k = 0; k < this.ci.length; k++) {
      const i = this.ci[k], j = this.cj[k], c = this.pt(i + 0.5, j + 0.5, this.h[k]), d = Math.hypot(c[0] - x, c[1] - y);
      if (d < bd) { bd = d; bi = i; bj = j; }
    }
    let L = 0;
    if (this.bleed) for (const [X, Y] of [[0, 0], [W, 0], [0, H], [W, H]]) { // the screen's corners in cell units
      const p = (Y - this.cy0) / this.b, q = (X - this.cx) / this.a, u = (p + q) / 2, vv = (p - q) / 2;
      L = Math.max(L, Math.hypot(u - bi - 0.5, vv - bj - 0.5) + 2);
    }
    this.waves.push({ i:bi + 0.5, j:bj + 0.5, r:0, life:1, L }); if (this.waves.length > 3) this.waves.shift();
  }
};

/* ---------- Виртуализация: one host, many virtual layers ---------- */
// A stack of thin dotted planes over one solid base: the hardware and the virtual machines on top of it.
// Resting, the layers lie almost flat on each other; as the cursor comes near they fan apart, and the
// dots under the cursor light up on every layer. A click spins the stack up like a deck being dealt: the
// layers lift apart and each one makes a full turn, one after another from the bottom, turning away from the
// side you clicked, with a little overshoot; while a layer turns its dots light up.
const Layers = {
  id:'layers', fade:0.86,
  resize() {
    const ar = area(); this.ar = ar;
    this.N = 6; this.g = mobile ? 9 : 11;
    this.A = ar.S * (mobile ? 0.36 : 0.33);
    this.cx = ar.cx; this.cy = ar.cy + ar.S * 0.12;
    this.gap = this.gap || 8; this.gv = 0;
    this.dz = new Float32Array(this.N); this.vz = new Float32Array(this.N);
    this.dx = new Float32Array(this.N); this.vx = new Float32Array(this.N);
    this.yaw = this.yaw || 0.62; this.spins = this.spins || [];
  },
  frame(dt) {
    const { N, g, A, dz, vz, ar } = this;
    const dd = Math.hypot(P.sx - this.cx, P.sy - (this.cy - this.gap * N / 2));
    const q = clamp(1 - dd / (ar.S * 0.75), 0, 1);
    const tgt = 6 + (ar.S * 0.085) * Math.pow(q, 1.3) * (P.idle ? 0.6 : 1);
    // near-critically damped: the stack opens and closes with at most one small overshoot
    this.gv += (tgt - this.gap) * 30 * dt; this.gv *= Math.exp(-8.5 * dt); this.gap += this.gv * dt;
    for (let k = 0; k < N; k++) { const kk = 60 + k * 6; vz[k] += -dz[k] * kk * dt; vz[k] *= Math.exp(-1.25 * Math.sqrt(kk) * dt); dz[k] += vz[k] * dt; }
    const sdx = this.dx, svx = this.vx;
    // (05.11, Alexandr) a tight, critically damped spring, and a hard stop: no layer ever reaches past the margin
    const lim = Math.max(0, Math.min(this.cx, W - this.cx) - 14 - A * 1.42);
    for (let k = 0; k < N; k++) {
      const kk = 220 + k * 30; svx[k] += -sdx[k] * kk * dt; svx[k] *= Math.exp(-2 * Math.sqrt(kk) * dt); sdx[k] += svx[k] * dt;
      if (sdx[k] > lim) { sdx[k] = lim; if (svx[k] > 0) svx[k] = 0; } else if (sdx[k] < -lim) { sdx[k] = -lim; if (svx[k] < 0) svx[k] = 0; }
    }
    let shx = 0;
    const yt = 0.62 + (P.idle ? 0.16 * Math.sin(time * 0.3) : clamp((P.sx - this.cx) / (ar.S * 1.4), -0.5, 0.5) * 0.8);
    this.yaw += (yt - this.yaw) * Math.min(1, dt * 2.5);
    // click spins: each layer turns a full circle after its own delay, easing out with an overshoot
    const sp = this.spins = this.spins.filter(q => time - q.t0 < 2.2);
    const ease = x => { const c = 1.9, y = x - 1; return 1 + (c + 1) * y * y * y + c * y * y; };
    let cY, sY;
    const proj = (u, v, z) => [this.cx + shx + (u * cY - v * sY), this.cy + (u * sY + v * cY) * 0.5 - z];
    const R = mobile ? 55 : 75;
    const lift = this.gap * (N - 1) / 2;
    for (let k = 0; k < N; k++) {
      let rot = 0, spin = 0;
      for (const q of sp) {
        const x = clamp((time - q.t0 - (k - 1) * 0.11) / 0.95, 0, 1);
        if (k > 0) { rot += q.dir * TAU * ease(x); spin = Math.max(spin, Math.sin(Math.PI * x)); }
      }
      cY = Math.cos(this.yaw + rot); sY = Math.sin(this.yaw + rot);
      { const room = Math.max(0, Math.min(this.cx, W - this.cx) - 14 - A * (Math.abs(cY) + Math.abs(sY))); shx = clamp(sdx[k], -room, room); }
      const zz = k * this.gap + Math.max(0, dz[k]) - lift;
      const c = [proj(-A, -A, zz), proj(A, -A, zz), proj(A, A, zz), proj(-A, A, zz)];
      ctx.beginPath(); ctx.moveTo(c[0][0], c[0][1]); for (let e = 1; e < 4; e++) ctx.lineTo(c[e][0], c[e][1]); ctx.closePath();
      if (k === 0) {
        // the hardware: a solid base
        ctx.fillStyle = fxInk(0.09); ctx.fill();
        ctx.strokeStyle = fxInk(0.55); ctx.lineWidth = LW * (1.4); ctx.stroke();
      } else {
        ctx.fillStyle = `rgba(${PAP.join(',')},0.82)`; ctx.fill();
        ctx.strokeStyle = k === N - 1 ? fxInk(0.5) : fxInk(0.26); ctx.lineWidth = LW * (1); ctx.stroke();
      }
      const dots = new Path2D(), hot = new Path2D();
      for (let a = 0; a < g; a++) for (let b = 0; b < g; b++) {
        const u = -A + (a + 0.5) / g * 2 * A, v = -A + (b + 0.5) / g * 2 * A, p = proj(u, v, zz);
        const h = clamp(1 - Math.hypot(p[0] - P.sx, p[1] - P.sy) / R, 0, 1);
        const hh = Math.max(h, spin * 0.6);
        if (hh > 0.15 && k > 0) { const rr = DT * (1.1 + hh * 1.6); hot.moveTo(p[0] + rr, p[1]); hot.arc(p[0], p[1], rr, 0, TAU); }
        else dots.rect(p[0] - 0.75 * DT, p[1] - 0.75 * DT, 1.5 * DT, 1.5 * DT);
      }
      ctx.fillStyle = k === 0 ? fxInk(0.45) : fxInk(0.32); ctx.fill(dots);
      ctx.fillStyle = C.blue; ctx.fill(hot);
    }
  },
  scroll(d) { const { vz, N } = this; for (let k = 1; k < N; k++) vz[k] += Math.abs(d) * (0.8 + k * 0.45) * (0.7 + Math.random() * 0.6); },
  // sideways: the stack shears like a deck slid across a table — the base holds, each layer above lags further
  hscroll(d) { const { vx, N } = this; for (let k = 1; k < N; k++) vx[k] += d * (1.6 + k * 1.6); },
  click(x) {
    // deal the deck: the stack lifts apart and every layer turns a full circle, away from the clicked side
    const { vz, N } = this;
    for (let k = 1; k < N; k++) vz[k] += 90 + k * 50;
    this.gv += 160;
    this.spins.push({ t0:time, dir:x < this.cx ? 1 : -1 }); if (this.spins.length > 3) this.spins.shift();
  }
};


/* ================= alternatives (04.11): two more for each of ПДн, платежи, ЦОД ================= */
const hash2 = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/* ---------- ПДн, вариант «Отпечаток»: a fingerprint written in letters, digits and symbols ---------- */
// A whorl fingerprint built on the golden ratio: the outline is √φ times taller than it is wide, and the
// core sits at the golden section of its height (0.382 from the top). Around the core the ridges wind in a
// spiral; toward the base they turn into gentle arches. The two ridge systems are blended by phase, not by
// value, so they join without a seam and form natural ridge endings and forks where they meet. Every ridge
// is a line of letters, digits and symbols set along its direction. Under the cursor the characters
// scramble, scatter and turn blue; a click sends a wave through the print; scrolling makes the ridges shiver.
const PHI = (1 + Math.sqrt(5)) / 2;
const Print = {
  id:'print', fade:0.86,
  CH:'АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЭЮЯABCDEFGHJKLMNPQRSTUVWXYZ0123456789@#$%&*+=/<>?№§',
  // returns the ridge phase as a unit-ish complex number [re, im] and the blended level (for ridge parity)
  field(u, v, h) {
    const cy = -1 + 2 / (PHI * PHI); // golden section of the height
    const uu = u + 0.025 * Math.sin(2.3 * v + 0.4), vv = v + 0.02 * Math.sin(2.6 * u + 0.2);
    let dy = vv - cy; const dx = uu / 0.82; dy = dy < 0 ? dy / 0.95 : dy / 1.25;
    const r = Math.hypot(dx, dy), th = Math.atan2(dx, -dy);
    const F = r + h / TAU * th;                          // spiral around the core
    const A = (vv - cy) / 1.25 + 0.45 * uu * uu;           // arches at the base
    let w = clamp((vv - cy - 0.8 * Math.abs(uu) - 0.4) / 0.4, 0, 1); w = w * w * (3 - 2 * w);
    const a1 = TAU * F / h, a2 = TAU * A / h;
    return [(1 - w) * Math.cos(a1) + w * Math.cos(a2), (1 - w) * Math.sin(a1) + w * Math.sin(a2), (1 - w) * F + w * A];
  },
  resize() {
    const ar = area(); this.ar = ar;
    const sy = this.sy = ar.S * 0.46, sx = this.sx = sy / Math.sqrt(PHI); // outline: height = √φ · width
    this.cx = ar.cx; this.cy = ar.cy;
    // fewer, wider-spaced ridges: about 2.1 character heights apart
    const fsz = this.fsz = mobile ? 8 : 9, gap = fsz * 0.68;
    const h = Math.max(0.068, 2.1 * fsz / sy), step = 1, tol = 0.65, e1 = 0.002;
    const cand = [];
    for (let y = -sy; y <= sy; y += step) for (let x = -sx; x <= sx; x += step) {
      const u = x / sy, v = y / sy, rx = (sx / sy) * (1 - 0.12 * Math.max(0, v));
      const e = (u / rx) ** 2 + v * v;
      if (e > 1) continue;
      const z = this.field(u, v, h), m = Math.hypot(z[0], z[1]);
      if (m < 0.15) continue;
      const zx = this.field(u + e1, v, h), zy = this.field(u, v + e1, h);
      // phase gradient (radians per px), wrap-safe via the angle of z' · conj(z)
      const gx = Math.atan2(zx[1] * z[0] - zx[0] * z[1], zx[0] * z[0] + zx[1] * z[1]) / (e1 * sy);
      const gy = Math.atan2(zy[1] * z[0] - zy[0] * z[1], zy[0] * z[0] + zy[1] * z[1]) / (e1 * sy);
      const g = Math.hypot(gx, gy) + 1e-9, dist = Math.abs(Math.atan2(z[1], z[0])) / g;
      if (dist > tol) continue;
      if (e > 0.84 && Math.random() < (e - 0.84) / 0.16) continue; // soft, slightly ragged outline
      cand.push(x, y, Math.atan2(gx, -gy), Math.round(z[2] / h));
    }
    const idx = []; for (let i = 0; i < cand.length / 4; i++) idx.push(i);
    for (let i = idx.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [idx[i], idx[j]] = [idx[j], idx[i]]; }
    const cell = gap, grid = new Map(), keep = [];
    const key = (a, b) => a * 73856093 ^ b * 19349663;
    for (const i of idx) {
      const x = cand[4 * i], y = cand[4 * i + 1], gx = Math.floor(x / cell), gy = Math.floor(y / cell);
      let ok = true;
      for (let a = -1; a <= 1 && ok; a++) for (let b = -1; b <= 1 && ok; b++) {
        const L = grid.get(key(gx + a, gy + b)); if (!L) continue;
        for (const j of L) if (Math.hypot(cand[4 * j] - x, cand[4 * j + 1] - y) < gap) { ok = false; break; }
      }
      if (!ok) continue;
      const kk = key(gx, gy); (grid.get(kk) || grid.set(kk, []).get(kk)).push(i); keep.push(i);
    }
    const m = this.m = keep.length;
    this.bx = new Float32Array(m); this.by = new Float32Array(m); this.an = new Float32Array(m); this.ri = new Int16Array(m);
    this.g = new Uint8Array(m);
    keep.forEach((i, j) => {
      let a = cand[4 * i + 2]; if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI; // never upside down
      this.bx[j] = cand[4 * i]; this.by[j] = cand[4 * i + 1]; this.an[j] = a; this.ri[j] = cand[4 * i + 3];
      this.g[j] = (Math.random() * this.CH.length) | 0;
    });
    this.dx = new Float32Array(m); this.dy = new Float32Array(m); this.vx = new Float32Array(m); this.vy = new Float32Array(m);
    this.waves = [];
  },
  frame(dt) {
    const { m, bx, by, an, g, dx, dy, vx, vy, cx, cy, CH } = this, nCh = CH.length;
    const R = mobile ? 95 : 135, tq = Math.floor(time * 7);
    for (const w of this.waves) { w.r += 520 * dt; w.life -= dt / 1.4; }
    this.waves = this.waves.filter(w => w.life > 0);
    const k = 90, damp = Math.exp(-11 * dt);
    ctx.font = `500 ${this.fsz}px ${MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let style = '';
    for (let j = 0; j < m; j++) {
      const X0 = cx + bx[j], Y0 = cy + by[j];
      const q = clamp(1 - Math.hypot(X0 - P.sx, Y0 - P.sy) / R, 0, 1);
      let tx = 0, ty = 0, hit = 0;
      if (q > 0) { const s = (j * 7 + tq) % 9973; tx = (hash2(s, 1.7) - 0.5) * 30 * q * q; ty = (hash2(s, 9.1) - 0.5) * 30 * q * q; }
      for (const w of this.waves) {
        const ex = X0 - w.x, ey = Y0 - w.y, d = Math.hypot(ex, ey) + 0.01, gp = Math.abs(d - w.r);
        if (gp < 26) { const p = (1 - gp / 26) * w.life * 260 * dt; vx[j] += ex / d * p + (hash2(j, w.r) - 0.5) * p; vy[j] += ey / d * p + (hash2(w.r, j) - 0.5) * p; hit = 1; }
      }
      vx[j] = (vx[j] + (tx - dx[j]) * k * dt) * damp; vy[j] = (vy[j] + (ty - dy[j]) * k * dt) * damp;
      dx[j] += vx[j] * dt; dy[j] += vy[j] * dt;
      // characters change now and then; fast under the cursor and in the wave
      if (!reduce && Math.random() < (0.03 + 9 * q + 6 * hit) * dt) g[j] = (Math.random() * nCh) | 0;
      const off = Math.abs(dx[j]) + Math.abs(dy[j]), lit = q > 0.12 || off > 3;
      const st = lit ? (q > 0.5 ? C.blue : fxHot(0.75)) : fxInk(0.72);
      if (st !== style) { ctx.fillStyle = st; style = st; }
      // set along the ridge; scattered characters lose their alignment
      const a = an[j] + (lit ? (hash2(j, tq) - 0.5) * 1.6 * q : 0), c = Math.cos(a), s = Math.sin(a);
      ctx.setTransform(DPR * c, DPR * s, -DPR * s, DPR * c, DPR * (OX + X0 + dx[j]), DPR * (OX + Y0 + dy[j]));
      ctx.fillText(CH[g[j]], 0, 0);
    }
    ctx.setTransform(DPR, 0, 0, DPR, DPR * OX, DPR * OX);
  },
  scroll(d) {
    // the ridges shiver like strings: neighbouring ridges kick in opposite directions, across the ridge
    const { m, an, ri, vx, vy } = this;
    for (let j = 0; j < m; j++) { const s = (ri[j] & 1 ? 1 : -1) * d * 2.2; vx[j] += -Math.sin(an[j]) * s; vy[j] += Math.cos(an[j]) * s; }
  },
  click(x, y) { this.waves.push({ x, y, r:0, life:1 }); if (this.waves.length > 3) this.waves.shift(); }
};

/* ---------- ЦОД, «Поток»: air drawn through one block, streaks as ropes ---------- */
// One wide block — a plain rectangle — stands in the hall. Cold air (light) comes from everywhere and every
// streak is a rope: its far end lies loose somewhere in the hall, its near end is tied into one of six evenly
// spaced holes in the block's front, where the ropes braid together. The air speeds up as it is drawn in.
// It leaves through the holes exactly opposite, warm (dark), as ropes too: each starts at its hole and flies
// off at its own small angle, slowing down.
// The block and its holes never move. Scroll is felt by the air through inertia: when the page moves, the tails
// want to stay where they were on the screen and then reluctantly catch up with the composition (no overshoot). The ropes are tied fast at the holes, so there they do not move at
// all; the further from a hole, the more they sway and the later — the sway runs along each rope away from the
// hole. For warm air that keeps «what is already out keeps flying as it flew»: each point of a warm rope
// carries the sway the air had when it left. Every path bends gently in and out of its hole (no sharp
// corners). The streaks are cut clean at their own ragged ends.
// Hover and click work like the threads of «Нити»: a field of strings over the hall (anchored at the block's
// faces) that the cursor presses aside and a click plucks; every streak bends with them.
const Flow = {
  id:'flow', fade:0,
  resize() {
    const ar = area(); this.ar = ar;
    // opts.bleed (19.11, P17 hero of «Решения для ЦОДов»): the text sits centred under the effect, so the block stands at
    // the exact middle of the screen, and the cold air comes in from beyond the left edge — no visible point where the
    // streaks begin. The scroll lag is stiffer and settles sooner (see scroll() / bump()). The home-page card keeps it all.
    const bleed = this.bleed = !!(opts && opts.bleed) && !card;
    this.K = bleed ? 0.28 : 0.5; this.OM = bleed ? 4.6 : 2.8;
    this.x0 = bleed ? -90 : mobile ? 0 : tr.r + 24; this.yA = mobile ? ar.y0 : H * 0.08; this.yB = ENDO && bleed ? ENDB - 6 : mobile ? ar.y1 : H * 0.92; // (26.11) the air ends at the shared end line
    const span = W - this.x0, hH = this.yB - this.yA;
    // (26.11, Alexandr: «the imaginary rack a little taller, narrower, and four holes, not three») in the hero: four
    // holes at the card's spacing (the block 4/6 of the card's height) and about three quarters of the card's width;
    // beside a text block the block stands in the middle of the field right of the text. The home card keeps six
    const cw = mobile ? (bleed ? 48 : 64) : bleed ? clamp(W * 0.08, 70, 112) : clamp(span * 0.15, 90, 150), ch = hH * (mobile ? 0.55 : 0.62);
    const holes = bleed ? 4 : 6, chH = bleed ? ch * holes / 6 : ch;
    const mid = bleed && tr.r > 0 && !mobile ? (tr.r + W) / 2 : W / 2;
    this.cL = bleed ? mid - cw / 2 : this.x0 + span * (mobile ? 0.5 : 0.52) - cw / 2; this.cR = this.cL + cw;
    // (26.11) on a narrow screen the cold air is seen only where it braids into the rack, so the rack stands lower in
    // the header: the fan then reaches down to the end line below the logos, as the other effects do
    const rmid = ENDO && bleed && mobile ? this.yB - chH / 2 - (this.yB - this.yA) * 0.12 : (this.yA + this.yB) / 2;
    this.cT = rmid - chH / 2; this.cB = this.cT + chH;
    // the holes, evenly spaced over the block's face; neither the block nor the holes ever move
    this.nH = holes; this.sp = chH / holes;
    this.off = 0; this.vo = 0; // the air's lag behind the page (scroll inertia), and its rate
    this.Lm = H * (bleed ? 0.16 : 0.24); // soft ceiling of the lag
    this.hist = []; this.rec();
    // the same density of air whatever room the hall has: streaks per px² of the hall (05.11, by Alexandr)
    const N = clamp(Math.round((W - this.x0) * hH * 0.00095), 60, 1200);
    this.ps = [];
    for (let k = 0; k < N; k++) this.ps.push(this.mk(true));
    // the string field (hover and click, as in «Нити»)
    const rs = this.rs = 14, cs = this.csx = 14;
    this.nr = Math.ceil((this.yB - this.yA + 120) / rs) + 1; this.nc = Math.ceil(W / cs) + 2; this.fy0 = this.yA - 60;
    this.fd = new Float32Array(this.nr * this.nc); this.fv = new Float32Array(this.nr * this.nc);
    this.pin = new Uint8Array(this.nc);
    for (let j = 0; j < this.nc; j++) { const x = j * cs - cs; this.pin[j] = x >= this.cL && x <= this.cR ? 1 : 0; }
  },
  hy(k) { return this.cT + (k + 0.5) * this.sp; },
  // Scroll lag (05.11, rewritten): `off` is how far the air lags behind the page, in px. A scroll of d px moves
  // the page by d, so the air keeps its place on the screen: off += d, exactly. Then it catches up with a
  // critically damped spring: starting from rest, easing in and out, never overshooting.
  OM:2.8, // the spring's rate: about 1.5 s to settle
  K:0.5, // how much of the scroll the tails keep
  rec() { // remember the lag and its rate, so warm air can tell the scroll that came after it left the hole
    this.hist.push([time, this.off, this.vo]);
    while (this.hist.length > 2 && time - this.hist[1][0] > 3.2) this.hist.shift();
  },
  stateAt(delay) { // [lag, rate] `delay` seconds ago
    const h = this.hist, t = time - Math.max(0, delay), n = h.length - 1;
    if (t >= h[n][0]) return [h[n][1], h[n][2]];
    if (t <= h[0][0]) return [h[0][1], h[0][2]];
    let lo = 0, hi = n;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (h[m][0] <= t) lo = m; else hi = m; }
    const a = h[lo], b = h[hi], f = (t - a[0]) / ((b[0] - a[0]) || 1e-6);
    return [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  },
  // the lag a rope point carries for scrolls that happened during the last `delay` seconds only: today's lag
  // minus what the lag from back then would have become on its own (the spring is linear, so this is exact)
  lagSince(delay) {
    if (delay <= 0) return 0;
    const [x, v] = this.stateAt(delay), w = this.OM;
    return this.off - (x + (v + w * x) * delay) * Math.exp(-w * delay);
  },
  sat(v) { const L = this.Lm; return L * Math.tanh(v / L); }, // a very long scroll can't drag the air off forever
  disp(x, y) {
    const { nr, nc, rs, csx, fd } = this;
    const fi = clamp((y - this.fy0) / rs, 0, nr - 1.001), fj = clamp((x + csx) / csx, 0, nc - 1.001);
    const i = fi | 0, j = fj | 0, a = fi - i, b = fj - j, k = i * nc + j;
    return (fd[k] * (1 - b) + fd[k + 1] * b) * (1 - a) + (fd[k + nc] * (1 - b) + fd[k + nc + 1] * b) * a;
  },
  mk(anywhere) {
    // with bleed every cold streak is cut somewhere off the screen, so it is already in flight when it appears
    const xs = this.bleed ? -14 - Math.random() * 70 : this.x0 + (mobile ? 6 : 10) + Math.random() * (mobile ? 50 : 90);
    const xe = W - Math.random() * (mobile ? 50 : 110);
    const x = anywhere ? xs + Math.random() * (W - xs) : xs - 10 - Math.random() * 30;
    const y0 = this.yA + Math.random() * (this.yB - this.yA);
    // the hall is shared out evenly between the holes, top to bottom: same air for each, ropes never cross
    const hole = clamp(Math.floor((y0 - this.yA) / (this.yB - this.yA) * this.nH), 0, this.nH - 1);
    return { x, y0, hole, xs, xe, sl:(Math.random() - 0.5) * 0.22 + (Math.random() - 0.5) * 0.05, ph:Math.random() * TAU, w:0.6 + Math.random() * 0.9 };
  },
  // a streak is a stretch of its rope: the rope's height at x, given the air's speed U
  ropeY(p, x, U) {
    const { cL, cR, x0 } = this;
    const dr = Math.sin(time * p.w * 1.7 + p.ph) * 5 + Math.sin(time * p.w * 3.1 + p.ph * 2.3) * 2.5;
    if (x < cL) {
      // cold: from its loose far end to its hole. The bend gathers near the hole (the ropes braid there) and
      // eases in: level far away, level again as it enters — a soft curve, no corner. Scroll sway: none at
      // the hole, growing and arriving later with distance from it.
      // the rope rounds outward into the hole, like a bell mouth: level far away, steepening as it is drawn in
      const t = clamp((x - x0) / (cL - x0), 0, 1), f = Math.pow(t, 2.6);
      const H = this.hy(p.hole), q = 1 - t * t, w = q * Math.sqrt(q); // the tail keeps its whole place, the hole none
      // scroll: the tail stays where it was on the screen; the tie into the hole eases it off smoothly
      return p.y0 + (H - p.y0) * f + dr * (1 - t) * (1 - t) + this.sat(this.off * w);
    }
    if (x > cR) {
      // warm: from its hole at its own angle, leaving level and curving gently onto it; each point carries
      // the sway the air had when it left (g px out = g/speed seconds ago), none at the hole itself
      const g = x - cR, H = this.hy(p.hole);
      // flaring out of the hole like a trumpet: steeper at the mouth, settling onto its own angle
      // scroll: air that left the hole Δ seconds ago was at the hole then (no lag); only the page moves since
      // then left it behind — so its lag is today's lag minus what was already there when it left, faded
      const dl = g / (1.35 * U + 1), e = clamp(g / 200, 0, 1), tie = e * e * (3 - 2 * e);
      const lag = this.sat(this.lagSince(dl) * tie);
      return H + p.sl * (g + 55 * (1 - Math.exp(-g / 45))) + dr * clamp((g - 100) / 200, 0, 1) + lag;
    }
    return null; // inside the block: hidden
  },
  frame(dt) {
    this.wind = (this.wind || 0) * Math.exp(-1.8 * dt);
    const U = (mobile ? 170 : 200) * (reduce ? 0 : 1) * (1 + (this.wind || 0));
    const { cL, cR, cT, cB, nr, nc, rs, csx, fd, fv, pin } = this;
    // the tails' lag behind the page: they stayed where they were when the page moved, and now ease back
    // after the rest of the composition — reluctantly, never overshooting
    { // critically damped spring, stepped exactly
      const w = this.OM, x = this.off, v = this.vo, e = Math.exp(-w * dt), c = v + w * x;
      this.off = (x + c * dt) * e; this.vo = (v - w * c * dt) * e;
      if (Math.abs(this.off) < 0.01 && Math.abs(this.vo) < 0.01) { this.off = 0; this.vo = 0; }
    }
    this.rec();
    // the strings (hover and click), as in «Нити»
    {
      const R = mobile ? 90 : 130, R2 = R * R, px = P.sx, py = P.sy;
      const str = P.idle ? 0 : 1.1 + Math.min(1, P.speed * 0.02);
      const f = Math.min(3, dt * 60), steps = Math.max(1, Math.ceil(f)), sf = f / steps, dmp = Math.pow(0.9, sf);
      for (let s = 0; s < steps; s++) {
        for (let i = 0; i < nr; i++) {
          const yb = this.fy0 + i * rs, o = i * nc;
          for (let j = 0; j < nc; j++) {
            const k = o + j;
            if (pin[j]) { fd[k] = 0; fv[k] = 0; continue; }
            let acc = -fd[k] * 0.02;
            const l = j > 0 && !pin[j - 1] ? fd[k - 1] : 0, r = j < nc - 1 && !pin[j + 1] ? fd[k + 1] : 0;
            acc += (l + r - 2 * fd[k]) * 0.22;
            const dx = j * csx - csx - px, dy = yb + fd[k] - py, dd = dx * dx + dy * dy;
            if (dd < R2) { const q = 1 - Math.sqrt(dd) / R; acc += (dy >= 0 ? 1 : -1) * q * q * str * 2.4; }
            fv[k] = (fv[k] + acc * sf) * dmp;
          }
          for (let j = 0; j < nc; j++) fd[o + j] += fv[o + j] * sf;
        }
      }
    }
    const cold = new Path2D(), warm = new Path2D(), M = 9;
    for (let i = 0; i < this.ps.length; i++) {
      const p = this.ps[i];
      // the air speeds up as it is drawn into the hole, rushes through, and slows down after it
      let ux;
      if (p.x < cL) { const t = clamp((p.x - this.x0) / (cL - this.x0), 0, 1); ux = U * (0.55 + 1.45 * t * t * t); }
      else if (p.x <= cR) ux = U * 2;
      else ux = U * (1 + Math.exp(-(p.x - cR) / 120));
      p.x += ux * dt;
      // faster air leaves a longer streak, so the rush into the holes reads as a run of lines
      const step = 6.5 * (U > 0 ? ux / U : 1);
      if (p.x - step * (M - 1) > p.xe) { this.ps[i] = this.mk(false); continue; }
      // the streak: a stretch of its rope behind the head, cut clean at its own xs and xe
      let pen = false, px0 = 0, py0 = 0, side0 = 0;
      for (let j = M - 1; j >= 0; j--) {
        const X = p.x - j * step;
        const Y0 = X >= p.xs && X <= p.xe ? this.ropeY(p, X, U) : null;
        const side = X < cL ? -1 : 1;
        if (Y0 === null) { pen = false; continue; }
        const Y = Y0 + this.disp(X, Y0), G = side < 0 ? cold : warm;
        if (pen && side === side0) G.lineTo(X, Y); else { G.moveTo(X, Y); }
        pen = true; px0 = X; py0 = Y; side0 = side;
      }
    }
    ctx.lineCap = 'butt'; ctx.lineJoin = 'round'; ctx.lineWidth = LW * (1.4);
    // cold air light, warm air dark — one hue, the difference is in lightness
    ctx.strokeStyle = fxInk(0.28); ctx.stroke(cold);
    ctx.strokeStyle = fxInk(0.78); ctx.stroke(warm);
    // the block on top, a plain rectangle
    ctx.fillStyle = TH.paper; ctx.fillRect(cL, cT, cR - cL, cB - cT);
    ctx.strokeStyle = fxInk(0.55); ctx.lineWidth = LW * (1.4); ctx.strokeRect(cL, cT, cR - cL, cB - cT);
  },
  hscroll(d) {
    // sideways the hall is carried against or along the air: carried left the air rushes faster (a tailwind
    // for a stream that runs right), carried right it slows; the tails keep their vertical place untouched
    this.wind = clamp((this.wind || 0) + d * 0.014, -0.55, 1.1);
  },
  scroll(d, raw) {
    // the page moved by `raw` px (unclamped); the tails keep their place on the screen, so in the section they
    // shift the other way by exactly as much, then the spring brings them back after the composition
    // (05.11, weakened by Alexandr: the tail keeps about half of its place)
    const r = raw === undefined ? d : raw;
    if (!this.bleed) { this.off += r * this.K; return; }
    // (19.11, bleed) harder to push: the tails keep less of their place (K), and the further they already lag, the
    // harder the next push — the lag itself can never bank up past its ceiling, so a long fling no longer leaves a
    // big reserve that takes seconds to drain while the tails sit pinned at the ceiling
    { const now = performance.now() / 1000, ls = this.ls, keep = ls && now - ls.t < 0.2 ? ls.v * 0.8 : 0; this.ls = { v:Math.max(Math.abs(d), keep), t:now }; }
    const L = this.Lm, u = clamp(this.off / L, -0.97, 0.97), away = r * this.off > 0;
    this.off = clamp(this.off + r * this.K * (away ? 1 - u * u : 1), -0.97 * L, 0.97 * L);
  },
  // (19.11, bleed) the page hitting its top: the trackpad's leftover momentum no longer streams in as scroll that keeps
  // dragging the tails. The first push of the gesture is one soft impact — the air carries on a little the way the page
  // was going and settles back on the spring; the rest of that gesture's push is swallowed (see draw())
  bump(d) {
    if (!this.bleed) { this.scroll(d, d); return; }
    const now = performance.now() / 1000, fresh = !this.bt || now - this.bt > 0.3;
    this.bt = now;
    if (!fresh) return;
    const ls = this.ls, vin = ls && now - ls.t < 0.2 ? ls.v : 0, A = clamp(Math.max(vin, Math.abs(d) * 0.25) / 40, 0.18, 1);
    this.vo += A * 150; // peak ≈ 150·A / (OM·e) ≈ 12·A px
  },
  click(cx, cy) {
    // pluck the strings near the click, as in «Нити»
    const { nr, nc, rs, csx, fv, fd, pin } = this;
    for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) {
      if (pin[j]) continue;
      const x = j * csx - csx, y = this.fy0 + i * rs + fd[i * nc + j], dy = y - cy;
      if (Math.abs(dy) > 140) continue;
      fv[i * nc + j] += (dy >= 0 ? 1 : -1) * 10 * Math.exp(-(((x - cx) / 70) ** 2)) * (1 - Math.abs(dy) / 140);
    }
  }
};

/* ================= Защита платёжных систем (05.11) ================= */

/* ---------- Платежи, «Чип»: a payment chip on its circuit, in conversation with the cursor ---------- */
// A card chip drawn as line art, traces running out from its contacts with PCB-style 45° bends.
// Hover — the cursor is a contactless reader: when it comes near, it sends little NFC arcs toward the chip,
//   its data enters the nearest trace and travels into the chip, the contact it lands on lights up, and the
//   chip plate leans toward the reader (a slight parallax tilt).
// Click — an authorisation that starts where you click. Off the chip, the click is a terminal: a faint ring
//   spreads from it, each trace picks the request up at its point nearest the click (closer traces first) and
//   carries it into the chip; the contacts light in the order the requests arrive, compute for a moment, the
//   centre pad draws a tick, and the answer runs back along the nearest trace to the click, where a ring
//   confirms it. On the chip itself, the chip is the one asking: the contacts nearest the click light first,
//   the request runs out along every trace, the terminals answer, then the tick.
// Scroll — every scroll gesture re-routes the board. A trace is a chain of up to two 45° bends: straight out of
//   the chip, a bend, a straight run, a second bend, the long leg to its terminal. Where each bend sits, which way
//   and how far it jogs, whether the second bend exists at all and how far the trace reaches — all of it is
//   drawn anew at the start of each gesture, in one of several moods (a twist around the chip, a fan, a pinch
//   where traces cross, or loose), and every trace springs into its new route with its own stiffness, so the
//   joints slide, appear and vanish, and everything overshoots and bounces before it settles. The new pattern
//   stays until the next gesture. While the scroll goes on, it also tugs the bends round in the scroll's
//   direction. The traces stay solid lines throughout.
const Chip = {
  id:'chip', fade:0.86,
  resize() {
    const ar = area(); this.ar = ar;
    const cs = this.cs = ar.S * (mobile ? 0.34 : 0.3);
    this.cx = ar.cx; this.cy = ar.cy;
    const hw = this.hw = cs * 0.62, hh = this.hh = cs * 0.48;
    this.ix = hw * 0.38; this.iy = hh * 0.42;
    this.tr = [];
    const add = (sx, sy, dx, dy, pad) => {
      const reach = dx !== 0 ? (dx > 0 ? ar.x1 - sx : sx - ar.x0) : (dy > 0 ? ar.y1 - sy : sy - ar.y0);
      const k = 70 + Math.random() * 70;
      const t = { sx, sy, dx, dy, pad, reach, lit:0, via:0, k,
        sw:dx !== 0 ? dx : -dy,                              // which sideways direction is "clockwise"
        side:Math.sign(dx !== 0 ? sy - cy0 : sx - cx0) || 1, // which half of its side of the chip it leaves from
        // route springs: [first straight, first jog, middle straight, second jog, total reach]
        q:new Float32Array(5), v:new Float32Array(5), g:new Float32Array(5),
        pts:[[0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], seg:[], len:0 };
      this.route(t, 'loose'); t.q.set(t.g);
      this.geom(t); this.tr.push(t);
    };
    const cx0 = this.cx, cy0 = this.cy;
    const nS = mobile ? 5 : 7, nT = mobile ? 3 : 5, cy = this.cy, cx = this.cx;
    const sidePad = y => y < cy - hh * 0.33 ? 0 : y > cy + hh * 0.33 ? 2 : 1;
    for (let i = 0; i < nS; i++) { const y = cy - hh * 0.8 + hh * 1.6 * (i + 0.5) / nS; add(cx - hw, y, -1, 0, sidePad(y)); add(cx + hw, y, 1, 0, 3 + sidePad(y)); }
    for (let i = 0; i < nT; i++) { const x = cx - hw * 0.8 + hw * 1.6 * (i + 0.5) / nT; add(x, cy - hh, 0, -1, 6); add(x, cy + hh, 0, 1, 7); }
    this.pads = new Float32Array(9);
    this.ps = []; this.tilt = [0, 0]; this.feed = 0;
    this.hs = null; this.rings = []; // the authorisation in progress, and its rings on the canvas
  },
  route(t, mood, mix) { // draw a new target route for trace t; `mix` < 1 moves only that share of the way to it
    const R = Math.random, g0 = t.g, g = new Float32Array(5), sgn = () => (R() < 0.5 ? -1 : 1);
    // the mood sets which way the bends lean; each trace adds its own randomness on top
    const lean = mood === 'twist' ? t.sw * this.spin : mood === 'fan' ? t.side : mood === 'pinch' ? -t.side : 0;
    const j = (lo, hi) => (lean !== 0 && R() < 0.8 ? lean : sgn()) * (lo + R() * (hi - lo));
    g[0] = 4 + R() * 46;
    g[1] = R() < 0.12 ? 0 : j(14, 52);
    const two = R() < 0.6;
    g[2] = two ? 6 + R() * 50 : 0;
    g[3] = two ? j(14, 44) * (R() < 0.3 ? -1 : 1) : 0;
    g[4] = t.reach * (0.55 + R() * 0.45);
    const m = mix === undefined ? 1 : mix;
    for (let i = 0; i < 5; i++) g0[i] += (g[i] - g0[i]) * m;
  },
  geom(t) { // rebuild the route from its springs and refresh lengths
    const { sx, sy, dx, dy, pts, q } = t;
    const a = Math.max(2, q[0]), j1 = q[1], m = Math.max(0, q[2]), j2 = q[3];
    const e = Math.max(8, q[4] - a - Math.abs(j1) - m - Math.abs(j2));
    const step = (i, out, lat) => { // from point i-1: `out` along the trace direction, `lat` sideways
      pts[i][0] = pts[i - 1][0] + dx * out + (dx === 0 ? lat : 0);
      pts[i][1] = pts[i - 1][1] + dy * out + (dy === 0 ? lat : 0);
    };
    pts[0][0] = sx; pts[0][1] = sy;
    step(1, a, 0); step(2, Math.abs(j1), j1); step(3, m, 0); step(4, Math.abs(j2), j2); step(5, e, 0);
    let len = 0; t.seg = [0];
    for (let i = 1; i < t.pts.length; i++) { len += Math.hypot(t.pts[i][0] - t.pts[i - 1][0], t.pts[i][1] - t.pts[i - 1][1]); t.seg.push(len); }
    t.len = len;
  },
  at(t, s) { // point at arc length s along trace t, measured from the chip
    const { pts, seg } = t;
    let i = 1; while (i < seg.length - 1 && seg[i] < s) i++;
    const f = clamp((s - seg[i - 1]) / Math.max(1e-6, seg[i] - seg[i - 1]), 0, 1);
    return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f];
  },
  nearest(t, x, y) { // closest arc length on trace t to (x, y), and the distance
    let best = 0, bd = Infinity;
    for (let s = 0; s <= t.len; s += 8) { const p = this.at(t, s), d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; best = s; } }
    return [best, bd];
  },
  padRect(k) {
    const { cx, cy, hw, hh, ix, iy } = this, b = hh * 0.33;
    if (k < 3) { const y0 = [cy - hh, cy - b, cy + b][k], y1 = [cy - b, cy + b, cy + hh][k]; return [cx - hw, y0, hw - ix, y1 - y0]; }
    if (k < 6) { const j = k - 3, y0 = [cy - hh, cy - b, cy + b][j], y1 = [cy - b, cy + b, cy + hh][j]; return [cx + ix, y0, hw - ix, y1 - y0]; }
    if (k === 6) return [cx - ix, cy - hh, ix * 2, hh - iy];
    if (k === 7) return [cx - ix, cy + iy, ix * 2, hh - iy];
    return [cx - ix, cy - iy, ix * 2, iy * 2];
  },
  frame(dt) {
    const { cx, cy, hw, hh, ix, iy, pads } = this, R = this.ar.S * 0.5;
    for (let k = 0; k < 9; k++) pads[k] *= Math.exp(-3 * dt);
    // the reader: how close the cursor is to the chip
    const dC = Math.hypot(P.sx - cx, P.sy - cy), near = P.idle ? 0 : clamp(1 - (dC - hw) / R, 0, 1);
    const tx = near * clamp((P.sx - cx) / R, -1, 1), ty = near * clamp((P.sy - cy) / R, -1, 1);
    this.tilt[0] += (tx - this.tilt[0]) * Math.min(1, dt * 6); this.tilt[1] += (ty - this.tilt[1]) * Math.min(1, dt * 6);
    // trace springs: underdamped, so they overshoot and bounce back
    for (const t of this.tr) {
      const { q, v, g } = t;
      for (let i = 0; i < 5; i++) {
        v[i] += (g[i] - q[i]) * t.k * (0.85 + i * 0.08) * dt; v[i] *= Math.exp(-3.2 * dt); q[i] += v[i] * dt;
      }
      q[1] = clamp(q[1], -80, 80); q[3] = clamp(q[3], -80, 80);
      this.geom(t);
    }
    for (const r of this.rings) { r.r += r.v * dt; r.life -= dt / r.dur; }
    this.rings = this.rings.filter(r => r.life > 0);
    // the trace nearest to the reader carries its data in
    let feedT = null, feedS = 0;
    if (near > 0.05) {
      let bd = Infinity;
      for (const t of this.tr) { const [s, d] = this.nearest(t, P.sx, P.sy); if (d < bd) { bd = d; feedT = t; feedS = s; } }
      if (bd > 70) feedT = null;
    }
    if (feedT && !reduce) {
      this.feed += dt * 7;
      while (this.feed > 1) { this.feed -= 1; this.ps.push({ t:feedT, s:feedS, v:-220, kind:'in' }); }
      feedT.lit = 1;
    }
    // ambient traffic: a trickle from the terminals
    if (!reduce && Math.random() < 1.2 * dt) { const t = this.tr[(Math.random() * this.tr.length) | 0]; this.ps.push({ t, s:t.len, v:-(80 + Math.random() * 50), kind:'amb' }); }
    // traces
    ctx.lineJoin = 'round';
    for (const t of this.tr) {
      t.lit *= Math.exp(-2.5 * dt); t.via *= Math.exp(-3 * dt);
      ctx.strokeStyle = t.lit > 0.05 ? fxHot((0.22 + 0.5 * t.lit).toFixed(3)) : fxInk(0.2);
      ctx.lineWidth = LW * (1.2);
      ctx.beginPath(); t.pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
      const e = t.pts[t.pts.length - 1];
      ctx.fillStyle = t.via > 0.1 ? fxHot((0.3 + 0.7 * t.via).toFixed(3)) : TH.paper;
      ctx.beginPath(); ctx.arc(e[0], e[1], 2.8 + t.via * 2, 0, TAU); ctx.fill(); ctx.stroke();
    }
    // pulses
    const amb = new Path2D(), inn = new Path2D(), out = new Path2D(), ret = new Path2D();
    const hs = this.hs;
    for (let i = this.ps.length - 1; i >= 0; i--) {
      const p = this.ps[i];
      if (p.wait > 0) { p.wait -= dt; continue; } // a request waiting for the click's ring to reach its trace
      p.s += p.v * dt;
      if (p.stop !== undefined && p.v > 0 && p.s >= p.stop) {
        // the answer has reached the click point: confirm it there
        const pt = this.at(p.t, p.stop); this.rings.push({ x:pt[0], y:pt[1], r:4, v:70, life:1, dur:0.9, ok:true });
        p.t.lit = 1; this.ps.splice(i, 1); continue;
      }
      if (p.s <= 0) {
        if (p.kind !== 'amb') pads[p.t.pad] = 1; else pads[p.t.pad] = Math.max(pads[p.t.pad], 0.25);
        if ((p.kind === 'ret' || p.kind === 'req') && hs) hs.back++;
        this.ps.splice(i, 1); continue;
      }
      if (p.s >= p.t.len) {
        if (p.kind === 'out') { p.t.via = 1; this.ps.push({ t:p.t, s:p.t.len, v:-400, kind:'ret' }); }
        this.ps.splice(i, 1); continue;
      }
      const pt = this.at(p.t, p.s), path = p.kind === 'amb' ? amb : p.kind === 'in' || p.kind === 'req' ? inn : p.kind === 'out' ? out : ret;
      const r = DT * (p.kind === 'amb' ? 1.8 : 2.4);
      path.moveTo(pt[0] + r, pt[1]); path.arc(pt[0], pt[1], r, 0, TAU);
    }
    if (this.ps.length > 400) this.ps.splice(0, this.ps.length - 400);
    ctx.fillStyle = fxInk(0.55); ctx.fill(amb);
    ctx.fillStyle = C.blue; ctx.fill(inn); ctx.fill(out);
    ctx.fillStyle = C.navy; ctx.fill(ret);
    // the handshake: once every answer is back, the contacts compute for a moment, then the tick
    if (hs) {
      hs.t += dt;
      if (hs.stage === 0 && (hs.back >= hs.need || hs.t > 4)) { hs.stage = 1; hs.t = 0; }
      if (hs.stage === 1) {
        if (Math.random() < 30 * dt) pads[(Math.random() * 8) | 0] = 1;
        if (hs.t > 0.55) { hs.stage = 2; hs.t = 0; }
      }
      if (hs.stage === 2 && hs.answer && hs.t > 0.3) {
        // the answer goes back along the trace nearest to the click
        this.ps.push({ t:hs.answer.t, s:0.01, v:440, kind:'out', stop:hs.answer.s }); hs.answer = null;
      }
      if (hs.stage === 2 && hs.t > 1.6) this.hs = null;
    }
    for (const r of this.rings) {
      ctx.strokeStyle = r.ok ? fxHot((0.9 * r.life).toFixed(3)) : fxHot((0.22 * r.life).toFixed(3));
      ctx.lineWidth = LW * (r.ok ? 1.6 : 1); ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, TAU); ctx.stroke();
    }
    // the chip, leaning toward the reader: a shadow plate below, the plate itself nudged the other way
    const sx = -this.tilt[0] * 7, sy = -this.tilt[1] * 7, lx = this.tilt[0] * 3, ly = this.tilt[1] * 3;
    const rr = Math.min(hw, hh) * 0.28;
    const plate = (ox, oy) => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx - hw + ox, cy - hh + oy, hw * 2, hh * 2, rr) : ctx.rect(cx - hw + ox, cy - hh + oy, hw * 2, hh * 2); };
    if (near > 0.02) { plate(sx, sy + 3); ctx.fillStyle = fxInk((0.08 * near).toFixed(3)); ctx.fill(); }
    ctx.save(); ctx.translate(lx, ly);
    plate(0, 0); ctx.fillStyle = TH.paper; ctx.fill();
    ctx.save(); plate(0, 0); ctx.clip();
    for (let k = 0; k < 9; k++) if (pads[k] > 0.03) {
      const [x, y, w, h] = this.padRect(k);
      ctx.fillStyle = fxHot((0.55 * pads[k]).toFixed(3)); ctx.fillRect(x, y, w, h);
    }
    ctx.restore();
    plate(0, 0); ctx.strokeStyle = C.navy; ctx.lineWidth = LW * (1.6); ctx.stroke();
    ctx.lineWidth = LW * (1.2); ctx.beginPath();
    ctx.moveTo(cx - hw, cy - hh * 0.33); ctx.lineTo(cx - ix, cy - hh * 0.33); ctx.moveTo(cx - hw, cy + hh * 0.33); ctx.lineTo(cx - ix, cy + hh * 0.33);
    ctx.moveTo(cx + hw, cy - hh * 0.33); ctx.lineTo(cx + ix, cy - hh * 0.33); ctx.moveTo(cx + hw, cy + hh * 0.33); ctx.lineTo(cx + ix, cy + hh * 0.33);
    ctx.moveTo(cx, cy - hh); ctx.lineTo(cx, cy - iy); ctx.moveTo(cx, cy + iy); ctx.lineTo(cx, cy + hh);
    ctx.stroke();
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx - ix, cy - iy, ix * 2, iy * 2, rr * 0.6) : ctx.rect(cx - ix, cy - iy, ix * 2, iy * 2); ctx.stroke();
    if (this.hs && this.hs.stage === 2) {
      // approved: a tick drawn into the centre pad, then it fades
      const t = this.hs.t, k = clamp(t / 0.35, 0, 1), a = clamp(1.6 - t, 0, 1);
      const p0 = [cx - ix * 0.45, cy + iy * 0.02], p1 = [cx - ix * 0.1, cy + iy * 0.42], p2 = [cx + ix * 0.5, cy - iy * 0.4];
      const L1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), L2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), d = k * (L1 + L2);
      ctx.strokeStyle = fxHot(a.toFixed(3)); ctx.lineWidth = LW * (2.4); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p0[0], p0[1]);
      if (d <= L1) ctx.lineTo(p0[0] + (p1[0] - p0[0]) * d / L1, p0[1] + (p1[1] - p0[1]) * d / L1);
      else { ctx.lineTo(p1[0], p1[1]); const f = (d - L1) / L2; ctx.lineTo(p1[0] + (p2[0] - p1[0]) * f, p1[1] + (p2[1] - p1[1]) * f); }
      ctx.stroke(); ctx.lineCap = 'butt';
    }
    ctx.restore();
    // contactless arcs from the reader toward the chip
    if (near > 0.05) {
      const ang = Math.atan2(cy - P.sy, cx - P.sx);
      for (let k = 0; k < 3; k++) {
        const ph = (time * 1.4 + k / 3) % 1, r = 10 + ph * 26, a = near * (1 - ph) * 0.8;
        ctx.strokeStyle = fxHot(a.toFixed(3)); ctx.lineWidth = LW * (1.4);
        ctx.beginPath(); ctx.arc(P.sx, P.sy, r, ang - 0.6, ang + 0.6); ctx.stroke();
      }
    }
  },
  scroll(d) {
    // a new gesture (a pause before it, or a long one running on) draws a new board in a new mood
    // (05.11, Alexandr: much weaker) a gesture moves the board only part of the way to a new routing, a long
    // scroll re-routes rarely, a slight drift does not re-route at all, and the tug is a fraction of what it was
    const now = performance.now() / 1000;
    if (Math.abs(d) > 2 && (!(now - this.lastSc < 0.3) || now - this.lastNew > 2)) {
      const moods = ['twist', 'fan', 'pinch', 'loose'].filter(m => m !== this.mood);
      this.mood = moods[(Math.random() * moods.length) | 0]; this.spin = Math.sign(d) || 1;
      for (const t of this.tr) this.route(t, this.mood, 0.3);
      this.lastNew = now;
    }
    if (Math.abs(d) > 2) this.lastSc = now;
    // and the scroll itself tugs the bends round in its direction, gently
    for (const t of this.tr) { t.v[1] += d * 0.4 * t.sw; t.v[3] += d * 0.25 * t.sw; t.v[4] += Math.abs(d) * 0.25 * (Math.random() * 2 - 1); }
  },
  hscroll(d) {
    // sideways the board is not re-routed: the traces trail behind the travel — the bends of the vertical ones
    // swing back, the horizontal ones stretch on the trailing side and shorten on the leading one
    for (const t of this.tr) {
      if (t.dx === 0) { t.v[1] += d * 0.35; t.v[3] += d * 0.2; }
      else t.v[4] += d * 0.45 * t.dx;
    }
  },
  click(x, y) {
    this.ps = this.ps.filter(p => p.kind === 'amb' || p.kind === 'in');
    const onChip = Math.abs(x - this.cx) < this.hw && Math.abs(y - this.cy) < this.hh;
    if (onChip) {
      // the chip asks: contacts nearest the click light first, the request runs out along every trace
      for (let k = 0; k < 9; k++) { const [px, py, w, h] = this.padRect(k), d = Math.hypot(px + w / 2 - x, py + h / 2 - y); this.pads[k] = clamp(1 - d / (this.hw * 1.6), 0.15, 1); }
      for (const t of this.tr) this.ps.push({ t, s:0.01, v:440, kind:'out' });
      this.hs = { stage:0, t:0, back:0, need:this.tr.length, answer:null };
      return;
    }
    // the click is a terminal: a ring spreads from it, every trace picks the request up where the ring first
    // touches it, nearest traces first
    const sp = 650;
    this.rings.push({ x, y, r:0, v:sp, life:1, dur:1.2 });
    let best = null;
    for (const t of this.tr) {
      const [s, d] = this.nearest(t, x, y);
      this.ps.push({ t, s:Math.max(0.5, s), v:-420, kind:'req', wait:d / sp });
      if (!best || d < best.d) best = { t, s, d };
    }
    best.t.lit = 1;
    this.hs = { stage:0, t:0, back:0, need:this.tr.length, answer:{ t:best.t, s:best.s } };
  }
};

/* ---------- ПДн, «Отпечаток-профиль»: an empty-avatar silhouette drawn with fingerprint ridges ---------- */
// Ridges are strings of letters, digits and symbols that drift slowly along their own tracks; scroll, hover and click react (see frame). The silhouette (a head over rounded shoulders, like a missing-avatar
// placeholder, with a narrow gap for the neck) is filled with fingerprint ridges: the head is a whorl — ridges
// winding in a spiral around a core set a little above the head's centre — and the shoulders are an arch
// pattern: ridges cross from side to side, rising in the middle and flattening toward the bottom. Ridges are
// the zero lines of a phase field traced with marching squares, joined into whole ridges and ended just inside
// the silhouette with round caps (no mask), laid out once as resampled tracks; each frame only places the glyphs.
const Profile = {
  id:'profile', fade:0.86,
  resize() {
    const ar = area();
    const Hf = Math.min((ar.y1 - ar.y0) * 0.96, (ar.x1 - ar.x0) * 1.15), Wf = Hf * 0.86;
    const ox = ar.cx - Wf / 2, oy = ar.cy - Hf / 2;
    // the figure in its own unit box (x across, y down), scaled by Hf
    const head = { x:0.5 * 0.86, y:0.355, r:0.2 }; // just above the shoulders: a narrow neck gap (05.11)
    const body = { yt:0.6, a:0.41, b:0.24 }; // shoulders: a dome of half-width a, rising b above its sides
    const cxF = 0.5 * 0.86;
    // shoulders: an elliptical dome on vertical sides, cut off at the bottom of the box
    const bx = ox + cxF * Hf, byTop = oy + body.yt * Hf, A = body.a * Hf, B = body.b * Hf, bottom = oy + Hf;
    // ONE fingerprint, as if stamped through the silhouette: a whorl centred in the head whose outer ridges
    // carry on over the shoulders and flatten into arches across the chest. A gentle domain warp and a few
    // phase vortices (each one starts or ends a ridge) give the organic wobble, endings and forks of a real print.
    const h = mobile ? 14.5 : 19;
    const hc = { x:ox + head.x * Hf, y:oy + (head.y - head.r * 0.12) * Hf };
    // warp scaled to the ridge spacing: a slow sway that bends whole ridges plus two shorter ripples for
    // the many small bends of a real print (each term's slope stays well under 1, so ridges never fold)
    const wu = h / 17;
    const warp = (x, y) => [
      x + wu * (9 * Math.sin(y / 70 + 1.1) + 5 * Math.sin((x + y) / 34 + 0.3) + 3.2 * Math.sin((x * 0.6 - y) / 19 + 2.0)),
      y + wu * (8 * Math.sin(x / 64 + 0.4) + 4.5 * Math.sin((x - y) / 31 + 1.7) + 3 * Math.sin((x + y * 0.7) / 17 + 0.9))];
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const vort = [];
    for (let k = 0; k < (mobile ? 4 : 6); k++) {
      // vortex pairs, mostly in the body and the outer head, a ridge or two apart
      const inHead = rnd() < 0.35, a1 = rnd() * TAU, rr = (0.45 + 0.5 * rnd()) * head.r * Hf;
      const x = inHead ? hc.x + Math.cos(a1) * rr : bx + (rnd() * 2 - 1) * A * 0.8, y = inHead ? hc.y + Math.sin(a1) * rr : byTop + B * 0.4 + rnd() * (bottom - byTop - B * 0.6);
      const an = rnd() * TAU, d = h * (0.8 + rnd() * 0.8);
      vort.push([x, y, 1], [x + Math.cos(an) * d, y + Math.sin(an) * d, -1]);
    }
    const yT = byTop;
    const field = (x0, y0) => {
      const [x, y] = warp(x0, y0);
      // one whorl for the whole figure: in the head its rings are near-circles; below the neck the horizontal
      // scale relaxes, so the same ridges flatten into wide arches across the chest — no second pattern, no seam
      const s = clamp((y - yT) / (bottom - yT), 0, 1), k = 1 - 0.62 * s * s * (3 - 2 * s);
      const dx = (x - hc.x) / 0.92 * k, dy = y - hc.y, r = Math.hypot(dx, dy), th = Math.atan2(dx, -dy);
      let v = 0; for (const q of vort) v += q[2] * Math.atan2(y - q[1], x - q[0]);
      const ph = TAU * (r + h / TAU * th + h / TAU * v) / h;
      return [Math.sin(ph), Math.cos(ph)];
    };
    // ridges are strings of characters set along the line, like the «Отпечаток» print
    const fsz = mobile ? 8.5 : 10.5, gap = fsz * 0.66, lw = fsz;
    const CH = 'АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЭЮЯABCDEFGHJKLMNPQRSTUVWXYZ0123456789@#$%&*+=/<>?№§';
    // inside the silhouette, pulled in by half a glyph, so every string ends whole before the edge
    // instead of being sliced off by a mask
    const m = fsz * 0.45 + 1, hx = ox + head.x * Hf, hy = oy + head.y * Hf, R = head.r * Hf, ey = byTop + B;
    const inside = (x, y) => {
      if (Math.hypot(x - hx, y - hy) < R - m) return true;
      if (y > bottom - m || Math.abs(x - bx) > A - m) return false;
      if (y >= ey) return true;
      const u = (x - bx) / (A - m), v = (y - ey) / (B - m);
      return u * u + v * v < 1;
    };
    // marching squares on the phase field; segments are joined into whole ridges through the cell edges they
    // share, then each ridge is cut where it leaves the silhouette and drawn as one polyline
    const trace = (F, x0, y0, x1, y1, path) => {
      const g = 1.6, nx = Math.ceil((x1 - x0) / g) + 1, ny = Math.ceil((y1 - y0) / g) + 1;
      const S_ = new Float32Array(nx * ny), Cc = new Float32Array(nx * ny);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const z = F(x0 + i * g, y0 + j * g); S_[j * nx + i] = z[0]; Cc[j * nx + i] = z[1];
      }
      const P_ = new Map(), adj = new Map(), segs = [];
      const pt = (key, i0, i1, xa, ya, xb, yb) => {
        if (!P_.has(key)) { const t = S_[i0] / (S_[i0] - S_[i1]); P_.set(key, [xa + (xb - xa) * t, ya + (yb - ya) * t, Cc[i0] + (Cc[i1] - Cc[i0]) * t]); }
        return key;
      };
      const link = (k, si) => { const l = adj.get(k); if (l) l.push(si); else adj.set(k, [si]); };
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
        const a = j * nx + i, b = a + 1, c = a + nx + 1, d = a + nx;
        const X = x0 + i * g, Y = y0 + j * g, ks = [];
        if ((S_[a] > 0) !== (S_[b] > 0)) ks.push(pt(2 * a, a, b, X, Y, X + g, Y));
        if ((S_[b] > 0) !== (S_[c] > 0)) ks.push(pt(2 * b + 1, b, c, X + g, Y, X + g, Y + g));
        if ((S_[c] > 0) !== (S_[d] > 0)) ks.push(pt(2 * d, c, d, X + g, Y + g, X, Y + g));
        if ((S_[d] > 0) !== (S_[a] > 0)) ks.push(pt(2 * a + 1, d, a, X, Y + g, X, Y));
        for (let k = 0; k + 1 < ks.length; k += 2) {
          if (P_.get(ks[k])[2] + P_.get(ks[k + 1])[2] < 0) continue; // zero lines where cos < 0 are valleys
          const si = segs.length; segs.push([ks[k], ks[k + 1]]); link(ks[k], si); link(ks[k + 1], si);
        }
      }
      const used = new Uint8Array(segs.length);
      const walk = (key, from, out) => { // follow the ridge from `key`, away from segment `from`
        for (;;) {
          const l = adj.get(key), nxt = l && l.find(si => si !== from && !used[si]);
          if (nxt === undefined) return;
          used[nxt] = 1; const sg = segs[nxt]; key = sg[0] === key ? sg[1] : sg[0]; from = nxt; out.push(key);
        }
      };
      const minLen = gap * 3;
      for (let si = 0; si < segs.length; si++) {
        if (used[si]) continue; used[si] = 1;
        const fw = [segs[si][1]], bw = []; walk(segs[si][1], si, fw); walk(segs[si][0], si, bw);
        const chain = bw.reverse().concat([segs[si][0]], fw).map(k => P_.get(k));
        // split into the runs that stay inside; drop crumbs too short to read as a ridge
        let run = [];
        const flush = () => {
          let L = 0; for (let q = 1; q < run.length; q++) L += Math.hypot(run[q][0] - run[q - 1][0], run[q][1] - run[q - 1][1]);
          if (L >= minLen) path.push(run);
          run = [];
        };
        for (const p of chain) { if (inside(p[0], p[1])) run.push(p); else if (run.length) flush(); }
        if (run.length) flush();
      }
    };
    const runs = [];
    trace(field, hx - R - 4, hy - R - 4, hx + R + 4, hy + R + 4, runs);
    trace(field, bx - A - 4, byTop - 4, bx + A + 4, bottom + 4, runs);
    // each ridge becomes a track: resampled every 1px with its direction, oriented so that all of them run
    // clockwise round the core of the whorl — the strings then drift together, like a slow turn of the print
    this.tracks = [];
    let id = 0;
    for (const run of runs) {
      let cr = 0;
      for (let q = 1; q < run.length; q++) cr += (run[q - 1][0] - hx) * (run[q][1] - run[q - 1][1]) - (run[q - 1][1] - hy) * (run[q][0] - run[q - 1][0]);
      if (cr < 0) run.reverse();
      const xs = [], ys = [];
      let acc = 0, q = 1, seg = Math.hypot(run[1][0] - run[0][0], run[1][1] - run[0][1]), at = 0;
      for (;;) {
        while (q < run.length && acc + seg < at) { acc += seg; q++; if (q < run.length) seg = Math.hypot(run[q][0] - run[q - 1][0], run[q][1] - run[q - 1][1]); }
        if (q >= run.length) break;
        const f = seg > 0 ? (at - acc) / seg : 0;
        xs.push(run[q - 1][0] + (run[q][0] - run[q - 1][0]) * f); ys.push(run[q - 1][1] + (run[q][1] - run[q - 1][1]) * f);
        at += 1;
      }
      const N = xs.length; if (N < 4) continue;
      const X = new Float32Array(xs), Y = new Float32Array(ys), Cs = new Float32Array(N), Sn = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        // direction of travel from a few px either side. Glyphs are NOT flipped one by one to stay upright —
        // a glyph flipping 180° as it passes the vertical is what made the motion flicker; instead the whole
        // track is turned once, so that most of it reads upright
        const i0 = Math.max(0, i - 4), i1 = Math.min(N - 1, i + 4);
        const tx = X[i1] - X[i0], ty = Y[i1] - Y[i0];
        const l = Math.hypot(tx, ty) || 1; Cs[i] = tx / l; Sn[i] = ty / l;
      }
      let mc = 0; for (let i = 0; i < N; i++) mc += Cs[i];
      // in the head the rings turn like lettering round a coin: tops of the glyphs face out from the core
      const mi = N >> 1, inHead = Math.hypot(X[mi] - hx, Y[mi] - hy) < R;
      const L = N - 1, n = Math.max(1, Math.round(L / gap));
      // each slot keeps its character for good: a track is a ring of characters that turns
      const ch = new Uint8Array(n); for (let k = 0; k < n; k++) ch[k] = (hash2(id * 131 + k, 0.37) * CH.length) | 0;
      // each track is also a string (as in «Нити»): nodes every 8px with a sideways displacement and velocity
      const M = Math.ceil(L / 8) + 1;
      this.tracks.push({ M, sd:new Float32Array(M), sv:new Float32Array(M), X, Y, Cs, Sn, L, n, sp:L / n, fl:inHead ? 1 : mc < 0 ? -1 : 1, ch, v:0.8 + 0.4 * hash2(id, 3.7), id:id++ });
    }
    this.fsz = fsz; this.gap = gap; this.CH = CH;
    // (05.11, speed) a glyph atlas: every character is rasterised once, navy in one row and blue in the other,
    // and each frame only stamps it — thousands of rotated fillText calls a frame were what made this slow
    {
      const AR = DPR * 1.6, cw = Math.ceil(fsz * 1.2), chh = Math.ceil(fsz * 1.5), G = CH + '•';
      const at = this.at && this.at.width === Math.ceil(G.length * cw * AR) ? this.at : document.createElement('canvas');
      at.width = Math.ceil(G.length * cw * AR); at.height = Math.ceil(2 * chh * AR);
      const ax = at.getContext('2d');
      ax.setTransform(AR, 0, 0, AR, 0, 0); ax.clearRect(0, 0, at.width, at.height);
      ax.font = `500 ${fsz}px ${MONO}`; ax.textAlign = 'center'; ax.textBaseline = 'middle';
      [fxInk(0.82), C.blue].forEach((col, row) => {
        ax.fillStyle = col;
        for (let i = 0; i < G.length; i++) ax.fillText(G[i], i * cw + cw / 2, row * chh + chh / 2);
      });
      this.at = at; this.acw = cw; this.ach = chh; this.aR = AR; this.dot = CH.length;
      // (12.11, speed) inside the canvas viewer this effect ran at 7 frames a second at any resolution, while the
      // same page on its own ran at 60: the cost there is per call on the 2D canvas, and the glyphs took two calls
      // each, ~3200 a frame. The stamps now go through GL2D (see the top of the file), all in one WebGL call; the
      // effect's own WebGL canvas below (glSetup) stays only for the case GL2D could not start
      if (ctx.isGL) ctx.retex(at); else this.glSetup(at); // (12.11) with GL2D the stamps already go out in one call
    }
    this.t = this.t || 0; this.ph = this.ph || 0;
    if (this.hv === undefined) { this.hv = 0; this.waves = []; }
  },
  glSetup(at) {
    if (this.glOff) return;
    try {
      if (!this.gl) {
        const gc = document.createElement('canvas'); gc.setAttribute('aria-hidden', 'true'); gc.style.pointerEvents = 'none';
        cv.parentNode.insertBefore(gc, cv.nextSibling);
        const gl = gc.getContext('webgl', { alpha:true, premultipliedAlpha:true, antialias:false, preserveDrawingBuffer:false });
        if (!gl) { gc.remove(); this.glOff = true; return; }
        const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
        const pr = gl.createProgram();
        gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p;attribute vec2 u;uniform vec2 r;uniform vec2 a;varying vec2 v;void main(){v=u/a;gl_Position=vec4(p.x/r.x*2.0-1.0,1.0-p.y/r.y*2.0,0.0,1.0);}'));
        gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, 'precision mediump float;uniform sampler2D t;varying vec2 v;void main(){gl_FragColor=texture2D(t,v);}'));
        gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error('link');
        gl.useProgram(pr);
        const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        const lp = gl.getAttribLocation(pr, 'p'), lu = gl.getAttribLocation(pr, 'u');
        gl.enableVertexAttribArray(lp); gl.vertexAttribPointer(lp, 2, gl.FLOAT, false, 16, 0);
        gl.enableVertexAttribArray(lu); gl.vertexAttribPointer(lu, 2, gl.FLOAT, false, 16, 8);
        const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gc.addEventListener('webglcontextlost', e => { e.preventDefault(); this.glOff = true; this.gl = null; gc.remove(); });
        this.gl = gl; this.gc = gc; this.uR = gl.getUniformLocation(pr, 'r'); this.uA = gl.getUniformLocation(pr, 'a');
      }
      const gl = this.gl;
      this.gc.width = cv.width; this.gc.height = cv.height;
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, at);
      gl.viewport(0, 0, cv.width, cv.height);
      gl.uniform2f(this.uR, cv.width, cv.height); gl.uniform2f(this.uA, at.width, at.height);
    } catch (err) {
      console.error(err); this.glOff = true; if (this.gc) this.gc.remove(); this.gl = null;
    }
  },
  frame(dt) {
    // Motion — the strings drift along their own tracks: a character reaching the end of its track shrinks
    //   away into the line and grows back out of the other end — the same character; a string never changes,
    //   it only turns. Scroll shakes the strings like the threads of «Нити»: each track is a string, the scroll
    //   jolts it sideways and the ripple runs along it and dies out; shaken stretches turn blue.
    // Hover — a lens: near the cursor the characters swell and lean away from it, and the closest ones are
    //   masked to dots, as personal data should be when someone looks too closely.
    // Click — an encryption wave: a front runs out from the click; each character it passes scrambles through
    //   random symbols in blue for a moment, then settles back into itself.
    if (!reduce) this.t += dt;
    const t = this.t;
    if (!reduce) this.ph += dt * (mobile ? 6 : 8);
    // the strings: the same wave equation as «Нити» — a weak pull back, neighbours pulling each other, damping
    {
      const f = Math.min(3, dt * 60), steps = Math.max(1, Math.ceil(f)), sf = f / steps, dmp = Math.pow(0.9, sf);
      for (const tr of this.tracks) {
        const { M, sd, sv } = tr; let live = false;
        for (let q = 0; q < M; q++) if (sd[q] > 0.05 || sd[q] < -0.05 || sv[q] > 0.05 || sv[q] < -0.05) { live = true; break; }
        if (!live) { tr.live = false; continue; }
        tr.live = true;
        for (let st = 0; st < steps; st++) {
          for (let q = 0; q < M; q++) {
            const l = q > 0 ? sd[q - 1] : 0, r = q < M - 1 ? sd[q + 1] : 0;
            sv[q] = (sv[q] + (-sd[q] * 0.02 + (l + r - 2 * sd[q]) * 0.22) * sf) * dmp;
          }
          for (let q = 0; q < M; q++) sd[q] = clamp(sd[q] + sv[q] * sf, -16, 16);
        }
      }
    }
    // hover intensity follows presence of the pointer
    const hvT = P.idle ? 0 : 1; this.hv += (hvT - this.hv) * Math.min(1, dt * 5);
    const hv = this.hv, Rl = mobile ? 70 : 110, mx = P.sx, my = P.sy;
    // encryption waves
    const sp = mobile ? 420 : 560, dur = 0.45, maxD = Math.hypot(W, H);
    this.waves = this.waves.filter(w => t - w.t0 < maxD / sp + dur);
    const waves = this.waves;
    const { tracks, CH, gap, acw, ach, aR, dot, at, gl } = this, nCh = CH.length, E = gap * 1.6;
    let vb = this.vb; if (gl && (!vb || vb.length < (this.vbNeed || 0))) vb = this.vb = new Float32Array(Math.max(this.vbNeed || 0, 24 * 4096));
    const sw = acw * aR, sh = ach * aR, hx0 = -acw / 2, hy0 = -ach / 2;
    let ng = 0;
    for (const tr of tracks) {
      const { X, Y, Cs, Sn, L, n, sp: slot, fl, ch, sd, M, live } = tr, off = this.ph * tr.v;
      for (let k = 0; k < n; k++) {
        const u = k * slot + off, s = u - Math.floor(u / L) * L;
        let e = Math.min(1, Math.min(s, L - s) / E);
        if (e <= 0.04) continue;
        e = e * e * (3 - 2 * e);
        const i = Math.min(L - 1, s | 0), f = s - i;
        let x = X[i] + (X[i + 1] - X[i]) * f, y = Y[i] + (Y[i + 1] - Y[i]) * f;
        let c = Cs[i] + (Cs[i + 1] - Cs[i]) * f, sn = Sn[i] + (Sn[i + 1] - Sn[i]) * f;
        let glyph = ch[k], blue = 0;
        if (live) { // displaced sideways by the string
          const qf = s / 8, q0 = Math.min(M - 2, qf | 0), dd = sd[q0] + (sd[q0 + 1] - sd[q0]) * (qf - q0);
          const cl0 = Math.hypot(c, sn) || 1; x -= sn / cl0 * dd; y += c / cl0 * dd;
          if (dd > 5 || dd < -5) blue = 1;
        }
        // the lens
        if (hv > 0.01) {
          const dx = x - mx, dy = y - my, d = Math.hypot(dx, dy);
          if (d < Rl) {
            let q = 1 - d / Rl; q = q * q * (3 - 2 * q) * hv;
            const push = q * (mobile ? 7 : 10) / (d || 1);
            x += dx * push; y += dy * push; e *= 1 + 0.45 * q;
            if (q > 0.55) { glyph = dot; blue = 1; } else if (q > 0.3) blue = 1;
          }
        }
        // the encryption wave
        for (let wi = 0; wi < waves.length; wi++) {
          const w = waves[wi], age = t - w.t0 - Math.hypot(x - w.x, y - w.y) / sp;
          if (age > 0 && age < dur) {
            const p = age / dur;
            glyph = (hash2(tr.id * 131 + k, Math.floor(t * 24) * 0.71 + wi) * nCh) | 0;
            blue = 1; e *= 1 + 0.22 * Math.sin(p * Math.PI);
            break;
          }
        }
        const cl = Math.hypot(c, sn) || 1, a = DPR * e * fl / cl;
        c *= a; sn *= a;
        if (gl) {
          // the quad's corners on the device canvas, where setTransform(c, sn, -sn, c, X, Y) would put them
          const X = DPR * (x + OX), Y = DPR * (y + OX), u0 = glyph * sw, v0 = blue * sh, u1 = u0 + sw, v1 = v0 + sh;
          const x0 = hx0, y0 = hy0, x1 = hx0 + acw, y1 = hy0 + ach;
          const ax = c * x0 - sn * y0 + X, ay = sn * x0 + c * y0 + Y, bx = c * x1 - sn * y0 + X, by = sn * x1 + c * y0 + Y;
          const qx = c * x1 - sn * y1 + X, qy = sn * x1 + c * y1 + Y, dx2 = c * x0 - sn * y1 + X, dy2 = sn * x0 + c * y1 + Y;
          if ((ng + 1) * 24 > vb.length) { const nb = new Float32Array(vb.length * 2); nb.set(vb); vb = this.vb = nb; }
          let o = ng * 24;
          vb[o++] = ax; vb[o++] = ay; vb[o++] = u0; vb[o++] = v0;  vb[o++] = bx; vb[o++] = by; vb[o++] = u1; vb[o++] = v0;  vb[o++] = qx; vb[o++] = qy; vb[o++] = u1; vb[o++] = v1;
          vb[o++] = ax; vb[o++] = ay; vb[o++] = u0; vb[o++] = v0;  vb[o++] = qx; vb[o++] = qy; vb[o++] = u1; vb[o++] = v1;  vb[o++] = dx2; vb[o++] = dy2; vb[o++] = u0; vb[o++] = v1;
        } else {
          ctx.setTransform(c, sn, -sn, c, DPR * (x + OX), DPR * (y + OX));
          ctx.drawImage(at, glyph * sw, blue * sh, sw, sh, hx0, hy0, acw, ach);
        }
        ng++;
      }
    }
    ctx.setTransform(DPR, 0, 0, DPR, DPR * OX, DPR * OX);
    if (gl) {
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bufferData(gl.ARRAY_BUFFER, vb.subarray(0, ng * 24), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, ng * 6);
    }
    this.vbNeed = ng * 24; this.glyphs = ng;
  },
  scroll(d) {
    // jolt every string sideways, as in «Нити»: the push is vertical, so it lands on each stretch according to
    // how much that stretch faces up or down, unevenly along the string so the ripples run
    const kq = mobile ? 0.04 : 0.05;
    this.tracks.forEach((tr, ti) => {
      const { M, sv, X, Cs, L } = tr;
      for (let q = 0; q < M; q++) {
        const i = Math.min(L, q * 8) | 0, ny = Cs[i]; // the normal (-sin, cos) has y = cos
        sv[q] -= d * kq * ny * (0.6 + 0.4 * Math.sin(q * 0.23 + ti * 1.3));
      }
    });
  },
  hscroll(d) {
    // sideways the push is horizontal, so it lands on the stretches that face left or right (the upright ones),
    // which lag behind the travel; the drift of the strings also leans into it for a moment
    const kq = mobile ? 0.035 : 0.045;
    this.tracks.forEach((tr, ti) => {
      const { M, sv, Sn, L } = tr;
      for (let q = 0; q < M; q++) {
        const i = Math.min(L, q * 8) | 0, nx = -Sn[i]; // the normal (-sin, cos) has x = -sin
        sv[q] += d * kq * nx * (0.6 + 0.4 * Math.sin(q * 0.23 + ti * 1.3));
      }
    });
  },
  click(x, y) {
    this.waves.push({ x, y, t0:this.t }); if (this.waves.length > 4) this.waves.shift();
  }
};


/* ================= scroll-driven candidates (05.11), after Cantor8's lines and pixel dividers ================= */
// All three are scrubbed by the page's scroll, not shaken by it: their state is a function of how far the
// section has scrolled (SP, 0 at the top of the page → 1 when most of the section has passed), eased a little so
// the motion is smooth. Scroll back and they run backwards. The cursor and clicks do nothing to them.
const seeded = seed => { let t = seed % 2147483647; if (t <= 0) t += 2147483646; return () => (t = (t * 16807) % 2147483647, (t - 1) / 2147483646); };
const shuffled = (a, rnd) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const x = a[i]; a[i] = a[j]; a[j] = x; } return a; };

/* ---------- «Трассы»: wiring that carries the page from one section to the next ---------- */
// (05.11, Alexandr: sewn into the content, corners truly parallel) The lines come out from under the blocks of
// one section — a pair under each column — run down, turn and gather into one ribbon that drops into the next
// section right above its heading, ending in small terminals. Where lines run side by side their corners are
// concentric arcs, so the spacing stays exactly even round every bend. A blue pulse runs along each line as the
// page scrolls, column after column; when it arrives, its terminal lights up. Scroll back and the pulses return.
const Traces = {
  id:'traces', fade:0, sp:0,
  resize() {
    const g = mobile ? 8 : 10, per = 2;
    const A = opts && opts.anchors ? opts.anchors() : null;
    let cols = A && A.cols && A.cols.length ? A.cols.slice() : [W * 0.06, W * 0.38, W * 0.7];
    if (cols.length > 1 && Math.max(...cols) - Math.min(...cols) < 40) cols = cols.map((_, k) => 16 + k * (per * g + 34)); // stacked columns on a phone
    const xt = A && A.target !== undefined ? A.target : cols[0];
    const n = cols.length * per, y0 = 30, yEnd = H - 12, R1 = 12, R0 = 16 + (n - 1) * g;
    this.lines = []; this.n = n; this.per = per;
    for (let j = 0; j < n; j++) {
      const c = Math.floor(j / per), xs = cols[c] + (j % per) * g, yj = y0 + j * g, xd = xt + j * g;
      const r1 = R1 + (j % per) * g, r2 = R0 - j * g, sx = [], sy = [];
      const line = (ax, ay, bx, by) => { const L = Math.hypot(bx - ax, by - ay), m = Math.max(1, Math.ceil(L / 2)); for (let q = 0; q < m; q++) { sx.push(ax + (bx - ax) * q / m); sy.push(ay + (by - ay) * q / m); } };
      const arc = (cx, cy, r, a0, a1) => { const m = Math.max(4, Math.ceil(Math.abs(a1 - a0) * r / 2)); for (let q = 0; q < m; q++) { const a = a0 + (a1 - a0) * q / m; sx.push(cx + r * Math.cos(a)); sy.push(cy + r * Math.sin(a)); } };
      if (xs - xd < r1 + r2 + 2) { line(xs, -4, xs, yEnd); sx.push(xs); sy.push(yEnd); }
      else {
        // down, a quarter turn to the left, along, a quarter turn down — both turns concentric with the neighbours'
        line(xs, -4, xs, yj - r1); arc(xs - r1, yj - r1, r1, 0, Math.PI / 2);
        line(xs - r1, yj, xd + r2, yj); arc(xd + r2, yj + r2, r2, -Math.PI / 2, -Math.PI);
        line(xd, yj + r2, xd, yEnd); sx.push(xd); sy.push(yEnd);
      }
      const len = new Float32Array(sx.length); for (let q = 1; q < sx.length; q++) len[q] = len[q - 1] + Math.hypot(sx[q] - sx[q - 1], sy[q] - sy[q - 1]);
      this.lines.push({ x:new Float32Array(sx), y:new Float32Array(sy), len, L:len[len.length - 1], c });
    }
  },
  at(l, s) { // index of the sample at arc length s
    const { len } = l; let lo = 0, hi = len.length - 1; if (s <= 0) return 0; if (s >= len[hi]) return hi;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (len[m] <= s) lo = m; else hi = m; } return lo;
  },
  frame(dt) {
    this.sp += (SP - this.sp) * (reduce ? 1 : 1 - Math.pow(0.86, dt * 60));
    const p = this.sp, TL = mobile ? 60 : 90;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    this.lines.forEach(l => {
      const head = (p * 1.25 - l.c * 0.09) * l.L; // column after column
      const hi = this.at(l, head), end = l.x.length - 1;
      ctx.lineWidth = LW * (1.2);
      ctx.strokeStyle = fxInk(0.34); ctx.beginPath(); ctx.moveTo(l.x[0], l.y[0]); for (let q = 1; q <= hi; q++) ctx.lineTo(l.x[q], l.y[q]); ctx.stroke();
      ctx.strokeStyle = fxInk(0.16); ctx.beginPath(); ctx.moveTo(l.x[hi], l.y[hi]); for (let q = hi + 1; q <= end; q++) ctx.lineTo(l.x[q], l.y[q]); ctx.stroke();
      // the terminal: hollow until the pulse arrives, then filled blue
      const done = head >= l.L;
      ctx.fillStyle = done ? C.blue : TH.paper; ctx.strokeStyle = done ? C.blue : fxInk(0.4); ctx.lineWidth = LW * (1.2);
      ctx.fillRect(l.x[end] - 3, l.y[end] - 3, 6, 6); ctx.strokeRect(l.x[end] - 3, l.y[end] - 3, 6, 6);
      if (head <= 0 || done) return;
      ctx.lineWidth = LW * (2);
      for (let k = 0; k < 6; k++) {
        const a = this.at(l, head - TL * (k + 1) / 6), b = this.at(l, head - TL * k / 6);
        if (b <= a) continue;
        ctx.strokeStyle = fxHot((0.95 - k * 0.15).toFixed(2));
        ctx.beginPath(); ctx.moveTo(l.x[a], l.y[a]); for (let q = a + 1; q <= b; q++) ctx.lineTo(l.x[q], l.y[q]); ctx.stroke();
      }
      ctx.fillStyle = C.blue; ctx.beginPath(); ctx.arc(l.x[hi], l.y[hi], 2.6, 0, TAU); ctx.fill();
    });
    ctx.lineCap = 'butt';
  }
};

/* ---------- «Квадраты» and «Лесенка»: a band of square cells at a section boundary ---------- */
// After Cantor8's pixel dividers. Two ways to use them (05.11, Alexandr): as a divider, the band is the lower
// edge of a white section dissolving into the darker one below; as a REVEAL (opts.reveal), the band lies over the
// top of the next section, white, and opens cell by cell as the page scrolls, uncovering the section — heading
// and all — underneath. In reveal mode «navy» means «open»: those cells are cleared to show the section beneath.
const PixelBand = {
  build(id) {
    // (05.11, Alexandr) used as section dividers, with small cells so the finished band takes little height
    // (20.11) opts.rows: the band inside the solutions scene has 4
    // (21.11, Alexandr: «the cubes' size must follow the screen's height, not its width») When the page sets --cube (a
    // whole number of px, from the viewport height), the cell is that size and the band has as many columns as cover its
    // width; without it, the old way: 50 columns (24 under 1024px) across the width
    const rows = this.rows = (opts && opts.rows) || 6, cube = cubePx();
    const cols = this.cols = cube ? Math.ceil(W / cube) + 1 : mobile ? 24 : 50;
    const cell = this.cell = cube || Math.max(18, Math.ceil(W / cols));
    // (20.11) opts.top: the first row starts this far below the box top (the band inside the solutions scene, whose
    // top few px lie under the fading edge of the section above); otherwise the rows sit on the bottom edge
    this.x0 = Math.min(0, Math.round((W - cell * cols) / 2)); this.y0 = opts && opts.top != null ? opts.top : H - cell * rows;
    const rnd = seeded(101 + id);
    this.type = new Uint8Array(cols * rows);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      let t = 0;
      // the bottom rows always end as the section below (navy, or open in a reveal); the top rows only partly
      if (r >= rows - 2) t = 1;
      else { const appear = r === 0 ? 0.34 : r === 1 ? 0.5 : 0.7; if (rnd() < appear) { const q = rnd(); t = q < 0.55 ? 1 : q < 0.82 ? 2 : 3; } }
      this.type[r * cols + c] = t;
    }
  },
  // paint one cell: 0 = still the section above (white), 1 = the section below (navy, or open in a reveal),
  // 2 = pale, 3 = blue
  cellPaint(x, y, sz, st, hh) {
    const h = (hh || sz) + 0.6;
    // (20.11, later) opts.see 'above' (the band from the home hero into «О компании»): the other way round — st 0, the dark
    // section above, is see-through (the hero itself runs on under the band), st 1, the light section below, is painted
    // from opts.light, which holds the light section's ground. So the dark cubes are the hero's own pixels, not a copy
    if (hole && invert && opts.see === 'above') {
      if (st === 0) return;
      if (st === 1 && LIGHT && LIGHT.width > 1) { const kx = LIGHT.width / W, ky = LIGHT.height / H; ctx.drawImage(LIGHT, x * kx, y * ky, (sz + 0.6) * kx, h * ky, x, y, sz + 0.6, h); return; }
      ctx.fillStyle = st === 1 ? TH.paper : st === 2 ? TH.paper3 : C.blue; ctx.fillRect(x, y, sz + 0.6, h); return;
    }
    if (hole && st === 0 && LIGHT && LIGHT.width > 1) {
      // the light ground at this cell: the same part of the light canvas, stretched as the browser would stretch it
      const kx = LIGHT.width / W, ky = LIGHT.height / H;
      ctx.drawImage(LIGHT, x * kx, y * ky, (sz + 0.6) * kx, h * ky, x, y, sz + 0.6, h);
      return;
    }
    // (20.11) hole + invert: the band from a dark section into a light one — st 1 (the light section below) is
    // see-through, st 0 (the dark section above) is painted from opts.light, which then holds the dark ground
    if (reveal || hole) { if (st === 1) return; ctx.fillStyle = st === 0 ? (invert ? C.navy : TH.paper) : st === 2 ? TH.paper3 : C.blue; }
    else if (invert) ctx.fillStyle = st === 0 ? C.navy : st === 1 ? TH.paper : st === 2 ? TH.paper3 : C.blue;
    else { if (st === 0) return; ctx.fillStyle = st === 1 ? C.navy : st === 2 ? TH.paper3 : C.blue; }
    ctx.fillRect(x, y, sz + 0.6, h);
  }
};
const Pixels = {
  id:'pixels', fade:0, sp:0,
  resize() {
    PixelBand.build.call(this, 0);
    const act = []; for (let i = 0; i < this.type.length; i++) if (this.type[i]) act.push(i);
    this.rr = new Float32Array(this.type.length).fill(2); this.br = new Float32Array(this.type.length).fill(2);
    shuffled(act, seeded(201)).forEach((i, k) => { this.rr[i] = (k + 1) / act.length; });
    shuffled(act, seeded(301)).forEach((i, k) => { this.br[i] = (k + 1) / act.length; });
    if (hole) {
      // (20.11, Alexandr: «the cubes fill bit by bit, then — hop — all the missing ones appear at once; they must keep
      // filling bit by bit until full») The cells that never light up used to stay white to the end and flip all at
      // once when the band was through. Here every cell gets its own moment: the coloured ones as before, the white
      // ones right after them, lower rows first (the section below rises into the white), and the last
      // one turns before the band is through
      const { cols, rows, type } = this, rnd = seeded(401), quiet = [];
      for (let i = 0; i < type.length; i++) if (!type[i]) quiet.push([rows - 1 - Math.floor(i / cols) + rnd() * 1.6, i]);
      quiet.sort((a, b) => a[0] - b[0]);
      quiet.forEach(([, i], k) => { this.br[i] = 0.02 + 0.94 * (k + 1) / quiet.length; });
      act.forEach(i => { this.br[i] *= 0.96; });
    }
  },
  frame(dt) {
    this.sp += (SP - this.sp) * (reduce ? 1 : 1 - Math.pow(0.82, dt * 60));
    const p = this.sp, { cols, rows, cell, x0, y0, type, rr, br } = this;
    const pr = clamp(p / 0.5, 0, 1), pb = clamp((p - 0.5) / 0.5, 0, 1);
    if (pb >= 0.985) { if (!reveal && !invert && !hole) { ctx.fillStyle = C.navy; ctx.fillRect(0, y0, W, H - y0); } return; } // fully through: solid / fully open
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c, on = type[i] && rr[i] <= pr;
      const st = hole && !type[i] ? (br[i] <= pb ? 1 : 0) : !on ? 0 : br[i] <= pb ? 1 : type[i];
      // a light cell of the first row also fills the strip above it (opts.top), which lies under the section's edge
      if (r === 0 && st === 0 && y0 > 0) PixelBand.cellPaint(x0 + c * cell, 0, cell, 0, cell + y0);
      else {
        // (21.11, Alexandr: «some light cubes have odd stripes on top») a pale or blue cell of the first row left the
        // strip above it (opts.top) unpainted, so the dark ground beneath showed as a line over it: that strip is the
        // section above, painted as a cell of it
        if (r === 0 && y0 > 0 && st >= 2) PixelBand.cellPaint(x0 + c * cell, 0, cell, 0, y0);
        PixelBand.cellPaint(x0 + c * cell, y0 + r * cell, cell, st);
      }
    }
    // (20.11, see 'above') below the last row the box runs 2px into the light section: paint that strip from the light
    // field too, so the light section's own ground and the band overlap there and the hero under them never shows
    // through the fractional pixel row where the two meet
    const yb = y0 + rows * cell;
    if (hole && invert && opts.see === 'above' && LIGHT && LIGHT.width > 1 && yb < H) {
      const kx = LIGHT.width / W, ky = LIGHT.height / H;
      ctx.drawImage(LIGHT, 0, yb * ky, LIGHT.width, (H - yb) * ky, 0, yb, W, H - yb);
    }
  },
  // (20.11) the front at progress p (see host.__frontAt): px from the box top — the band's height times the share of
  // cells already turned into the section below, counted up from the band's bottom
  frontAt(p) {
    const { cols, rows, cell, y0, type, rr, br } = this;
    if (!type) return null;
    const pr = clamp(p / 0.5, 0, 1), pb = clamp((p - 0.5) / 0.5, 0, 1);
    if (pb >= 0.985) return y0;
    let n1 = 0;
    for (let i = 0; i < type.length; i++) {
      const on = type[i] && rr[i] <= pr;
      if ((hole && !type[i] ? (br[i] <= pb ? 1 : 0) : !on ? 0 : br[i] <= pb ? 1 : type[i]) === 1) n1++;
    }
    return y0 + rows * cell * (1 - n1 / type.length);
  }
};
const Stairs = {
  id:'stairs', fade:0, sp:0,
  resize() { PixelBand.build.call(this, 1); },
  frame(dt) {
    this.sp += (SP - this.sp) * (reduce ? 1 : 1 - Math.pow(0.82, dt * 60));
    const p = this.sp, { cols, rows, cell, x0, y0 } = this, S = 1.4;
    if (p >= 0.985) { if (!reveal && !invert && !hole) { ctx.fillStyle = C.navy; ctx.fillRect(0, y0, W, H - y0); } return; }
    for (let c = 0; c < cols; c++) {
      const u = cols > 1 ? c / (cols - 1) : 0, f = clamp(p * (1 + S) - u * S, 0, 1) * rows, n = Math.floor(f), fr = f - n;
      for (let k = 0; k < rows; k++) {
        // a divider fills from the bottom up; a reveal opens from the bottom up, where the uncovered section continues
        const r = rows - 1 - k;
        const st = k < n ? (k === n - 1 && n < rows ? 3 : 1) : k === n && fr > 0.45 ? 2 : 0;
        PixelBand.cellPaint(x0 + c * cell, y0 + r * cell, cell, st);
      }
    }
  }
};

/* ================= scroll-driven, our own (05.11): chaos turned into order as the page scrolls ================= */
// The same rule as above — scrubbed by the scroll position, run backwards on the way up — but the theme is ours:
// an integrator brings order, so each of these starts as a mess and the scroll tidies it up.
const ease3 = t => t * t * (3 - 2 * t);

/* ---------- «Кабели»: a tangle of cables combed into a neat bundle ---------- */
// A dozen cables cross the section in a tangle — each its own lazy, crossing curve. As the page scrolls, an
// invisible comb passes from left to right: behind it the cables straighten and close up into a tidy parallel
// bundle; ahead of it they are still a mess. At the very end two cable ties snap round the bundle. Scroll back
// and the cables slip out of the ties and tangle again.
const Cables = {
  id:'cables', fade:0.86, sp:0,
  resize() {
    const n = this.n = mobile ? 10 : 14, rnd = seeded(41);
    const y0 = boxed ? 10 : mobile ? tr.b + 40 : H * 0.14, y1 = H - (boxed ? 10 : 40);
    this.cy = (y0 + y1) / 2 + (mobile || boxed ? 0 : H * 0.06); this.gap = boxed ? 4 : mobile ? 5 : 6;
    this.span = (y1 - y0) / 2;
    this.c = [];
    for (let i = 0; i < n; i++) this.c.push({ a1:0.4 + rnd() * 0.6, f1:0.002 + rnd() * 0.004, p1:rnd() * TAU, a2:0.15 + rnd() * 0.3, f2:0.006 + rnd() * 0.008, p2:rnd() * TAU, off:(rnd() - 0.5) * 0.6, blue:i % 5 === 2 });
  },
  frame(dt) {
    this.sp += (SP - this.sp) * (reduce ? 1 : 1 - Math.pow(0.86, dt * 60));
    const p = this.sp, { n, cy, gap, span } = this, step = 8;
    ctx.lineWidth = LW * (1.6); ctx.lineCap = 'round';
    const front = p * 1.35 - 0.15; // where the comb is, as a share of the width (it sweeps a bit past both ends)
    this.c.forEach((c, i) => {
      const yn = cy + (i - (n - 1) / 2) * gap;
      ctx.strokeStyle = c.blue ? fxHot(0.85) : fxInk(0.55);
      ctx.beginPath();
      // (05.11, Alexandr) the cables run from the very left edge of the screen to the very right one
      const xa = -20, xb = W + 20;
      for (let x = xa; ; x = Math.min(xb, x + step)) {
        const u = x / W, k = ease3(clamp((front - u) / 0.22 + 0.5, 0, 1)); // 1 behind the comb, 0 ahead of it
        const ym = cy + span * (c.off + c.a1 * Math.sin(x * c.f1 + c.p1) * 0.7 + c.a2 * Math.sin(x * c.f2 + c.p2) * 0.6);
        const y = ym + (yn - ym) * k;
        if (x === xa) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        if (x >= xb) break;
      }
      ctx.stroke();
    });
    // the ties close round the bundle once it is combed through
    const t = ease3(clamp((p - 0.86) / 0.12, 0, 1));
    if (t > 0) {
      const hh = (n - 1) * gap / 2 + 5;
      for (const fx of [0.62, 0.84]) {
        const x = W * fx, w = 7, h = hh * (0.4 + 0.6 * t);
        ctx.fillStyle = TH.paper; ctx.strokeStyle = fxInk((0.85 * t).toFixed(3)); ctx.lineWidth = LW * (1.4);
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, cy - h, w, h * 2, 3) : ctx.rect(x - w / 2, cy - h, w, h * 2);
        ctx.globalAlpha = t; ctx.fill(); ctx.stroke(); ctx.globalAlpha = 1;
      }
    }
    ctx.lineCap = 'butt';
  }
};

/* ---------- «Дефрагментация»: scattered blocks of data slide into place ---------- */
// A disk map as a grid of small cells: navy blocks are data, blue ones a few files, pale ones free space. At the
// top of the page the data is fragmented all over the map. As the page scrolls, the blocks travel, one after
// another in order, to their places — packed together from the start of the map, file by file — first along
// their row, then down or up their column, like the old defragmenter. Scroll back and they scatter again.
const Defrag = {
  id:'defrag', fade:0.86, sp:0,
  resize() {
    const ar = area(), cs = this.cs = mobile ? 14 : 16, gp = 3;
    const cols = this.cols = Math.max(8, Math.floor((ar.x1 - ar.x0 - 20) / (cs + gp))), rows = this.rows = Math.max(6, Math.floor((ar.y1 - ar.y0 - 20) / (cs + gp)));
    this.ox = ar.x0 + (ar.x1 - ar.x0 - (cols * (cs + gp) - gp)) / 2; this.oy = ar.y0 + (ar.y1 - ar.y0 - (rows * (cs + gp) - gp)) / 2; this.gp = gp;
    const N = cols * rows, nData = Math.round(N * 0.46), rnd = seeded(61);
    // data blocks in file order: runs of navy with a few blue files among them
    const kinds = []; let k = 0; while (k < nData) { const len = 3 + Math.floor(rnd() * 9), blue = rnd() < 0.22; for (let q = 0; q < len && k < nData; q++, k++) kinds.push(blue ? 2 : 1); }
    const cells = shuffled([...Array(N).keys()], rnd); // where the fragments start
    this.b = kinds.map((kind, i) => ({ kind, from:cells[i], to:i, d:i / nData }));
  },
  pos(c) { return [this.ox + (c % this.cols) * (this.cs + this.gp), this.oy + Math.floor(c / this.cols) * (this.cs + this.gp)]; },
  frame(dt) {
    this.sp += (SP - this.sp) * (reduce ? 1 : 1 - Math.pow(0.86, dt * 60));
    const p = this.sp, { cols, rows, cs } = this;
    ctx.fillStyle = TH.paper2;
    for (let c = 0; c < cols * rows; c++) { const [x, y] = this.pos(c); ctx.fillRect(x, y, cs, cs); }
    for (const b of this.b) {
      // each block moves in its own slice of the scroll, in file order, a little overlapping the next
      const t = clamp((p * 1.15 - b.d * 0.95) / 0.12, 0, 1); // a short slice each: only a few blocks are on the move at once
      const [x0, y0] = this.pos(b.from), [x1, y1] = this.pos(b.to);
      const tx = ease3(clamp(t / 0.55, 0, 1)), ty = ease3(clamp((t - 0.45) / 0.55, 0, 1));
      const x = x0 + (x1 - x0) * tx, y = y0 + (y1 - y0) * ty, moving = t > 0 && t < 1;
      ctx.fillStyle = moving ? C.blue : b.kind === 2 ? fxHot(0.42) : C.navy;
      ctx.fillRect(x, y, cs, cs);
    }
  }
};

/* ---------- «Расшифровка»: a band of scrambled symbols resolves into one clean line ---------- */
// Across the section runs a loose band of monospace symbols in three or four rows — noise, changing as the page
// scrolls (the symbols are picked by the scroll position, not by time, so standing still freezes them). A front
// sweeps from left to right with the scroll: where it passes, the symbols drop into a single row and settle into
// a clean dashed line, the front itself lit blue. At the end the whole band is one tidy line across the section.
const Decrypt = {
  id:'decrypt', fade:0, sp:0, // the band runs below the text: nothing to fade
  resize() {
    const fs = this.fs = mobile ? 12 : 14, cw = this.cw = fs * 0.9, rnd = seeded(83);
    this.y = boxed ? H / 2 : mobile ? (tr.b + H) / 2 : H * 0.68; const band = Math.min(mobile ? 70 : 96, H * 0.6);
    this.g = [];
    // (05.11) whole symbols only: the band and the line run edge to edge without cutting a symbol
    for (let x = cw * 0.6; x < W - cw * 0.5; x += cw) for (let r = 0; r < 4; r++) if (rnd() < 0.62) this.g.push({ x, dy:(rnd() - 0.5) * band, s:rnd() * 1000 | 0 });
    this.CH = 'ABCDEF0123456789#$%&*+=/<>?';
  },
  frame(dt) {
    this.sp += (SP - this.sp) * (reduce ? 1 : 1 - Math.pow(0.86, dt * 60));
    const p = this.sp, front = p * 1.3 - 0.15, tick = Math.floor(this.sp * 60), { CH, cw } = this;
    ctx.font = `500 ${this.fs}px ${MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const lineDash = new Path2D();
    for (const g of this.g) {
      const u = g.x / W, k = ease3(clamp((front - u) / 0.12 + 0.5, 0, 1)), y = this.y + g.dy * (1 - k);
      if (k >= 0.999) continue; // settled: it is part of the line now
      const near = 1 - Math.min(1, Math.abs(front - u) / 0.06);
      ctx.fillStyle = near > 0 ? fxHot((0.5 + 0.5 * near).toFixed(3)) : fxInk(0.42);
      ctx.fillText(CH[(g.s + tick * 7 + (g.x | 0)) % CH.length], g.x, y);
    }
    // the settled part: one even dashed line, drawn up to the front
    const xe = clamp(front - 0.06, 0, 1.2) * W;
    for (let x = cw * 0.6; x < Math.min(W - cw * 0.5, xe); x += cw) lineDash.rect(x - cw * 0.32, this.y - 1, cw * 0.64, 2);
    ctx.fillStyle = C.navy; ctx.fill(lineDash);
  }
};

/* ---------- (22.11) «Грани», «Ленты», «Канал»: the heroes of «Защита персональных данных», «Защита платёжных
   систем» and «Виртуализация» and their cards in the home solutions carousel ----------
   Alexandr 22.11: the three heroes are replaced by his picks from the canvas «новые приколюхи short list» (all three from
   the fable candidates, 21.11): personal data — «Грани» (was 'profile'), payment systems — «Ленты» (was 'chip'),
   virtualisation — «Канал» (was 'layers'). Each effect is the pair he approved there: in a hero (decor + bleed) the
   material fills the whole field; in a card (card:true, spill) it is one finished object inside the square. Moved here
   from the candidates' own harnesses (ZbsCand2 for the hero, ZbsCard for the card) without changing what they draw:
   the same colours (white line, fully yellow activity, no inkGain / weight of this library's theme), the same click
   rings (900 px/s in a hero, 420 px/s in a card), the same scroll kick K (hero only) and the same idle wander. What
   the harnesses did is done by the helpers below; this library's own harness feeds them (click, scroll, focus) */
const NW = { waves:[], K:0, on:0.5 };
const nInk = a => `rgba(${INK},${a})`, nHotA = a => `rgba(${HOT},${a})`, NHOT = `rgb(${HOT})`;
const nSstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function nHash(i, j) { let h = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
// the slow weather the three materials share
const nFld = (x, y, t) => 0.6 * Math.sin(x * 0.0031 + t * 0.07) * Math.cos(y * 0.0037 - t * 0.05) + 0.4 * Math.sin((x + y) * 0.0023 + t * 0.04 + 1.7) * Math.cos((x - y) * 0.0029 - t * 0.06) + 0.25 * Math.sin(x * 0.007 - t * 0.03) * Math.sin(y * 0.006 + t * 0.05);
// (22.11, Alexandr: «a click on the personal-data effect sends too restless a wave across the whole sheet; make it softer,
// smoother, calmer») «Грани» takes a click as one broad soft swell instead of a train of ripples: a single Gaussian hump
// of the given width riding on the ring's front, which fades out completely by the time the ring reaches the far corner
function nSwell(x, y, width) {
  let v = 0;
  for (const w of NW.waves) {
    const u = (w.r - Math.hypot(x - w.x, y - w.y)) / width; if (u < -3 || u > 3) continue;
    const f = Math.pow(1 - Math.min(1, w.r / w.max), 1.3), q = Math.exp(-u * u) * f; if (q > v) v = q;
  }
  return v;
}
const nFill = (p, c) => { ctx.fillStyle = c; ctx.fill(p); };
const nStroke = (p, c, w) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(p); };
// a hero wanders round a point 40% down the field, a card round its middle (as the candidates did)
// (22.11) beside a text block (the solution hero on a wide screen) the hero wanders over the field right of the text
const nMid = () => tr.r > 0 && !mobile ? (tr.r + W) / 2 : W / 2, nSpan = () => tr.r > 0 && !mobile ? W - tr.r : W;
const nFocus = () => card ? { x:W / 2, y:H / 2, ax:W * 0.26, ay:H * 0.2 } : { x:nMid(), y:H * 0.4, ax:nSpan() * 0.32, ay:H * 0.24 };
// (23.11, Alexandr: «the new effects do not react to scrolling, neither in the header nor in the carousel; make them
// react like all the others») a damped spring the three use for their scroll answers: a kick goes into v, the value
// swings out and settles back to rest within a second or so
function nSpring(o, k, dt) { const f = Math.min(3, dt * 60); o.v = (o.v - o.x * 0.02 * f) * Math.pow(0.92, f); o.x = clamp(o.x + o.v * f, -k, k); }
function nClick(x, y) { NW.waves.push({ x, y, r:0, max:Math.max(Math.hypot(x, y), Math.hypot(W - x, y), Math.hypot(x, H - y), Math.hypot(W - x, H - y)) }); }
function nScroll(sd) { if (!card) NW.K = clamp(NW.K + sd * 0.5, -34, 34); }
function nStep(dt) {
  const sp = cur.waveSpeed ? cur.waveSpeed() : card ? 420 : 900, tail = card ? 80 : 140;
  for (const w of NW.waves) w.r += sp * dt;
  NW.waves = NW.waves.filter(w => w.r < w.max + (cur.waveSpeed ? 4 * tail : tail));
  if (!reduce) { NW.K *= Math.pow(0.9, dt * 60); if (Math.abs(NW.K) < 0.01) NW.K = 0; }
  // how present the pointer is (cards): 1 while it is over the card, 0.5 while the point wanders by itself
  NW.on += ((P.idle ? 0.5 : 1) - NW.on) * (reduce || dt === 0 ? 1 : 1 - Math.pow(0.95, dt * 60));
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
}

/* «Грани» (personal data). Hero: a faceted surface — a low-poly relief seen from above at an angle, its facets lit by
   their slope; it rolls slowly, the pointer lifts the surface under it and its edges turn yellow, a click sends a
   ripple of facets. Card: a slowly turning hexagonal slab of that relief with a thickness, lit by one fixed light so
   its facets glint as it turns; the cursor lifts the relief under it, a click sends ripples across the slab */
const Facets = {
  id:'facets', name:'Грани', fade:0.8,
  focus:nFocus, click(x, y) { nClick(x, y); },
  heave:{ x:0, v:0 }, lean:{ x:0, v:0 },
  // scrolling heaves the relief — one swell, uneven across it, that settles
  scroll(d) { nScroll(d); this.heave.v += d * (card ? 0.0022 : 0.0016); },
  // (23.11, Alexandr: «the personal-data effect just spins when the solutions carousel scrolls sideways; give it a
  // reaction that follows the sideways motion intuitively») Carried sideways, the slab no longer turns.
  // (23.11, later: «not bad, but it's jelly now; keep the base rigid and let only the wavy top face react like jelly»)
  // The slab — base, walls and the rim of the top face — stays rigid and does not bank or shear; only the face inside
  // the rim moves, like jelly set in a rigid mould: it is dragged behind the motion and piles up toward the trailing
  // side, its peaks trailing furthest, and when the carousel stops it swings past the rest point once and settles. The
  // movement fades to nothing toward the rim (w), so the walls keep their shape. lean > 0: carried left; 0.3–0.55 at
  // the carousel's usual speeds, never over 1
  hscroll(d) { this.lean.v += d * 0.001; },
  // (22.11) the calm swell travels at about half the other effects' ring speed
  waveSpeed() { return card ? 240 : 480; },
  resize() {
    NW.waves = [];
    if (card) {
      const N = this.N = 5, pts = [], idx = new Map();
      for (let q = -N; q <= N; q++) for (let r = -N; r <= N; r++) {
        if (Math.abs(q + r) > N) continue;
        const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)), j = ring < N ? 0.16 : 0;
        idx.set(q + ',' + r, pts.length);
        pts.push([q + r / 2 + (nHash(q + 40, r + 40) - 0.5) * j, r * Math.sqrt(3) / 2 + (nHash(r + 90, q + 90) - 0.5) * j, ring === N]);
      }
      const tris = [], at = (q, r) => idx.get(q + ',' + r);
      for (let q = -N; q <= N; q++) for (let r = -N; r <= N; r++) {
        const a = at(q, r); if (a === undefined) continue;
        const b = at(q + 1, r), c = at(q, r + 1), d = at(q + 1, r - 1);
        if (b !== undefined && c !== undefined) tris.push([a, b, c]);
        if (b !== undefined && d !== undefined) tris.push([a, d, b]);
      }
      // every edge once
      const seen = new Set(), edges = [];
      for (const [a, b, c] of tris) for (const [i, j] of [[a, b], [b, c], [c, a]]) { const key = i < j ? i * 4096 + j : j * 4096 + i; if (!seen.has(key)) { seen.add(key); edges.push([i, j]); } }
      // the rim, in order around the hexagon: corners (N,-N) → (N,0) → (0,N) → (-N,N) → (-N,0) → (0,-N)
      const rim = [], dirs = [[0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1], [1, 0]];
      let q = N, r = -N;
      for (let s = 0; s < 6; s++) for (let k = 0; k < N; k++) { rim.push(at(q, r)); q += dirs[s][0]; r += dirs[s][1]; }
      this.pts = pts; this.tris = tris; this.edges = edges; this.rim = rim.filter(v => v !== undefined);
      const n = pts.length; this.X = new Float32Array(n); this.Y = new Float32Array(n); this.Z = new Float32Array(n); this.B = new Float32Array(n);
      this.U = new Float32Array(n); this.V = new Float32Array(n); this.yaw = 0;
      return;
    }
    const mob = W < 900, s = this.s = mob ? 56 : 76, sy = this.sy = s * 0.62;
    this.cols = Math.ceil(W / s) + 4; this.rows = Math.ceil(H / sy) + 5;
    const n = this.cols * this.rows; this.X = new Float32Array(n); this.Y = new Float32Array(n); this.B = new Float32Array(n); this.Z = new Float32Array(n);
  },
  frame(dt) { nStep(dt); nSpring(this.heave, 1.3, dt); nSpring(this.lean, 1, dt); if (card) this.cardFrame(dt); else this.heroFrame(); },
  heroFrame() {
    const { s, sy, cols, rows, X, Y, B, Z } = this, t = time, mob = W < 900, R = mob ? 130 : 200, amp = mob ? 34 : 48, K = NW.K, hv = this.heave.x;
    // (26.11) the net is slid down by less than a row so its hem row lands on the end line exactly: the hem then follows
    // the line smoothly instead of jumping a whole row (~70px) as the end line moves
    const hemY = ENDO ? ENDB - amp * (mob ? 0.3 : 0.7) : 0, rH = ENDO ? clamp(Math.floor(hemY / sy + 1.5), 2, rows - 1) : -1, off = ENDO ? clamp(hemY - (rH - 1.5) * sy, 0, sy) : 0;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c, x = (c - 1.5) * s + (r & 1 ? s / 2 : 0) + (nHash(c, r) - 0.5) * s * 0.3, y = (r - 1.5) * sy + (nHash(r, c) - 0.5) * sy * 0.3 + K * 0.4 + off;
      const dx = x - P.sx, dy = y - P.sy, bump = Math.exp(-(dx * dx + dy * dy) / (R * R)), sw = NW.waves.length ? nSwell(x, y, mob ? 120 : 170) : 0;
      const z = nFld(x * 1.5, y * 1.9, t * 2.2) + bump * 0.9 + sw * 0.55 + hv * (0.55 + 0.45 * Math.sin(x * 0.006 + y * 0.004 + t * 0.3));
      X[i] = x; Y[i] = y - z * amp; Z[i] = z; B[i] = bump + sw * 0.2; // the swell alone never turns edges yellow
    }
    // (26.11, end) the relief ends at its own last row: the row of vertices whose lowest swing still clears ENDB. Its
    // offset vertices and their jitter make the hem a zigzag of facet edges, and it heaves with the relief; facets and
    // edges below it are not drawn
    let rEnd = -1, hem = null;
    if (ENDO) {
      rEnd = rH; hem = new Path2D(); /* (26.11, the header as tall as its content: the hem a little under the logos) */
      for (let c = 0; c < cols; c++) { const i = rEnd * cols + c; if (c) hem.lineTo(X[i], Y[i]); else hem.moveTo(X[i], Y[i]); }
    }
    const inn = i => rEnd < 0 || ((i / cols) | 0) <= rEnd;
    const F = [new Path2D(), new Path2D(), new Path2D()], E = new Path2D(), Eh = new Path2D();
    const tri = (a, b, c) => {
      if (rEnd >= 0 && !(inn(a) && inn(b) && inn(c))) return;
      const sl = (Z[b] + Z[c]) / 2 - Z[a]; // lit from the top: facets that face up the slope are brighter
      const k = sl > 0.16 ? 2 : sl > 0.04 ? 1 : sl > -0.06 ? 0 : -1;
      if (k >= 0) { const p = F[k]; p.moveTo(X[a], Y[a]); p.lineTo(X[b], Y[b]); p.lineTo(X[c], Y[c]); p.closePath(); }
    };
    const edge = (a, b) => { if (rEnd >= 0 && !(inn(a) && inn(b))) return; const p = B[a] > 0.3 && B[b] > 0.3 ? Eh : E; p.moveTo(X[a], Y[a]); p.lineTo(X[b], Y[b]); };
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
      const i = r * cols + c, o = r & 1, a = i, b = i + 1;
      // row r: a, b; row r + 1: `under` sits under the gap between a and b
      const under = i + cols + (o ? 1 : 0), left = under - 1;
      if (left >= (r + 1) * cols) tri(left, under, a);
      tri(a, b, under);
      edge(a, b); edge(a, under); edge(b, under);
    }
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // (26.11, Alexandr: «the same as the servers») the header's facets and edges drawn darker — about half their former
    // strength — so the text over them reads; the yellow facets stay
    nFill(F[0], nInk(0.018)); nFill(F[1], nInk(0.045)); nFill(F[2], nInk(0.08));
    nStroke(E, nInk(0.24), 1); nStroke(Eh, NHOT, 1.5);
    if (hem) nStroke(hem, nInk(0.36), 1.2);
  },
  cardFrame(dt) {
    const { pts, tris, rim, X, Y, Z, B, U, V, N } = this, t = time, S = Math.min(W, H);
    const a = S * 0.46 / N, cx = W / 2, cy = H * 0.47, tilt = 0.58, amp = S * 0.045, R = S * 0.28;
    const k = reduce ? 1 : 1 - Math.pow(0.96, dt * 60);
    this.yaw += ((P.sx - cx) / W * 0.6 - this.yaw) * k;
    const yaw = t * 0.07 + this.yaw, cs = Math.cos(yaw), sn = Math.sin(yaw), hv = this.heave.x, Ln = this.lean.x, rad = N * a;
    for (let i = 0; i < pts.length; i++) {
      const [u, v] = pts[i], xr = (u * cs - v * sn) * a, yr = (u * sn + v * cs) * a;
      // w: how free this point of the face is — 1 in the middle, easing to 0 at the rim (the edge midpoints of the hexagon
      // lie at 0.87 of its radius), so the rim and the walls stay put
      const dr = Math.hypot(xr, yr) / rad, wq = clamp((0.86 - dr) / 0.56, 0, 1), w = wq * wq * (3 - 2 * wq);
      const bx = cx + xr, by = cy + yr * tilt, dx = bx - P.sx, dy = by - P.sy;
      const bump = NW.on * Math.exp(-(dx * dx + dy * dy) / (R * R)), sw = NW.waves.length ? nSwell(bx, by, S * 0.16) : 0;
      // the relief piles up toward the trailing side (seen from the screen, whatever the slab's own turn)
      const z = nFld(u * 260, v * 300, t * 2.2) + bump * 0.9 + sw * 0.55 + hv * (0.55 + 0.45 * Math.sin(u * 0.9 + v * 0.7 + t * 0.3)) + Ln * 1.5 * (xr / rad) * w;
      // and the face is dragged behind the motion, its peaks the furthest
      U[i] = xr; V[i] = yr; X[i] = bx + Ln * w * (rad * 0.09 + z * amp * 0.7); Y[i] = by - z * amp; Z[i] = z; B[i] = bump + sw * 0.2;
    }
    // light from the upper left, a little toward the viewer
    const lx = -0.45, ly = -0.55, lz = 0.7;
    const F = [new Path2D(), new Path2D(), new Path2D()], E = new Path2D(), Eh = new Path2D();
    for (const [p, q, r] of tris) {
      const ax = U[q] - U[p], ay = V[q] - V[p], az = (Z[q] - Z[p]) * amp, bx = U[r] - U[p], by = V[r] - V[p], bz = (Z[r] - Z[p]) * amp;
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const l = (nx * lx + ny * ly + nz * lz) / (Math.hypot(nx, ny, nz) || 1);
      const kk = l > 0.86 ? 2 : l > 0.76 ? 1 : l > 0.64 ? 0 : -1;
      if (kk >= 0) { const f = F[kk]; f.moveTo(X[p], Y[p]); f.lineTo(X[q], Y[q]); f.lineTo(X[r], Y[r]); f.closePath(); }
    }
    for (const [i, j] of this.edges) { if (pts[i][2] && pts[j][2] && !(B[i] > 0.3 && B[j] > 0.3)) continue; const e = B[i] > 0.3 && B[j] > 0.3 ? Eh : E; e.moveTo(X[i], Y[i]); e.lineTo(X[j], Y[j]); }
    // the slab's thickness: its rim drops to a flat base; only the near half of the base shows
    const base = cy + S * 0.08, Rim = new Path2D(), Sk = new Path2D(), Bs = new Path2D();
    for (let k2 = 0; k2 < rim.length; k2++) {
      const i = rim[k2], j = rim[(k2 + 1) % rim.length], bi = base + V[i] * tilt, bj = base + V[j] * tilt;
      Rim.moveTo(X[i], Y[i]); Rim.lineTo(X[j], Y[j]);
      if (V[i] + V[j] > -a * 0.2) { Bs.moveTo(X[i], bi); Bs.lineTo(X[j], bj); }
      if (V[i] > -a * 0.6) { Sk.moveTo(X[i], Y[i]); Sk.lineTo(X[i], bi); }
    }
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    nFill(F[0], nInk(0.06)); nFill(F[1], nInk(0.12)); nFill(F[2], nInk(0.2));
    nStroke(Sk, nInk(0.2), 1); nStroke(Bs, nInk(0.34), 1);
    nStroke(E, nInk(0.46), 1); nStroke(Rim, nInk(0.82), 1.2); nStroke(Eh, NHOT, 1.5);
  }
};

/* «Ленты» (payment systems). Hero: vertical ribbons twisting in space (fake 3D) — a ribbon's face, then its edge,
   then its back, the twist travelling along them; near the pointer they wind tighter and turn yellow; a click gives
   each a jolt of twist as the ring passes it. Card: five ribbons of one length hanging in the square, tapered at both
   ends, the same twist */
const Ribbons = {
  id:'ribbons', name:'Ленты', fade:0.8,
  focus:nFocus, click(x, y) { nClick(x, y); },
  // scrolling winds the ribbons on — each by its own amount, a turn that runs out within a second, never yellow;
  // carried sideways (card) they lag behind and bow, then swing back
  scroll(d) { nScroll(d); const { sv } = this; for (let c = 0; c < sv.length; c++) sv[c] += d * (card ? 0.0016 : 0.0011) * (0.6 + 0.4 * Math.sin(c * 1.7 + 0.4)); },
  hscroll(d) { for (const o of this.sway) o.v += d * 0.06 * (0.75 + 0.25 * Math.random()); },
  resize() {
    NW.waves = [];
    if (card) { this.n = 5; this.tw = new Float32Array(this.n); this.tv = new Float32Array(this.n); }
    else { const s = this.s = W < 900 ? 54 : 74; this.cols = Math.ceil(W / s) + 2; this.ox = (W - (this.cols - 1) * s) / 2; this.tw = new Float32Array(this.cols); this.tv = new Float32Array(this.cols); }
    this.sv = new Float32Array(this.tw.length); this.sway = Array.from({ length:this.tw.length }, () => ({ x:0, v:0 }));
  },
  frame(dt) {
    nStep(dt);
    const f = Math.min(3, dt * 60), { sv, tw } = this;
    for (let c = 0; c < sv.length; c++) { sv[c] *= Math.pow(0.95, f); tw[c] += sv[c] * f * (c & 1 ? 1 : -1); }
    for (const o of this.sway) nSpring(o, 40, dt);
    if (card) this.cardFrame(dt); else this.heroFrame(dt);
  },
  heroFrame(dt) {
    const { s, cols, ox, tw, tv } = this, t = time, hw = s * 0.3, st = 10, n = Math.ceil(H / st) + 2, R = W < 900 ? 130 : 200, f = Math.min(3, dt * 60), K = NW.K;
    const eA = new Path2D(), eB = new Path2D(), front = new Path2D(), back = new Path2D(), h = new Path2D();
    // (26.11, end) ribbons hang, so they end in their tips: each narrows to a point, like the card's ribbons. Their
    // lengths run in a slow wave along the row, like the hem of a hanging fringe, with a little of each ribbon's own
    // length in it; the wave drifts, so the hem sways
    const LT = Math.min(190, H * 0.24), DR = ENDO ? clamp(H * 0.11, 36, 64) : H * 0.2; // (26.11) the tips gather a little under the logos
    for (let c = 0; c < cols; c++) {
      const cx = ox + c * s, dir = c & 1 ? 1 : -1;
      const tip = ENDO ? ENDB + ENDM * 0.4 - DR * ( /* (26.11, «a little lower»): the tips gather into the end band */ 0.5 + 0.36 * Math.sin(c * 0.5 + t * 0.16) + 0.14 * (nHash(c, 7) * 2 - 1)) : Infinity;
      let q = 0; for (const w of NW.waves) { const g = Math.abs(Math.abs(cx - w.x) - w.r); if (g < 80) q = Math.max(q, 1 - g / 80); }
      tv[c] = (tv[c] + q * 0.02 * f) * Math.pow(0.96, f); tw[c] += tv[c] * f * dir;
      let px0 = 0, px1 = 0, py = 0, pc = 0;
      for (let j = 0; j < n; j++) {
        const y = j * st - st, dy = y - P.sy, dx = cx - P.sx, near = Math.exp(-(dx * dx + dy * dy) / (R * R));
        const th = (y + K * 2) * 0.0085 + t * 0.32 * dir + c * 1.9 + tw[c] + near * 1.6 * dir + 0.5 * nFld(cx, y, t * 2);
        const yy = Math.min(y, tip), tp = ENDO ? Math.pow(clamp((tip - yy) / LT, 0, 1), 0.55) : 1;
        const cs = Math.cos(th), x0 = cx - hw * tp * cs, x1 = cx + hw * tp * cs;
        if (j) {
          const hot = near > 0.4 || tv[c] > 0.03, mid = (cs + pc) / 2;
          const e = hot ? h : eA; e.moveTo(px0, py); e.lineTo(x0, yy); const e2 = hot ? h : eB; e2.moveTo(px1, py); e2.lineTo(x1, yy);
          const face = mid > 0 ? front : back; face.moveTo(px0, py); face.lineTo(px1, py); face.lineTo(x1, yy); face.lineTo(x0, yy); face.closePath();
        }
        px0 = x0; px1 = x1; py = yy; pc = cs;
        if (y >= tip) break;
      }
    }
    ctx.lineCap = 'round';
    // (26.11, Alexandr: «the same as the servers») the header's ribbons drawn darker — about half their former strength;
    // the yellow ribbons stay
    nFill(back, nInk(0.02)); nFill(front, nInk(0.07));
    nStroke(eB, nInk(0.22), 1); nStroke(eA, nInk(0.4), 1.1); nStroke(h, NHOT, 1.5);
  },
  cardFrame(dt) {
    const { n, tw, tv } = this, t = time, S = Math.min(W, H), s = S * 0.17, hw = s * 0.4, f = Math.min(3, dt * 60);
    const y0 = H / 2 - S * 0.44, y1 = H / 2 + S * 0.44, len = y1 - y0, M = 44, st = len / M, R = S * 0.26, ox = W / 2 - (n - 1) * s / 2;
    const eA = new Path2D(), eB = new Path2D(), front = new Path2D(), back = new Path2D(), h = new Path2D(), hf = new Path2D();
    for (let c = 0; c < n; c++) {
      const cx0 = ox + c * s, dir = c & 1 ? 1 : -1, bow = this.sway[c].x;
      let q = 0; for (const w of NW.waves) { const g = Math.abs(Math.abs(cx0 - w.x) - w.r); if (g < 40) q = Math.max(q, 1 - g / 40); }
      tv[c] = (tv[c] + q * 0.03 * f) * Math.pow(0.96, f); tw[c] += tv[c] * f * dir;
      let px0 = 0, px1 = 0, py = 0, pc = 0;
      for (let j = 0; j <= M; j++) {
        const y = y0 + j * st, u = j / M, env = Math.pow(Math.sin(Math.PI * u), 0.55), cx = cx0 + bow * Math.sin(Math.PI * u);
        const dy = y - P.sy, dx = cx - P.sx, near = NW.on * Math.exp(-(dx * dx + dy * dy) / (R * R));
        const th = u * 6.4 + t * 0.32 * dir + c * 1.9 + tw[c] + near * 1.8 * dir + 0.5 * nFld(cx * 3, y * 3, t * 2);
        const cs = Math.cos(th), w = hw * env, x0 = cx - w * cs, x1 = cx + w * cs;
        if (j) {
          const hot = near > 0.4 || tv[c] > 0.03, mid = (cs + pc) / 2;
          const e = hot ? h : eA; e.moveTo(px0, py); e.lineTo(x0, y); const e2 = hot ? h : eB; e2.moveTo(px1, py); e2.lineTo(x1, y);
          const face = hot && mid > 0 ? hf : mid > 0 ? front : back; face.moveTo(px0, py); face.lineTo(px1, py); face.lineTo(x1, y); face.lineTo(x0, y); face.closePath();
        }
        px0 = x0; px1 = x1; py = y; pc = cs;
      }
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    nFill(back, nInk(0.05)); nFill(front, nInk(0.15)); nFill(hf, nHotA(0.18));
    nStroke(eB, nInk(0.42), 1); nStroke(eA, nInk(0.76), 1.1); nStroke(h, NHOT, 1.5);
  }
};

/* «Канал» (virtualisation). Hero: a corridor of frames running into the depth, the hero looks down it; frames come
   toward the viewer without end, some yellow — a parcel going through; the pointer moves the far end of the corridor;
   a click sends a yellow frame from the viewer into the depth. Card: a square mouth with the corridor running into
   it, the frame that has just passed the mouth breathing out past it (the card's spill shows it) */
const Tunnel = {
  id:'tunnel', name:'Канал', fade:0.6,
  focus:nFocus,
  // carried sideways (card) the far end of the corridor is swung, and eases back
  // (23.11, Alexandr: «the virtualisation effect reacts differently everywhere — vertical scroll in the carousel, sideways
  // scroll in the carousel, vertical scroll in the header; I like the sideways one in the carousel best; make them all
  // like it») The vertical scroll now does the same along the other axis: the page moves the corridor up and its far end
  // lags down (and the other way), with the same strength and the same easing back, in the carousel and in the header.
  // Cancels the push that drove the frames toward the viewer (and the header's whole-corridor shift, nScroll)
  pa:0, pv:0,
  // (23.11, later: «I wrote it wrong: the sideways one was right, the vertical one went the wrong way; now both are
  // wrong — turn both around») Sideways as before: the cards travel left and the far end swings right, against their
  // motion. Vertically now the same way round: the page moves the corridor up and its far end swings up with it, ahead
  // of it (was: down). Cancels the reversed sideways swing and the downward vertical one of earlier on 23.11
  scroll(d) { this.vy -= d * 1.1; },
  hscroll(d) { this.vx += d * 1.1; },
  click(x, y) { nClick(x, y); this.shots.push({ z:0 }); },
  resize() { NW.waves = []; this.shots = []; this.vx = card ? W / 2 : nMid(); this.vy = card ? H / 2 : H * 0.4; },
  frame(dt) {
    nStep(dt); const f = Math.min(3, dt * 60);
    this.pv = clamp(this.pv, -0.12, 0.12) * Math.pow(0.93, f); this.pa += this.pv * f;
    if (card) this.cardFrame(dt); else this.heroFrame(dt);
  },
  heroFrame(dt) {
    // (22.11) beside a text block the corridor's axis is the middle of the field right of the text, and the mouth is
    // as wide as that field; the hero is lower now, so the mouth is a little taller in proportion
    const t = time, N = 30, sp = 0.22, cx = nMid(), cy = H * 0.5, k = reduce ? 1 : 1 - Math.pow(0.93, dt * 60), K = NW.K;
    this.vx += (cx + (P.sx - cx) * 0.55 - this.vx) * k; this.vy += (cy + (P.sy - cy) * 0.55 - this.vy) * k;
    const tp = t * sp + this.pa, HW = nSpan() * 0.62, HH = H * 0.72, ph = (tp % 1 + 1) % 1, base = Math.floor(tp);
    const B = [new Path2D(), new Path2D(), new Path2D(), new Path2D()], h = new Path2D(), rails = [new Path2D(), new Path2D(), new Path2D()];
    const at = z => { const sc = 1 / (1 + z * 0.42), m = 1 - sc; return [cx + (this.vx - cx) * m, cy + (this.vy - cy) * m + K * 0.5 * sc, sc, z * 0.035 * Math.sin(t * 0.13)]; };
    const frame = (p, z) => {
      const [x, y, sc, ro] = at(z), c = Math.cos(ro), s = Math.sin(ro), w = HW * sc, hh = HH * sc;
      const pt = (u, v) => [x + (u * w) * c - (v * hh) * s, y + (u * w) * s + (v * hh) * c];
      const q = [pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1)];
      p.moveTo(q[0][0], q[0][1]); for (let i = 1; i < 4; i++) p.lineTo(q[i][0], q[i][1]); p.closePath();
      return pt;
    };
    // (26.11, end) the corridor ends in a fixed mouth: the frame whose lowest corner stands at the bottom of the end band.
    // Frames come toward the viewer and vanish into the mouth's outline as they reach it; the rails start there, so
    // the whole corridor lies inside the mouth and nothing reaches the bottom of the box
    let zm = -0.3;
    if (ENDO) {
      const low = z => { const [x, y, sc, ro] = at(z), c = Math.abs(Math.cos(ro)), sn = Math.abs(Math.sin(ro)); return y + HH * sc * c + HW * sc * sn; };
      let lo = -0.3, hi = N; for (let it = 0; it < 30; it++) { const m = (lo + hi) / 2; if (low(m) > H - ENDM - 4) lo = m; else hi = m; }
      zm = hi; const mouth = new Path2D(); frame(mouth, zm); this.mouth = mouth;
    }
    let prev = null;
    if (ENDO) prev = frame(new Path2D(), zm);
    for (let j = 0; j < N; j++) {
      const z = j + 1 - ph - 0.75, id2 = base + j; if (z < zm) continue;
      const fog = 1 - j / N, hot = id2 % 7 === 0;
      const pt = frame(hot ? h : B[fog > 0.75 ? 3 : fog > 0.5 ? 2 : fog > 0.25 ? 1 : 0], z);
      const rp = rails[fog > 0.66 ? 2 : fog > 0.33 ? 1 : 0];
      if (prev) for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [-0.33, -1], [0.33, -1], [-0.33, 1], [0.33, 1], [-1, -0.33], [-1, 0.33], [1, -0.33], [1, 0.33]]) { const a = prev(u, v), b = pt(u, v); rp.moveTo(a[0], a[1]); rp.lineTo(b[0], b[1]); }
      prev = pt;
    }
    for (const s of this.shots) { s.z += dt * (6 + s.z * 2.5); if (s.z >= zm) frame(h, s.z); if (s.z + 0.12 >= zm) frame(h, s.z + 0.12); }
    this.shots = this.shots.filter(s => s.z < N);
    ctx.lineJoin = 'round';
    [0.1, 0.17, 0.26].forEach((a, i) => nStroke(rails[i], nInk(a), 1));
    [0.14, 0.3, 0.5, 0.72].forEach((a, i) => nStroke(B[i], nInk(a), 1.1)); nStroke(h, NHOT, 1.6);
    if (ENDO) nStroke(this.mouth, nInk(0.9), 1.4);
  },
  cardFrame(dt) {
    const t = time, N = 18, sp = 0.24, cx = W / 2, cy = H / 2, S = Math.min(W, H), HW = S * 0.42;
    const k = reduce ? 1 : 1 - Math.pow(0.93, dt * 60);
    const tx = cx + clamp(P.sx - cx, -HW, HW) * 0.6 * NW.on, ty = cy + clamp(P.sy - cy, -HW, HW) * 0.6 * NW.on;
    this.vx += (tx - this.vx) * k; this.vy += (ty - this.vy) * k;
    const tp = t * sp + this.pa, ph = (tp % 1 + 1) % 1, base = Math.floor(tp);
    const B = [new Path2D(), new Path2D(), new Path2D(), new Path2D()], h = new Path2D(), out = [new Path2D(), new Path2D()], rails = [new Path2D(), new Path2D(), new Path2D()];
    const at = z => { const sc = 1 / (1 + z * 0.42), m = 1 - sc; return [cx + (this.vx - cx) * m, cy + (this.vy - cy) * m, sc, z * 0.05 * Math.sin(t * 0.13)]; };
    const frame = (p, z) => {
      const [x, y, sc, ro] = at(z), c = Math.cos(ro), s = Math.sin(ro), w = HW * sc;
      const pt = (u, v) => [x + (u * w) * c - (v * w) * s, y + (u * w) * s + (v * w) * c];
      const q = [pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1)];
      p.moveTo(q[0][0], q[0][1]); for (let i = 1; i < 4; i++) p.lineTo(q[i][0], q[i][1]); p.closePath();
      return pt;
    };
    // the mouth: the frame at z = 0, fixed
    const mouth = new Path2D(); let prev = frame(mouth, 0);
    for (let j = 0; j < N; j++) {
      const z = j + 1 - ph, id2 = base + j, fog = 1 - j / N, hot = id2 % 6 === 0;
      const pt = frame(hot ? h : B[fog > 0.75 ? 3 : fog > 0.5 ? 2 : fog > 0.25 ? 1 : 0], z);
      const rp = rails[fog > 0.66 ? 2 : fog > 0.33 ? 1 : 0];
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [-0.33, -1], [0.33, -1], [-0.33, 1], [0.33, 1], [-1, -0.33], [-1, 0.33], [1, -0.33], [1, 0.33]]) { const a = prev(u, v), b = pt(u, v); rp.moveTo(a[0], a[1]); rp.lineTo(b[0], b[1]); }
      prev = pt;
    }
    // the frame that has just passed the mouth breathes out past it and fades
    const zo = -ph * 0.32, fo = 1 - ph; if (fo > 0.05) frame(out[fo > 0.5 ? 1 : 0], zo);
    for (const s of this.shots) { s.z += dt * (5 + s.z * 2.2); frame(h, s.z); frame(h, s.z + 0.1); }
    this.shots = this.shots.filter(s => s.z < N);
    ctx.lineJoin = 'round';
    [0.1, 0.17, 0.26].forEach((a, i) => nStroke(rails[i], nInk(a), 1));
    nStroke(out[0], nInk(0.12 * fo + 0.02), 1); nStroke(out[1], nInk(0.34 * fo), 1);
    [0.16, 0.32, 0.52, 0.74].forEach((a, i) => nStroke(B[i], nInk(a), 1.1));
    nStroke(mouth, nInk(0.9), 1.4); nStroke(h, NHOT, 1.6);
  }
};

const CONCEPTS = { mesh:Mesh, threads:Threads, sphere:Sphere, surface:Surface, field:Field, drops:Drops,
  racks:Racks, layers:Layers, print:Print, flow:Flow, chip:Chip, profile:Profile, traces:Traces, pixels:Pixels, stairs:Stairs, cables:Cables, defrag:Defrag, decrypt:Decrypt, facets:Facets, ribbons:Ribbons, tunnel:Tunnel };
// (26.11, Alexandr: «look at each effect on its own and find its ideal percentage») how far toward black each effect's
// pieces go under the header's content (dimStyle), judged one by one at 1440 px against two marks: the effect still
// shows under the text and does not melt into the ground, and its dark part does not stand out. Faint, sparse pieces
// (the security grid, the needles) take less; bright outlines (the ribbons, the air streaks) more. The server blocks'
// opaque faces go far less (Racks.dimFace), their edges and lights by the rate here
Mesh.dimK = 0.3; Surface.dimK = 0.45; Facets.dimK = 0.4; Ribbons.dimK = 0.55; Racks.dimK = 0.4; Racks.dimFace = 0.15;
Threads.dimK = 0.4; Tunnel.dimK = 0.45; Flow.dimK = 0.5; Field.dimK = 0.4; Sphere.dimK = 0.6;
// (26.11) where each effect's end line sits below the text column, in title sizes (endMeasure). Each effect stops
// short of that line by its own reach (its last row, the swing of its hem, its tips), so the numbers differ; they are
// set so the visible end lies about one title size below the content on every page and screen (the sheet of dots and
// the ribbons, made lower at Alexandr's request, a little more)
Surface.endK = 1.0; Facets.endK = 1.2; Ribbons.endK = 1.05; Mesh.endK = 1.15; Racks.endK = 1.45; Threads.endK = 1.08;
Tunnel.endK = 1.06; Flow.endK = 1.06; Field.endK = 1.25;
const cur = CONCEPTS[id] || Mesh;

function measureText() {
  if (card || !textEl) { tr = { l:0, t:0, r:0, b:0 }; return; }
  const h = host.getBoundingClientRect(), r = textEl.getBoundingClientRect();
  tr = { l:r.left - h.left, t:r.top - h.top, r:r.right - h.left, b:r.bottom - h.top };
}
function focus() {
  // (22.11) an effect may name its own idle point and wander (the three moved in from the short list keep theirs)
  if (cur && cur.focus) return cur.focus();
  if (boxed) return { x:W / 2, y:H / 2, ax:W * 0.3, ay:H * 0.28 };
  if (mobile) {
    const top = tr.b + 20;
    return { x:W / 2, y:(top + H) / 2, ax:W * 0.3, ay:(H - top) * 0.28 };
  }
  return { x:(tr.r + W) / 2, y:H * 0.5, ax:(W - tr.r) * 0.3, ay:H * 0.26 };
}
// (12.11) a resize rebuilds the whole effect — for «Профиль» that is a fresh fingerprint traced with marching
// squares, ~40–180 ms. The ResizeObserver fires on any change of the box, sub-pixel ones included, and a page hosted
// inside a canvas viewer can get many such callbacks; so a rebuild happens only when the drawn size (whole pixels)
// or the pixel ratio actually changed, or when asked (fonts arriving change glyph metrics)
let lastSz = '';
// (21.11) the page's cube size in layout px: a probe sized by var(--cube) inside the host (0 when the page sets none)
function cubePx() {
  if (!(getComputedStyle(host).getPropertyValue('--cube') || '').trim()) return 0;
  const i = document.createElement('i');
  i.style.cssText = 'position:absolute;left:0;top:0;width:var(--cube);height:0;visibility:hidden;pointer-events:none';
  host.appendChild(i); const w = i.offsetWidth; i.remove();
  return w > 0 ? w : 0;
}
function resize(force) {
  const r = host.getBoundingClientRect();
  const W1 = Math.max(1, card ? host.offsetWidth : r.width), H1 = Math.max(1, card ? host.offsetHeight : r.height);
  // (22.11) a card the page draws larger with a CSS scale (--ink-k, the solutions carousel) gets that many more pixels
  const zk = card ? Math.max(1, parseFloat(getComputedStyle(host).getPropertyValue('--ink-k')) || 1) : 1;
  const D1 = Math.min(3, Math.min(2, window.devicePixelRatio || 1) * zk), sz = Math.round(W1) + 'x' + Math.round(H1) + '@' + D1;
  if (!force && sz === lastSz) return;
  lastSz = sz;
  W = W1; H = H1;
  DPR = D1;
  mobile = card || W < 1024;
  OX = SPILL ? Math.round(Math.max(W, H) * SPILL) : 0;
  if (SPILL) { const st = cv.style; st.inset = 'auto'; st.left = st.top = -OX + 'px'; st.width = (W + 2 * OX) + 'px'; st.height = (H + 2 * OX) + 'px'; st.pointerEvents = 'none'; }
  cv.width = Math.round((W + 2 * OX) * DPR); cv.height = Math.round((H + 2 * OX) * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, DPR * OX, DPR * OX);
  measureText(); endMeasure(); dimBuild();
  if (!P.seeded) { const f = focus(); P.sx = P.px = f.x; P.sy = P.py = f.y; P.seeded = true; }
  cur.resize();
  draw(0);
}
// (26.11, Alexandr: «under the content the light parts of every effect a little darker, so the content reads better —
// not a tint over the effect: the effect itself drawn with darker pieces, and only in the part that lies under the
// content»; later: «not more transparent — drawn from darker pieces; not rectangles under the content: if this face
// is under the text it is drawn darker, once it has moved away it returns to its own colour, and gradually»; later
// still: «only the servers really got darker, the others look lighter or just more transparent»)
// dimAt(x, y) is how far a point lies under the content: 1 on the title's and the lead's lines, the button and each
// vendor logo, falling smoothly (smoothstep) to 0 over DIMF px around them (DIMG: the same, sampled every DIMS px).
// While a solution header's effect draws its frame it draws through dimCtx: every fill and stroke is cut into its
// pieces — a stretch of line between two points, a dot, a facet, a ribbon's outline — and each piece is drawn in the
// colour the value at its own place gives it (NL steps): its colour turned toward a deep navy (DIMD) and its opacity
// raised, so a light line becomes a darker line than the ground, not a fainter one. A piece that moves out from under
// the text takes its own colour back step by step. «Серверные решения» colours each block whole (Racks, dimSelf)
// (26.11, Alexandr, in turn: «too insistent — lighter»; «it went back to more transparent — darker, but not as dark»;
// «not darker than the ground: simply darker than the pieces would be on their own»; «not toward the ground's blue —
// toward black») A piece under the content is drawn in its own colour turned toward black by DIMK·t, its opacity
// unchanged
const DIMF = 48, DIMS = 4, NL = 8, DIMD = [0, 0, 0], DIMK = 0.7, DIMB = 0;
let DIMR = [], DIMG = null, DGW = 0, DGH = 0, SH = null, DIMP = null, DIMBASE = null;
const DSTY = new Map();
function dimAt(x, y) {
  let m = 0;
  for (const r of DIMR) {
    const dx = Math.max(r[0] - x, 0, x - r[2]), dy = Math.max(r[1] - y, 0, y - r[3]), d = Math.hypot(dx, dy);
    if (d >= DIMF) continue; const u = 1 - d / DIMF, v = u * u * (3 - 2 * u); if (v > m) { m = v; if (m >= 1) break; }
  }
  return m;
}
function dimBuild() {
  DIMR = []; DIMG = null;
  if (!(ENDO || DIMO) || card) return;
  const hero = host.closest('.hero') || host.parentElement; if (!hero) return;
  const hb = host.getBoundingClientRect(), rs = [];
  const lines = el => { if (!el) return; const r = document.createRange(); r.selectNodeContents(el); for (const q of r.getClientRects()) rs.push(q); };
  hero.querySelectorAll('#h1, .hx-lead').forEach(lines);
  hero.querySelectorAll('.actions > *, .hvend li').forEach(el => rs.push(el.getBoundingClientRect()));
  const pad = 6;
  for (const q of rs) if (q.width > 0 && q.height > 0) DIMR.push([q.left - hb.left - pad, q.top - hb.top - pad, q.right - hb.left + pad, q.bottom - hb.top + pad]);
  if (!DIMR.length) return;
  DGW = Math.ceil(W / DIMS) + 2; DGH = Math.ceil(H / DIMS) + 2; DIMG = new Float32Array(DGW * DGH);
  for (let j = 0; j < DGH; j++) for (let i = 0; i < DGW; i++) DIMG[j * DGW + i] = dimAt(i * DIMS, j * DIMS);
}
const dimLv = (x, y) => {
  const i = Math.round(x / DIMS), j = Math.round(y / DIMS);
  if (i < 0 || j < 0 || i >= DGW || j >= DGH) return 0;
  return Math.round(DIMG[j * DGW + i] * NL);
};
// (26.11, Alexandr: «look at each effect on its own and find its ideal percentage: the effect still shows and does not
// melt into the ground, and the dark parts are not so dark that they stand out») each effect carries its own rate
// (dimK); window.ZBS_DIMK overrides it, for tuning only
const dimRate = () => (typeof window.ZBS_DIMK === 'number' ? window.ZBS_DIMK : cur.dimK !== undefined ? cur.dimK : DIMK);
function dimStyle(st, l) {
  const KK = dimRate(), key = st + '|' + l + '|' + KK; let v = DSTY.get(key); if (v) return v;
  // an opaque piece (the data-centre rack's face) goes a third as far, as the server blocks' faces do: a solid shape
  // turned toward black reads as a dark patch long before a thin line does
  const c = glColor(st), t = l / NL, k = Math.min(1, t * KK) * (c[3] >= 0.9 ? 0.3 : 1);  // DIMB = 0: opacity as it is
  const r = c[0] + (DIMD[0] - c[0]) * k, g = c[1] + (DIMD[1] - c[1]) * k, b = c[2] + (DIMD[2] - c[2]) * k, a = Math.min(1, c[3] * (1 + DIMB * t));
  v = `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a.toFixed(3)})`;
  if (DSTY.size > 4000) DSTY.clear(); DSTY.set(key, v); return v;
}
// a path cut by level: strokes per stretch of line (an arc, a rect: by its centre), fills per closed shape (by the
// mean of its points). Returns null when the whole path lies at level 0
function dimSplit(p, fill) {
  const c = p.c, B = new Array(NL + 1).fill(null), last = new Array(NL + 1).fill(null); let any = false;
  const bk = l => B[l] || (B[l] = new P2D());
  if (fill) {
    let cmd = [], sx = 0, sy = 0, n = 0;
    const end = () => { if (!cmd.length) return; const l = n ? dimLv(sx / n, sy / n) : 0; if (l) any = true; const q = bk(l); for (const e of cmd) q.c.push(...e); cmd = []; sx = sy = 0; n = 0; };
    for (let i = 0; i < c.length;) {
      const op = c[i++];
      if (op === 0) { end(); cmd.push([0, c[i], c[i + 1]]); sx += c[i]; sy += c[i + 1]; n++; i += 2; }
      else if (op === 1) { cmd.push([1, c[i], c[i + 1]]); sx += c[i]; sy += c[i + 1]; n++; i += 2; }
      else if (op === 2) { cmd.push([2, c[i], c[i + 1], c[i + 2], c[i + 3], c[i + 4], c[i + 5]]); sx += c[i] * 2; sy += c[i + 1] * 2; n += 2; i += 6; }
      else if (op === 3 || op === 4) { end(); const e = op === 3 ? [3, c[i], c[i + 1], c[i + 2], c[i + 3]] : [4, c[i], c[i + 1], c[i + 2], c[i + 3], c[i + 4]]; cmd.push(e); sx = c[i] + c[i + 2] / 2; sy = c[i + 1] + c[i + 3] / 2; n = 1; i += op === 3 ? 4 : 5; end(); }
      else cmd.push([5]);
    }
    end();
  } else {
    let cx = 0, cy = 0, sx = 0, sy = 0;
    const seg = (x, y) => { const l = dimLv((cx + x) / 2, (cy + y) / 2); if (l) any = true; const q = bk(l), L = last[l]; if (!L || L[0] !== cx || L[1] !== cy) q.c.push(0, cx, cy); q.c.push(1, x, y); last[l] = [x, y]; cx = x; cy = y; };
    for (let i = 0; i < c.length;) {
      const op = c[i++];
      if (op === 0) { cx = sx = c[i]; cy = sy = c[i + 1]; i += 2; }
      else if (op === 1) { seg(c[i], c[i + 1]); i += 2; }
      else if (op === 2) { const x = c[i], y = c[i + 1], r = c[i + 2], a0 = c[i + 3], a1 = c[i + 4], l = dimLv(x, y); if (l) any = true; const q = bk(l); q.c.push(0, x + r * Math.cos(a0), y + r * Math.sin(a0), 2, x, y, r, a0, a1, c[i + 5]); cx = x + r * Math.cos(a1); cy = y + r * Math.sin(a1); last[l] = [cx, cy]; i += 6; }
      else if (op === 3 || op === 4) { const l = dimLv(c[i] + c[i + 2] / 2, c[i + 1] + c[i + 3] / 2); if (l) any = true; const q = bk(l); if (op === 3) q.c.push(3, c[i], c[i + 1], c[i + 2], c[i + 3]); else q.c.push(4, c[i], c[i + 1], c[i + 2], c[i + 3], c[i + 4]); last[l] = null; cx = sx = c[i]; cy = sy = c[i + 1]; i += op === 3 ? 4 : 5; }
      else if (cx !== sx || cy !== sy) seg(sx, sy);
    }
  }
  return any ? B : null;
}
function dimDraw(base, op, p) {
  const fill = op === 'fill', st = fill ? base.fillStyle : base.strokeStyle;
  if (typeof st !== 'string' || !p.c.length) { base[op](p); return; }
  const B = dimSplit(p, fill); if (!B) { base[op](p); return; }
  for (let l = 0; l <= NL; l++) if (B[l]) { const s = l ? dimStyle(st, l) : st; if (fill) base.fillStyle = s; else base.strokeStyle = s; base[op](B[l]); }
  if (fill) base.fillStyle = st; else base.strokeStyle = st;
}
function dimCtx(base) {
  if (DIMP && DIMBASE === base) return DIMP;
  const PB = new Set(['moveTo', 'lineTo', 'arc', 'rect', 'roundRect', 'closePath']);
  DIMBASE = base;
  return DIMP = new Proxy(base, {
    get(o, k) {
      if (k === 'beginPath') return () => { SH = new P2D(); o.beginPath(); };
      if (PB.has(k)) return (...a) => { if (!SH) SH = new P2D(); SH[k](...a); o[k](...a); };
      if (k === 'fill' || k === 'stroke') return q => dimDraw(o, k, q instanceof P2D ? q : (SH || new P2D()));
      if (k === 'fillRect' || k === 'strokeRect') return (x, y, w, h) => { const q = new P2D(); q.rect(x, y, w, h); dimDraw(o, k === 'fillRect' ? 'fill' : 'stroke', q); };
      const v = o[k]; return typeof v === 'function' ? v.bind(o) : v;
    },
    set(o, k, v) { o[k] = v; return true; }
  });
}
function overlay() {
  // (26.11, Alexandr: «some gradient is still there — the left goes gradually bluer») no fade under a solution
  // header's text: the scrim is gone and so is this veil, the effect runs under the text as it is
  if (boxed || TH.fade === 0 || ENDO) return;
  const a = TH.fade !== undefined ? TH.fade : cur.fade, GR = rgbOf(TH.ground || TH.paper).join(','), g0 = `rgba(${GR},${a})`, g1 = `rgba(${GR},0)`;
  let g;
  if (!mobile) {
    g = ctx.createLinearGradient(tr.r - 70, 0, tr.r + 150, 0);
    g.addColorStop(0, g0); g.addColorStop(1, g1);
    ctx.fillStyle = g; ctx.fillRect(0, 0, Math.min(W, tr.r + 150), H);
  } else {
    g = ctx.createLinearGradient(0, tr.b - 40, 0, tr.b + 70);
    g.addColorStop(0, g0); g.addColorStop(1, g1);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, Math.min(H, tr.b + 70));
  }
}
function spAt(top, vh) {
  const w = opts && opts.sp;
  if (w) { let v = 0; for (const [a, b] of w) v = Math.max(v, (vh * a - top) / (vh * b)); return clamp(v, 0, opts.spMax == null ? 1 : opts.spMax); }
  return reveal ? clamp((vh * 0.98 - top) / (vh * 0.42), 0, 1) : clamp((vh * 0.95 - top) / (vh * 0.7), 0, 1);
}
// (20.11) host.__frontAt(top, vh): where the section below has reached in a pixel band whose box top is at `top` in a
// viewport `vh` tall — straight from the scroll position, without the band's own easing, so a page can tie something
// to it rigidly (the text of «О компании»)
host.__frontAt = (top, vh) => cur && cur.frontAt ? cur.frontAt(spAt(top, vh)) : null;
let raf = 0, last = performance.now(), visible = true, lastTop = null, lastLeft = null, wheelAcc = 0, touchY = null, dead = false;
function draw(dt) {
  const now = performance.now();
  const idle = !P.inside || now - P.last > 2600;
  P.idle = idle;
  let tx, ty;
  if (idle) {
    const f = focus();
    tx = f.x + f.ax * Math.sin(time * 0.31);
    ty = f.y + f.ay * Math.sin(time * 0.47 + 1.3);
  } else { tx = P.px; ty = P.py; }
  const k = reduce || dt === 0 && !idle ? 1 : 1 - Math.pow(idle ? 0.975 : 0.8, dt * 60);
  P.sx += (tx - P.sx) * k; P.sy += (ty - P.sy) * k;
  P.speed *= Math.pow(0.85, dt * 60);
  const rect = host.getBoundingClientRect();
  // a card's scale grows from its left-middle point, so its left edge and its vertical middle move only when the
  // card itself travels: the middle gives the vertical scroll, the left edge the sideways one (05.11)
  const top = card ? rect.top + rect.height / 2 : rect.top;
  let sd = lastTop === null ? 0 : lastTop - top, hd = 0;
  lastTop = top;
  if (card) {
    hd = lastLeft === null ? 0 : lastLeft - rect.left; // > 0: the card is carried to the left
    lastLeft = rect.left;
    if (Math.abs(sd) < 0.05) sd = 0;
    if (Math.abs(hd) < 0.05) hd = 0;
  }
  if ((sd !== 0 || hd !== 0) && P.hasClient) {
    [P.px, P.py] = toLocal(P.cx, P.cy);
    if (P.px < 0 || P.py < 0 || P.px > W || P.py > H) P.inside = false;
  }
  // (19.11) the page is at its top and the wheel / trackpad still pushes up (momentum, rubber band — Safari shows the
  // band as a negative scrollY): an effect with bump() takes it as one impact instead of a stream of scroll jolts
  if (cur.bump && !card && !reduce && ((window.scrollY || 0) < 0 || sd === 0 && wheelAcc < 0)) {
    cur.bump(sd || wheelAcc * 0.35); sd = 0; wheelAcc = 0;
  }
  if (sd === 0 && wheelAcc && !card) { sd = wheelAcc * 0.35; if (!touching) P.inside = false; }
  wheelAcc = 0;
  const sdRaw = sd;
  sd = clamp(sd, -60, 60);
  if (sd && cur.scroll && !reduce) cur.scroll(sd, sdRaw);
  hd = clamp(hd, -60, 60);
  if (hd && cur.hscroll && !reduce) cur.hscroll(hd);
  // 0 while the box's top is at the bottom of the viewport, 1 once it has risen to a quarter of the way down
  // a reveal covers content, so it opens sooner: done once its top has risen to just above the middle
  // (20.11) opts.sp = [[start, span], …] and opts.spMax: the band's own window. Each pair is a ramp — 0 while the
  // box's top is at start·vh, growing by 1 over span·vh of scroll; progress is the highest ramp, held at spMax. The band
  // from the hero into «О компании» starts slow, speeds up as it nears the top, and never turns wholly white
  SP = spAt(rect.top, window.innerHeight || H);
  if (ctx.isGL) ctx.setTransform(DPR, 0, 0, DPR, DPR * OX, DPR * OX);
  if (reveal || hole || TH.ground === null || ctx.isGL) ctx.clearRect(-OX, -OX, W + 2 * OX, H + 2 * OX);
  if (!(reveal || hole || TH.ground === null)) { ctx.fillStyle = C.ground; ctx.fillRect(-OX, -OX, W + 2 * OX, H + 2 * OX); }
  if (LIGHT && ctx.retex) ctx.retex(LIGHT);
  if (DIMG && !cur.dimSelf) { const keep = ctx; ctx = dimCtx(keep); try { cur.frame(dt); } catch (err) { console.error(err); } ctx = keep; SH = null; }
  else { try { cur.frame(dt); } catch (err) { console.error(err); } }
  overlay();
  if (ctx.flush) ctx.flush(); // GL2D: the frame, drawn in one WebGL call, copied onto this canvas
}
function loop(now) {
  raf = 0;
  if (dead) return;
  if (!reduce && visible && !document.hidden) raf = requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0, now - last) / 1000); last = now;
  if (!reduce) time += dt;
  draw(dt);
}
function wake() { if (!raf && !dead) { last = performance.now(); raf = requestAnimationFrame(loop); } }
function toLocal(cx, cy) { // client → the effect's own px, undoing the card's scale if it has one
  const r = host.getBoundingClientRect();
  const kx = card ? host.offsetWidth / (r.width || 1) : 1, ky = card ? host.offsetHeight / (r.height || 1) : 1;
  return [(cx - r.left) * kx, (cy - r.top) * ky];
}
function local(e) { return toLocal(e.clientX, e.clientY); }

const L = [];
const on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); L.push([t, ev, fn, o]); };
on(window, 'scroll', () => wake(), { passive:true });
on(window, 'wheel', e => { wheelAcc += e.deltaY; wake(); }, { passive:true });
// (20.11, Alexandr: «the sphere must react to a drag the same way it reacts to hover») On a touch screen there is no
// hover, and once the finger starts scrolling the page the browser stops sending pointer events. An effect that asks for
// it (cur.drag) follows the finger from the touch events instead, exactly as it follows the cursor: the finger is the
// pointer while it is down over the effect, and lifting it is leaving
let touching = false;
function touchAt(t) {
  if (!cur || !cur.drag || !t) return;
  const r = host.getBoundingClientRect();
  if (t.clientX < r.left || t.clientX > r.right || t.clientY < r.top || t.clientY > r.bottom) {
    if (touching) { touching = false; P.inside = false; }
    return;
  }
  const [x, y] = toLocal(t.clientX, t.clientY);
  P.cx = t.clientX; P.cy = t.clientY; P.hasClient = true;
  if (P.inside) P.speed = Math.max(P.speed, Math.min(60, Math.hypot(x - P.px, y - P.py)));
  P.px = x; P.py = y; P.inside = true; P.last = performance.now(); touching = true;
}
function touchOff() { if (touching) { touching = false; P.inside = false; wake(); } }
on(window, 'touchstart', e => { touchY = e.touches[0].clientY; touchAt(e.touches[0]); wake(); }, { passive:true });
on(window, 'touchmove', e => { const y = e.touches[0].clientY; if (touchY !== null) wheelAcc += (touchY - y) * 1.5; touchY = y; touchAt(e.touches[0]); wake(); }, { passive:true });
on(window, 'touchend', e => { if (!e.touches.length) touchOff(); }, { passive:true });
on(window, 'touchcancel', e => { if (!e.touches.length) touchOff(); }, { passive:true });
on(host, 'pointermove', e => {
  const [x, y] = local(e);
  P.cx = e.clientX; P.cy = e.clientY; P.hasClient = true;
  if (P.inside) P.speed = Math.max(P.speed, Math.min(60, Math.hypot(x - P.px, y - P.py)));
  P.px = x; P.py = y; P.inside = true; P.last = performance.now();
  wake();
});
on(host, 'pointerleave', e => { if (e.pointerType === 'touch' && touching) return; P.inside = false; wake(); });
on(host, 'pointerdown', e => {
  if (e.target.closest && e.target.closest('button, a')) return;
  const [x, y] = local(e);
  P.px = x; P.py = y; P.inside = true; P.last = performance.now();
  if (cur.click) cur.click(x, y);
  wake();
});
on(document, 'visibilitychange', () => { if (!document.hidden) wake(); });
const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) wake(); });
io.observe(host);
const ro = new ResizeObserver(() => resize(false));
ro.observe(host);
resize(true); wake();
// (26.11) the header's text rises into place (.enter) and its web font may arrive late: the mask under the content is
// measured again once both have settled
if ((ENDO || DIMO) && !card) { setTimeout(() => { if (!dead) dimBuild(); }, 1400); if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!dead) dimBuild(); }); }
if (document.fonts && document.fonts.load) {
  Promise.all([document.fonts.load(`400 12px ${MONO}`), document.fonts.load(`500 12px ${MONO}`)]).then(() => { if (!dead) resize(true); }).catch(() => {});
}
return {
  destroy() {
    dead = true; if (raf) cancelAnimationFrame(raf); raf = 0;
    for (const [t, ev, fn, o] of L) t.removeEventListener(ev, fn, o);
    io.disconnect(); ro.disconnect();
  }
};
}
window.ZbsFx = { mount, ids:['mesh', 'threads', 'sphere', 'surface', 'field', 'drops', 'racks', 'layers', 'print', 'flow', 'chip', 'profile', 'traces', 'pixels', 'stairs', 'cables', 'defrag', 'decrypt', 'facets', 'ribbons', 'tunnel'] };
})();

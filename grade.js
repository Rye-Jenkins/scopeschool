// The grade, the color wheels' math and the scopes. Picture levels run 0 (black) to 1 (white).
const CH = ['r', 'g', 'b'], WAYS = ['offset', 'lift', 'gamma', 'gain'], LUMA = [0.2126, 0.7152, 0.0722];
const NEUTRAL = Object.fromEntries(['temp', 'tint', 'contrast', 'sat', 'hue', 'soft', ...WAYS.flatMap(w => [w + 'All', ...CH.map(c => w + c)])].map(k => [k, 0]));
const luma = v => LUMA[0] * v[0] + LUMA[1] * v[1] + LUMA[2] * v[2];
// Color difference: blue minus brightness across, red minus brightness up. This is what a vectorscope plots.
const chroma = v => { const y = luma(v); return [(v[2] - y) / 1.8556, (v[0] - y) / 1.5748]; };
const hueOf = v => { const [x, y] = chroma(v); return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360; }, satOf = v => Math.hypot(...chroma(v)) * 200;

// One channel of one grade, as a function of the incoming level.
function curve(g, c) {
  const i = CH.indexOf(c), at = w => g[w + 'All'] + g[w + c];
  const balance = [1 + g.temp * 0.003, 1 - g.tint * 0.002, 1 - g.temp * 0.003][i];
  const offset = at('offset') * 0.002, lift = at('lift') * 0.002, gamma = 2 ** (at('gamma') / 100), gain = 1 + at('gain') * 0.005, contrast = 1 + g.contrast * 0.006, pivot = 0.435;
  return x => {
    if (g.glow && x > 0.9) x = 0.9 + (x - 0.9) * g.glow; // stands in for highlights an HDR camera would have kept
    x = x * balance + offset; x = gain * (x + lift * (1 - x)); if (x > 0) x = x ** (1 / gamma);
    x = pivot + (x - pivot) * contrast;
    return g.range === 1 ? x * 0.8563 + 0.0626 : g.range === -1 ? (x - 0.0626) / 0.8563 : x; // a file read in the wrong range
  };
}
// Saturation and hue mix the channels, so they need a matrix.
function matrix(g) {
  if (!g.sat && !g.hue) return null;
  const k = 1 + g.sat / 100, a = -g.hue * 0.3 * Math.PI / 180, co = Math.cos(a) * k, si = Math.sin(a) * k, m = [];
  for (let c = 0; c < 3; c++) { const v = [0, 0, 0]; v[c] = 1; const y = LUMA[c], [cb, cr] = chroma(v), b = cb * co - cr * si, r = cb * si + cr * co, R = y + 1.5748 * r, B = y + 1.8556 * b; m.push([R, (y - LUMA[0] * R - LUMA[2] * B) / LUMA[1], B]); }
  return m;
}
const soften = amount => { const k = 1 - amount * 0.003, h = 1; return x => x <= k ? x : k + (h - k) * (1 - Math.exp(-(x - k) / (h - k))); };

// A wheel is the same grade in another shape. Direction picks the color, distance picks how much.
// Red, green and blue sit 120 degrees apart, turned to match a vectorscope. A push adds one color and takes away its opposite.
const Wheel = (() => {
  const AT = [105, 225, 345].map(d => d * Math.PI / 180), HUES = ['red', 'orange', 'yellow', 'lime', 'green', 'sea green', 'cyan', 'azure', 'blue', 'violet', 'magenta', 'pink'];
  const push = (x, y) => AT.map(a => x * Math.cos(a) + y * Math.sin(a));
  const read = v => [0, 1].map(i => 2 / 3 * v.reduce((t, c, j) => t + c * (i ? Math.sin(AT[j]) : Math.cos(AT[j])), 0));
  const name = (x, y) => HUES[((Math.round((Math.atan2(y, x) * 180 / Math.PI - 105) / 30) % 12) + 12) % 12];
  return { push, read, name };
})();

// ---------- Scales. Each says how far a level can go, how high it sits on the scope and what number it shows. ----------
// The PQ curve turns light in nits into an HDR signal (SMPTE ST 2084).
const pq = n => { const p = (Math.max(0, n) / 10000) ** 0.1593017578125; return ((0.8359375 + 18.8515625 * p) / (1 + 18.6875 * p)) ** 78.84375; };
const nits = v => 203 * Math.max(0, v) ** 2.4, sayNits = n => n < 1 ? n.toFixed(1) : String(Math.round(n));
const pct = v => Math.round(v * 100) + '%';
const SCALES = {
  full: { lo: 0, hi: 1, y: v => v, say: v => Math.round(v * 1023), marks: [1, 0.75, 0.5, 0.25, 0].map(v => [v, v === 1 ? 1023 : v * 1024, pct(v)]) },
  video: { lo: -0.0685, hi: 1.0902, y: v => (64 + 876 * v) / 1023, say: v => Math.round(64 + 876 * v), marks: [[984, '105%', 1], [940, '100%'], [502, '50%'], [64, '0%'], [20, '\u22125%', 1]].map(([c, p, edge]) => [c / 1023, c, p, edge]) },
  hdr: { lo: 0, hi: 2, y: v => pq(nits(v)), say: v => sayNits(nits(v)), marks: [1000, 203, 50, 10, 1].map(n => [pq(n), n, pct(pq(n)), n === 203]) }
};

const Shot = (() => {
  const N = 1024, M = 2048, photos = {};
  let p = null, out = null, scale = SCALES.full;
  // Load every photo once. A little dither hides the steps between 8-bit levels on the scope.
  const load = () => Promise.all(Object.entries(PHOTO_DATA).map(async ([k, [w, h, src]]) => {
    const im = new Image(); im.src = src; await im.decode();
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, w, h).data, px = new Uint16Array(w * h * 3);
    for (let i = 0, j = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) px[j++] = d[i + c] * 4 + ((Math.random() * 4) | 0);
    photos[k] = { w, h, px };
  })).then(() => {
    // The gray ramp is drawn, black on the left to white on the right.
    const w = 640, h = 400, px = new Uint16Array(w * h * 3);
    for (let i = 0; i < w * h; i++) px[i * 3] = px[i * 3 + 1] = px[i * 3 + 2] = Math.round((i % w) / (w - 1) * 1023);
    photos.ramp = { w, h, px };
  });
  // The shot arrives with its own look or fault (came), clips like a real file, then takes the student's grade.
  function process(px, came, grade, dst) {
    const { lo, hi } = scale, fit = x => x < lo ? lo : x > hi ? hi : x, A = { ...NEUTRAL, ...came }, am = matrix(A), gm = matrix(grade), soft = grade.soft ? soften(grade.soft) : null;
    const first = CH.map(c => curve(A, c)), second = CH.map(c => curve(grade, c)), T = [], step = (hi - lo) / (M - 1);
    for (let c = 0; c < 3; c++) { T.push(new Float32Array(N)); for (let v = 0; v < N; v++) { const x = first[c](v / (N - 1)); T[c][v] = am ? x : second[c](fit(x)); } }
    const U = am && second.map(f => Float32Array.from({ length: M }, (_, i) => f(lo + i * step)));
    const v = [0, 0, 0], mix = m => { const [r, g, b] = v; for (let c = 0; c < 3; c++) v[c] = m[0][c] * r + m[1][c] * g + m[2][c] * b; };
    for (let j = 0; j < px.length; j += 3) {
      v[0] = T[0][px[j]]; v[1] = T[1][px[j + 1]]; v[2] = T[2][px[j + 2]];
      if (am) { mix(am); for (let c = 0; c < 3; c++) v[c] = U[c][((fit(v[c]) - lo) / step + 0.5) | 0]; }
      if (gm) mix(gm);
      if (soft) for (let c = 0; c < 3; c++) v[c] = soft(v[c]);
      dst[j] = fit(v[0]); dst[j + 1] = fit(v[1]); dst[j + 2] = fit(v[2]);
    }
    return dst;
  }
  function render(shot, came, grade, sc = SCALES.full) {
    scale = sc;
    if (!shot.pair) { p = photos[shot.photo]; if (!out || out.length !== p.px.length) out = new Float32Array(p.px.length); process(p.px, came, grade, out); return; }
    // Two shots side by side, reference on the left, so every scope is split the same way.
    const W = 640, H = 240; if (!out || out.length !== W * H * 3) out = new Float32Array(W * H * 3);
    shot.pair.forEach((k, side) => { const q = photos[k], d = process(q.px, side ? came : shot.look || {}, side ? grade : NEUTRAL, new Float32Array(q.px.length)); for (let y = 0; y < H; y++) for (let x = 0; x < 320; x++) { const a = (((y / H * q.h) | 0) * q.w + ((x / 320 * q.w) | 0)) * 3, o = (y * W + x + side * 320) * 3; out[o] = d[a]; out[o + 1] = d[a + 1]; out[o + 2] = d[a + 2]; } });
    p = { w: W, h: H };
  }
  function picture(cv, above) {
    if (cv.width !== p.w || cv.height !== p.h) { cv.width = p.w; cv.height = p.h; }
    const g = cv.getContext('2d'), im = g.createImageData(p.w, p.h), d = im.data;
    for (let i = 0, j = 0; i < d.length; i += 4, j += 3) {
      if (above) { const y = luma([out[j], out[j + 1], out[j + 2]]), hot = y > 1.02; d[i] = hot ? 255 : y * 130; d[i + 1] = hot ? 120 : y * 130; d[i + 2] = hot ? 170 : y * 130; }
      else { d[i] = out[j] * 255 + 0.5; d[i + 1] = out[j + 1] * 255 + 0.5; d[i + 2] = out[j + 2] * 255 + 0.5; }
      d[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  }
  // ---------- Scopes ----------
  const INK = [[255, 96, 84], [84, 226, 116], [104, 150, 255]], GAP = 8;
  const rows = h => { const t = new Uint16Array(M), step = (scale.hi - scale.lo) / (M - 1); for (let i = 0; i < M; i++) t[i] = Math.round((1 - Math.max(0, Math.min(1, scale.y(scale.lo + i * step)))) * (h - 1)); return v => t[((v - scale.lo) / step + 0.5) | 0]; };
  const paint = (cv, n, k, ink) => { const w = cv.width, g = cv.getContext('2d'), im = g.createImageData(w, cv.height), d = im.data; for (let i = 0; i < n.length; i++) if (n[i]) { const q = ink(i % w), a = Math.min(1, 0.22 + n[i] * k * 0.12); d[i * 4] = q[0] * a; d[i * 4 + 1] = q[1] * a; d[i * 4 + 2] = q[2] * a; d[i * 4 + 3] = 255; } g.putImageData(im, 0, 0); };
  // Across is the position in the picture, up is the level, and a brighter trace means more pixels.
  function parade(cv) {
    const w = cv.width, h = cv.height, cw = (w - GAP * 2) / 3, n = new Uint16Array(w * h), row = rows(h);
    for (let y = 0, j = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) { const u = (x / p.w * cw) | 0; for (let c = 0; c < 3; c++, j++) n[row(out[j]) * w + ((c * (cw + GAP)) | 0) + u]++; }
    paint(cv, n, 5 * w * h / (p.w * p.h * 3), x => INK[Math.min(2, (x / (cw + GAP)) | 0)]);
  }
  function wave(cv) {
    const w = cv.width, h = cv.height, n = new Uint16Array(w * h), row = rows(h);
    for (let y = 0, j = 0; y < p.h; y++) for (let x = 0; x < p.w; x++, j += 3) { const u = (x / p.w * w) | 0, r = row(LUMA[0] * out[j] + LUMA[1] * out[j + 1] + LUMA[2] * out[j + 2]) * w; n[r + u]++; if (p.w < w) n[r + Math.min(w - 1, u + 1)]++; }
    paint(cv, n, 3 * w * h / (p.w * p.h * 3), () => [225, 235, 228]);
  }
  // Across is the level, and height is how many pixels have it.
  function hist(cv) {
    const w = cv.width, h = cv.height, B = 210, g = cv.getContext('2d'), n = [0, 1, 2, 3].map(() => new Float32Array(B)), at = v => Math.max(0, Math.min(B - 1, (scale.y(v) * (B - 1) + 0.5) | 0));
    for (let j = 0; j < out.length; j += 3) { for (let c = 0; c < 3; c++) n[c][at(out[j + c])]++; n[3][at(LUMA[0] * out[j] + LUMA[1] * out[j + 1] + LUMA[2] * out[j + 2])]++; }
    const sorted = n.slice(0, 3).flatMap(a => [...a]).sort((a, b) => b - a), top = Math.max(sorted[9], 1);
    g.clearRect(0, 0, w, h); g.globalCompositeOperation = 'lighter';
    n.forEach((a, c) => { g.beginPath(); g.moveTo(0, h); a.forEach((v, i) => { const y = h - Math.min(1, Math.sqrt(v / top)) * h * 0.94; g.lineTo(i / B * w, y); g.lineTo((i + 1) / B * w, y); }); g.lineTo(w, h); if (c < 3) { g.fillStyle = `rgba(${INK[c]},.42)`; g.fill(); } else { g.globalCompositeOperation = 'source-over'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); } });
  }
  // Direction is the hue and distance from the middle is the saturation. Brightness is not shown.
  let VS = 0.95; // Face only also zooms in, because skin sits near the middle
  function vector(cv, mask) {
    VS = mask ? 2.2 : 0.95;
    const z = cv.width, n = new Uint16Array(z * z), col = new Float32Array(z * z * 3); let used = 0;
    for (let y = 0, j = 0; y < p.h; y++) for (let x = 0; x < p.w; x++, j += 3) {
      if (mask && !mask.some(m => ((x - m[0]) / m[2]) ** 2 + ((y - m[1]) / m[3]) ** 2 <= 1)) continue; used++;
      const Y = LUMA[0] * out[j] + LUMA[1] * out[j + 1] + LUMA[2] * out[j + 2], u = Math.round(z / 2 + (out[j + 2] - Y) / 1.8556 * z * VS), v = Math.round(z / 2 - (out[j] - Y) / 1.5748 * z * VS); if (u < 0 || v < 0 || u >= z || v >= z) continue;
      const o = v * z + u; n[o]++; for (let c = 0; c < 3; c++) col[o * 3 + c] += out[j + c] - Y;
    }
    const g = cv.getContext('2d'), im = g.createImageData(z, z), k = 60000 / Math.max(1, used);
    for (let i = 0; i < n.length; i++) if (n[i]) { const a = Math.min(1, 0.35 + n[i] * k * 0.06); for (let c = 0; c < 3; c++) im.data[i * 4 + c] = 255 * a * Math.max(0.1, Math.min(1, 0.72 + col[i * 3 + c] / n[i] * 1.6)); im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0);
    const at = v => { const [b, r] = chroma(v); return [z / 2 + b * z * VS, z / 2 - r * z * VS]; };
    g.strokeStyle = '#8a8a8a'; g.fillStyle = '#d6d6d6'; g.lineWidth = 1.5; g.font = '600 17px "Barlow Condensed",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.beginPath(); g.arc(z / 2, z / 2, z * 0.49, 0, 7); g.moveTo(z / 2 - 7, z / 2); g.lineTo(z / 2 + 7, z / 2); g.moveTo(z / 2, z / 2 - 7); g.lineTo(z / 2, z / 2 + 7); g.stroke();
    if (mask) { g.textAlign = 'start'; g.fillText('Zoomed in', 14, 20); } else for (const [t, v] of [['R', [1, 0, 0]], ['Mg', [1, 0, 1]], ['B', [0, 0, 1]], ['Cy', [0, 1, 1]], ['G', [0, 1, 0]], ['Yl', [1, 1, 0]]]) { const [x, y] = at(v.map(q => q * 0.75)); g.strokeRect(x - 9, y - 9, 18, 18); const [a, b] = at(v.map(q => q * 0.61)); g.fillText(t, a, b); }
    const a = SKIN * Math.PI / 180; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(z / 2, z / 2); g.lineTo(z / 2 + Math.cos(a) * z * 0.49, z / 2 - Math.sin(a) * z * 0.49); g.stroke();
  }
  // Average level of a small square, one number for each channel.
  function probe(x, y, size = 16) {
    const t = [0, 0, 0], x0 = Math.max(0, Math.min(p.w - size, x | 0)), y0 = Math.max(0, Math.min(p.h - size, y | 0));
    for (let v = y0; v < y0 + size; v++) for (let u = x0; u < x0 + size; u++) for (let c = 0; c < 3; c++) t[c] += out[(v * p.w + u) * 3 + c];
    return t.map(v => v / size / size);
  }
  // Facts about the whole frame: the darkest and brightest 1%, what has clipped, and what is outside the delivery limits.
  function stats() {
    const n = new Uint32Array(M), step = (scale.hi - scale.lo) / (M - 1); let clip = 0, over = 0, all = 0;
    for (let j = 0; j < out.length; j += 6) { const a = out[j], b = out[j + 1], c = out[j + 2], Y = luma([a, b, c]), hi = Math.max(a, b, c), lo = Math.min(a, b, c); n[((Y - scale.lo) / step + 0.5) | 0]++; all++; if (hi >= 0.998) clip++; if (hi > 1.0508 || lo < -0.0508) over++; }
    const at = q => { let t = 0; for (let i = 0; i < M; i++) { t += n[i]; if (t >= all * q) return scale.lo + i * step; } return scale.hi; };
    return { low: at(0.01), high: at(0.99), peak: at(0.9992), clip: clip / all, over: over / all };
  }
  return { load, render, picture, scopes: { parade, wave, hist, vector }, probe, stats, get VS() { return VS; }, get size() { return p; }, get scale() { return scale; } };
})();
const SKIN = 123; // the skin tone line, in degrees on the vectorscope

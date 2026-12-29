{
const $ = id => document.getElementById(id), html = (id, h) => { const e = $(id); if (e._h !== h) { e._h = h; e.innerHTML = h; } };
const STORE = 'scopeschool', signed = v => !Math.round(v) ? '0' : (v > 0 ? '+' : '\u2212') + Math.abs(Math.round(v));
let saved = { lessons: {}, mode: '' }, L = null, s = null, before = false, pt = null, dirty = false, ready = false;
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch {} };
const change = o => { Object.assign(s, o); saved.lessons[L.id] = s; dirty = true; save(); };
const grade = o => { before = false; change({ grade: { ...s.grade, ...o } }); };
const fresh = l => ({ shot: l.shot, came: {}, grade: { ...NEUTRAL }, task: 0, live: false, done: {}, quiz: {}, ans: {}, spots: true, scope: '', screen: 'good', room: 'dark', extra: false });
const count = l => Object.keys((saved.lessons[l.id] || {}).done || {}).length, clamp = (v, m = 100) => Math.max(-m, Math.min(m, v));
const mode = () => saved.mode || L.mode;

// ---------- Controls. Wheels and sliders edit the same grade. ----------
const RGB = [['r', 'Red'], ['g', 'Green'], ['b', 'Blue']];
const row = (k, label, say) => `<div class="ctl ${k.slice(-1)}"><label for="c-${k}">${label}</label><input type="range" id="c-${k}" data-k="${k}" min="-100" max="100" step="1" aria-label="${say || label}"><output for="c-${k}"></output></div>`;
const words = (k, v) => { const [, lo, hi] = TOOLS[k] || []; return !Math.round(v) || !lo || !hi ? signed(v) : `${Math.abs(Math.round(v))} ${v > 0 ? hi : lo}`; };
function buildControls() {
  const m = mode(); $('mode').hidden = !L.groups.length;
  document.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m));
  $('wheels').hidden = m !== 'wheels'; $('wheels').className = L.groups.length > 3 ? 'four' : '';
  html('wheels', m !== 'wheels' || !L.groups.length ? '' : L.groups.map(w => { const [n, h] = TOOLS[w]; return `<div class="wheel"><h3>${n}</h3><p>${h}</p><div class="disc" data-w="${w}" tabindex="0" role="slider" aria-label="${n} color, use the arrow keys to push" aria-valuemin="0" aria-valuemax="100"><i></i></div><div class="to" id="to-${w}"></div><label class="sr" for="m-${w}">${n} brightness</label><input type="range" id="m-${w}" data-all="${w}" min="-100" max="100" step="1"><small id="n-${w}"></small></div>`; }).join(''));
  html('controls', `<fieldset><legend>${L.groups.length ? 'Whole picture' : 'The shot'}</legend>${L.extras.map(k => row(k, TOOLS[k][0])).join('')}</fieldset>` + (m === 'wheels' ? '' : L.groups.map(w => { const [n, h] = TOOLS[w]; return `<fieldset><legend>${n} <span>${h}</span></legend>${[['All', 'All'], ...RGB].map(([k, l]) => row(w + k, l, n + ', ' + l)).join('')}</fieldset>`; }).join('')));
}
const wheelOf = w => { const v = CH.map(c => s.grade[w + c]), mean = avg(v), [x, y] = Wheel.read(v); return { x, y, mean, size: Math.hypot(x, y) }; };
// A push has no brightness of its own, so any brightness left in the three channels moves to All.
function pushTo(w, x, y) {
  const d = Math.hypot(x, y), k = d > 100 ? 100 / d : 1, { mean } = wheelOf(w), v = Wheel.push(x * k, y * k);
  grade({ [w + 'All']: clamp(s.grade[w + 'All'] + mean), ...Object.fromEntries(CH.map((c, i) => [w + c, v[i]])) });
}
// The dot moves faster near the edge, so small corrections near the middle stay easy.
const far = m => (Math.min(100, m) / 100) ** (1 / 1.5);
function syncControls() {
  document.querySelectorAll('[data-k]').forEach(el => { const k = el.dataset.k, v = s.grade[k], t = words(k, v); el.value = v; el.setAttribute('aria-valuetext', t); el.nextElementSibling.textContent = t; });
  document.querySelectorAll('[data-w]').forEach(el => { const w = el.dataset.w, q = wheelOf(w), k = q.size ? far(q.size) / q.size * 44 : 0, to = q.size < 0.5 ? 'No push' : `${Math.round(q.size)} toward ${Wheel.name(q.x, q.y)}`, all = clamp(s.grade[w + 'All'] + q.mean);
    el.firstChild.style.left = 50 + q.x * k + '%'; el.firstChild.style.top = 50 - q.y * k + '%'; el.setAttribute('aria-valuenow', Math.min(100, Math.round(q.size))); el.setAttribute('aria-valuetext', to); $('to-' + w).textContent = to;
    $('m-' + w).value = all; $('m-' + w).setAttribute('aria-valuetext', signed(all)); $('n-' + w).textContent = `Brightness ${signed(all)}`; });
}
$('side').addEventListener('input', e => { const d = e.target.dataset; if (d.k) grade({ [d.k]: +e.target.value }); if (d.all) grade({ [d.all + 'All']: clamp(+e.target.value - wheelOf(d.all).mean) }); });
let drag = null;
$('wheels').addEventListener('pointerdown', e => { const el = e.target.closest('[data-w]'); if (!el) return; const q = wheelOf(el.dataset.w), k = q.size ? far(q.size) / q.size : 0; drag = { w: el.dataset.w, r: el.clientWidth * 0.44, px: e.clientX, py: e.clientY, x: q.x * k, y: q.y * k }; el.setPointerCapture(e.pointerId); el.focus({ preventScroll: true }); e.preventDefault(); });
$('wheels').addEventListener('pointermove', e => { if (!drag) return; const f = e.shiftKey ? 0.25 : 0.7; let x = drag.x + (e.clientX - drag.px) / drag.r * f, y = drag.y - (e.clientY - drag.py) / drag.r * f; const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; } Object.assign(drag, { x, y, px: e.clientX, py: e.clientY }); const m = Math.hypot(x, y), k = m ? 100 * m ** 1.5 / m : 0; pushTo(drag.w, x * k, y * k); });
for (const t of ['pointerup', 'pointercancel']) $('wheels').addEventListener(t, () => { drag = null; });
$('wheels').addEventListener('dblclick', e => { const el = e.target.closest('[data-w]'); if (el) pushTo(el.dataset.w, 0, 0); });
$('wheels').addEventListener('keydown', e => { const w = e.target.dataset.w, a = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!w || !a) return; e.preventDefault(); const q = wheelOf(w), k = e.shiftKey ? 5 : 1; pushTo(w, q.x + a[0] * k, q.y + a[1] * k); });

// ---------- Drawing ----------
const cw = (840 - 16) / 3, column = (i, x) => (i * (cw + 8) + x * cw) / 840 * 100;
const VIEW = { parade: 'RGB parade', wave: 'Waveform', hist: 'Histogram', vector: 'Vectorscope' };
// Where a level lands on the scope that is showing, for the lettered spots and the pointer.
function tick(x, v, name, cls = '') {
  const y = l => (1 - Shot.scale.y(l)) * 100, b = (left, top) => `<b class="${name ? cls : 'hot'}" style="left:${left}%;top:${top}%">${name}</b>`, k = scopeNow();
  if (k === 'parade') return v.map((l, i) => b(column(i, x), y(l))).join('');
  if (k === 'wave') return b(x * 100, y(luma(v)));
  if (k === 'hist') return b(100 - y(luma(v)), 92);
  const [cb, cr] = chroma(v); return b(50 + cb * Shot.VS * 100, 50 - cr * Shot.VS * 100);
}
const scopeNow = () => { const all = L.scopes.filter(k => VIEW[k]); return all.includes(s.scope) ? s.scope : all[0]; };
// The big word on each tile, chosen by what the lesson is about.
const TILE = {
  cast: v => [castText(v), `R ${n10(v[0])}, G ${n10(v[1])}, B ${n10(v[2])}`],
  level: v => [pc(luma(v)), `${n10(luma(v))} of 1023`],
  skin: v => satOf(v) < 6 ? ['No strong hue', `Saturation ${Math.round(satOf(v))}%`] : [Math.abs(fromSkin(v)) <= 25 ? skinText(v) : `${Math.round(hueOf(v))}\u00b0`, `Saturation ${Math.round(satOf(v))}%, brightness ${pc(luma(v))}`],
  code: v => [SCALES.video.say(luma(v)), `R ${SCALES.video.say(v[0])}, G ${SCALES.video.say(v[1])}, B ${SCALES.video.say(v[2])}`],
  nits: v => [sayNits(nits(luma(v))) + ' nits', pc(pq(nits(luma(v)))) + ' on the scale'],
  match: (v, r, i) => [same(i, '')[1](r), `Wide ${r.ref[i].map(n10).join(', ')}. Close ${v.map(n10).join(', ')}`]
};
const INKS = ['#ff6054', '#54e274', '#6896ff'];
// What the grade does to every level: the level coming in runs across, the level going out runs up.
function graph(g) {
  const X = v => 46 + v * 380, Y = v => 14 + (1 - v) * 190, line = f => 'M' + Array.from({ length: 65 }, (_, i) => `${X(i / 64).toFixed(1)} ${Y(Math.min(1, f(i / 64))).toFixed(1)}`).join('L');
  return `<h3>What your grade does to each level</h3><svg viewBox="0 0 440 244" role="img" aria-label="Graph of level in against level out for red, green and blue"><path d="M46 14V204H426" fill="none" stroke="#888"/><path d="${line(v => v)}" fill="none" stroke="#888" stroke-dasharray="4 5"/>${CH.map((c, i) => `<path d="${line(curve(g, c))}" fill="none" stroke="${INKS[i]}" stroke-width="${7 - i * 2}"/>`).join('')}<text x="46" y="226">Black</text><text x="236" y="226" text-anchor="middle">Level coming in</text><text x="426" y="226" text-anchor="end">White</text><text transform="translate(30 109) rotate(-90)" text-anchor="middle">Level going out</text></svg><p>The dashed line is no change. Where the colored lines split, you are adding a color.${g.sat ? ' Saturation is not shown, because it mixes the channels together.' : ''}</p>`;
}
function draw() {
  dirty = false;
  const shot = SHOTS[s.shot], g = before ? NEUTRAL : s.grade, k = scopeNow(), T = L.tasks[s.task], answered = T.ask && s.ans[s.task] === T.ask[2], hide = s.live && T.hide && !answered ? T.hide : '', face = L.id === 'vectorscope' || L.id === 'balance';
  Shot.render(shot, s.came, g, SCALES[L.scale || 'full']); Shot.picture($('picture'), L.above && s.extra);
  const cv = $('trace'), vec = k === 'vector'; if (cv.width !== (vec ? 460 : 840)) { cv.width = vec ? 460 : 840; cv.height = vec ? 460 : 300; }
  const canMask = face && vec && shot.mask, mask = canMask && s.extra ? [shot.mask].flat(shot.mask[0].length ? 1 : 0) : null; Shot.scopes[k](cv, mask); cv.setAttribute('aria-label', VIEW[k] + ' of the picture. The marked spots are listed below it.');
  $('scope').className = k; $('monitor').className = shot.pair ? 'pair' : shot.photo === 'people' ? 'wide' : ''; $('heads').hidden = k !== 'parade';
  html('pick', L.scopes.filter(x => VIEW[x]).length > 1 ? L.scopes.filter(x => VIEW[x]).map(x => `<button data-s="${x}" aria-pressed="${x === k}">${VIEW[x]}</button>`).join('') : '');
  html('marks', vec ? '' : Shot.scale.marks.map(([y, a, b, edge]) => `<i class="${edge ? 'edge' : ''}" style="${k === 'hist' ? 'left' : 'top'}:${(k === 'hist' ? y : 1 - y) * 100}%"><span>${a}</span><span>${b}</span></i>`).join(''));
  $('extra').hidden = !(canMask || L.above); $('extra').textContent = L.above ? 'Above 203' : 'Face only'; $('extra').setAttribute('aria-pressed', !!s.extra);
  $('cover').hidden = hide !== 'picture'; $('screen').className = L.screens ? s.screen : 'good'; $('monitor').dataset.room = L.screens ? s.room : 'dark';
  $('settings').hidden = !L.screens; if (L.screens) html('settings', hide === 'screen' ? '<h3>The screen and the room</h3><p>Hidden until you answer.</p>' : [['screen', 'Your screen', SCREENS], ['room', 'Your room', ROOMS]].map(([key, n, o]) => `<h3>${n}</h3><div class="row">${Object.entries(o).map(([v, l]) => `<button data-set="${key}" data-v="${v}" aria-pressed="${s[key] === v}">${l}</button>`).join('')}</div>`).join(''));
  $('shot').disabled = !!hide; $('before').disabled = hide === 'screen' || !!hide;
  const { w, h } = Shot.size, size = shot.pair ? 8 : 16, half = size / 2, r = shot.spots.map(q => Shot.probe(q[2], q[3], size)), pins = s.spots && !hide.match(/picture|pins/);
  Object.assign(r, Shot.stats(), shot.pair && { ref: shot.ref.map(q => Shot.probe(q[0], q[1], 4)) });
  $('picture').setAttribute('aria-label', hide === 'picture' ? 'Hidden picture' : shot.alt); $('shot').value = shotKeys().find(x => SHOTS[x].name === shot.name); syncControls();
  $('before').setAttribute('aria-pressed', before); $('spots').setAttribute('aria-pressed', s.spots);
  const now = pt && Shot.probe(pt.x - 4, pt.y - 4, 8);
  html('pins', (pins ? shot.spots.map(q => `<b style="left:${(q[2] + half) / w * 100}%;top:${(q[3] + half) / h * 100}%">${q[0]}</b>`).join('') + (shot.ref || []).map((q, i) => `<b class="ref" style="left:${(q[0] + 2) / w * 100}%;top:${(q[1] + 2) / h * 100}%">${shot.spots[i][0]}</b>`).join('') : '') + (pt ? `<b class="hot" style="left:${pt.x / w * 100}%;top:${pt.y / h * 100}%"></b>` : ''));
  html('ticks', (s.spots ? shot.spots.map((q, i) => (r.ref ? tick((shot.ref[i][0] + 2) / w, r.ref[i], q[0], 'ref') : '') + tick((q[2] + half) / w, r[i], q[0])).join('') : '') + (now ? tick(pt.x / w, now, '') : ''));
  const say = Shot.scale.say, kind = L.tile || 'cast';
  $('read').textContent = now && hide !== 'picture' ? `This spot: ${kind === 'level' || kind === 'nits' ? TILE[kind](now).join(', ') : `red ${say(now[0])}, green ${say(now[1])}, blue ${say(now[2])}. ${kind === 'skin' ? TILE.skin(now).join(', ') : castText(now) + (castText(now) === 'Neutral' ? '' : ' compared with the others')}`}.` : kind === 'cast' ? TILE_HINT : '';
  html('tiles', shot.spots.map((q, i) => { const [a, b] = TILE[kind](r[i], r, i); return `<div><span>${q[0]}. ${hide.match(/picture|pins/) ? 'Hidden' : q[1]}</span><b>${a}</b><small>${b}</small></div>`; }).join('') + (shot.spots.length < 3 ? `<div><span>Clipped</span><b>${(r.clip * 100).toFixed(1)}%</b><small>of the picture</small></div>` : '')); $('tiles').className = shot.spots.length === 4 ? 'four' : '';
  $('graph').hidden = !L.scopes.includes('graph'); if (!$('graph').hidden) html('graph', graph(g));
  html('sci', L.science.map(([t, f]) => `<div><h3>${t}</h3>${f(r)}</div>`).join(''));
  drawTask(r);
}
function drawTask(r) {
  const T = L.tasks[s.task]; $('gt').textContent = T.name; $('gd').textContent = T.text || 'A few questions on this lesson.'; $('setup').hidden = !!T.quiz; $('goal').classList.toggle('solo', !!T.quiz);
  if (T.quiz) {
    html('checks', ''); html('ask', ''); const right = T.quiz.filter((q, i) => s.quiz[i] === q[2]).length;
    html('quiz', T.quiz.map(([q, o, a, why], i) => `<div class="q"><h4>${q}</h4><div class="row">${o.map((x, j) => `<button data-q="${i}" data-a="${j}" aria-pressed="${s.quiz[i] === j}">${x}</button>`).join('')}</div><p>${s.quiz[i] === undefined ? '' : (s.quiz[i] === a ? 'Right. ' : 'Not quite. ') + why}</p></div>`).join(''));
    if (right === T.quiz.length) finish(); $('won').textContent = `${right} of ${T.quiz.length} right`;
  } else {
    html('quiz', ''); const live = s.live, checks = T.checks || [], res = checks.map(c => live && !before && c[2](r));
    html('checks', checks.map((c, i) => `<li><span aria-label="${res[i] ? 'Met' : 'Not met'}">${res[i] ? '✓' : '○'}</span><span>${c[0]}</span><b>${live ? c[1](r) : ''}</b></li>`).join(''));
    const a = s.ans[s.task], right = T.ask && a === T.ask[2], won = live && (T.ask ? right : res.every(Boolean)); if (won) finish();
    html('ask', T.ask && live ? `<h4>${T.ask[0]}</h4><div class="row">${T.ask[1].map((x, j) => `<button data-ans="${j}" aria-pressed="${a === j}">${x}</button>`).join('')}</div>` : '');
    $('won').textContent = !live ? 'Set up the challenge to start.' : T.ask ? (a === undefined ? '' : right ? 'Right. ' + T.ask[3] : 'Not quite. Check the scope again.') : won ? T.won : '';
  }
  $('now').hidden = !!T.quiz || !s.live;
  if (!T.quiz && s.live) html('now', `<h3>${T.name}</h3><ul>${$('checks').innerHTML}</ul>${$('ask').innerHTML}<p>${$('won').textContent}</p>`);
  html('tabs', L.tasks.map((t, i) => `<button data-t="${i}" aria-pressed="${i === s.task}">${s.done[i] ? '✓ ' : ''}${t.name}</button>`).join(''));
  total();
}
function finish() { if (!s.done[s.task]) change({ done: { ...s.done, [s.task]: 1 } }); }
function total() { $('total').textContent = `${LESSONS.reduce((t, l) => t + count(l), 0)} of ${LESSONS.reduce((t, l) => t + l.tasks.length, 0)} challenges done`; }

// ---------- The figures beside the introductions ----------
const label = (x, y, t, o = 'middle') => `<text x="${x}" y="${y}" text-anchor="${o}">${t}</text>`, rect = (x, y, w, h, f, o = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${o}/>`, pic = (h, body, say) => `<svg viewBox="0 0 440 ${h}" role="img" aria-label="${say}">${body}</svg>`;
const flat = [['Neutral', [60, 60, 60]], ['Blue cast', [46, 56, 78]]];
const ART = {
  why: () => pic(224, rect(0, 0, 215, 196, '#0a0a0a') + rect(225, 0, 215, 196, '#fff') + rect(70, 60, 76, 76, '#7d7d7d') + rect(295, 60, 76, 76, '#7d7d7d') + label(107, 218, 'The same gray') + label(332, 218, 'The same gray'), 'Two identical gray squares, one on black and one on white. The one on black looks brighter.'),
  hist: () => pic(236, [['Night', [9, 10, 7, 4, 2, 1, 1, 1, 0, 1]], ['Fog', [0, 0, 1, 4, 9, 10, 6, 2, 0, 0]], ['Sunny street', [6, 5, 4, 5, 6, 5, 5, 6, 7, 5]]].map(([n, v], i) => rect(i * 150, 0, 140, 170, '#17181a') + v.map((q, j) => rect(i * 150 + 5 + j * 13, 164 - q * 15, 12, q * 15, '#e3e3e8')).join('') + label(i * 150 + 70, 196, n)).join('') + label(0, 228, 'Dark is on the left, bright is on the right', 'start'), 'Three histograms. Night is bunched on the left, fog in the middle, and a sunny street fills the range.'),
  wave: () => pic(250, rect(0, 0, 210, 190, '#4a4a4f') + rect(18, 24, 60, 70, '#f4f4f4') + `<circle cx="126" cy="80" r="26" fill="#a9a9a9"/>` + rect(98, 108, 56, 82, '#222') + rect(230, 0, 210, 190, '#17181a') + [[0, 18, 130], [18, 60, 12], [78, 20, 130], [98, 56, 168], [100, 52, 66], [154, 56, 130]].map(([x, w, y]) => rect(230 + x, y, w, 7, '#eef2ee')).join('') + label(48, 214, 'Window') + label(126, 214, 'Person') + label(278, 214, 'Window') + label(356, 214, 'Person') + label(0, 244, 'Left to right matches. Height is brightness.', 'start'), 'A window and a person, and their waveform. The window is a high line on the left. The face and dark shirt are two lines in the middle.'),
  vector: () => `<div class="bigwheel"><div class="disc" role="img" aria-label="A vectorscope drawn as a color wheel, with the skin tone line between red and yellow"><svg viewBox="0 0 200 200" aria-hidden="true"><path d="M100 100L${100 + 92 * Math.cos(SKIN * Math.PI / 180)} ${100 - 92 * Math.sin(SKIN * Math.PI / 180)}" stroke="#fff" stroke-width="3"/><circle cx="82" cy="73" r="11" fill="#e8b89a"/><circle cx="87" cy="80" r="6" fill="#8d5a3c"/><circle cx="100" cy="100" r="4" fill="#fff"/><text x="112" y="104" style="fill:#fff;font-size:15px">Gray</text><text x="98" y="66" style="fill:#fff;font-size:15px">Skin</text></svg></div>${[['Red', 103], ['Magenta', 45], ['Blue', 347], ['Cyan', 283], ['Green', 225], ['Yellow', 167]].map(([n, a]) => `<span style="left:${50 + 43 * Math.cos(a * Math.PI / 180)}%;top:${50 - 45 * Math.sin(a * Math.PI / 180)}%">${n}</span>`).join('')}</div>`,
  balance: () => `<ol class="steps">${[['Levels', 'Waveform', 'Where are black and white?'], ['Cast', 'Parade', 'Do gray things line up?'], ['Color', 'Vectorscope', 'How strong, and is skin right?'], ['Picture', 'Your eyes', 'Does it look right?']].map(([a, b, c]) => `<li><b>${a}</b><span>${b}. ${c}</span></li>`).join('')}</ol>`,
  match: () => pic(236, [0, 230].map((x, i) => rect(x, 0, 210, 118, '#8f8f94') + `<circle cx="${x + 105}" cy="${i ? 58 : 48}" r="${i ? 42 : 17}" fill="#c99a7c"/>` + rect(x + (i ? 40 : 84), i ? 100 : 66, i ? 130 : 42, i ? 18 : 52, '#222') + rect(x, 128, 210, 80, '#17181a') + rect(x, 160, 210, 5, '#c8c8cc') + rect(x + (i ? 62 : 88), 148, i ? 86 : 34, 5, '#e9b795') + rect(x + (i ? 40 : 84), 196, i ? 130 : 42, 5, '#77777c') + label(x + 105, 231, i ? 'Close-up' : 'Wide')).join(''), 'A wide shot and a close-up. Their traces differ in width, but the wall, face and shirt sit at the same heights.'),
  levels: () => { const X = c => 8 + c / 1023 * 424; return pic(170, rect(X(4), 50, X(1019) - X(4), 50, '#b9a6ee') + rect(X(20), 50, X(984) - X(20), 50, '#7f5fd0') + rect(X(64), 50, X(940) - X(64), 50, '#1b1b1d') + `<text x="${X(502)}" y="81" text-anchor="middle" style="fill:#fff">Black to white</text>` + [[64, 122], [940, 122]].map(([c, y]) => label(X(c), y, c)).join('') + label(X(4), 40, 20, 'start') + label(X(1019), 40, 984, 'end') + label(220, 155, 'The strips at each end are for small overshoots'), '10-bit video range. Black is 64, white is 940, and the preferred limits are 20 and 984.'); },
  hdr: () => { const X = n => 8 + pq(n) * 424; return pic(180, label(X(0.05), 26, 'SDR, up to 100 nits', 'start') + rect(X(0.05), 34, X(100) - X(0.05), 30, '#1b1b1d') + label(X(0.05), 92, 'HDR, up to 1,000 nits and more', 'start') + rect(X(0.05), 100, X(203) - X(0.05), 30, '#1b1b1d') + rect(X(203), 100, X(1000) - X(203), 30, '#7f5fd0') + label(X(203), 154, 'White, 203') + label(X(1000), 154, '1,000') + label(X(203) + 6, 120, '', 'start') + label(8, 176, 'Purple is the space for highlights', 'start'), 'SDR reaches 100 nits. HDR puts white at 203 nits and highlights up to 1,000 and beyond.'); },
  parade: () => `<svg viewBox="0 0 440 250" role="img" aria-label="A gray card and its parade. Neutral: three traces at one height. Blue cast: red low and blue high.">${flat.map(([n, v], i) => { const y = 8 + i * 124; return `<rect x="0" y="${y}" width="130" height="92" rx="4" fill="rgb(${v.map(x => x * 2.3).join()})"/><text x="0" y="${y + 111}">${n}</text><rect x="160" y="${y}" width="280" height="92" rx="4" fill="#17181a"/>` + v.map((x, c) => `<path d="M${174 + c * 88} ${y + 92 - x * 0.92}h76" stroke="${INKS[c]}" stroke-width="6"/>`).join('') + (i ? '' : ['Red', 'Green', 'Blue'].map((t, c) => `<text x="${212 + c * 88}" y="${y + 111}" text-anchor="middle">${t}</text>`).join('')); }).join('')}</svg>`,
  tools: () => `<div class="bigwheel"><div class="disc" role="img" aria-label="A color wheel. Red is across from cyan, yellow from blue, and green from magenta. An arrow pushes away from blue toward yellow and orange."><svg viewBox="0 0 200 200" aria-hidden="true"><path d="M100 100L58 78" stroke="#fff" stroke-width="4"/><path d="M50 74l16 1-7 13z" fill="#fff"/><circle cx="100" cy="100" r="5" fill="#fff"/></svg></div>${[['Red', 105], ['Magenta', 45], ['Blue', 345], ['Cyan', 285], ['Green', 225], ['Yellow', 165]].map(([n, a]) => `<span style="left:${50 + 43 * Math.cos(a * Math.PI / 180)}%;top:${50 - 45 * Math.sin(a * Math.PI / 180)}%">${n}</span>`).join('')}</div>`
};

// ---------- Pages ----------
function open(l) {
  L = l; s = { ...fresh(l), ...saved.lessons[l.id] }; s.grade = { ...NEUTRAL, ...s.grade }; if (!SHOTS[s.shot]) s.shot = l.shot; if (!l.tasks[s.task]) s.task = 0; before = false; pt = null;
  $('title').textContent = l.name; $('lead').textContent = l.lead; $('try').textContent = l.try; html('plain', l.plain.map(p => `<p>${p}</p>`).join('')); html('facts', l.facts.map(f => card(...f)).join('')); html('art', ART[l.art]());
  $('shot').innerHTML = shotKeys().map(k => `<option value="${k}">${SHOTS[k].name}</option>`).join('');
  $('more').hidden = !l.more; if (l.more) { $('moret').textContent = l.more[0]; $('morep').textContent = l.more[1]; html('morel', l.more[2].map(f => card(...f)).join('')); }
  const i = LESSONS.indexOf(l), p = LESSONS[i - 1], n = LESSONS[i + 1]; $('prevl').textContent = p ? 'Back: ' + p.name : 'All lessons'; $('prevl').href = '#' + (p ? p.id : 'home'); $('nextl').textContent = n ? 'Next: ' + n.name : 'All lessons'; $('nextl').href = '#' + (n ? n.id : 'home');
  buildControls(); dirty = true;
}
function home() {
  L = null; dirty = false;
  html('list', LESSONS.map(l => `<a href="#${l.id}"><b>${l.name}</b><span>${l.does}</span><i>${count(l) === l.tasks.length ? '✓ Done' : count(l) ? `${count(l)} of ${l.tasks.length}` : ''}</i></a>`).join('')); total();
  const nx = LESSONS.find(l => count(l) < l.tasks.length) || LESSONS[0]; $('begin').href = '#' + nx.id; $('begin').textContent = LESSONS.some(count) ? 'Continue: ' + nx.name : 'Start the course';
}
// The shots a lesson offers. Its own version of a photo comes first, so names never repeat.
function shotKeys() { if (L.shots) return L.shots; const seen = {}; return [L.shot, 'ramp', 'portrait', 'people', 'suit', 'launch', 'coffee'].filter(k => !seen[SHOTS[k].name] && (seen[SHOTS[k].name] = 1)); }
let here = '';
function route() {
  const id = location.hash.slice(1); if (id === 'lab') return;
  const l = LESSONS.find(x => x.id === id), key = l ? l.id : 'home'; if (key === here) return; here = key;
  $('home').hidden = !!l; $('lesson').hidden = !l; l ? open(l) : home(); document.title = l ? l.name + ', ScopeSchool' : 'ScopeSchool'; scrollTo(0, 0);
}

// ---------- Events ----------
document.addEventListener('click', e => {
  const d = e.target.dataset || {}; if (!L) return;
  if (d.t) change({ task: +d.t, live: false });
  if (d.q) change({ quiz: { ...s.quiz, [d.q]: +d.a } });
  if (d.ans) change({ ans: { ...s.ans, [s.task]: +d.ans } });
  if (d.s) change({ scope: d.s });
  if (d.set) change({ [d.set]: d.v });
  if (d.m) { saved.mode = d.m; save(); buildControls(); dirty = true; }
});
$('setup').addEventListener('click', () => { const T = L.tasks[s.task]; before = false; pt = null; const ans = { ...s.ans }; delete ans[s.task]; change({ shot: T.shot, came: T.came || {}, grade: { ...NEUTRAL }, live: true, ans, extra: false, room: 'dark', screen: T.screen || 'good' }); $('lab').scrollIntoView(); });
$('shot').addEventListener('change', e => { before = false; pt = null; change({ shot: e.target.value, came: {}, grade: { ...NEUTRAL }, live: false }); });
$('before').addEventListener('click', () => { before = !before; dirty = true; });
$('spots').addEventListener('click', () => change({ spots: !s.spots }));
$('reset').addEventListener('click', () => grade(NEUTRAL));
$('extra').addEventListener('click', () => change({ extra: !s.extra }));
$('tolab').addEventListener('click', e => { e.preventDefault(); $('lab').scrollIntoView(); });
const point = e => { const r = $('picture').getBoundingClientRect(), { w, h } = Shot.size, at = (v, n) => Math.max(0, Math.min(n - 1, v * n)); pt = { x: at((e.clientX - r.left) / r.width, w), y: at((e.clientY - r.top) / r.height, h) }; dirty = true; };
$('picture').addEventListener('pointermove', point); $('picture').addEventListener('pointerdown', point);
$('picture').addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { pt = null; dirty = true; } });

function loop() { if (dirty && L && ready) draw(); requestAnimationFrame(loop); }
function start(d) {
  try { d = d && d.lessons ? d : JSON.parse(localStorage.getItem(STORE)); } catch { d = null; }
  if (d && d.lessons) saved = { ...saved, ...d };
  // The first prototype kept its progress under another name.
  else try { const old = JSON.parse(localStorage.getItem('scopeschool-parade')); if (old && old.done) saved.lessons.parade = { done: old.done, quiz: old.quiz || {} }; } catch {}
  route(); loop(); Shot.load().then(() => { ready = true; }, () => { $('read').textContent = 'The photos did not load. Reload the page to try again.'; });
}
addEventListener('hashchange', route);
const hot = window.claude?.hot; hot?.snapshot?.(() => saved); hot?.ready ? hot.ready(start) : start(hot?.data);
window.lab = { quiz: () => L.tasks[L.tasks.length - 1].quiz.map(q => q[2]), grade: g => { grade({ ...NEUTRAL, ...g }); draw(); }, push: (w, x, y) => { pushTo(w, x, y); draw(); }, get state() { return s; } };
}

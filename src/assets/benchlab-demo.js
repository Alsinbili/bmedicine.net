/* The BenchLab demo (28 Dec 2026): a small simulation of the app with made-up samples. Nothing is saved, sent or
   loaded from elsewhere. The colours, box, freezer and wording follow the app. */
(() => {
const root = document.getElementById('bl-demo');
if (!root) return;
const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)];
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const TYPES = { Plasma: ['Plasma', 'yellow'], PBMC: ['PBMC', 'blue'], Neutrophils: ['Neut', 'orange'], Platelets: ['Plt', 'pink'] };
const LETTERS = 'ABCDEFGHI', label = p => LETTERS[Math.floor(p / 9)] + (p % 9 + 1), two = n => String(n).padStart(2, '0');
const START = 9 * 60 + 30, SPIN = 600;
const OTHERS = { '1,1,1': 'Box 1', '2,1,3': 'Box 3', '4,2,2': 'Box 4', '5,4,1': 'Tub', '1,3,4': 'Box 5' };

let S, holding, wanted, spin, run = 0;
function fresh() {
  const old = [['S01', 'PBMC', 0], ['S01', 'PBMC', 1], ['S01', 'Plasma', 2], ['S01', 'Neutrophils', 3], ['S02', 'PBMC', 9], ['S02', 'Plasma', 10], ['S02', 'Platelets', 11]];
  const seen = {};
  S = { stage: 'bench', type: 'Plasma', minutes: START, left: SPIN, query: '', found: null, slot: [3, 2, 2], log: [],
        tubes: old.map(([sample, type, pos]) => ({ code: `DEMO-${sample.slice(1)}${two(seen[sample] = (seen[sample] || 0) + 1)}`, sample, type, pos }))
          .concat(Array.from({ length: 8 }, (_, i) => ({ code: 'DEMO-03' + two(i + 1), sample: 'S03', type: null, pos: null }))) };
  holding = null; clearInterval(spin); spin = null;
  note('start', 'Record opened', 'Sample S03');
}
const rack = () => S.tubes.filter(x => x.sample === 'S03'), at = p => S.tubes.find(x => x.pos === p), tube = code => S.tubes.find(x => x.code === code);
const time = () => { const m = Math.floor(S.minutes) % 1440; return two(Math.floor(m / 60)) + ':' + two(m % 60); };
const slotText = () => `column ${S.slot[0]}, block ${S.slot[1]}, cell ${S.slot[2]}`;
const place = x => x.pos === null ? 'On the bench' : `\u221280 \u00b0C \u00b7 Freezer A, ${slotText()} \u00b7 Box 2 \u00b7 ${label(x.pos)}`;
const say = s => { $('#bl-say').textContent = s; };
function note(kind, title, detail, extra = {}) { S.minutes += kind === 'start' || spin ? 0 : extra.wait === undefined ? 1 : extra.wait; // while the timer runs, only the timer moves the clock
  S.log.push({ kind, title, detail, time: time(), ...extra }); }

// ---- what can be done --------------------------------------------------------------------------------------------
function scan(x) {
  const last = S.log[S.log.length - 1];
  if (x.type === S.type) { say(`${x.code} is already ${x.type}.`); return; }
  if (x.type) { note('fix', `${x.code} relabelled`, `${x.type} to ${S.type}`); say(`${x.code} is now ${S.type}. The first scan stays in the record.`); }
  else if (last.kind === 'scan' && last.type === S.type) { last.codes.push(x.code); last.title = `${S.type} \u00d7 ${last.codes.length}`; last.detail = last.codes.length > 2 ? `${last.codes[0]} to ${x.code}` : last.codes.join(', '); }
  else note('scan', `${S.type} \u00d7 1`, x.code, { type: S.type, codes: [x.code] });
  if (!x.type) say(`${x.code} scanned as ${S.type}.`);
  x.type = S.type; wanted = x.code; draw();
}
function startSpin() {
  if (spin) return;
  S.left = SPIN; note('timer', 'Spin started', '10 min'); say('The spin has started. Tubes can be scanned meanwhile.');
  let last = performance.now();
  spin = setInterval(() => {
    const now = performance.now(), gone = Math.min(S.left, (now - last) / 1000 * 60); last = now;
    S.left -= gone; S.minutes += gone / 60;
    if (S.left <= 0) { clearInterval(spin); spin = null; note('timer', 'Spin finished', '10 min', { wait: 0 }); say('The spin has finished.'); draw(); } else drawTimer();
  }, 100);
  draw();
}
const number = n => String(+n.toFixed(n < 10 ? 2 : 1));
function count() {
  const f = $('#bl-calc').elements, [c, l, v, n] = ['conc', 'live', 'volume', 'vials'].map(k => f[k].value.trim() === '' ? NaN : +f[k].value);
  if (![c, l, v, n].every(Number.isFinite) || c < 0 || l < 0 || l > 100 || v < 0 || n < 1 || n % 1) return null;
  const total = c * v * l / 100; return { total, each: total / n, vials: n };
}
function saveCount() { const r = count(); if (!r) { say('Fill in the four numbers first.'); return; } note('calc', 'Cell count', `${number(r.total)} million live cells, ${number(r.each)} million in each of ${r.vials} vials`); say('The count is in the record.'); draw(); }
function addNote() { const a = $('#bl-note').elements.note, s = a.value.trim(); if (!s) { say('Write the note first.'); return; } note('note', 'Note', s); a.value = ''; say('The note is in the record.'); draw(); }
function put(x, p) {
  const there = at(p), from = x.pos; if (there === x) { holding = null; draw(); return; }
  if (there && from === null) { say(`${label(p)} holds a tube of ${there.sample}. Choose an empty place.`); return; }
  x.pos = p; if (there) there.pos = from;
  const last = S.log[S.log.length - 1], what = `${x.sample} ${x.type}`;
  if (from === null && last.kind === 'put') { last.count++; last.title = `${last.count} tubes put away`; last.detail = `Box 2, ${last.first} to ${label(p)}`; }
  else if (from === null) note('put', '1 tube put away', `Box 2, ${label(p)}`, { count: 1, first: label(p) });
  else note('move', there ? 'Tubes swapped' : 'Tube moved', `${what}: ${label(from)} to ${label(p)}`);
  say(there ? `${label(from)} and ${label(p)} have changed places.` : `${what} is in ${label(p)}.`);
  holding = null; wanted = x.code; draw();
}
function moveBox(slot) { S.slot = slot; note('move', 'Box 2 moved', slotText()); say(`Box 2 is now in ${slotText()}. Its tubes went with it.`); draw(); }
const results = () => { const w = S.query.toLowerCase().split(/\s+/).filter(Boolean); if (!w.length) return []; return S.tubes.filter(x => x.type).filter(x => { const t = `${x.sample} ${x.type} ${x.code} ${place(x)}`.toLowerCase().split(/[\s,\u00b7]+/); return w.every(q => t.some(k => k.startsWith(q))); }); };
function search(q) { S.query = q; S.found = null; const n = results().length; say(!q.trim() ? 'Type a sample, a cell type, a tube code or a place.' : `${n} ${n === 1 ? 'tube' : 'tubes'} found.`); draw(); }
function find(code) { S.found = code; const x = tube(code); wanted = code; say(x.pos === null ? `${x.sample} ${x.type} is still on the bench.` : `${x.sample} ${x.type}: ${place(x)}.`); draw(); }
function stage(name) { S.stage = name; holding = null; wanted = null; say({ bench: 'Scan the tubes, time the spin and count the cells.', freezer: rack().some(x => x.type && x.pos === null) ? 'Tap a tube, then a place in the box.' : rack().some(x => x.pos !== null) ? 'Tubes in the box can be moved.' : 'Scan some tubes at the bench first, or move the ones already here.', locate: 'Type a sample, a cell type, a tube code or a place.' }[name]); draw(); }

// ---- the parts of the page, made once ----------------------------------------------------------------------------
const QR = [0x15b, 0x0c5, 0x1a9, 0x137, 0x0ea, 0x1d1];
function picture(i) {
  let dots = ''; QR.forEach((row, y) => { for (let x = 0; x < 6; x++) if (((row ^ (i * 37 + y * 11)) >> x) & 1 || !x || y === 5) dots += `<rect x="${17 + x * 3}" y="${43 + y * 3}" width="3" height="3"/>`; });
  return `<svg viewBox="0 0 52 104" aria-hidden="true"><rect class="cap" x="10" y="3" width="32" height="20" rx="4"/><path class="glass" d="M13 23h26v60a13 13 0 0 1-26 0z"/><path class="fill" d="M14.5 66h23v17a11.5 11.5 0 0 1-23 0z"/><rect x="14.5" y="40" width="23" height="24" fill="#fff"/><g fill="#1f2433">${dots}</g></svg>`;
}
const press = (b, on) => b.setAttribute('aria-pressed', String(on));
Object.keys(TYPES).forEach(k => { const b = make('button', `bl-chip ${TYPES[k][1]}`, k); b.type = 'button'; b.onclick = () => { S.type = k; say(`The next tubes are scanned as ${k}.`); draw(); }; b.dataset.type = k; $('#bl-labels').append(b); });
for (let i = 0; i < 8; i++) { const code = 'DEMO-03' + two(i + 1), b = make('button', 'bl-tube'); b.type = 'button'; b.dataset.code = code; b.innerHTML = picture(i + 1); b.append(make('span', 'bl-code', code), make('span', 'bl-type')); b.onclick = () => scan(tube(code)); $('#bl-rack').append(b); }
['s03 pbmc', 'plasma', 'DEMO-0201', 'A1'].forEach(q => { const b = make('button', 'bl-chip', q); b.type = 'button'; b.onclick = () => { $('#bl-search').value = q; search(q); }; $('#bl-tries').append(b); });
const cells = [], box = $('#bl-box');
box.append(make('span'), ...Array.from({ length: 9 }, (_, c) => make('span', 'bl-head', c + 1)));
for (let p = 0; p < 81; p++) {
  if (p % 9 === 0) box.append(make('span', 'bl-head', LETTERS[p / 9]));
  const b = make('button', 'bl-cell'); b.type = 'button'; b.tabIndex = p ? -1 : 0; b.append(make('b'), make('small')); cells.push(b); box.append(b);
  b.onclick = () => { const x = at(p); if (holding) put(tube(holding), p); else if (x) { holding = x.code; say(`${x.sample} ${x.type} picked up from ${label(p)}. Tap its new place.`); draw(); } else say(`${label(p)} is empty. Tap a tube first.`); };
  b.ondragstart = e => { const x = at(p); if (!x) { e.preventDefault(); return; } stop(); e.dataTransfer.setData('text/plain', x.code); e.dataTransfer.effectAllowed = 'move'; };
  b.ondragover = e => { e.preventDefault(); b.classList.add('over'); }; b.ondragleave = () => b.classList.remove('over');
  b.ondrop = e => { e.preventDefault(); b.classList.remove('over'); const x = tube(e.dataTransfer.getData('text/plain')); if (x && x.type) put(x, p); };
  b.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 9, ArrowUp: -9 }[e.key]; if (!d || p + d < 0 || p + d > 80) return; e.preventDefault(); cells.forEach(k => k.tabIndex = -1); cells[p + d].tabIndex = 0; cells[p + d].focus(); };
}
const slots = {}, fz = $('#bl-freezer');
fz.append(make('span'), make('span'), ...[1, 2, 3, 4, 5].map(n => make('span', 'bl-head', n)));
for (let b = 1; b <= 5; b++) for (let n = 1; n <= 4; n++) {
  fz.append(make('span', 'bl-block', n === 1 ? b : ''), make('span', 'bl-head' + (n === 1 ? ' first' : ''), n));
  for (let c = 1; c <= 5; c++) { const k = [c, b, n].join(), e = make('button', 'bl-slot' + (n === 1 ? ' first' : '')); e.type = 'button'; slots[k] = e; fz.append(e); e.onclick = () => { if (OTHERS[k]) say(`${OTHERS[k]} is in this cell.`); else if (S.slot.join() === k) say(`Box 2 is here: ${slotText()}.`); else moveBox([c, b, n]); }; }
}

// ---- drawing -----------------------------------------------------------------------------------------------------
function drawTimer() { const s = Math.ceil(S.left); $('#bl-timer').textContent = two(Math.floor(s / 60)) + ':' + two(s % 60); $('#bl-now').textContent = time(); $('#bl-spin').disabled = !!spin; $('#bl-spin').textContent = spin ? 'Spinning' : S.left <= 0 ? 'Spin again' : 'Start the spin'; }
function drawCount() { const r = count(); $('#bl-result').textContent = r ? `${number(r.total)} million live cells: ${number(r.each)} million in each vial` : 'Fill in the four numbers.'; }
function draw() {
  $$('[data-stage]').forEach(b => press(b, b.dataset.stage === S.stage)); $('#bl-bench').hidden = S.stage !== 'bench'; $('#bl-store').hidden = S.stage === 'bench'; $('#bl-put').hidden = S.stage !== 'freezer'; $('#bl-find').hidden = S.stage !== 'locate';
  $$('[data-type]').forEach(b => press(b, b.dataset.type === S.type));
  $$('.bl-tube').forEach(b => { const x = tube(b.dataset.code); b.className = 'bl-tube ' + (x.type ? TYPES[x.type][1] : 'none') + (wanted === x.code ? ' now' : ''); b.lastChild.textContent = x.type || 'Not scanned'; });
  const waiting = rack().filter(x => x.type && x.pos === null), focus = document.activeElement && document.activeElement.dataset.tray;
  $('#bl-tray').replaceChildren(...waiting.map(x => { const b = make('button', `bl-chip ${TYPES[x.type][1]}`, `${x.type} ${x.code.slice(-2)}`); b.type = 'button'; b.dataset.tray = x.code; b.draggable = true; press(b, holding === x.code); b.onclick = () => { holding = holding === x.code ? null : x.code; say(holding ? `${x.sample} ${x.type} picked up. Tap an empty place in the box.` : 'Tap a tube, then a place in the box.'); draw(); }; b.ondragstart = e => { stop(); e.dataTransfer.setData('text/plain', x.code); }; return b; }));
  if (focus) { const b = $(`[data-tray="${focus}"]`); if (b) b.focus(); }
  if (waiting.length) { const b = make('button', 'bl-btn', 'Fill the next places'); b.type = 'button'; b.onclick = () => { waiting.forEach(x => put(x, next())); }; $('#bl-tray').append(b); } else $('#bl-tray').append(make('span', 'bl-hint', rack().some(x => x.pos !== null) ? 'The scanned tubes are in the box.' : 'No scanned tubes are waiting.'));
  const hits = S.stage === 'locate' ? results() : [], lit = new Set(hits.map(x => x.code));
  cells.forEach((b, p) => { const x = at(p); b.className = 'bl-cell ' + (x ? TYPES[x.type][1] : '') + (x && (holding === x.code || S.stage === 'locate' && (S.found ? S.found === x.code : lit.has(x.code))) ? ' lit' : '') + (x && S.found === x.code && S.stage === 'locate' ? ' found' : ''); b.children[0].textContent = x ? x.sample : ''; b.children[1].textContent = x ? TYPES[x.type][0] : ''; b.draggable = !!x; b.setAttribute('aria-label', x ? `${label(p)}: ${x.sample} ${x.type}, ${x.code}` : `${label(p)}: empty`); });
  $('#bl-filled').textContent = `${S.tubes.filter(x => x.pos !== null).length} of 81 filled`;
  Object.entries(slots).forEach(([k, e]) => { const mine = S.slot.join() === k, name = mine ? 'Box 2' : OTHERS[k] || '', [c, b, n] = k.split(','); e.textContent = name; e.classList.toggle('full', !!name); e.classList.toggle('lit', mine); e.setAttribute('aria-label', `Column ${c}, block ${b}, cell ${n}: ${name || 'empty'}`); });
  $('#bl-found').replaceChildren(...hits.map(x => { const li = make('li'), b = make('button'); b.type = 'button'; press(b, S.found === x.code); b.append(make('b', '', `${x.sample} (${x.type})`), make('code', '', x.code), make('span', '', place(x))); b.onclick = () => find(x.code); li.append(b); return li; }));
  const chosen = $('#bl-found [aria-pressed="true"]'), list = $('#bl-found'); if (chosen) list.scrollTop += chosen.getBoundingClientRect().top - list.getBoundingClientRect().top - 60;
  const log = $('#bl-log'); log.replaceChildren(...S.log.map(e => { const li = make('li', 'k-' + e.kind + (e.type ? ' ' + TYPES[e.type][1] : '')); li.append(make('time', '', e.time), make('b', '', e.title), make('span', '', e.detail)); return li; })); log.scrollTop = log.scrollHeight;
  drawTimer(); drawCount();
}
const next = () => { let p = 18; while (at(p)) p++; return p; };

// ---- the run ------------------------------------------------------------------------------------------------------
function stop() { if (!run) return; run = 0; $('#bl-run').textContent = 'Run the demo'; }
async function play() {
  const me = run = Date.now(), wait = ms => new Promise((r, no) => setTimeout(() => run === me ? r() : no(new Error('stopped')), ms)), quick = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1.4 : 1, pause = ms => wait(ms * quick);
  $('#bl-run').textContent = 'Stop'; fresh(); $('#bl-calc').reset(); $('#bl-note').reset(); $('#bl-search').value = ''; stage('bench');
  try {
    await pause(1400); startSpin(); await pause(1500); for (const [i, x] of rack().entries()) { if (i === 2) { S.type = 'PBMC'; say('The next tubes are scanned as PBMC.'); draw(); await pause(1100); } scan(x); await pause(650); }
    while (spin) await pause(200); await pause(1200); addNote(); await pause(1800); saveCount(); await pause(2200);
    stage('freezer'); await pause(1800);
    for (const x of rack()) { holding = x.code; draw(); await pause(380); put(x, next()); await pause(420); }
    await pause(900); holding = rack()[7].code; say('One tube is moved.'); draw(); await pause(1100); put(rack()[7], 28); await pause(1900);
    stage('locate'); await pause(1200); for (const q of ['s', 's0', 's03', 's03 p', 's03 pb', 's03 pbmc']) { $('#bl-search').value = q; search(q); await pause(230); }
    await pause(1700); find(rack()[7].code); await pause(1500); say(`Found: ${place(rack()[7])}. Now try it yourself.`);
  } catch (e) { if (e.message !== 'stopped') throw e; }
  if (run === me) stop();
}
root.addEventListener('pointerdown', e => { if (e.target.closest('button, input, textarea') && !e.target.closest('#bl-run')) stop(); }, true);
root.addEventListener('keydown', e => { if (e.key !== 'Tab' && e.key !== 'Shift' && !e.target.closest('#bl-run')) stop(); }, true);
$$('[data-stage]').forEach(b => b.onclick = () => stage(b.dataset.stage));
$('#bl-run').onclick = () => run ? stop() : play();
$('#bl-reset').onclick = () => { stop(); fresh(); $('#bl-calc').reset(); $('#bl-note').reset(); $('#bl-search').value = ''; stage('bench'); };
$('#bl-spin').onclick = startSpin; $('#bl-calc').oninput = drawCount; $('#bl-search').oninput = e => search(e.target.value);
$('#bl-calc').onsubmit = e => { e.preventDefault(); saveCount(); }; $('#bl-note').onsubmit = e => { e.preventDefault(); addNote(); };
fresh(); root.classList.add('ready'); stage('bench'); say('Press Run the demo to watch it, or tap a tube to begin.');
})();

// Expansion Automatron: per-pad recipes that find samples in the Sample Library and set the pad up.
// A recipe = Rules (how to find a sample) + Actions (what to do once it's on the pad) + Pad settings.
// Recipes live on the kit (kit.auto[0..127]), so they save with the project and undo like everything else.
//
// Rules are grouped: every group must match (AND); inside a group any one rule may match (OR).
//   [Drum type is Kicks]  AND  [Pitch is D  OR  Pitch is Db]  AND  [Folder contains Kicks  OR  Folder is named Vintage Kits]
// Name / folder / type / pack / file-type rules run against the library index (instant). Pitch and length need
// the audio, so candidates that pass the cheap rules are decoded one by one, in random order, until one fits.
//
// Every setting in Pad details is reachable: pad-wide ones in the Pad section, everything else as an Action.
// Loaded after app.js and browser.js and uses their globals (kit, mutate, importPaths, Browser, Tuner, …).
'use strict';

const Automatron = (() => {
  const NOTES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const NOTE_ALIASES = { 'C#': 'Db', 'D#': 'Eb', 'F#': 'Gb', 'G#': 'Ab', 'A#': 'Bb' };
  const CATS = Categorize.GROUPS.flatMap(([, l]) => l);
  const QPOS = ['BL', 'BR', 'TL', 'TR'], QNUM = ['1', '2', '3', '4'];
  const PITCHED_CONF = 0.18;       // the header tuner's own "has a clear pitch" line
  const MAX_TRIES = 400, MAX_MS = 30000;
  const ARTS = window.ARTICULATIONS || [];
  const ART_GROUPS = [...new Set(ARTS.map(a => a.group))];
  const artId = (group, name) => (ARTS.find(a => a.group === group && a.name === name) || {}).id || 0;
  const artName = id => { const a = ARTS[id - 1]; return a ? (a.group === 'Note Repeats' ? 'Note repeat ' + a.name : a.name) : 'plain hit'; };
  const sgn = (v, u = '') => `${+v > 0 ? '+' : ''}${+v}${u}`;

  /* ================================================================ RULES */
  // cheap = decidable from the library index alone; the rest are checked by listening.
  const FIELDS = {
    type: { label: 'Drum type', ops: [['is', 'is'], ['not', 'is not']], cheap: true, def: 'Kicks', hint: 'The Sample Library’s category for the sound (from its name and folders).' },
    pitch: { label: 'Pitch', ops: [['is', 'is'], ['not', 'is not'], ['near1', 'within ±1 st of'], ['near2', 'within ±2 st of']], cheap: false, def: '', hint: 'The fundamental note, any octave (measured like the tuner in the header).' },
    folder: { label: 'Folder', ops: [['has', 'contains'], ['is', 'is named'], ['nothas', 'doesn’t contain']], cheap: true, def: '', hint: 'Any folder on the sound’s path, below your samples folder.' },
    name: { label: 'File name', ops: [['has', 'contains'], ['starts', 'starts with'], ['nothas', 'doesn’t contain']], cheap: true, def: '', hint: 'The file’s own name, without the extension.' },
    pack: { label: 'Pack', ops: [['is', 'is'], ['not', 'is not']], cheap: true, def: '', hint: 'The pack, as the Sample Library lists it.' },
    ext: { label: 'File type', ops: [['is', 'is'], ['not', 'is not']], cheap: true, def: 'wav', hint: 'WAV, AIFF, MP3…' },
    length: { label: 'Length', ops: [['lt', 'shorter than'], ['gt', 'longer than']], cheap: false, def: 1, hint: 'How long the file plays, in seconds.' },
    hits: { label: 'Hits', ops: [['gt', 'at least'], ['lt', 'fewer than']], cheap: false, def: 6, hint: 'How many separate hits (transients) the sound has: a one-shot has 1, a loop or break has many. Use “at least 6” to keep one-shots out of a loop pad.' },
  };
  const EXTS = [['wav', 'WAV'], ['aif', 'AIFF'], ['mp3', 'MP3'], ['flac', 'FLAC'], ['m4a', 'M4A / AAC'], ['caf', 'CAF'], ['ogg', 'OGG']];
  const extOf = rel => { const m = rel.match(/\.([a-z0-9]+)$/i); const e = m ? m[1].toLowerCase() : ''; return e === 'aiff' || e === 'aifc' ? 'aif' : e === 'wave' ? 'wav' : e; };

  /* ================================================================ ACTIONS */
  // param kinds: num (with unit), pct (0–100, stored as shown), seg (buttons), note, art, filt
  const P = (k, kind, label, o = {}) => ({ k, kind, label, ...o });
  const pct = (k, label, def, o = {}) => P(k, 'pct', label, { min: 0, max: 100, step: 1, def, ...o });
  const SHAPE = [[true, 'AD'], [false, 'AHDSR']];
  const ACTS = {
    // ---- start & direction
    zc: { group: 'Start & direction', label: 'Snap start to zero crossing', q: true, params: [], hint: 'Like the Zero crossing button: starts right where the sound comes in, without a click.',
      say: () => 'start at the zero crossing' },
    start: { group: 'Start & direction', label: 'Start point', q: true, params: [P('v', 'num', 'Start', { min: 0, max: 60000, step: 1, unit: 'ms', def: 0 })],
      say: A => `start ${+A.v} ms in` },
    reverse: { group: 'Start & direction', label: 'Direction', q: true, params: [P('v', 'seg', '', { opts: [[true, 'Reverse'], [false, 'Forward']], def: true })],
      say: A => A.v ? 'play in reverse' : 'play forward' },
    chop: { group: 'Start & direction', label: 'Chop at transients', q: true, hint: 'For loops and breaks: finds the hits in the sample and starts each corner on a different one (snapped to a zero crossing). Corner 1 gets the first slice. Pair it with an Amp envelope decay so each chop stays short.',
      params: [P('pick', 'seg', 'Slices', { opts: [['strong', 'Strongest hits'], ['order', 'First hits'], ['rand', 'Random hits']], def: 'strong' })],
      say: A => `chop at the ${A.pick === 'order' ? 'first' : A.pick === 'rand' ? 'random' : 'strongest'} hits (one per corner)` },
    // ---- pitch
    tuneNote: { group: 'Pitch', label: 'Tune to note', q: true, params: [P('v', 'note', 'Note', { def: 'C' }), P('unclear', 'seg', 'If the pitch is unclear', { opts: [['tune', 'Tune anyway'], ['skip', 'Leave it']], def: 'tune' })], hint: 'Measures the sound’s pitch and tunes it to the nearest copy of this note (never more than 6 semitones): Tune for whole semitones, Fine for the rest. Setting the Target pitch at the top sets this note on every pad.',
      say: A => `tune to ${A.v}${degOf(A.v, true)}${A.unclear === 'skip' ? ' (if it has a clear pitch)' : ''}` },
    transpose: { group: 'Pitch', label: 'Transpose', q: true, params: [P('v', 'num', 'By', { min: -36, max: 36, step: 1, unit: 'st', def: 12 })], hint: 'Adds to Tune (e.g. after Tune to note, −12 drops it an octave).',
      say: A => `transpose ${sgn(A.v, ' st')}` },
    transposeAny: { group: 'Pitch', label: 'Transpose by one of…', q: true, params: [P('v', 'text', 'Semitones', { def: '-5, 5, -2, 2', ph: 'e.g. 3, 5' })], hint: 'Picks one of these amounts at random for each corner (and again on every build), and adds it to Tune.',
      say: A => `transpose by one of ${transList(A.v).map(n => sgn(n)).join(' / ') || '(nothing)'} st` },
    fine: { group: 'Pitch', label: 'Fine tune', q: true, params: [P('v', 'num', 'By', { min: -99, max: 99, step: 1, unit: 'ct', def: 0 })], hint: 'Adds to Fine (cents).',
      say: A => `fine tune ${sgn(A.v, ' ct')}` },
    // ---- level, pan, velocity
    level: { group: 'Level, pan & velocity', label: 'Level', q: true, params: [P('v', 'num', 'Level', { min: -48, max: 0, step: 0.5, unit: 'dB', def: -3 })],
      say: A => `level ${A.v} dB` },
    pan: { group: 'Level, pan & velocity', label: 'Pan', q: true, params: [P('v', 'num', 'Pan', { min: -50, max: 50, step: 1, unit: '−L / +R', def: 0 })],
      say: A => `pan ${+A.v === 0 ? 'centre' : +A.v < 0 ? 'L' + -A.v : 'R' + A.v}` },
    vel: { group: 'Level, pan & velocity', label: 'Velocity range', q: true, params: [P('lo', 'num', 'From', { min: 0, max: 127, step: 1, def: 0 }), P('hi', 'num', 'to', { min: 0, max: 127, step: 1, def: 127 })], hint: 'Which velocities play the sample.',
      say: A => `velocity ${A.lo}–${A.hi}` },
    // ---- articulation
    art: { group: 'Articulation', label: 'Articulation', q: true, params: [P('v', 'art', '', { def: 'rand' }), P('chance', 'num', 'Chance', { min: 0, max: 100, step: 5, unit: '%', def: 100, show: A => A.v !== 'off' })], hint: 'A flam, drag, roll, rudiment or note repeat from the MPC’s library. Random picks again for each corner and each build. Chance below 100% leaves some corners as a plain hit (rolled per corner, per build).',
      say: A => (A.v === 'off' ? 'no articulation' : A.v === 'rand' ? 'a random articulation' : String(A.v).startsWith('g:') ? `a random ${A.v.slice(2)} articulation` : artName(+A.v)) + (A.v !== 'off' && +A.chance < 100 ? ` (${+A.chance}% chance each, else a plain hit)` : '') },
    artSpeed: { group: 'Articulation', label: 'Articulation speed', q: true, params: [P('scale', 'seg', 'Speed', { opts: [[0, '×½'], [1, '×1'], [2, '×2']], def: 1 }), P('x', 'num', 'Fine', { min: 0.5, max: 2, step: 0.01, unit: '×', def: 1 })],
      say: A => `articulation speed ${['×½', '×1', '×2'][A.scale ?? 1]}${+A.x !== 1 ? ` · ×${A.x}` : ''}` },
    artFeel: { group: 'Articulation', label: 'Articulation dynamics & stereo', q: true, params: [P('dyn', 'num', 'Dynamics', { min: 0, max: 200, step: 1, unit: '%', def: 100 }), P('st', 'num', 'Stereo', { min: 0, max: 100, step: 1, unit: '%', def: 100 })],
      say: A => `articulation dynamics ${A.dyn}%, stereo ${A.st}%` },
    // ---- amp envelope (pad-wide)
    amp: { group: 'Amp envelope', label: 'Amp envelope', q: false, hint: 'Whole pad. AD: Decay sets how long the sound lasts. Values are the MPC’s 0–100.',
      params: [P('ad', 'seg', 'Shape', { opts: SHAPE, def: true }), P('fromEnd', 'seg', 'Decay from', { opts: [[false, 'Start'], [true, 'End']], def: false }),
        pct('attack', 'Attack', 0), pct('hold', 'Hold', 0), pct('decay', 'Decay', 30), pct('sustain', 'Sustain', 100, { show: A => !A.ad }), pct('release', 'Release', 0, { show: A => !A.ad })],
      say: A => `amp ${A.ad ? 'AD' : 'AHDSR'}: attack ${A.attack}, decay ${A.decay}${A.ad ? '' : `, sustain ${A.sustain}, release ${A.release}`}${A.fromEnd ? ' (from the end)' : ''}` },
    // ---- filter (pad-wide)
    filter: { group: 'Filter', label: 'Filter', q: false, hint: 'Whole pad.', params: [P('t', 'filt', 'Type', { def: 3 }), pct('cutoff', 'Cutoff', 60), pct('reso', 'Resonance', 0)],
      say: A => `${FILTER_TYPES[A.t] || 'filter'} filter, cutoff ${A.cutoff}, resonance ${A.reso}` },
    filtEnv: { group: 'Filter', label: 'Filter envelope', q: false, hint: 'Sweeps the cutoff. Needs a Filter action (or a filter set on the pad).',
      params: [pct('amt', 'Env amount', 50), P('ad', 'seg', 'Shape', { opts: [[true, 'AD'], [false, 'ADSR']], def: true }), pct('attack', 'Attack', 0), pct('decay', 'Decay', 30), pct('sustain', 'Sustain', 0, { show: A => !A.ad }), pct('release', 'Release', 0, { show: A => !A.ad })],
      say: A => `filter envelope ${A.amt}%, decay ${A.decay}` },
    // ---- MPCe expression (pad-wide)
    expr: { group: 'MPCe expression', label: 'Pad X / Y expression', q: false, mpce: true, hint: 'Slide your finger on the MPC pad: X opens a low-pass filter, Y adds resonance.',
      params: [pct('x', 'X → cutoff', 50), pct('y', 'Y → resonance', 0)], say: A => `X → cutoff ${A.x}%, Y → resonance ${A.y}%` },
  };
  const transList = v => String(v ?? '').split(/[\s,;\/]+/).map(x => parseInt(x.replace('−', '-'), 10)).filter(n => isFinite(n) && Math.abs(n) <= 36);
  const ACT_GROUPS = [...new Set(Object.values(ACTS).map(d => d.group))];

  /* ================================================================ recipes */
  const newRule = (f = 'type') => ({ f, op: FIELDS[f].ops[0][0], v: FIELDS[f].def });
  function newAction(type = 'zc') {
    const A = { type, q: 'all' };
    for (const p of ACTS[type].params) A[p.k] = p.def;
    return A;
  }
  const newRecipe = () => ({ rules: [], actions: [], per: 'pad', pad: { name: '', color: null, mpce: true, oneShot: true, mono: true, muteGroup: 0, xy: 'snap' } });
  function normAction(a) {
    const d = newAction(a.type), o = { ...d, ...a };
    if (a.type === 'decay') return null; // (pre-release name)
    return o;
  }
  function normRecipe(r) {
    if (!r) return null;
    const d = newRecipe();
    return {
      ...d, ...r, pad: { ...d.pad, ...(r.pad || {}) },
      rules: (Array.isArray(r.rules) ? r.rules : []).map(g => (Array.isArray(g) ? g : [g]).filter(x => x && FIELDS[x.f])).filter(g => g.length),
      actions: (Array.isArray(r.actions) ? r.actions : []).filter(a => a && ACTS[a.type]).map(normAction).filter(Boolean),
    };
  }
  const active = r => !!(r && r.rules.some(g => g.length));
  /** Corners an action targets: 'all' | '2' | [0, 3] → [indexes]. */
  const qList = q => q == null || q === 'all' ? [0, 1, 2, 3] : (Array.isArray(q) ? q : [q]).map(Number).filter(n => n >= 0 && n < 4);
  const qSay = (A, mp) => { if (!mp || !ACTS[A.type].q) return ''; const l = qList(A.q); return l.length === 4 ? '' : l.map(n => QPOS[n]).join(' + ') + ': '; };

  /* ================================================================ presets */
  const PRESETS = [
    { name: 'Kick in key', note: 'A kick with a clear pitch, tuned to the note you pick.', make: () => ({
      rules: [[{ f: 'type', op: 'is', v: 'Kicks' }], [{ f: 'pitch', op: 'is', v: '' }]],
      actions: [act('zc'), act('tuneNote', { v: 'C' })], pad: { mpce: false, color: '#ff3b30' } }) },
    { name: 'MPCe kick: plain, flam, drag, roll', note: 'One kick on all 4 corners, each corner with its own articulation.', make: () => ({
      rules: [[{ f: 'type', op: 'is', v: 'Kicks' }]],
      actions: [act('zc'), act('art', { q: [1], v: artId('Default Articulations', 'Flam') }), act('art', { q: [2], v: artId('Default Articulations', 'Drag') }), act('art', { q: [3], v: 'g:Rolls' })], pad: { color: '#ff3b30' } }) },
    { name: 'MPCe snare with random rolls', note: 'A snare with a plain hit and three random rolls.', make: () => ({
      rules: [[{ f: 'type', op: 'is', v: 'Snares' }]],
      actions: [act('zc'), act('art', { q: [1, 2, 3], v: 'g:Rolls' })], pad: { color: '#ffb400' } }) },
    { name: 'Closed hat + note repeats', note: 'Shares mute group 1 with “Open hat”, so the open hat gets choked.', make: () => ({
      rules: [[{ f: 'type', op: 'is', v: 'Hi-Hats Closed' }]],
      actions: [act('zc'), act('art', { q: [1], v: artId('Note Repeats', '16') }), act('art', { q: [2], v: artId('Note Repeats', '16T') }), act('art', { q: [3], v: artId('Note Repeats', '32') })], pad: { color: '#2ec5ff', muteGroup: 1 } }) },
    { name: 'Open hat', note: 'Mute group 1: a closed hat cuts it off.', make: () => ({
      rules: [[{ f: 'type', op: 'is', v: 'Hi-Hats Open' }]], actions: [act('zc')], pad: { mpce: false, color: '#2ec5ff', muteGroup: 1 } }) },
    { name: '808 in key', note: 'A pitched 808, tuned, played as Note On so it rings while held.', make: () => ({
      rules: [[{ f: 'type', op: 'is', v: '808s & Sub' }], [{ f: 'pitch', op: 'is', v: '' }]],
      actions: [act('zc'), act('tuneNote', { v: 'C' }), act('amp', { ad: false, decay: 60, sustain: 100, release: 25 })], pad: { mpce: false, oneShot: false, mono: true, color: '#6c5cff' } }) },
    { name: 'Four different claps', note: 'A different clap on every corner.', make: () => ({
      rules: [[{ f: 'type', op: 'is', v: 'Claps' }]], actions: [act('zc')], per: 'quad', pad: { color: '#ff4fd8' } }) },
    { name: 'Perc: forward, reverse, high, low', note: 'One percussion sound in four versions.', make: () => ({
      rules: [[{ f: 'type', op: 'is', v: 'Percussion' }], [{ f: 'length', op: 'lt', v: 1.5 }]],
      actions: [act('zc'), act('reverse', { q: [1] }), act('transpose', { q: [2], v: 7 }), act('transpose', { q: [3], v: -5 })], pad: { color: '#9be000' } }) },
    { name: 'Filtered texture (Note On)', note: 'A pad or texture with a slow filter sweep and X/Y expression.', make: () => ({
      rules: [[{ f: 'type', op: 'is', v: 'Pads & Drones' }, { f: 'type', op: 'is', v: 'Foley & Textures' }]],
      actions: [act('filter', { t: 3, cutoff: 35, reso: 20 }), act('filtEnv', { amt: 45, ad: false, attack: 40, decay: 60, sustain: 40, release: 40 }), act('amp', { ad: false, attack: 20, decay: 50, sustain: 80, release: 40 }), act('expr', { x: 60, y: 30 })],
      pad: { oneShot: false, mono: false, color: '#00c9a7' } }) },
  ];
  function act(type, o = {}) { return { ...newAction(type), ...o }; }

  /* ================================================================ target pitch */
  // One note for the whole kit. Changing it moves every Pitch rule and every Tune to note action on every pad by the
  // same interval (the shortest way round), so a kit designed around F# becomes a kit around G with one click.
  const keyOf = (k = kit()) => (k.autoKey && noteIndex(k.autoKey) >= 0 ? NOTE_ALIASES[k.autoKey] || k.autoKey : '');
  // A note's place relative to the Target pitch, e.g. " · 4th of B" (blank when no target pitch is set).
  const DEGS = ['root', '♭2', '2nd', '♭3', '3rd', '4th', '♭5', '5th', '♭6', '6th', '♭7', '7th'];
  const degOf = (v, paren = false) => {
    const k = keyOf(), i = noteIndex(v); if (!k || i < 0) return '';
    const d = DEGS[(i - noteIndex(k) + 12) % 12], t = d === 'root' ? `root` : `${d} of ${k}`;
    return paren ? ` (${t})` : ` · ${t}`;
  };
  /** Every note a recipe aims at: [{ get, set }] (pitch rules with a note, Tune to note actions). */
  function noteSlots(R) {
    const o = [];
    for (const g of R.rules) for (const r of g) if (r.f === 'pitch' && noteIndex(r.v) >= 0) o.push(r);
    for (const A of R.actions) if (A.type === 'tuneNote' && noteIndex(A.v) >= 0) o.push(A);
    return o;
  }
  /** Points every note in a recipe at one note; returns how many changed. */
  function snapNotes(R, note) { let n = 0; for (const x of noteSlots(R)) if (x.v !== note) { x.v = note; n++; } return n; }
  function setKey(note) {
    const want = NOTE_ALIASES[note] || note;
    if (noteIndex(want) < 0) return;
    let n = 0;
    // Every Pitch rule (keeping its range, e.g. within ±1 st) and every Tune to note action aims at the target pitch.
    edit(() => { for (let i = 0; i < 128; i++) { const R = recipe(i); if (R) n += snapNotes(R, want); } kit().autoKey = want; });
    toast(`Target pitch ${want}: ${n} pitch rule${n === 1 ? '' : 's'} and Tune to note action${n === 1 ? '' : 's'} now aim at ${want}. Build again to hear it.`);
  }
  function renderKey() {
    const s = el('auKey'); if (!s) return;
    const v = keyOf(); let n = 0; for (let i = 0; i < 128; i++) { const R = recipe(i); if (R) n += noteSlots(R).length; }
    s.innerHTML = (v ? '' : opt('', '—', '')) + noteOptions(v, false, false);
    s.title = `Sets all ${n} note${n === 1 ? '' : 's'} in this kit’s Pitch rules (keeping their range) and Tune to note actions to this note.`;
  }

  /* ================================================================ state */
  const au = { bank: 0, pad: 0, sel: new Set(), focus: false, building: false, cancel: false, hist: new Map() };
  const autoOf = (k = kit()) => {
    if (!Array.isArray(k.auto) || k.auto.length !== 128) k.auto = Array.from({ length: 128 }, (_, i) => (k.auto || [])[i] || null);
    return k.auto;
  };
  const recipe = (i, k = kit()) => { const a = autoOf(k); if (a[i] && !a[i].__n) { a[i] = normRecipe(a[i]); Object.defineProperty(a[i], '__n', { value: 1 }); } return a[i]; };
  const ensureRecipe = i => recipe(i) || ((autoOf()[i] = newRecipe()), recipe(i));
  const cur = () => recipe(au.pad);
  /** Edit the current kit's recipes: one undo step, saved with the project. */
  function edit(fn, { full = true } = {}) { pushUndo(); fn(); markDirty(); if (full) render(); else { renderGrid(); renderSummary(); scheduleCount(); } }

  /* ================================================================ library index access */
  const lib = () => (typeof Browser !== 'undefined' ? Browser.st : null);
  const libReady = () => { const st = lib(); return !!(st && st.catOf && st.rel.length); };
  const relDir = rel => { const k = rel.lastIndexOf('/'); return k < 0 ? '' : rel.slice(0, k); };
  const relBase = rel => rel.slice(rel.lastIndexOf('/') + 1).replace(/\.[a-z0-9]+$/i, '');
  const fullPath = rel => lib().rootAbs + '/' + rel;
  const noteIndex = v => NOTES.indexOf(NOTE_ALIASES[v] || v);
  const pcDist = (a, b) => { const d = Math.abs(a - b) % 12; return Math.min(d, 12 - d); };
  const blank = r => (r.f === 'folder' || r.f === 'name' || r.f === 'pack') && !String(r.v || '').trim();

  /** true / false, or null when it needs the audio (info) and we don't have it yet. Empty text rules are ignored (true). */
  function evalRule(r, i, info) {
    const st = lib(), v = r.v;
    if (blank(r)) return true;
    switch (r.f) {
      case 'type': { const c = CATS[st.catOf[i]]; return r.op === 'not' ? c !== v : c === v; }
      case 'pack': { const p = st.packs[st.packOf[i]]; return r.op === 'not' ? p !== v : p === v; }
      case 'ext': { const e = extOf(st.rel[i]); return r.op === 'not' ? e !== v : e === v; }
      case 'folder': {
        const t = String(v).trim().toLowerCase(), dir = relDir(st.lower[i]);
        if (r.op === 'is') return dir.split('/').some(s => s.trim() === t);
        return r.op === 'nothas' ? !dir.includes(t) : dir.includes(t);
      }
      case 'name': {
        const t = String(v).trim().toLowerCase(), b = relBase(st.lower[i]);
        if (r.op === 'starts') return b.startsWith(t);
        return r.op === 'nothas' ? !b.includes(t) : b.includes(t);
      }
      case 'pitch': {
        if (!info) return null;
        const pitched = info.hz > 0 && info.conf >= PITCHED_CONF;
        const pc = pitched ? ((Math.round(69 + 12 * Math.log2(info.hz / 440)) % 12) + 12) % 12 : -1, want = noteIndex(v);
        if (want < 0) return r.op === 'not' ? !pitched : pitched;          // "any clear pitch"
        if (!pitched) return r.op === 'not';
        if (r.op === 'not') return pc !== want;
        return pcDist(pc, want) <= (r.op === 'near2' ? 2 : r.op === 'near1' ? 1 : 0);
      }
      case 'length': { if (!info) return null; const s = +v || 0; return r.op === 'gt' ? info.dur > s : info.dur < s; }
      case 'hits': { if (!info) return null; const h = info.hits ?? 0, n = +v || 0; return r.op === 'gt' ? h >= n : h < n; }
    }
    return true;
  }
  /** AND of OR-groups → true / false / null (undecided until the audio is analysed). */
  function evalRecipe(R, i, info) {
    let unknown = false;
    for (const g of R.rules) {
      let any = false, maybe = false;
      for (const r of g) { const x = evalRule(r, i, info); if (x === true) { any = true; break; } if (x === null) maybe = true; }
      if (any) continue;
      if (!maybe) return false;
      unknown = true;
    }
    return unknown ? null : true;
  }
  const needsAudio = R => R.rules.some(g => g.some(r => !FIELDS[r.f].cheap));
  const onlyAudio = R => R.rules.length > 0 && R.rules.every(g => g.every(r => !FIELDS[r.f].cheap || blank(r)));

  /** Candidate indexes that pass every rule we can check without decoding. */
  function candidates(R, exclude = null) {
    const st = lib(), out = [];
    for (let i = 0, n = st.rel.length; i < n; i++) {
      if (st.dupe[i]) continue;                         // the same sound shipped in another format
      if (exclude && exclude.has(st.rel[i])) continue;
      if (evalRecipe(R, i, null) !== false) out.push(i);
    }
    return out;
  }

  /* ================================================================ audio analysis (cached per file) */
  const infoCache = new Map();          // rel -> { hz, conf, dur }
  const bufCache = new Map();           // rel -> AudioBuffer (a few, for auditioning)
  async function decodeRel(rel) {
    if (bufCache.has(rel)) return bufCache.get(rel);
    const r = await fetch(fileURL(fullPath(rel))); if (!r.ok) throw new Error('read failed');
    const b = await Audio.decode(await r.arrayBuffer());
    bufCache.set(rel, b); if (bufCache.size > 24) bufCache.delete(bufCache.keys().next().value);
    return b;
  }
  async function analyzeRel(rel) {
    if (infoCache.has(rel)) return infoCache.get(rel);
    let info;
    try { const b = await decodeRel(rel); const t = Tuner.analyze(b); info = { hz: t ? t.hz : 0, conf: t ? t.confidence : 0, dur: b.duration, hits: transients(b).length }; }
    catch (e) { info = { hz: 0, conf: 0, dur: 0, bad: true }; }
    infoCache.set(rel, info);
    return info;
  }
  /** A random order over the pool that spreads picks across packs: each draw picks a random pack, then a random
   *  sound in it, so a huge pack doesn't win most rolls and consecutive picks rarely come from the same place. */
  function shuffled(pool) {
    const st = lib(), by = new Map();
    for (const i of pool) { const p = st.packOf ? st.packOf[i] : 0; let a = by.get(p); if (!a) by.set(p, a = []); a.push(i); }
    const packs = [...by.values()];
    return () => {
      if (!packs.length) return -1;
      const pi = Math.floor(Math.random() * packs.length), a = packs[pi], j = Math.floor(Math.random() * a.length);
      const v = a[j]; a[j] = a[a.length - 1]; a.pop();
      if (!a.length) { packs[pi] = packs[packs.length - 1]; packs.pop(); }
      return v;
    };
  }
  /** Up to n random matches: { picks: [{ rel, info }], pool, tried }. */
  async function find(R, n, exclude, onTry) {
    const pool = candidates(R, exclude), out = [];
    if (!pool.length) return { picks: out, pool: 0, tried: 0 };
    const t0 = performance.now(), audio = needsAudio(R), next = shuffled(pool);
    let tried = 0;
    for (let idx = next(); idx >= 0 && out.length < n; idx = next()) {
      const rel = lib().rel[idx];
      if (!audio) { out.push({ rel, info: null }); continue; }
      if (au.cancel || tried >= MAX_TRIES || performance.now() - t0 > MAX_MS) break;
      tried++; if (onTry && tried % 4 === 1) onTry(tried, pool.length);
      const info = await analyzeRel(rel);
      if (!info.bad && evalRecipe(R, idx, info) === true) out.push({ rel, info });
    }
    return { picks: out, pool: pool.length, tried };
  }

  /* ================================================================ applying actions */
  function resolveArt(v) {
    if (v === 'off' || v == null) return 0;
    if (v === 'rand') return ARTS.length ? 1 + Math.floor(Math.random() * ARTS.length) : 0;
    if (String(v).startsWith('g:')) { const g = ARTS.filter(a => a.group === v.slice(2)); return g.length ? g[Math.floor(Math.random() * g.length)].id : 0; }
    return +v || 0;
  }
  /** The parts of pad p an action touches: [{ layers, host (owns .art) }]. Corner choices only matter on MPCe pads. */
  function targets(p, q) {
    if (!p.mpce) return [{ layers: p.layers, host: p }];
    return qList(q).map(n => ({ layers: p.quads[n].layers, host: p.quads[n] }));
  }
  /** Semitones + cents that move a sound at hz to the nearest `note` (any octave): never more than a tritone. */
  function tuneTo(hz, note) {
    const want = noteIndex(note); if (!(hz > 0) || want < 0) return null;
    const m = 69 + 12 * Math.log2(hz / 440);
    let d = (want - m) % 12; if (d > 6) d -= 12; if (d <= -6) d += 12;
    const cents = Math.round(d * 100), st = Math.round(cents / 100);
    return { tune: st, fine: cents - st * 100 };
  }
  const c01 = v => clamp((+v || 0) / 100, 0, 1);

  /** Transients in a loop or break: [{ ms, s (strength) }], each snapped back to the zero crossing just before the hit. */
  const hitCache = new WeakMap();
  function transients(buf) {
    if (hitCache.has(buf)) return hitCache.get(buf);
    const sr = buf.sampleRate, n = buf.length, chs = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c));
    const x = new Float32Array(n); for (const ch of chs) for (let i = 0; i < n; i++) x[i] += ch[i] / chs.length;
    const hop = Math.max(1, Math.round(sr * 0.005)), F = Math.floor(n / hop);
    // energy of the first difference (favours the click of a hit over sustained low end), per 5 ms frame
    const E = new Float32Array(F);
    for (let f = 0; f < F; f++) { let e = 0; const a = f * hop, b = Math.min(n, a + hop); for (let i = Math.max(1, a); i < b; i++) { const d = x[i] - x[i - 1]; e += d * d; } E[f] = Math.sqrt(e / hop); }
    // onset strength: rise over the recent past (≈20 ms)
    const flux = new Float32Array(F); let mx = 0;
    for (let f = 0; f < F; f++) { let m = 0; for (let k = 1; k <= 4; k++) m = Math.max(m, f - k >= 0 ? E[f - k] : 0); flux[f] = Math.max(0, E[f] - m * 1.1); mx = Math.max(mx, flux[f]); }
    const out = [];
    if (mx > 0) {
      const gap = Math.round(0.09 / 0.005), W = Math.round(0.4 / 0.005);   // 90 ms between hits; 400 ms local average
      let last = -1e9;
      for (let f = 0; f < F; f++) {
        if (flux[f] < mx * 0.08) continue;
        let peak = true; for (let k = Math.max(0, f - 4); k <= Math.min(F - 1, f + 4); k++) if (flux[k] > flux[f]) { peak = false; break; }
        if (!peak) continue;
        let sum = 0, c = 0; for (let k = Math.max(0, f - W); k < Math.min(F, f + W); k++) { sum += flux[k]; c++; }
        if (flux[f] < 1.5 * sum / c) continue;
        if (f - last < gap) { if (out.length && flux[f] > out[out.length - 1].s) { out.pop(); } else continue; }
        // walk back from the frame to where the hit starts, then to the zero crossing before it
        let at = f * hop; const lim = Math.max(0, at - Math.round(sr * 0.01));
        for (let i = at; i > lim; i--) { if ((x[i] > 0) !== (x[i - 1] > 0)) { at = Math.abs(x[i - 1]) <= Math.abs(x[i]) ? i - 1 : i; break; } }
        out.push({ ms: at / sr * 1000, s: flux[f] }); last = f;
      }
      if (out.length && out[0].ms > 60) {                 // the downbeat, even if it fades in
        let pk = 0; for (let j = 0, m = Math.min(n, sr); j < m; j++) pk = Math.max(pk, Math.abs(x[j]));
        let i = 0; const thr = pk * 0.1;
        while (i < n && Math.abs(x[i]) < thr) i++;
        if (i / sr * 1000 < out[0].ms - 60) out.unshift({ ms: i / sr * 1000, s: mx });
      }
    }
    hitCache.set(buf, out);
    return out;
  }
  /** k slice starts (ms) in time order. 'strong' always keeps the first hit (the downbeat) for corner 1. */
  function chopPoints(buf, k, pick = 'strong') {
    const h = transients(buf); if (!h.length) return [];
    let sel;
    if (pick === 'order') sel = h.slice(0, k);
    else if (pick === 'rand') { const p = h.slice(); for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } sel = p.slice(0, k); }
    else sel = [h[0], ...h.slice(1).sort((a, b) => b.s - a.s).slice(0, k - 1)];
    return sel.sort((a, b) => a.ms - b.ms).map(x => x.ms);
  }
  async function applyAction(p, A, log) {
    const ts = targets(p, A.q), Ls = ts.flatMap(t => t.layers.filter(L => L.sample && samples.has(L.sample)));
    const maxStart = L => Math.max(1, Math.floor(samples.get(L.sample).dur * 1000) - 5);
    switch (A.type) {
      case 'zc': for (const L of Ls) { const r = await findZeroCrossingStart(samples.get(L.sample)); if (r) L.start = Math.min(maxStart(L), r.start); } break;
      case 'start': for (const L of Ls) L.start = clamp(+A.v || 0, 0, maxStart(L)); break;
      case 'reverse': for (const L of Ls) L.reverse = !!A.v; break;
      case 'chop': {
        const by = new Map();                               // sample -> its layers, in corner order
        for (const t of ts) for (const L of t.layers) if (L.sample && samples.has(L.sample)) { if (!by.has(L.sample)) by.set(L.sample, []); by.get(L.sample).push(L); }
        for (const [sid, list] of by) {
          const s = samples.get(sid), hits = chopPoints(s.buffer, list.length, A.pick);
          if (!hits.length) { log.push('no hits found to chop'); continue; }
          list.forEach((L, n) => { L.start = Math.min(maxStart(L), hits[n % hits.length]); });
        }
        break;
      }
      case 'tuneNote':
        for (const L of Ls) {
          const res = Tuner.analyze(samples.get(L.sample).buffer), t = res && tuneTo(res.hz, A.v);
          if (!t) { log.push(`no clear pitch to tune to ${A.v}`); continue; }
          if (res.confidence < PITCHED_CONF) { if (A.unclear === 'skip') continue; log.push(`pitch unclear, tuned to ${A.v} anyway`); }
          L.tune = t.tune; L.fine = t.fine;
        }
        break;
      case 'transpose': for (const L of Ls) L.tune = clamp((L.tune || 0) + (+A.v || 0), -36, 36); break;
      case 'transposeAny': {
        const l = transList(A.v); if (!l.length) break;
        for (const t of ts) { const d = l[Math.floor(Math.random() * l.length)]; for (const L of t.layers) if (L.sample) L.tune = clamp((L.tune || 0) + d, -36, 36); }
        break;
      }
      case 'fine': for (const L of Ls) {
        const c = (L.tune || 0) * 100 + (L.fine || 0) + (+A.v || 0), st = clamp(Math.round(c / 100), -36, 36);
        L.tune = st; L.fine = clamp(c - st * 100, -99, 99);
      } break;
      case 'level': for (const L of Ls) L.level = clamp(+A.v || 0, -48, 0); break;
      case 'pan': for (const L of Ls) L.pan = clamp(Math.round(+A.v || 0), -50, 50); break;
      case 'vel': for (const L of Ls) { const lo = clamp(+A.lo | 0, 0, 127), hi = clamp(+A.hi | 0, 0, 127); L.vlo = Math.min(lo, hi); L.vhi = Math.max(lo, hi); } break;
      case 'art': for (const t of ts) { const hit = A.v === 'off' || Math.random() * 100 < (A.chance ?? 100); t.host.art = { ...newArt(), ...t.host.art, type: hit ? resolveArt(A.v) : 0 }; } break;
      case 'artSpeed': for (const t of ts) { t.host.art.scale = clamp(+A.scale | 0, 0, 2); t.host.art.speed = clamp(Math.log2(clamp(+A.x || 1, 0.5, 2)) / 2 + 0.5, 0, 1); } break;
      case 'artFeel': for (const t of ts) { t.host.art.dynamics = clamp((+A.dyn || 0) / 200, 0, 1); t.host.art.stereo = c01(A.st); } break;
      case 'amp': p.amp = { ...newEnv(), ad: !!A.ad, fromEnd: !!A.fromEnd, attack: c01(A.attack), hold: c01(A.hold), decay: c01(A.decay), sustain: c01(A.sustain), release: c01(A.release) }; break;
      case 'filter': p.filt = { ...newFilt(), ...p.filt, type: clamp(+A.t | 0, 0, FILTER_TYPES.length - 1), cutoff: c01(A.cutoff), reso: c01(A.reso) }; break;
      case 'filtEnv': {
        p.filt = { ...newFilt(), ...p.filt }; p.filt.envAmt = c01(A.amt);
        p.filt.env = { ...newFilt().env, ad: !!A.ad, attack: c01(A.attack), decay: c01(A.decay), sustain: c01(A.sustain), release: c01(A.release) };
        if (!p.filt.type) log.push('filter envelope needs a filter type (add a Filter action)');
        break;
      }
      case 'expr': p.expr = { xCutoff: c01(A.x), yReso: c01(A.y) }; break;
    }
  }

  /** A finished pad from a recipe and the picked samples ([{ s }]). Sequencer notes on the old pad are kept. */
  async function makePad(R, picks, old) {
    const p = newPad(), Pd = R.pad;
    Object.assign(p, { name: Pd.name || '', color: Pd.color || null, mpce: !!Pd.mpce, oneShot: !!Pd.oneShot, mono: !!Pd.mono, muteGroup: Pd.muteGroup | 0, xy: Pd.xy === 'morph' ? 'morph' : 'snap' });
    if (p.mpce) p.quads.forEach((Q, q) => { Q.layers[0].sample = picks[q % picks.length].s.id; });
    else p.layers[0].sample = picks[0].s.id;
    if (old) { if (old.seq) p.seq = old.seq; (old.quads || []).forEach((Q, q) => { if (Q && Q.seq) p.quads[q].seq = Q.seq; }); }
    const log = [];
    for (const A of R.actions) await applyAction(p, A, log);
    return { p, log };
  }
  function pitchLabel(buffer, tune = 0, fine = 0) {
    const r = Tuner.analyze(buffer); if (!r || r.confidence < PITCHED_CONF) return '';
    const n = Tuner.toNote(r.hz * Math.pow(2, (tune * 100 + fine) / 1200));
    return `${n.name}${n.octave} ${n.cents > 0 ? '+' : n.cents < 0 ? '−' : '±'}${Math.abs(n.cents)} ct`;
  }

  /* ================================================================ build */
  async function build(indices, { reroll = false } = {}) {
    if (au.building) return;
    if (!libReady()) { toast('Load your Sample Library first (the ⌕ Sample Library panel): the Automatron searches it.', true); return; }
    const k = kit(), jobs = indices.filter(i => active(recipe(i)));
    if (!jobs.length) { toast(indices.length > 1 ? 'No recipes there yet: give pads some rules first' : 'Add at least one rule to this pad first', true); return; }
    // Don't reuse a sound that's already on another pad of this kit, or one this build already picked.
    const exclude = new Set(), root = lib().rootAbs + '/';
    k.pads.forEach((p, j) => { if (jobs.includes(j) && !reroll) return; for (const sid of padSamples(p)) { const s = samples.get(sid); if (s && s.srcPath && s.srcPath.startsWith(root)) exclude.add(s.srcPath.slice(root.length)); } });
    au.building = true; au.cancel = false;
    const built = new Map(), fails = [], notes = [];
    try {
      for (let n = 0; n < jobs.length && !au.cancel; n++) {
        const i = jobs[n], R = recipe(i), tag = `${padLabel(i)}${jobs.length > 1 ? ` (${n + 1}/${jobs.length})` : ''}`;
        busy(`Automatron · ${tag}: searching…`);
        const want = R.pad.mpce && R.per === 'quad' ? 4 : 1;
        const onTry = (t, pool) => busy(`Automatron · ${tag}: listening to ${t} of ${pool.toLocaleString()} candidates… (Esc stops)`);
        // Re-rolls also skip the last few sounds this pad had, so repeated rolls keep finding new ones.
        const hist = au.hist.get(i) || [];
        let res = await find(R, want, new Set([...exclude, ...hist]), onTry);
        if (!res.picks.length && hist.length && !au.cancel) res = await find(R, want, exclude, onTry);
        if (!res.picks.length) { fails.push(`${padLabel(i)} (${res.pool ? `none of the ${res.tried} checked fit` : 'nothing passes the rules'})`); continue; }
        const picks = [];
        for (const pk of res.picks) {
          const added = await importPaths([fullPath(pk.rel)]);
          if (added[0]) { picks.push({ s: added[0], rel: pk.rel }); exclude.add(pk.rel); hist.push(pk.rel); }
        }
        au.hist.set(i, hist.slice(-32));
        if (!picks.length) { fails.push(`${padLabel(i)} (could not read the file)`); continue; }
        busy(`Automatron · ${tag}: setting up the pad…`);
        const { p, log } = await makePad(R, picks, k.pads[i]);
        const L = p.mpce ? p.quads[0].layers[0] : p.layers[0];
        built.set(i, { p, last: { name: picks.map(x => x.s.name).join(' · '), rel: picks[0].rel, pitch: pitchLabel(picks[0].s.buffer), tuned: L.tune || L.fine ? `${sgn(L.tune)} st ${sgn(L.fine)} ct` : '', when: Date.now() } });
        if (log.length) notes.push(`${padLabel(i)}: ${[...new Set(log)].join(', ')}`);
      }
    } catch (e) { console.error(e); toast('Automatron stopped: ' + e.message, true); }
    finally { au.building = false; busy(false); }
    if (built.size) {
      const first = [...built.keys()][0];
      mutate(() => { for (const [i, b] of built) { k.pads[i] = b.p; recipe(i).last = b.last; } ui.pad = first; ui.bank = Math.floor(first / 16); ui.quad = 0; ui.layer = 0; });
      renderLcd(); renderBanks();
    }
    render();
    const msg = [];
    if (built.size) msg.push(built.size === 1 ? `${padLabel([...built.keys()][0])} ← ${[...built.values()][0].last.name}` : `Built ${built.size} pads`);
    if (au.cancel) msg.push('stopped');
    if (fails.length) msg.push(`no match for ${fails.join(', ')}`);
    if (notes.length) msg.push(notes.join(' · '));
    toast(msg.join(' · ') || 'Nothing built', !built.size || fails.length > 0);
    if (built.size === 1) { const i = [...built.keys()][0]; Audio.stopAll(); const h = playPad(i, { quad: 0 }); if (h) setTimeout(() => h.release(), 700); }
  }

  /** Find one match and play it without building anything. */
  async function audition() {
    const R = cur();
    if (!active(R)) { toast('Add a rule first', true); return; }
    if (!libReady()) { toast('Load your Sample Library first: the Automatron searches it.', true); return; }
    if (au.building) return;
    au.building = true; au.cancel = false; busy('Automatron: looking for a match…');
    try {
      const res = await find(R, 1, null, (t, pool) => busy(`Automatron: listening to ${t} of ${pool.toLocaleString()} candidates… (Esc stops)`));
      busy(false);
      if (!res.picks.length) { toast(res.pool ? `None of the ${res.tried} sounds checked fit the pitch / length rules` : 'Nothing in the library passes these rules', true); return; }
      const rel = res.picks[0].rel, b = await decodeRel(rel);
      Audio.stopAll(); Audio.trigger([{ layer: { buffer: b }, gain: 1 }], { velocity: 110, padKey: 'auto', mono: true });
      Tuner.show(b, { name: relBase(rel) });
      toast(`♪ ${relBase(rel)} · ${relDir(rel).split('/').slice(-2).join(' / ')}`);
    } catch (e) { toast('Could not audition: ' + e.message, true); }
    finally { au.building = false; busy(false); }
  }

  /* ================================================================ copy / paste / presets */
  const CLIP_KEY = 'eb.autoClip';
  const clip = () => { try { return JSON.parse(localStorage.getItem(CLIP_KEY) || 'null'); } catch (e) { return null; } };
  const strip = R => { const { last, ...rest } = R; return JSON.parse(JSON.stringify(rest)); };
  function copy() {
    const R = cur(); if (!R) { toast('Nothing to copy: this pad has no recipe', true); return; }
    try { localStorage.setItem(CLIP_KEY, JSON.stringify(strip(R))); } catch (e) {}
    toast(`Copied ${padLabel(au.pad)}'s recipe (${R.rules.flat().length} rules · ${R.actions.length} actions · pad settings)`);
    render();
  }
  const targetsSel = () => [au.pad, ...au.sel].filter((v, n, a) => a.indexOf(v) === n);
  function paste(what = 'all') {
    const c = clip(); if (!c) { toast('Copy a recipe first', true); return; }
    const src = normRecipe(c), dst = targetsSel();
    edit(() => {
      for (const i of dst) {
        const R = ensureRecipe(i), cp = JSON.parse(JSON.stringify(src));
        if (what === 'all' || what === 'rules') R.rules = cp.rules;
        if (what === 'all' || what === 'actions') R.actions = cp.actions;
        if (what === 'all') { R.pad = cp.pad; R.per = cp.per; }
      }
    });
    toast(`Pasted ${what === 'all' ? 'recipe' : what} to ${dst.length === 1 ? padLabel(dst[0]) : dst.length + ' pads'}`);
  }
  function applyPreset(n) {
    const pr = PRESETS[n]; if (!pr) return;
    const dst = targetsSel(), hasAny = dst.some(i => active(recipe(i)) || (recipe(i) && recipe(i).actions.length));
    if (hasAny && !confirm(`Replace the recipe on ${dst.length === 1 ? padLabel(dst[0]) : dst.length + ' pads'} with “${pr.name}”?`)) return;
    const tk = keyOf();                                      // presets aim at the target pitch when one is set
    edit(() => { for (const i of dst) { const m = pr.make(); const d = newRecipe(); const R = autoOf()[i] = normRecipe({ ...d, ...m, pad: { ...d.pad, ...m.pad } }); if (tk) snapNotes(R, tk); } });
    toast(`${pr.name} → ${dst.length === 1 ? padLabel(dst[0]) : dst.length + ' pads'}. ${pr.note}`);
  }

  /* ================================================================ plain-English summary */
  const q_ = s => `“${s}”`;
  function sayRule(r) {
    const v = r.v, no = r.op === 'not';
    switch (r.f) {
      case 'type': return `${no ? 'not ' : ''}${v}`;
      case 'pitch': { const any = noteIndex(v) < 0;
        if (any) return no ? 'with no clear pitch' : 'with a clear pitch';
        return r.op === 'near1' || r.op === 'near2' ? `pitched within ${r.op === 'near1' ? 1 : 2} st of ${v}${degOf(v, true)}` : `${no ? 'not ' : ''}pitched ${v}${degOf(v, true)}`; }
      case 'folder': return r.op === 'is' ? `in a folder named ${q_(v)}` : `${r.op === 'nothas' ? 'not ' : ''}in a folder containing ${q_(v)}`;
      case 'name': return r.op === 'starts' ? `named ${q_(v + '…')}` : `${r.op === 'nothas' ? 'not ' : ''}named like ${q_(v)}`;
      case 'pack': return `${no ? 'not ' : ''}from ${q_(v)}`;
      case 'ext': return `${no ? 'not ' : ''}a ${(EXTS.find(e => e[0] === v) || [, v])[1]} file`;
      case 'length': return `${r.op === 'gt' ? 'longer' : 'shorter'} than ${v} s`;
      case 'hits': return r.op === 'gt' ? `with at least ${v} hits` : `with fewer than ${v} hits`;
    }
    return '';
  }
  function summaryHtml(R) {
    if (!R || !active(R)) return '';
    const groups = R.rules.map(g => g.filter(r => !blank(r)).map(sayRule).map(esc).join(' <i>or</i> ')).filter(Boolean);
    const mp = R.pad.mpce;
    const what = mp ? (R.per === 'quad' ? 'four different sounds (one per corner)' : 'a sound for all four corners') : 'a sound';
    const acts = R.actions.map(A => `<li>${esc(qSay(A, mp) + ACTS[A.type].say(A))}</li>`).join('');
    const pad = [R.pad.oneShot ? 'one shot' : 'note on', R.pad.mono ? 'mono' : 'poly', R.pad.muteGroup ? `mute group ${R.pad.muteGroup}` : '', mp && R.pad.xy === 'morph' ? 'XY morph' : ''].filter(Boolean).join(', ');
    return `<b>${esc(padLabel(au.pad))} will</b> find ${what} that is ${groups.join(', <i>and</i> ')}.${acts ? `<ol>${acts}</ol>` : ' '}<span class="au-sumpad">Then: ${esc(pad)}${R.pad.color ? ` <i class="au-dot" style="background:${R.pad.color}"></i>` : ''}.</span>`;
  }
  const shortRule = r => {
    if (blank(r)) return '';
    const v = r.v;
    switch (r.f) {
      case 'type': return (r.op === 'not' ? 'not ' : '') + v;
      case 'pitch': return (r.op === 'not' ? 'not ' : '') + (noteIndex(v) < 0 ? '♪' : v) + (r.op === 'near1' ? '±1' : r.op === 'near2' ? '±2' : '');
      case 'folder': return (r.op === 'nothas' ? '!' : '') + '/' + v;
      case 'name': return (r.op === 'nothas' ? '!' : '') + '“' + v + '”';
      case 'pack': return (r.op === 'not' ? 'not ' : '') + v;
      case 'ext': return '.' + v;
      case 'length': return (r.op === 'gt' ? '>' : '<') + v + 's';
      case 'hits': return (r.op === 'gt' ? '≥' : '<') + v + ' hits';
    }
    return '';
  };
  const summary = R => R.rules.map(g => g.map(shortRule).filter(Boolean).join(' / ')).filter(Boolean).join(' · ');

  /* ================================================================ rendering */
  const el = id => document.getElementById(id);
  function renderGrid() {
    const g = el('auGrid'); if (!g) return;
    const k = kit(), html = [];
    for (const row of GRID_ROWS) for (const slot of row) {
      const i = au.bank * 16 + slot, R = recipe(i), on = active(R), sel = i === au.pad, msel = au.sel.has(i);
      const built = padUsed(k.pads[i]);
      const color = R && R.pad.color ? ` custom" style="--pc:${R.pad.color}` : '';
      html.push(`<div class="au-pad ${on ? 'set' : R ? 'part' : ''} ${sel ? 'sel' : ''} ${msel ? 'msel' : ''}${color}" data-ai="${i}" draggable="${R ? 'true' : 'false'}" title="${R ? esc(summary(R)) : 'Click to give this pad a recipe'}">
        <span class="pad-lbl">${padLabel(i)}</span>${R && R.pad.mpce ? '<span class="au-mp">MPCe</span>' : ''}
        ${R ? `<span class="au-sum">${esc(R.pad.name || summary(R) || 'No rules yet')}</span>
        <span class="au-cnt">${R.rules.flat().length}R · ${R.actions.length}A${built && R.last ? ' · <b>✓</b>' : ''}</span>${on ? `<button class="au-dice" data-adice="${i}" title="Roll: build ${padLabel(i)} again with a new random sound">🎲</button>` : ''}` : '<span class="au-sum dim">+</span>'}
      </div>`);
    }
    g.innerHTML = html.join('');
    el('auBanks').innerHTML = [...BANKS].map((b, n) => `<button class="bank ${n === au.bank ? 'on' : ''} ${autoOf().slice(n * 16, n * 16 + 16).some(active) ? 'used' : ''}" data-abank="${n}">${b}</button>`).join('');
    const nSel = au.sel.size + 1;
    el('auBuildPad').textContent = nSel > 1 ? `▶ Build ${nSel} pads` : `▶ Build ${padLabel(au.pad)}`;
    el('auStatus').innerHTML = libReady() ? `${autoOf().filter(active).length} recipe(s) in this kit · searching ${lib().rel.length.toLocaleString()} files · ⇧-click pads to select several`
      : '<span style="color:var(--amber)">Load the Sample Library (⌕ panel) to build: the Automatron searches it.</span>';
  }

  const opt = (v, t, on) => `<option value="${esc(v)}" ${String(on) === String(v) ? 'selected' : ''}>${esc(t)}</option>`;
  const typeOptions = v => Categorize.GROUPS.map(([g, list]) => `<optgroup label="${esc(g)}">${list.map(c => opt(c, c, v)).join('')}</optgroup>`).join('');
  const noteOptions = (v, any, deg = true) => (any ? opt('', 'any clear pitch', v) : '') + NOTES.map(n => opt(n, (n === 'Db' ? 'Db / C#' : n === 'Eb' ? 'Eb / D#' : n === 'Gb' ? 'Gb / F#' : n === 'Ab' ? 'Ab / G#' : n === 'Bb' ? 'Bb / A#' : n) + (deg ? degOf(n) : ''), NOTE_ALIASES[v] || v)).join('');
  function valueWidget(r, path) {
    const a = `data-rv="${path}"`;
    switch (r.f) {
      case 'type': return `<select ${a}>${typeOptions(r.v)}</select>`;
      case 'pitch': return `<select ${a}>${noteOptions(r.v, true)}</select>`;
      case 'ext': return `<select ${a}>${EXTS.map(([e, t]) => opt(e, t, r.v)).join('')}</select>`;
      case 'pack': {
        if (!libReady()) return `<input ${a} value="${esc(r.v)}" placeholder="Pack name">`;
        const packs = [...lib().packs].sort((x, y) => x.localeCompare(y, undefined, { numeric: true }));
        return `<select ${a}>${opt('', '(choose a pack)', r.v)}${packs.map(p => opt(p, p, r.v)).join('')}</select>`;
      }
      case 'length': return `<span class="au-num"><input type="number" ${a} min="0" step="0.05" value="${esc(r.v)}"><i>sec</i></span>`;
      case 'hits': return `<span class="au-num"><input type="number" ${a} min="1" step="1" value="${esc(r.v)}"><i>hits</i></span>`;
      case 'folder': return `<input ${a} list="auFolders" value="${esc(r.v)}" placeholder="folder name (empty = ignored)" spellcheck="false">`;
      default: return `<input ${a} value="${esc(r.v)}" placeholder="text (empty = ignored)" spellcheck="false">`;
    }
  }
  const fieldSelect = (attr, v) => `<select ${attr}>${Object.entries(FIELDS).map(([f, d]) => opt(f, d.label, v)).join('')}</select>`;
  function rulesHtml(R) {
    const add = `<select class="au-add" data-addrule><option value="">+ Add rule…</option>${Object.entries(FIELDS).map(([f, d]) => `<option value="${f}">${esc(d.label)}</option>`).join('')}</select>`;
    if (!R || !R.rules.length) return `<p class="note">Rules say which sounds in your Sample Library this pad may use. Start with <b>Drum type</b>, then narrow it down with <b>Pitch</b>, <b>Folder</b>… or pick a <b>preset</b> above.</p><div class="lyr-actions">${add}</div>`;
    return R.rules.map((g, gi) => `${gi ? '<div class="au-and">and</div>' : ''}<div class="au-group">${g.map((r, ri) => `
      ${ri ? '<div class="au-or">or</div>' : ''}<div class="au-rule ${blank(r) ? 'blank' : ''}" title="${esc(FIELDS[r.f].hint)}">
        ${fieldSelect(`data-rf="${gi}.${ri}"`, r.f)}
        <select data-rop="${gi}.${ri}">${FIELDS[r.f].ops.map(([o, t]) => opt(o, t, r.op)).join('')}</select>
        ${valueWidget(r, `${gi}.${ri}`)}
        <button class="play" data-rdel="${gi}.${ri}" title="Remove rule">✕</button></div>`).join('')}
      <button class="btn tiny au-addor" data-addor="${gi}" title="Another option for this group: any one of them may match">+ or</button></div>`).join('')
      + `<div class="lyr-actions">${add}</div>`;
  }
  const artOptions = v => opt('off', 'Off — plain hit', v) + opt('rand', '🎲 Random (any)', v)
    + `<optgroup label="Random from a group">${ART_GROUPS.map(g => opt('g:' + g, '🎲 Random · ' + g, v)).join('')}</optgroup>`
    + ART_GROUPS.map(g => `<optgroup label="${esc(g)}">${ARTS.filter(a => a.group === g).map(a => opt(a.id, a.name + (a.looped ? ' ⟳' : ''), v)).join('')}</optgroup>`).join('');
  /** Corner picker laid out like the pad: TL TR / BL BR, plus All. */
  function quadPicker(A, ai) {
    const l = qList(A.q), all = l.length === 4;
    const b = n => `<button class="${!all && l.includes(n) ? 'on' : ''}" data-aq="${ai}.${n}" title="${QNAMES[n]} (corner ${QNUM[n]})">${QNUM[n]}</button>`;
    return `<span class="au-qp" title="Which corners (click to toggle)"><button class="all ${all ? 'on' : ''}" data-aq="${ai}.all">All</button><span class="au-q4">${b(2)}${b(3)}${b(0)}${b(1)}</span></span>`;
  }
  function paramHtml(A, ai, p) {
    const a = `data-ap="${ai}.${p.k}"`, lab = p.label ? `<span>${esc(p.label)}</span>` : '';
    switch (p.kind) {
      case 'seg': return `<span class="au-p">${lab}<span class="seg mini" ${a}>${p.opts.map(([v, t]) => `<button data-v="${v}" class="${String(A[p.k]) === String(v) ? 'on' : ''}">${t}</button>`).join('')}</span></span>`;
      case 'note': return `<span class="au-p">${lab}<select ${a}>${noteOptions(A[p.k], false)}</select></span>`;
      case 'art': return `<span class="au-p grow"><select ${a}>${artOptions(A[p.k])}</select></span>`;
      case 'text': return `<span class="au-p">${lab}<input class="au-text" ${a} value="${esc(A[p.k])}" placeholder="${esc(p.ph || '')}" spellcheck="false"></span>`;
      case 'filt': return `<span class="au-p">${lab}<select ${a}>${FILTER_TYPES.map((t, n) => n ? opt(n, t, A[p.k]) : '').join('')}</select></span>`;
      default: return `<span class="au-p">${lab}<span class="au-num"><input type="number" ${a} min="${p.min}" max="${p.max}" step="${p.step}" value="${esc(A[p.k])}">${p.unit ? `<i>${p.unit}</i>` : ''}</span></span>`;
    }
  }
  function actionsHtml(R) {
    const mp = !R || R.pad.mpce;
    const rows = (R ? R.actions : []).map((A, ai) => {
      const d = ACTS[A.type], off = d.mpce && !mp;
      return `<div class="au-act ${off ? 'off' : ''}" title="${esc(d.hint || '')}">
        <span class="au-n">${ai + 1}</span>
        <select class="au-type" data-at="${ai}">${actOptions(A.type)}</select>
        <span class="au-mv"><button class="play" data-amv="${ai}.-1" title="Move up" ${ai ? '' : 'disabled'}>↑</button><button class="play" data-amv="${ai}.1" title="Move down" ${ai < R.actions.length - 1 ? '' : 'disabled'}>↓</button><button class="play" data-adel="${ai}" title="Remove action">✕</button></span>
        <span class="au-ap">${d.q && mp ? quadPicker(A, ai) : ''}${d.params.filter(p => !p.show || p.show(A)).map(p => paramHtml(A, ai, p)).join('')}${!d.q && mp && !off ? '<span class="au-whole">whole pad</span>' : ''}${off ? '<span class="au-whole">MPCe pads only: skipped</span>' : ''}</span></div>`;
    }).join('');
    return (rows || `<p class="note">No actions yet: the sample goes on the pad untouched. Try <b>Snap start to zero crossing</b>, <b>Articulation</b> or <b>Tune to note</b>.</p>`)
      + `<div class="lyr-actions"><select class="au-add" data-addact><option value="">+ Add action…</option>${actOptions(null)}</select></div>`;
  }
  const actOptions = v => ACT_GROUPS.map(g => `<optgroup label="${esc(g)}">${Object.entries(ACTS).filter(([, d]) => d.group === g).map(([t, d]) => opt(t, d.label, v)).join('')}</optgroup>`).join('');
  function padHtml(R) {
    const Pd = R ? R.pad : newRecipe().pad;
    const mg = `<select data-pp="muteGroup">${['Off', ...Array.from({ length: 16 }, (_, n) => 'Group ' + (n + 1))].map((t, n) => opt(n, t, Pd.muteGroup)).join('')}</select>`;
    return `<div class="mpce-toggle ${Pd.mpce ? 'on' : ''}" data-ppmpce><div><b>MPCe Expressive pad</b><small>${Pd.mpce ? '4 corners: actions can target each one' : 'Standard pad: one sound'}</small></div><span class="switch"></span></div>
      ${Pd.mpce ? `<div class="row"><span class="lbl">Samples</span><div class="seg v" data-pseg="per"><button data-v="pad" class="${R && R.per === 'quad' ? '' : 'on'}">Same on all 4</button><button data-v="quad" class="${R && R.per === 'quad' ? 'on' : ''}">A different one per corner</button></div></div>
      <div class="row"><span class="lbl">XY mode</span><div class="seg v" data-pseg="xy"><button data-v="snap" class="${Pd.xy !== 'morph' ? 'on' : ''}">Snap to quadrant</button><button data-v="morph" class="${Pd.xy === 'morph' ? 'on' : ''}">Morph (blend)</button></div></div>` : ''}
      <div class="row"><span class="lbl">Trigger</span><div class="seg" data-pseg="oneShot"><button data-v="1" class="${Pd.oneShot ? 'on' : ''}">One Shot</button><button data-v="0" class="${Pd.oneShot ? '' : 'on'}">Note On</button></div>
        <label class="chk" style="margin:0"><input type="checkbox" data-ppmono ${Pd.mono ? 'checked' : ''}>Mono</label></div>
      <div class="row"><span class="lbl">Mute group</span>${mg}</div>
      <div class="row"><span class="lbl">Pad colour</span><div class="swatches">
        <button class="sw auto ${Pd.color ? '' : 'on'}" data-pcolor="" title="Automatic"></button>
        ${PAD_COLORS.map(c => `<button class="sw ${Pd.color === c ? 'on' : ''}" data-pcolor="${c}" style="background:${c}" title="${c}"></button>`).join('')}
        <label class="sw custom-sw ${Pd.color && !PAD_COLORS.includes(Pd.color) ? 'on' : ''}" title="Custom colour" style="${Pd.color && !PAD_COLORS.includes(Pd.color) ? `background:${Pd.color}` : ''}"><input type="color" data-pcustom value="${Pd.color || '#ff3b30'}">+</label>
      </div></div>
      <p class="note">Amp envelope, filter and X/Y expression are <b>Actions</b> (they apply to the whole pad).</p>`;
  }
  function warnings(R) {
    if (!R) return '';
    const w = [];
    if (onlyAudio(R)) w.push('Only pitch / length rules: it will listen through your whole library at random. Add a <b>Drum type</b> or <b>Folder</b> rule to make it fast.');
    if (R.rules.some(g => g.some(blank))) w.push('Empty text rules are ignored.');
    const tn = R.actions.filter(a => a.type === 'tuneNote');
    if (tn.length && !R.rules.some(g => g.some(r => r.f === 'pitch'))) w.push(`Tip: add a <b>Pitch</b> rule (e.g. within ±1 st of ${esc(tn[0].v)}) so it picks sounds that only need a small tune.`);
    if (R.actions.some(a => a.type === 'filtEnv') && !R.actions.some(a => a.type === 'filter')) w.push('Filter envelope does nothing without a <b>Filter</b> action.');
    if (!R.pad.oneShot && R.actions.some(a => a.type === 'amp' && a.ad)) {} // fine
    if (R.pad.oneShot && R.actions.some(a => a.type === 'amp' && !a.ad && +a.release > 0)) w.push('Release only works in <b>Note On</b> mode.');
    return w.map(x => `<p class="note warn">${x}</p>`).join('');
  }
  function renderSummary() { const s = el('auSummary'); if (s) { const h = summaryHtml(cur()); s.innerHTML = h; s.hidden = !h; } }
  function renderEdit() {
    const box = el('auEdit'); if (!box) return;
    const i = au.pad, R = cur(), c = clip(), multi = au.sel.size;
    const L = R && R.last;
    box.innerHTML = `
      <div class="d-head mpce"><span class="pid">${padLabel(i)}</span><input data-pname placeholder="Pad name (blank = the sample’s name)" value="${esc(R ? R.pad.name : '')}" spellcheck="false">
        <button class="play" data-aplay title="Play the built pad">▶</button></div>
      ${multi ? `<p class="note warn">${multi + 1} pads selected. Paste and presets go to all of them; edits below change ${padLabel(i)} only.</p>` : ''}
      <div class="lyr-actions au-clip">
        <select class="au-add" data-preset title="Fill this pad (or the selected pads) with a ready-made recipe"><option value="">★ Start from a preset…</option>${PRESETS.map((p, n) => `<option value="${n}">${esc(p.name)}</option>`).join('')}</select>
        <button class="btn tiny" data-acopy ${R ? '' : 'disabled'} title="Copy rules, actions and pad settings (⌘C)">Copy</button>
        <button class="btn tiny" data-apaste="all" ${c ? '' : 'disabled'} title="Paste the copied recipe onto the selected pad(s) (⌘V)">Paste</button>
        <button class="btn tiny" data-apaste="rules" ${c ? '' : 'disabled'} title="⌘⌥V">Paste rules</button>
        <button class="btn tiny" data-apaste="actions" ${c ? '' : 'disabled'} title="⌘⇧V">Paste actions</button>
        <button class="btn tiny" data-aclear ${R ? '' : 'disabled'}>Clear</button>
      </div>
      <div class="au-summary" id="auSummary" hidden></div>
      <div class="sect au-rules"><h3>Rules <span class="tag">how to find a sample</span></h3>
        ${rulesHtml(R)}
        <p class="note" id="auMatch"></p>${warnings(R)}
        ${active(R) ? `<div class="lyr-actions"><button class="btn tiny" data-audition title="Find one match and play it, without building">♪ Audition a match</button></div>` : ''}</div>
      <div class="sect violet au-actions"><h3>Actions <span class="tag">once it’s on the pad · in order</span></h3>${actionsHtml(R)}</div>
      <div class="sect"><h3>Pad</h3>${padHtml(R)}</div>
      ${L ? `<div class="sect au-last"><h3>Last build</h3><div class="au-lastname">${esc(L.name)}</div><p class="note">${esc(L.rel || '')}${L.pitch ? ` · ${esc(L.pitch)}` : ''}${L.tuned ? ` · tuned ${esc(L.tuned)}` : ''}</p>
        <div class="lyr-actions"><button class="btn tiny" data-reroll title="Build this pad again with a different sound">🎲 Re-roll</button></div></div>` : ''}`;
    renderSummary(); scheduleCount(0);
  }
  function render() { autoOf(); au.pad = clamp(au.pad, 0, 127); renderKey(); renderGrid(); renderEdit(); renderFolders(); renderImport(); }

  /* ================================================================ load a bank's rules from another project */
  // imp: { path, name, kits: [{ name, auto, key }], kit, from, into } while the panel is open; null when closed.
  let imp = null;
  const bankCount = (auto, b) => (auto || []).slice(b * 16, b * 16 + 16).filter(r => r && ((r.rules || []).length || (r.actions || []).length)).length;
  const bankUsed = (auto, b) => bankCount(auto, b) > 0;
  /** Reads kits' recipes from an .ebproj folder, its project.json, or a bare JSON of recipes ({ auto: [...] } or [...]). */
  async function readRecipeFile(path) {
    let text;
    if (/\.json$/i.test(path)) text = await bridge('readText', { path });
    else text = await bridge('readText', { path: path.replace(/\/$/, '') + '/project.json' });
    const j = JSON.parse(text);
    const one = (auto, name, key) => ({ name, auto: Array.from({ length: 128 }, (_, i) => (auto || [])[i] || null), key: key || '' });
    if (Array.isArray(j)) return [one(j, 'Recipes')];
    if (j && Array.isArray(j.kits)) return j.kits.map((k, n) => one(k.auto, k.name || `Kit ${n + 1}`, k.autoKey));
    if (j && Array.isArray(j.auto)) return [one(j.auto, j.name || 'Recipes', j.autoKey)];
    throw new Error('No Automatron recipes found in that file');
  }
  async function impPick() {
    let path;
    try { path = await bridge('pickProjectToOpen'); } catch (e) { toast(e.message, true); return; }
    if (!path) return;
    try {
      const kits = await readRecipeFile(path);
      const kit = Math.max(0, kits.findIndex(k => k.auto.some(Boolean)));
      const used = [...BANKS].map((_, b) => bankUsed(kits[kit].auto, b));
      imp = { ...imp, path, name: path.split('/').filter(Boolean).pop(), kits, kit, from: used[imp.from] ? imp.from : Math.max(0, used.indexOf(true)) };
      renderImport();
    } catch (e) { toast('Could not read rules: ' + e.message, true); }
  }
  function impLoad() {
    if (!imp || !imp.kits) return;
    const src = imp.kits[imp.kit], from = imp.from, into = imp.into;
    const n = bankCount(src.auto, from);
    if (!n) { toast(`Bank ${BANKS[from]} in that file has no recipes`, true); return; }
    const a = autoOf();
    // Notes aim at this kit's target pitch; with none set yet, the kit takes the source's.
    const tk = keyOf(), sk = NOTE_ALIASES[src.key] || src.key;
    edit(() => {
      for (let s = 0; s < 16; s++) {
        const r = src.auto[from * 16 + s];
        if (!r) { a[into * 16 + s] = null; continue; }
        const { last, ...rest } = r, R = normRecipe(JSON.parse(JSON.stringify(rest)));
        if (tk) snapNotes(R, tk);
        a[into * 16 + s] = R;
      }
      if (!tk && noteIndex(sk) >= 0) kit().autoKey = sk;
      au.bank = into; au.pad = into * 16; au.sel.clear();
    });
    toast(`Loaded ${n} recipe${n === 1 ? '' : 's'}: bank ${BANKS[from]} of “${imp.name}” → bank ${BANKS[into]}${tk ? ` (notes aim at ${tk})` : ''}`);
    imp = null; renderImport();
  }
  function renderImport() {
    const box = el('auImport'); if (!box) return;
    const b = el('auImportBtn'); if (b) b.classList.toggle('on', !!imp);
    box.hidden = !imp; if (!imp) { box.innerHTML = ''; return; }
    const src = imp.kits && imp.kits[imp.kit], here = autoOf();
    const banks = (attr, on, auto, dis) => `<span class="banks">${[...BANKS].map((c, n) => `<button class="bank ${n === on ? 'on' : ''} ${bankUsed(auto, n) ? 'used' : ''}" ${attr}="${n}" ${dis && !bankUsed(auto, n) ? 'disabled' : ''} title="${bankCount(auto, n)} recipe(s)">${c}</button>`).join('')}</span>`;
    const n = src ? bankCount(src.auto, imp.from) : 0, hn = bankCount(here, imp.into);
    box.innerHTML = `<h3>Load bank rules <span class="tag">rules, actions and pad settings</span></h3>
      <div class="au-imp-row"><span>Into</span>${banks('data-iinto', imp.into, here)}</div>
      <div class="au-imp-row"><span>From file</span><button class="btn tiny" data-ipick>Choose project…</button><span class="au-imp-file" title="${esc(imp.path || '')}">${esc(imp.name || 'an .ebproj project or a project.json')}</span></div>
      ${src && imp.kits.length > 1 ? `<div class="au-imp-row"><span>Kit</span><select data-ikit>${imp.kits.map((k, i) => opt(i, k.name, imp.kit)).join('')}</select></div>` : ''}
      ${src ? `<div class="au-imp-row"><span>From bank</span>${banks('data-ifrom', imp.from, src.auto, true)}</div>` : ''}
      <div class="au-imp-row"><span></span>
        <button class="btn small primary" data-iload ${n ? '' : 'disabled'}>Load ${src ? `${BANKS[imp.from]} → ${BANKS[imp.into]}` : ''}</button>
        <button class="btn small" data-icancel>Cancel</button>
        <span class="au-imp-file">${src ? `${n} recipe${n === 1 ? '' : 's'}${hn ? ` · replaces all 16 slots in bank ${BANKS[imp.into]} (${hn} in use)` : ''}${keyOf() ? ` · notes aim at ${keyOf()}` : ''}` : ''}</span></div>`;
  }
  function bindImport() {
    el('auImportBtn').addEventListener('click', () => { imp = imp ? null : { into: au.bank, from: 0 }; renderImport(); });
    el('auImport').addEventListener('click', e => {
      const t = e.target, at = s => t.closest(s);
      const bi = at('[data-iinto]'); if (bi) { imp.into = +bi.dataset.iinto; renderImport(); return; }
      const bf = at('[data-ifrom]'); if (bf) { imp.from = +bf.dataset.ifrom; renderImport(); return; }
      if (at('[data-ipick]')) { impPick(); return; }
      if (at('[data-iload]')) { impLoad(); return; }
      if (at('[data-icancel]')) { imp = null; renderImport(); }
    });
    el('auImport').addEventListener('change', e => {
      if (e.target.dataset.ikit === undefined) return;
      imp.kit = +e.target.value; const u = [...BANKS].map((_, b) => bankUsed(imp.kits[imp.kit].auto, b));
      if (!u[imp.from]) imp.from = Math.max(0, u.indexOf(true)); renderImport();
    });
  }

  /* live "how many sounds pass" line */
  let countT = 0;
  function scheduleCount(ms = 150) { clearTimeout(countT); countT = setTimeout(updateCount, ms); }
  function updateCount() {
    const m = el('auMatch'); if (!m) return;
    const R = cur();
    if (!active(R)) { m.textContent = ''; return; }
    if (!libReady()) { m.textContent = 'Load the Sample Library to see how many sounds match.'; return; }
    const n = candidates(R).length;
    m.innerHTML = n ? `<b>${n.toLocaleString()}</b> sound${n > 1 ? 's' : ''} ${needsAudio(R) ? `pass the name / folder / type rules. ${(l => l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1].toLowerCase() + ' are' : l[0] + ' is')([...new Set(R.rules.flat().filter(r => !FIELDS[r.f].cheap).map(r => FIELDS[r.f].label))].map((x, n) => n ? x.toLowerCase() : x))} checked by listening, when building.` : `match. Build picks one at random.`}`
      : `<span style="color:var(--amber)">No sound in the library passes these rules.</span>`;
  }
  /* folder suggestions for the Folder rule */
  let foldersFor = null;
  function renderFolders() {
    const st = lib(); if (!libReady() || foldersFor === st.rel) return;
    foldersFor = st.rel;
    const n = new Map();
    for (const rel of st.rel) for (const seg of relDir(rel).split('/')) if (seg) n.set(seg, (n.get(seg) || 0) + 1);
    const top = [...n].sort((a, b) => b[1] - a[1]).slice(0, 3000).map(([s]) => s).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    el('auFolders').innerHTML = top.map(s => `<option value="${esc(s)}">`).join('');
  }

  /* ================================================================ events */
  const path2 = s => s.split('.').map(Number);
  /** Smart defaults: a new Pitch rule takes the note a Tune-to-note action aims at, and vice versa. */
  function smartRule(R, f) {
    const r = newRule(f);
    if (f === 'pitch') { const t = R.actions.find(a => a.type === 'tuneNote'); if (t) { r.v = t.v; r.op = 'near1'; } else if (keyOf()) { r.v = keyOf(); r.op = 'near1'; } }
    if (f === 'type' && R.rules.some(g => g.some(x => x.f === 'type'))) r.op = 'not';
    return r;
  }
  function smartAction(R, type) {
    const A = newAction(type);
    if (type === 'tuneNote') { const p = R.rules.flat().find(r => r.f === 'pitch' && noteIndex(r.v) >= 0); if (p) A.v = NOTE_ALIASES[p.v] || p.v; else if (keyOf()) A.v = keyOf(); }
    if (ACTS[type].q && R.pad.mpce && type === 'art') {       // next corner without an articulation yet
      const used = new Set(R.actions.filter(a => a.type === 'art').flatMap(a => qList(a.q)));
      if (used.size) A.q = [[1, 2, 3, 0].find(n => !used.has(n)) ?? 1];
    }
    return A;
  }
  function bind() {
    const grid = el('auGrid'), box = el('auEdit');
    document.addEventListener('mousedown', e => { au.focus = !!e.target.closest('#auto'); }, true);

    // pad grid: click selects (and plays the built pad), ⇧-click adds to the selection
    let held = null;
    grid.addEventListener('mousedown', e => {
      const pe = e.target.closest('.au-pad'); if (!pe || e.button !== 0) return;
      const i = +pe.dataset.ai;
      if (e.target.closest('[data-adice]')) { e.preventDefault(); e.stopPropagation(); au.pad = i; au.sel.clear(); build([i], { reroll: true }); return; }
      if (e.shiftKey) { if (i !== au.pad) au.sel.has(i) ? au.sel.delete(i) : au.sel.add(i); renderGrid(); renderEdit(); return; }
      if (i !== au.pad || au.sel.size) { au.pad = i; au.sel.clear(); renderGrid(); renderEdit(); }
      if (padUsed(kit().pads[i])) {
        if (ui.pad !== i) { ui.pad = i; ui.bank = Math.floor(i / 16); renderLcd(); renderBanks(); window.renderGrid(); renderDetail(); renderSeq(); }
        held = playPad(i, { quad: 0 });
      }
    });
    window.addEventListener('mouseup', () => { if (held) { held.release(); held = null; } });
    el('auBanks').addEventListener('click', e => { const b = e.target.closest('[data-abank]'); if (!b) return; au.bank = +b.dataset.abank; au.pad = au.bank * 16 + (au.pad % 16); au.sel.clear(); render(); });
    // drag a recipe onto another pad: swap them (⌥ held: copy)
    grid.addEventListener('dragstart', e => { const pe = e.target.closest('.au-pad'); if (!pe) return; e.dataTransfer.setData('application/x-eb-recipe', pe.dataset.ai); e.dataTransfer.effectAllowed = 'copyMove'; });
    let over = null;
    const clearOver = () => { if (over) over.classList.remove('drop'); over = null; };
    grid.addEventListener('dragover', e => {
      if (!e.dataTransfer.types.includes('application/x-eb-recipe')) return;
      e.preventDefault(); e.dataTransfer.dropEffect = e.altKey ? 'copy' : 'move';
      const pe = e.target.closest('.au-pad'); if (pe !== over) { clearOver(); if (pe) { pe.classList.add('drop'); over = pe; } }
    });
    grid.addEventListener('dragleave', e => { if (!grid.contains(e.relatedTarget)) clearOver(); });
    grid.addEventListener('drop', e => {
      if (!e.dataTransfer.types.includes('application/x-eb-recipe')) return;
      e.preventDefault(); clearOver();
      const pe = e.target.closest('.au-pad'); if (!pe) return;
      const from = +e.dataTransfer.getData('application/x-eb-recipe'), to = +pe.dataset.ai; if (from === to) return;
      const a = autoOf();
      edit(() => { if (e.altKey) a[to] = normRecipe(strip(recipe(from))); else [a[from], a[to]] = [a[to], a[from]]; au.pad = to; au.sel.clear(); });
      toast(e.altKey ? `Copied ${padLabel(from)}'s recipe to ${padLabel(to)}` : `Swapped ${padLabel(from)} and ${padLabel(to)}`);
    });

    // toolbar
    el('auBuildPad').addEventListener('click', () => build(targetsSel()));
    el('auBuildBank').addEventListener('click', () => build(Array.from({ length: 16 }, (_, n) => au.bank * 16 + n)));
    el('auBuildKit').addEventListener('click', () => build(Array.from({ length: 128 }, (_, n) => n)));
    el('auKey').addEventListener('change', e => setKey(e.target.value));

    // editor: typing (no re-render so the caret stays put)
    box.addEventListener('input', e => {
      const t = e.target, R = () => ensureRecipe(au.pad);
      if (t.dataset.pname !== undefined) { edit(() => { R().pad.name = t.value; }, { full: false }); return; }
      if (t.dataset.pcustom !== undefined) { edit(() => { R().pad.color = t.value; }, { full: false }); const l = t.closest('.custom-sw'); if (l) l.style.background = t.value; return; }
      if (t.dataset.rv && t.tagName === 'INPUT') { const [g, r] = path2(t.dataset.rv); edit(() => { R().rules[g][r].v = t.type === 'number' ? (parseFloat(t.value) || 0) : t.value; }, { full: false }); return; }
      if (t.dataset.ap && t.tagName === 'INPUT') {
        const [ai, k] = t.dataset.ap.split('.');
        if (t.classList.contains('au-text')) { edit(() => { R().actions[+ai][k] = t.value; }, { full: false }); return; }
        const v = parseFloat(t.value); if (isFinite(v)) edit(() => { R().actions[+ai][k] = v; }, { full: false });
      }
    });
    box.addEventListener('change', e => {
      const t = e.target, R = () => ensureRecipe(au.pad);
      if (t.dataset.pcustom !== undefined) { render(); return; }
      if (t.dataset.preset !== undefined) { if (t.value !== '') applyPreset(+t.value); else render(); return; }
      if (t.dataset.addrule !== undefined) { if (t.value) edit(() => { R().rules.push([smartRule(R(), t.value)]); }); return; }
      if (t.dataset.rf) { const [g, r] = path2(t.dataset.rf); edit(() => { R().rules[g][r] = smartRule(R(), t.value); }); return; }
      if (t.dataset.rop) { const [g, r] = path2(t.dataset.rop); edit(() => { R().rules[g][r].op = t.value; }); return; }
      if (t.dataset.rv && t.tagName === 'SELECT') { const [g, r] = path2(t.dataset.rv); edit(() => { R().rules[g][r].v = t.value; }); return; }
      if (t.dataset.at) { const ai = +t.dataset.at; edit(() => { const old = R().actions[ai]; R().actions[ai] = { ...smartAction(R(), t.value), q: old.q }; }); return; }
      if (t.dataset.ap && t.tagName === 'SELECT') { const [ai, k] = t.dataset.ap.split('.'); edit(() => { R().actions[+ai][k] = k === 't' ? +t.value : (/^\d+$/.test(t.value) && k === 'v' && R().actions[+ai].type === 'art' ? +t.value : t.value); }); return; }
      if (t.dataset.ap) { const [ai, k] = t.dataset.ap.split('.'), A = R().actions[+ai], p = ACTS[A.type].params.find(x => x.k === k); if (p && p.kind === 'text') { render(); return; } if (p) edit(() => { A[k] = clamp(+A[k] || 0, p.min, p.max); }); return; }
      if (t.dataset.addact !== undefined) { if (t.value) edit(() => { R().actions.push(smartAction(R(), t.value)); }); return; }
      if (t.dataset.pp) { edit(() => { R().pad[t.dataset.pp] = parseInt(t.value, 10) || 0; }); return; }
      if (t.dataset.ppmono !== undefined) { edit(() => { R().pad.mono = t.checked; }); return; }
      if (t.dataset.pname !== undefined || t.dataset.rv) renderGrid();
    });
    box.addEventListener('click', e => {
      const t = e.target, R = () => ensureRecipe(au.pad), at = s => t.closest(s);
      const ao = at('[data-addor]'); if (ao) { const g = +ao.dataset.addor; edit(() => { const grp = R().rules[g], last = grp[grp.length - 1]; grp.push({ ...newRule(last.f), op: last.op }); }); return; }
      const rd = at('[data-rdel]'); if (rd) { const [g, r] = path2(rd.dataset.rdel); edit(() => { const grp = R().rules[g]; grp.splice(r, 1); if (!grp.length) R().rules.splice(g, 1); }); return; }
      const mv = at('[data-amv]'); if (mv) { const [ai, d] = path2(mv.dataset.amv), A = R().actions, j = ai + d; if (j >= 0 && j < A.length) edit(() => { [A[ai], A[j]] = [A[j], A[ai]]; }); return; }
      const ad = at('[data-adel]'); if (ad) { edit(() => { R().actions.splice(+ad.dataset.adel, 1); }); return; }
      const aq = at('[data-aq]'); if (aq) {
        const [ai, n] = aq.dataset.aq.split('.'), A = R().actions[+ai];
        edit(() => {
          if (n === 'all') { A.q = 'all'; return; }
          const l = qList(A.q), k = +n, set = l.length === 4 ? [k] : l.includes(k) ? l.filter(x => x !== k) : [...l, k].sort();
          A.q = !set.length || set.length === 4 ? 'all' : set;
        });
        return;
      }
      const as = at('[data-ap] button'); if (as) {
        const [ai, k] = as.parentElement.dataset.ap.split('.'), A = R().actions[+ai], p = ACTS[A.type].params.find(x => x.k === k);
        const v = p.opts.find(o => String(o[0]) === as.dataset.v)[0];
        edit(() => { A[k] = v; }); return;
      }
      if (at('[data-ppmpce]')) { edit(() => { R().pad.mpce = !R().pad.mpce; }); return; }
      const ps = at('[data-pseg] button'); if (ps) {
        const k = ps.parentElement.dataset.pseg, v = ps.dataset.v;
        edit(() => { if (k === 'per') R().per = v; else if (k === 'oneShot') R().pad.oneShot = v === '1'; else R().pad[k] = v; }); return;
      }
      const sw = at('[data-pcolor]'); if (sw) { edit(() => { R().pad.color = sw.dataset.pcolor || null; }); return; }
      if (at('[data-acopy]')) { copy(); return; }
      const pa = at('[data-apaste]'); if (pa) { paste(pa.dataset.apaste); return; }
      if (at('[data-aclear]')) { if (confirm(`Clear ${padLabel(au.pad)}'s recipe? (The built pad in the kit stays.)`)) edit(() => { autoOf()[au.pad] = null; }); return; }
      if (at('[data-audition]')) { audition(); return; }
      if (at('[data-reroll]')) { build([au.pad], { reroll: true }); return; }
      if (at('[data-aplay]')) { if (padUsed(kit().pads[au.pad])) { Audio.stopAll(); const h = playPad(au.pad, { quad: 0 }); if (h) setTimeout(() => h.release(), 900); } else toast('Not built yet: press Build', true); }
    });

    // ⌘C / ⌘V copy and paste recipes while the Automatron has focus; Esc stops a build
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && au.building) { au.cancel = true; return; }
      const tag = (e.target.tagName || '').toLowerCase();
      if (!au.focus || !(e.metaKey || e.ctrlKey) || tag === 'input' || tag === 'textarea' || tag === 'select') return;
      const k = e.key.toLowerCase();
      if (k === 'c') { e.preventDefault(); copy(); }
      else if (k === 'v') { e.preventDefault(); paste(e.shiftKey ? 'actions' : e.altKey ? 'rules' : 'all'); }
    }, true);
    // re-check counts when the library finishes loading
    new MutationObserver(() => { renderFolders(); renderGrid(); scheduleCount(); }).observe(el('brCount'), { childList: true, characterData: true, subtree: true });
  }

  bind(); bindImport(); render();
  return { render, setKey, keyOf, transients, chopPoints, build, audition, au, recipe, ensureRecipe, normRecipe, evalRecipe, candidates, find, tuneTo, newRule, newAction, applyPreset, PRESETS, FIELDS, ACTS };
})();

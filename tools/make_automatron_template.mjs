// Writes a blank Expansion Builder project whose only content is Automatron recipes for four banks:
//   A  The Basics           kicks, snares, clap, closed + open hats, cymbals
//   B  Percussion Flavor    toms, rims, percussion, shakers, snap, other drums (tuned corners)
//   C  Chopped Loops        drum / top / percussion loops chopped at their transients
//   D  Chopped Breaks       breaks and fills chopped at their transients
// Every pitch rule and Tune to note is written relative to one Target pitch, which the app can change in one go.
//
//   node tools/make_automatron_template.mjs [out.ebproj] [key]      (default key: Gb, i.e. F#)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const NOTES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const out = process.argv[2] || path.join(os.homedir(), 'Documents', 'Automatron Template.ebproj');
const KEY = process.argv[3] || 'Gb';
const k0 = NOTES.indexOf(KEY); if (k0 < 0) throw new Error('key must be one of ' + NOTES.join(' '));
const note = st => NOTES[(k0 + st + 120) % 12];       // semitones above the target pitch, as a note name
// Notes used, as intervals above the target pitch (natural minor): root, 2nd, ♭3, 4th, 5th, ♭6, ♭7
const I = { root: 0, second: 2, third: 3, fourth: 5, fifth: 7, sixth: 8, seventh: 10 };

const RED = '#ff3b30', YELLOW = '#ffb400', BLUE = '#2ec5ff', PINK = '#ff4fd8', GREEN = '#9be000', TEAL = '#00c9a7', ORANGE = '#ff7a1a';
const pad = o => ({ name: '', color: null, mpce: true, oneShot: true, mono: true, muteGroup: 0, xy: 'snap', ...o });
const type = (...t) => t.map(v => ({ f: 'type', op: 'is', v }));
const near = st => [{ f: 'pitch', op: 'near1', v: note(st) }];
const zc = () => ({ type: 'zc', q: 'all' });
const tune = (st, unclear = 'tune') => ({ type: 'tuneNote', q: 'all', v: note(st), unclear });
const arts = (chance = 100) => ({ type: 'art', q: [1, 2, 3], v: 'rand', chance });   // BR, TL, TR; bottom left stays a plain hit
const rec = (rules, actions, p, per = 'pad') => ({ rules, actions, per, pad: pad(p) });

// One-shots: in key (±1 st), snapped, tuned exactly to the target note.
const oneShot = (types, st, color, muteGroup, extra = []) => rec([type(...types), near(st)], [zc(), tune(st), ...extra], { color, muteGroup });
const auto = Array(128).fill(null);
const A = (n, r) => { auto[n - 1] = r; }, B = (n, r) => { auto[15 + n] = r; }, C = (n, r) => { auto[31 + n] = r; }, D = (n, r) => { auto[47 + n] = r; };

/* ---- Bank A · The Basics ------------------------------------------------------------------------ */
// Kicks: red, mute group 1. Plain on every corner.
A(1, oneShot(['Kicks'], I.root, RED, 1));
A(2, oneShot(['Kicks'], I.fifth, RED, 1));
A(5, oneShot(['Kicks'], I.fourth, RED, 1));
// Snares and the clap: yellow, no mute group, random expressions on 3 corners.
A(3, oneShot(['Snares'], I.fifth, YELLOW, 0, [arts()]));
A(7, oneShot(['Snares'], I.fourth, YELLOW, 0, [arts()]));
A(6, oneShot(['Claps'], I.root, YELLOW, 0, [arts()]));
// Hats: blue, mute group 2 (closed chokes open). Closed and open in matching pitches.
A(4, oneShot(['Hi-Hats Closed'], I.root, BLUE, 2, [arts()]));
A(8, oneShot(['Hi-Hats Closed'], I.third, BLUE, 2, [arts()]));
A(12, oneShot(['Hi-Hats Closed'], I.fifth, BLUE, 2, [arts()]));
A(11, oneShot(['Hi-Hats Open'], I.root, BLUE, 2, [arts()]));
A(10, oneShot(['Hi-Hats Open'], I.third, BLUE, 2, [arts()]));
A(9, oneShot(['Hi-Hats Open'], I.fifth, BLUE, 2, [arts()]));
// Cymbals: pink, mute group 3.
A(13, oneShot(['Cymbals'], I.root, PINK, 3, [arts()]));
A(14, oneShot(['Cymbals'], I.third, PINK, 3, [arts()]));
A(15, oneShot(['Cymbals'], I.fifth, PINK, 3, [arts()]));
A(16, oneShot(['Cymbals'], I.seventh, PINK, 3, [arts()]));

/* ---- Bank B · Percussion Flavor ----------------------------------------------------------------- */
// Bottom left: tuned to the note. Bottom right: +3 or +5. Top right: +7. Top left: −5 / +5 / −2 / +2.
// Articulations: each of the 3 other corners has a 50% chance, so a pad ends up with 0–3 of them.
const tunedCorners = [{ type: 'transposeAny', q: [1], v: '3, 5' }, { type: 'transpose', q: [3], v: 7 }, { type: 'transposeAny', q: [2], v: '-5, 5, -2, 2' }];
const perc = (types, st, extra = tunedCorners) => oneShot(types, st, GREEN, 0, [...extra, arts(50)]);
B(1, perc(['Toms'], I.root));
B(2, perc(['Toms'], I.third));
B(3, perc(['Toms'], I.fifth));
B(4, perc(['Rims & Sticks'], I.fifth));
B(5, perc(['Percussion'], I.root));
B(6, perc(['Percussion'], I.second));
B(7, perc(['Percussion'], I.fourth));
B(8, perc(['Percussion'], I.sixth));
// Shakers, tambourines and snaps rarely have a clear pitch: tune when they do, keep the same sound on every corner.
const noisy = (types, st) => rec([type(...types)], [zc(), tune(st, 'skip'), arts(50)], { color: GREEN });
B(9, noisy(['Shakers & Tambourines'], I.root));
B(10, noisy(['Shakers & Tambourines'], I.fifth));
B(11, noisy(['Shakers & Tambourines'], I.third));
B(12, noisy(['Snaps'], I.root));
B(13, perc(['Percussion'], I.fifth));
B(14, perc(['Percussion'], I.seventh));
B(15, perc(['Other Drums'], I.root));
B(16, perc(['Other Drums', 'Rims & Sticks'], I.third));

/* ---- Banks C and D · chopped ------------------------------------------------------------------- */
// One loop per pad, chopped at its strongest hits (corner 1 = the downbeat), each chop short (AD decay 35),
// tuned to the note when it has a clear pitch, and 0–3 random expressions. No up/down tuning across corners.
const chopped = (rules, st, color) => rec(rules, [
  { type: 'chop', q: 'all', pick: 'strong' },
  tune(st, 'skip'),
  { type: 'amp', ad: true, fromEnd: false, attack: 0, hold: 0, decay: 35, sustain: 100, release: 0 },
  arts(50),
], { color });
const notBreaks = [{ f: 'folder', op: 'nothas', v: 'break' }];
const manyHits = [{ f: 'hits', op: 'gt', v: 6 }], shorter = [{ f: 'length', op: 'lt', v: 20 }];   // a real loop, not a one-shot; not a whole song
const cNotes = [I.root, I.third, I.fourth, I.fifth];
for (let n = 1; n <= 16; n++) {
  const t = n <= 8 ? ['Drum Loops'] : n <= 12 ? ['Top Loops'] : ['Percussion Loops'];
  C(n, chopped([type(...t), notBreaks, manyHits, shorter], cNotes[(n - 1) % 4], TEAL));
}
const breaks = [{ f: 'type', op: 'is', v: 'Breaks' }, { f: 'folder', op: 'has', v: 'break' }, { f: 'name', op: 'has', v: 'break' }];
const fills = [{ f: 'type', op: 'is', v: 'Fills' }, { f: 'folder', op: 'has', v: 'fill' }, { f: 'name', op: 'has', v: 'fill' }];
const isLoop = type('Breaks', 'Fills', 'Drum Loops', 'Top Loops', 'Percussion Loops');   // not a one-shot from a "Breaks" kit folder
for (let n = 1; n <= 16; n++) D(n, chopped([n <= 12 ? breaks : fills, isLoop, manyHits, shorter], cNotes[(n - 1) % 4], ORANGE));

/* ---- project ------------------------------------------------------------------------------------ */
const uid = () => Math.random().toString(36).slice(2, 10);
const proj = {
  format: 'expansion-builder', version: 1, saved: new Date().toISOString(),
  expansion: { name: '', author: '', description: '', version: '1.0.0', identifier: '', image: null },
  kits: [{ id: uid(), name: 'Kit 1', color: '#ff3b30', pads: Array(128).fill(null), auto, autoKey: KEY }],
  samples: [], ui: { kit: 0, bank: 0 },
};
if (fs.existsSync(out)) throw new Error(`${out} already exists: not overwriting it`);
fs.mkdirSync(path.join(out, 'samples'), { recursive: true });
fs.writeFileSync(path.join(out, 'project.json'), JSON.stringify(proj));
console.log(`Wrote ${out} (target pitch ${KEY}, ${auto.filter(Boolean).length} recipes)`);

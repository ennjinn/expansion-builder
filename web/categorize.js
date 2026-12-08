// Sample browser categoriser: guesses a category from a sample's file name and folders.
// The file name wins; folders are checked nearest first. "Specific" rules (kick, open hat…)
// beat "generic" ones (cymbals, drums, kit…) anywhere in the path, so
// "Cymbals/Open HH/Cymbals OH 004.wav" is an open hat, not a cymbal.
'use strict';

const Categorize = (() => {
  const GROUPS = [
    ['Drums', ['Kicks', '808s & Sub', 'Snares', 'Claps', 'Rims & Sticks', 'Hi-Hats Closed', 'Hi-Hats Open', 'Hi-Hats', 'Cymbals', 'Toms', 'Shakers & Tambourines', 'Percussion', 'Snaps', 'Other Drums']],
    ['Loops', ['Drum Loops', 'Top Loops', 'Percussion Loops', 'Breaks', 'Fills', 'Bass Loops', 'Melodic Loops', 'Vocal Loops', 'FX Loops']],
    ['Instruments', ['Bass', 'Synths & Leads', 'Pads & Drones', 'Stabs & Chords', 'Keys & Piano', 'Mallets & Bells', 'Guitar & Plucked', 'Strings & Orchestral', 'Brass & Wind']],
    ['Other', ['Vocals', 'FX', 'Foley & Textures', 'Uncategorized']],
  ];
  const r = s => new RegExp('(?:^| )(?:' + s + ')(?= |$)');

  // Order matters inside one name: first match wins.
  const SPECIFIC = [
    ['Claps', r('claps?|clp|clps|hand ?claps?|clapz|gmclp|hndclp')],
    ['Rims & Sticks', r('rim ?shots?|rims?|side ?sticks?|cross ?sticks?|stick ?hits?|sidestick|rimshot|snare ?rim|stik|stiks|riml|rimr|rsht|rimsht|xstk|sstk|gmstk|stick ?clk|(?:oh|rm|pzm|dir|room|trsh) stks?')],
    ['Kicks', r('kicks?|kik|kck|kix|bd|bdrum|bass ?drums?|bassdrums?|kickdrums?|bsdrm|bsdrum|bassdrm|ebd|gmbd|gdbd|jkbbd|cakbasdrm|cakbd|kickdrum|bdrm|kik drum')],
    ['Snares', r('snares?|snr|snrs|snrl|snrr|snar|sn|snre|snaredrums?|snare ?drums?|sd|piccolo|gmsnr|gdsd|jkbsnr|caksnare|caksnr|rgh|snr ?roll|sn ?roll')],
    ['Toms', r('toms?|tomtoms?|floor ?toms?|ht|mt|lt|hi ?tom|lo ?tom|gdtm|jkbtm|gmtom|cakhitom|caklotom|cakmidtom|midtom|hitom|lotom|lowtom|hightom|flrtom|ftom|rtom|flr ?tom|rack ?tom')],
    ['Cymbals', r('crash(es)?|rides?|splash(es)?|chinas?|sizzles?|cymbal ?swells?|gongs?|crash ?cymbals?|ride ?cymbals?|tam ?tams?|paiste\\w*|zildjian|sabian|meinl|cna|chna|chn|splsh|spl|rde|rda|rdb|rdbel|rde ?bel|crsh|csh|crs|gdcr|gdrd|gmride|gmcrash|gmcrsh|jkbcym|cymbl|cymb')],
    ['Hi-Hats Open', r('open ?(hi ?)?hats?|open ?hh|opn ?hh|oh|ohh|ophh|hh ?open|hat ?open|hi ?hat ?open|hihat ?open|hho|hhop|hhopen|hh ?op|hht ?op|hat ?op|oph|ophats?|ophat|hopen|gdhho|hh ?o|hhoh')],
    ['Hi-Hats Closed', r('closed? ?(hi ?)?hats?|closed? ?hh|ch|chh|clhh|cl ?hh|hh ?closed?|hat ?closed?|hi ?hat ?closed?|hihat ?closed?|hhc|hhcl|hhcls|hcl|hclosed|hh ?cl|hht ?cls|hh ?c|clhat|clhats|cl ?hat|hhcs|hhcsml|hhclsd')],
    ['Hi-Hats', r('hi ?hats?|hihats?|hh|hats?|pedal ?hh|phh|hht|hhr|hhp|hhf|hhs|hhe|hhx|gdhh|gmhht|gmhh|jkbhh|cakhh|hhat|hh ?pedal|hh ?foot|hh ?splash')],
    ['Snaps', r('finger ?snaps?|snaps?')],
    ['Shakers & Tambourines', r('shakers?|shk|shaker ?tamb|tambs?|tambo|tambourines?|tamborines?|cabasas?|maracas?|egg ?shakers?|shekeres?|tmbrn|tmbrn ?sk|tamb|tamburines?|sha|shkr|shak|gmtamb|gmshk|caxixi|tambs')],
    ['Percussion', r('(?:ltm|htm) (?:rim|ot|cas)|sbl|mbl|cha (?:open|rim)|gmtria?|cngs|cong|bng|bngo|lbg|hbg|lcng|hcng|quinto|tumba|tum|wdb|wdblk|wblk|wood ?blk|cowb|cowbel|cowbll|gmcow|gmago|gmgro|gmcla|gmvib|vibraslap|castanets?|pandeiro|zarb\\w*|bodhran|ashiko|clogs?|prc|prcs|timb|timbs|timbal|agog|guiro|gro|claves?|clv|kalimba ?perc|percs?|percussions?|congas?|bongos?|cow ?bells?|cwbel|cwbl|cbell|mallet ?drums?|claves?|blocks?|wood ?blocks?|triangles?|timbales?|guiros?|agogos?|tablas?|djembes?|darbukas?|doumbek|dhol|dholak|cajon|taiko|udu|surdo|timpani|timp|cuica|bata|frame ?drum|riq|daf|duff|bendir|hand ?drums?|metallic|metal ?hits?|anvil|chimes?|spoons|kanjira|mridangam|ghatam|zil|tom ?tom|tribal')],
    ['808s & Sub', r('808 ?(bass|sub|boom|s)|808s|sub ?bass|subs?|sub ?drops?|boom')],
    ['Vocals', r('vox|vocals?|voices?|chants?|shouts?|adlibs?|acapellas?|phrases?|words?|choirs?|beatbox|spoken|raps?|vocal ?chops?|hums?|breaths?')],
    ['Bass', r('\\w*bass(es|line|lines)?|reese|wobbles?|sublow|303|acid')],
    ['FX', r('fx|sfx|effects?|risers?|uplifters?|up ?lifters?|downlifters?|down ?lifters?|sweeps?|impacts?|whoosh(es)?|swoosh(es)?|transitions?|zaps?|lasers?|glitch(es)?|reversed?|rev|sirens?|build ?ups?|buildups?|explosions?|magic|noise ?sweeps?|scratch(es)?|tape ?stops?|stutters?|downers?|sci ?fi|scifi|alarms?')],
    ['Foley & Textures', r('vinyl|crackles?|foley|ambiences?|ambient|atmos|atmospheres?|textures?|field|room ?tone|rain|hiss|nature|birds?|water|wind ?noise|noise')],
    ['Keys & Piano', r('pianos?|keys|rhodes|wurli(tzer)?|organs?|ep|fep|e ?piano|harpsichords?|clav|clavinet|celeste|celesta|mellotron')],
    ['Mallets & Bells', r('balafons?|mallets?|marimbas?|vibes|vibraphones?|xylophones?|glock(enspiel)?s?|bells?|kalimbas?|music ?box|steel ?drums?|steel ?pans?|handpan|clongs?')],
    ['Guitar & Plucked', r('domras?|guitars?|gtr|gtrs|strums?|banjos?|sitars?|ouds?|bouzouki|ukuleles?|uke|harps?|kotos?|lutes?|mandolins?|saz')],
    ['Strings & Orchestral', r('strings?|violins?|violas?|cellos?|contrabass|pizz(icato)?|stacc(ato)?|orchestra|ensembles?|sus ?at|spiccato|tremolo')],
    ['Brass & Wind', r('brass|horns?|trumpets?|trombones?|tubas?|sax(ophone)?s?|altosax|flutes?|clarinets?|oboes?|whistles?|wind|pan ?flutes?|bansuri|neys?|duduks?|bagpipes?|recorders?|harmonicas?')],
    ['Stabs & Chords', r('stabs?|chords?|chord ?stabs?|hits? ?orch|orch ?hits?')],
    ['Pads & Drones', r('pads?|drones?|swells?|soundscapes?')],
    ['Synths & Leads', r('synths?|leads?|plucks?|arps?|arpeggios?|saws?|square|sine|waveforms?|sequences?|seqs?|melod(y|ies)|hooks?|riffs?|synth ?cutz|moog|juno|sid|bleeps?|blips?|tonal|notes?|cutz')],
  ];
  const GENERIC = [
    ['Cymbals', r('cymbals?|cym|cymb|cyms')],
    ['808s & Sub', r('808')],
    ['Percussion', r('perc\\w*|world|ethnic')],
    ['Other Drums', r('drums?|kits?|hits?|one ?shots?|oneshots?|combo|drum ?kits?|kit ?pieces?|strikes?|tape ?drums?')],
  ];

  // Drum-machine / multi-mic shorthand. Too short to trust anywhere, so these only decide between drum types for a
  // sound that would otherwise land in Other Drums (TR-style CP / RS / CB / CY, room-mic kit codes, MPC kit names…).
  const DRUM_ABBREV = [
    ['Claps', r('cp|cps|hc ?clap|clap ?\\d')],
    ['Rims & Sticks', r('rs|rim|side|stk|stks|stix|clk|click ?stick')],
    ['Kicks', r('bass|b ?d|kk|kick ?\\d|bdr')],
    ['Snares', r('sn ?\\d|s ?d|snr ?\\d|sdr')],
    ['Toms', r('tm|tms|rt|ft|ton|ltm|htm|mtm|ftm|tom ?\\d|lo ?to|hi ?to|mid ?to|lowto|hito')],
    ['Cymbals', r('cy|cym|cr(?! 78)|rd|rid|hcr|lcr|ride ?\\d|trsh|trash|splash ?\\d|bell ?ride')],
    ['Hi-Hats Open', r('o ?hh|op|opn|ho|open')],
    ['Hi-Hats Closed', r('c ?hh|cl|cls|closed?')],
    ['Hi-Hats', r('hat|ht|pedal')],
    ['Shakers & Tambourines', r('ma|mrc|shake|shk|egg|tb|tam')],
    ['Percussion', r('cb|cow|conga|bongo|lc|mc|hc|clave|wood|block|bell|agogo|tabla|tri|metal|anvil|cuica|whistle|timbale|cabasa|guiro')],
  ];
  // Kit codes glued to the instrument ("jkbcym", "ac2hhcsml", "cakhitom"): the instrument starts after a short prefix.
  const g = s => new RegExp('(?:^| )[a-z]{0,4}(?:' + s + ')[a-z0-9]*(?= |$)');
  const GLUED = [
    ['Kicks', g('kick|bsdr|bassdr|kck')],
    ['Snares', g('snare|snr')],
    ['Hi-Hats Open', g('hho|hhop|ophh')],
    ['Hi-Hats Closed', g('hhc|hhcl|clhh')],
    ['Hi-Hats', g('hh|hihat|hat')],
    ['Cymbals', g('cym|crash|crsh|ride|splsh|splash|china|chna|hcr|lcr')],
    ['Toms', g('(?<!bot|cus|phan|a|s|cyclo)tom|ftm|htm|mtm|ltm')],
    ['Rims & Sticks', g('stk|stick|rimsh')],
    ['Percussion', g('conga|cng|bongo|cowb|agogo|timbal|clave')],
  ];

  // Loops: an explicit loop word anywhere, or a tempo marker without any one-shot hint.
  const LOOP_WORD = /(?:^| )(?:\w*loops?|lps?|lp|breaks?|breakbeats?|fills?|grooves?|drum ?loops?|top ?loops?|beats? ?loops?|multitrack|stems?)(?= |$)/;
  const BPM = /(?:^| )(?:\d{2,3} ?bpm|bpm ?\d{2,3})(?= |$)|\[\d{2,3}\]/;
  const ONE_SHOT = /(?:^| )(?:one ?shots?|oneshots?|single ?samples?|singles?|hits?|unlooped|kit ?pieces?|samples)(?= |$)/;
  const HIT_IN_NAME = /(?:^| )(?:kicks?|bd|snares?|sd|claps?|hats?|hh|hi ?hats?|oh|ch|toms?|crash|ride|rims?|shakers?|percs?|cymbals?|bass ?drums?|bassdrums?)(?= |$)/;
  const LOOP_KIND = [
    ['Fills', r('fills?|drum ?fills?|rolls?')],
    ['Breaks', r('breaks?|breakbeats?|break ?beats?|\\w*breaks')],
    ['Vocal Loops', r('vox|vocals?|voices?|chants?|acapellas?|choirs?')],
    ['Drum Loops', r('bass ?drums?|bassdrums?|bd|kicks?')],
    ['Bass Loops', r('\\w*bass(es|line|lines)?|sub|808 ?bass')],
    ['FX Loops', r('fx|sfx|effects?|risers?|sweeps?|noise|ambience|atmos|textures?')],
    ['Melodic Loops', r('synths?|melod(y|ies)|leads?|chords?|keys|pianos?|guitars?|gtr|arps?|pads?|strings?|plucks?|stabs?|organs?|rhodes|brass|horns?|flutes?|sax|bells?|music|instruments?|harmony|sitars?|ouds?|melody ?loops?')],
    ['Top Loops', r('tops?|top ?loops?|hats?|hi ?hats?|hihats?|hh|shakers?|rides?|cymbals?|tambs?|tambourines?')],
    ['Percussion Loops', r('percs?|percussions?|congas?|bongos?|tablas?|djembes?|darbukas?|dhol|cajon|taiko|ethnic|tribal|timbales?|frame|riq|daf|duff|hand ?drums?')],
    ['Drum Loops', r('drums?|kicks?|snares?|beats?|grooves?|drum ?loops?|claps?')],
  ];

  /** "VEC1 OpenHH_04" -> "vec 1 open hh 04" */
  function norm(s) {
    return ' ' + String(s)
      .replace(/\.[a-z0-9]{2,5}$/i, '')
      .replace(/([A-Z]{2,})([a-z])(?=[A-Z]{2,})/g, '$1 $2 ')
      .replace(/HH(?=[a-z])/g, 'HH ')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
      .replace(/([a-zA-Z])(\d)/g, '$1 $2').replace(/(\d)([a-zA-Z])/g, '$1 $2')
      .toLowerCase().replace(/[^a-z0-9#\[\]]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  }
  const first = (rules, s) => { for (const [cat, re] of rules) if (re.test(s)) return cat; return null; };

  // Per-folder memo: everything that depends only on the folder chain.
  const dirMemo = new Map();
  function dirInfo(dir) {
    let d = dirMemo.get(dir); if (d) return d;
    const parts = dir ? dir.split('/') : [];
    const segs = parts.map(norm).reverse();           // nearest folder first
    const parent = dir.includes('/') ? dirInfo(dir.slice(0, dir.lastIndexOf('/'))) : null;
    const own = segs[0] || '';
    // nearest-first scan = this folder, then the parent's (already nearest-first) result
    const pick = (rules, key) => (own && first(rules, own)) || (parent ? parent[key] : null);
    d = {
      spec: pick(SPECIFIC, 'spec'),
      gen: pick(GENERIC, 'gen'),
      abbr: pick(DRUM_ABBREV, 'abbr') || pick(GLUED, 'glued'),
      loopKind: pick(LOOP_KIND, 'loopKind'),
      loopWord: LOOP_WORD.test(own) || !!(parent && parent.loopWord),
      bpm: BPM.test(own) || !!(parent && parent.bpm),
      oneShot: ONE_SHOT.test(own) || !!(parent && parent.oneShot),
    };
    dirMemo.set(dir, d);
    return d;
  }

  /** rel = path relative to the library root ("Pack/Kicks/Kick 01.wav") */
  function categorize(rel) {
    const k = rel.lastIndexOf('/');
    const dir = k >= 0 ? rel.slice(0, k) : '', file = norm(k >= 0 ? rel.slice(k + 1) : rel);
    const d = dirInfo(dir);
    const fileLoopWord = LOOP_WORD.test(file), fileBpm = BPM.test(file);
    const hit = HIT_IN_NAME.test(file);
    const isLoop = fileLoopWord || (!hit && !ONE_SHOT.test(file) && (d.loopWord || ((fileBpm || d.bpm) && !d.oneShot)));
    if (isLoop) return first(LOOP_KIND, file) || d.loopKind || 'Drum Loops';
    const c = first(SPECIFIC, file) || d.spec || first(GENERIC, file) || d.gen || 'Uncategorized';
    if (c !== 'Other Drums') return c;
    return first(DRUM_ABBREV, file) || first(GLUED, file) || d.abbr || c;
  }

  return { GROUPS, categorize, norm, reset: () => dirMemo.clear() };
})();
if (typeof module !== 'undefined') module.exports = Categorize;

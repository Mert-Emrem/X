// Virtual unboxing prototype. three.js, no build step.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createRouteMap, STOPS, km } from './map.js?v=1228d';

// ---------------------------------------------------------------- config
const CONFIG = {
  giftTag: 'За Али',                 // handwritten on the gift box's tag
  recipient: 'Aleksandra Georgieva',          // her name: on the delivery slip, the labels and the tag
  finaleText: '',            // your handwritten line on the last screen (empty = none)
  tagTo: 'BGY',              // airport code on the Wizz Air bag tag
  sender: 'Mert Emrem',              // your name, under the photo on the order page (empty shows a placeholder)
};
// the photos: img/photos/p01.jpg to p19.jpg (small copies for the parcels in img/photos/t/)
// what is written on the back of each, by its number; \n starts a new line. Latin and Cyrillic both work
const BACKS = {
  1: 'Our first Christmas!', 2: 'Moments before disaster (all you can eat sushi)', 3: 'What this whole thing is a reference to ig', 4: 'On our way to Firenze', 5: 'YO LOOK!', 6: 'My favorite pic of us ever', 7: 'Bustin the move of the year', 8: "Can't wait to watch something with a little less drama here", 9: 'Rawr!', 10: '',
  11: '', 12: 'Greetings from Gevrek', 13: "You looked really cool here, that's it", 14: 'Aphrodite at her natural habitat', 15: 'The point', 16: 'Şirin in Şirince', 17: 'My favorite workout', 18: "Except it doesn't count as workout because you weigh nothing", 19: 'Flora if she was born 70 million years ago',
};
// the photo that falls out of each parcel once it is open; every other photo is taped to the outside of a parcel, from the crate in,
// and is lost if she opens the parcel without taking it
const FALLS = { container: 2, crate: 3, suitcase: 16, cardboard: 8, gift: 15, mailer: 1 };
const CODE_N = 3;   // the photo with the lock code on its back, under a folded corner (it must fall out before the suitcase)
const PHOTO_N = 19, pad2 = i => String(i).padStart(2, '0');
const PHOTOS = Array.from({ length: PHOTO_N }, (_, i) => ({ src: `img/photos/p${pad2(i + 1)}.jpg`, thumb: `img/photos/t/p${pad2(i + 1)}.jpg`, back: BACKS[i + 1] || '' }));
const STAGE_KEYS = ['container', 'crate', 'case', 'suitcase', 'cardboard', 'gift', 'mailer'];
// what falls out after each parcel opens (index = stage)
const DROPS = STAGE_KEYS.map(k => FALLS[k] ? [FALLS[k] - 1] : []);
const CODE_PHOTO = CODE_N - 1;
// where the others go: per stage, in order; the photos not in FALLS fill these slots by number. face: the side of the parcel
// (front, back, left, right, bottom), u and v: where on it, -1 to 1; long: the print's long edge in cm
const TAPED = {
  1: [{ style: 'pouch', print: 'PACKING LIST ENCLOSED', face: 'front', u: .25, v: -.15, long: 28, tut: true }, { style: 'pouch', print: 'PACKING LIST ENCLOSED', face: 'left', u: 0, v: 0, long: 28 }, { style: 'tape', tape: 'clear', face: 'bottom', u: 0, v: 0, long: 30 }],
  2: [{ style: 'window', face: 'bottom', u: -.4, v: -.2, long: 20 }, { style: 'tape', tape: 'gaffer', face: 'back', u: .5, v: -.4, long: 22 }],   // spots where the print lies flat
  3: [{ style: 'window', face: 'bottom', u: -.2, v: -.2, long: 18, rot: Math.PI }, { style: 'tape', tape: 'clear', face: 'bottom', u: .4, v: 0, long: 20 }],   // both under the suitcase, on its two flattest spots
  4: [{ style: 'pouch', print: 'DOCUMENTS ENCLOSED', face: 'left', u: 0, v: 0, long: 18 }, { style: 'tape', tape: 'clear', face: 'bottom', u: 0, v: 0, long: 20 }],
  5: [{ style: 'envelope', face: 'right', u: .5, v: -.4, long: 11, rot: -Math.PI / 2 }, { style: 'tape', tape: 'washi', face: 'bottom', u: 0, v: 0, long: 15 }],
  6: [{ style: 'tape', tape: 'washi', face: 'back', u: -.4, v: .15, long: 7.5, rot: .06 }, { style: 'sleeve', face: 'back', u: .42, v: -.2, long: 7.5, rot: -.05 }],
};
{ const free = PHOTOS.map((_, i) => i).filter(i => !Object.values(FALLS).includes(i + 1)); [free[0], free[2]] = [free[2], free[0]];   /* p06 in the crate's front pouch, p04 under it */ for (const st of Object.keys(TAPED)) for (const t of TAPED[st]) t.n = free.shift(); }
// the order she can come across them, parcel by parcel (taped ones first, then the one that falls out): photos are numbered by it
const SEQ = STAGE_KEYS.flatMap((k, s) => [...(TAPED[s] || []).map(t => t.n), ...(FALLS[k] ? [FALLS[k] - 1] : [])]), NO = n => SEQ.indexOf(n) + 1;
// each parcel's longest side in cm, so the prints on it are the right size
const REAL_CM = { 1: 110, 2: 62, 3: 70, 4: 46, 5: 34, 6: 33 };
const Q = new URLSearchParams(location.search);
const DEBUG_STAGE = Q.has('stage') ? +Q.get('stage') : null;
const AUTO = Q.has('auto');
const AGAIN = (() => { try { const a = sessionStorage.getItem('again') === '1'; sessionStorage.removeItem('again'); return a; } catch (e) { return false; } })();

// ---------------------------------------------------------------- renderer
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.debug.checkShaderErrors = Q.has('glcheck');   // reading back each shader's log waits for the driver to finish it: a long stall per program on a phone
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setClearColor(0x000000, 0);
renderer.toneMapping = THREE.NeutralToneMapping;   // keeps hues and saturation (ACES greyed the whites and turned them yellow)
renderer.toneMappingExposure = .95;   // a dark set: everything sits lower, the key light still clips the brightest edges
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;   // hard edged
renderer.shadowMap.autoUpdate = false;   // the record's spot is the only shadow light: its map is redrawn only while it is on (frame)
renderer.autoClear = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 400);
scene.add(camera);
const inspectScene = new THREE.Scene();

// a dark set with hard light: little ambient fill, one strong low-angled key that rakes across surfaces (dents, grooves,
// stencils, screw heads read as light and shadow), a cool rim that cuts edges out of the dark backdrop
const hemi = new THREE.HemisphereLight(0xdfe7ef, 0x4a4440, .35); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff6ee, 3.1); sun.position.set(5, 4.2, 4.5); scene.add(sun);
const rim = new THREE.DirectionalLight(0x9fc4ff, 2.0); rim.position.set(-6, 3, -5); scene.add(rim);
const under = new THREE.DirectionalLight(0xd6dde4, .25); under.position.set(1, -5, 4); scene.add(under);   // just enough for faces she tilts down
const BG_DIM = .58;   // the backdrops sit well below the parcel
// the key light casts hard shadows on the parcel itself, so screws, latches, dents and seams throw real ones
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .025;
Object.assign(sun.shadow.camera, { near: .5, far: 24 });
let sunR = 0;
function fitSunShadow(r) { if (Math.abs(r - sunR) < .01) return; sunR = r; Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r }); sun.shadow.camera.updateProjectionMatrix(); }
function shadowify(root) {   // solid meshes cast and take shadows; see-through ones (decals, glass, touch targets) only take them
  root.traverse(o => { if (!o.isMesh || o.userData.proxy || o.userData.noShadow) return; const ms = [].concat(o.material);
    const thin = ms.some(m => m.transparent || m.alphaTest > 0 || m.visible === false);
    o.castShadow = !thin && !o.userData.noCast; if (!thin) o.receiveShadow = true; });
}
// the record's hard key light (off until the last scene)
const spot = new THREE.SpotLight(0xfff1e2, 0, 0, .5, .18, 0); spot.position.set(-2.6, 5.5, 5.2); spot.castShadow = true;
spot.shadow.mapSize.set(2048, 2048); spot.shadow.bias = -.0004; spot.shadow.normalBias = .02; scene.add(spot); scene.add(spot.target); spot.target.position.set(0, -.6, 0);
const redRim = new THREE.DirectionalLight(0xff3a22, 0); redRim.position.set(2, 2.5, -5); scene.add(redRim);
// the cargo case's rim light; in the scene from the start, so the light count (part of every shader) never changes when a parcel is built
const CASE_RIM = new THREE.DirectionalLight(0xd6e6ff, 0); scene.add(CASE_RIM); scene.add(CASE_RIM.target);
// the two lamps inside parcels (the container's, the cargo case's), kept in the scene for the same reason; a parcel moves its lamp to its own spot
const PT_A = new THREE.PointLight(0xffffff, 0, 1, 1.5), PT_B = new THREE.PointLight(0xffffff, 0, 1, 1.5); scene.add(PT_A, PT_B);
function sharedLamp(lamp, colour, dist, L, at) {
  lamp.color.set(colour); lamp.distance = dist; lamp.intensity = 0;
  const fn = () => { if (!L.root.parent) { lamp.intensity = 0; updaters.delete(fn); return; } at.getWorldPosition(lamp.position); };
  updaters.add(fn); return lamp;
}
inspectScene.add(new THREE.HemisphereLight(0xffffff, 0x333333, Math.PI));   // with iLight, 1 on a face turned to her (three's lights carry no pi): a print shows its own colours
const iLight = new THREE.DirectionalLight(0xffffff, Math.PI); iLight.position.set(2, 3, 4); inspectScene.add(iLight, iLight.target);

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, t) => { t = clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = {
  inOut: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  out: t => 1 - Math.pow(1 - t, 3),
  in: t => t * t * t,
  back: t => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  lin: t => t,
};

// ---------------------------------------------------------------- tweens & time
const tweens = new Set();
function tween(ms, fn, e = ease.inOut) {
  return new Promise(res => tweens.add({ t0: performance.now(), ms, fn, e, res }));
}
const wait = ms => new Promise(r => setTimeout(r, ms));
const nextFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));   // after the next frame is drawn: long work split across frames
function runTweens(now) {
  for (const tw of tweens) {
    const t = clamp((now - tw.t0) / tw.ms, 0, 1);
    tw.fn(tw.e(t), t);
    if (t >= 1) { tweens.delete(tw); tw.res(); }
  }
}
const updaters = new Set();

// ---------------------------------------------------------------- preload store: files fetched while she reads the slip stay in memory; the loaders read them from there
const PRE = { blobs: new Map(), got: new Map(), size: new Map(), keys: [], shown: 0, fetched: null, ready: false };
const absURL = u => new URL(u, location.href).href;
function preURL(u) { return PRE.blobs.get(absURL(u)) || u; }
THREE.DefaultLoadingManager.setURLModifier(preURL);

// ---------------------------------------------------------------- audio (procedural stand-ins)
let ac = null, master, noiseBuf, ambOut = null, hum = null, verbIn = null;
// the song for the record: fetched quietly in the background, decoded once there is an audio context, started at the first
// flap and brought up in steps (it bypasses the effects bus, so the compressor never pumps it)
const SONG_URL = 'audio/raindrops.mp3';
let songBytes = null, songNode = null, songGain = null, songStart = null;
function songLevel(v, sec) {
  if (!ac) return;
  songStart ||= (async () => {
    const bytes = await (songBytes ||= fetch(SONG_URL).then(r => r.arrayBuffer()));
    const buf = await ac.decodeAudioData(bytes.slice(0));
    songGain = ac.createGain(); songGain.gain.value = 0; songGain.connect(ac.destination);
    songNode = ac.createBufferSource(); songNode.buffer = buf; songNode.connect(songGain); songNode.start();
  })().catch(e => console.warn('song', e));
  songStart.then(() => { if (!songGain) return; const t = ac.currentTime, gn = songGain.gain;
    gn.cancelScheduledValues(t); gn.setValueAtTime(gn.value, t); gn.linearRampToValueAtTime(v, t + sec); });
}
function initAudio() {
  if (ac) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}   // iOS 17+: play even with the ring switch on silent
  ac = new AC();
  // iOS suspends or interrupts the context (call, app switch): any later touch resumes it
  const unlock = () => { if (ac.state !== 'running') ac.resume(); };
  for (const t of ['touchend', 'pointerup', 'click']) addEventListener(t, unlock, { capture: true, passive: true });
  master = ac.createGain(); master.gain.value = .9;
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14;
  master.connect(comp); comp.connect(ac.destination);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  { // a dark room: decaying noise that loses its top as it fades, for the sounds that want some space
    const len = ac.sampleRate * 2.6, ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += ((Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) - lp) * (.75 - .6 * t); x[i] = lp; } }
    const cv_ = ac.createConvolver(); cv_.buffer = ir; verbIn = ac.createGain(); verbIn.gain.value = .9; verbIn.connect(cv_).connect(master); }
  const b = ac.createBufferSource(); b.buffer = ac.createBuffer(1, 1, 22050); b.connect(ac.destination); b.start(0);
  ambient(); loadUiSnd();
}
const UI_SND = {}; let uiLoad = null;
function loadUiSnd() { uiLoad ||= Promise.all(['data', 'sweep', 'move', 'select', 'accept'].map(n => fetch(preURL(`audio/ui-${n}.mp3`)).then(r => r.arrayBuffer()).then(b => ac.decodeAudioData(b)).then(buf => UI_SND[n] = buf).catch(e => console.warn('ui sound', n, e)))); }
function uiSnd(n, v = .4, delay = 0) {   // falls back to the drawn confirm until the file is in
  if (!ac) return; const b = UI_SND[n]; if (!b) { SFX.confirm(v * 1.5); return; }
  const s_ = ac.createBufferSource(); s_.buffer = b; const o = g(v); s_.connect(o).connect(master); s_.start(ac.currentTime + delay);
}
function g(v = 1) { const n = ac.createGain(); n.gain.value = v; return n; }
function envAt(node, t0, a, peak, d) {
  node.gain.cancelScheduledValues(t0);
  node.gain.setValueAtTime(0.0001, t0);
  node.gain.exponentialRampToValueAtTime(peak, t0 + a);
  node.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
}
function noise(t0, dur) { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + .05); return s; }
function osc(type, f, t0, dur) { const o = ac.createOscillator(); o.type = type; o.frequency.value = f; o.start(t0); o.stop(t0 + dur + .05); return o; }
function filt(type, f, q = 1) { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; }
function aBus(v = 1, wet = 0) { const o = g(v); o.connect(master); if (wet && verbIn) o.connect(g(wet)).connect(verbIn); return o; }
function aBurst(t, d, v, type, f, q, dest = master, a = .001) { const n = noise(t, d + .02), fl = filt(type, f, q), og = g(); envAt(og, t, a, v, d); n.connect(fl).connect(og).connect(dest); return fl; }
function aTone(t, f, v, d, type = 'sine', dest = master, a = .004) { const o = osc(type, f, t, d + a); const og = g(); envAt(og, t, a, v, d); o.connect(og).connect(dest); return o; }
function aRing(t, fs, v, d, dest = master) { fs.forEach((f, i) => aTone(t, f * (1 + (Math.random() - .5) * .01), v / (1 + i * .8), d / (1 + i * .5), 'sine', dest, .001)); }
function aThump(t, f, v, d = .12, dest = master) { const o = osc('sine', f, t, d + .05); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .55, t + d); const og = g(); envAt(og, t, .003, v, d); o.connect(og).connect(dest); }
function aPad(t, fs, v, att, d, lp = 800, wet = .5) { const out = aBus(1, wet), f = filt('lowpass', lp, .4), og = g(); og.gain.setValueAtTime(.0001, t); og.gain.exponentialRampToValueAtTime(v, t + att); og.gain.exponentialRampToValueAtTime(.0001, t + att + d);
  f.connect(og).connect(out); fs.forEach(fr => ['sawtooth', 'triangle'].forEach(ty => { const o = osc(ty, fr * (1 + (Math.random() - .5) * .006), t, att + d + .1); o.connect(g(ty === 'sawtooth' ? .07 : .12)).connect(f); })); }
const SFX = {
  // metal: dull, painted steel with a deep clang under it. p raises the pitch for small parts, v is the level
  clank(p = 1, v = 1) { if (!ac) return; const t = ac.currentTime, out = aBus(v * .9, .25), lp = filt('lowpass', 700 + 500 * p, .5); lp.connect(out);
    aThump(t, 70 * Math.sqrt(p), .45, .18, out); aBurst(t, .05, .3, 'lowpass', 500 + 300 * p, .7, out);
    const f0 = 88 * p, dec = .9 / Math.sqrt(p); [1, 2.32, 4.25, 6.8].forEach((m, i) => aTone(t, f0 * m * (1 + (Math.random() - .5) * .01), .2 / (1 + i * .9), dec / (1 + i * .6), 'sine', lp, .002)); },
  snap(v = 1) { if (!ac) return; const t = ac.currentTime;   // a latch springing open: a sharp steel snap, a short ring in its body, a low knock
    aBurst(t, .006, .4 * v, 'highpass', 5000, .7); aRing(t, [1210, 2630, 4120], .09 * v, .16); aThump(t, 110, .2 * v, .05); },
  screwOut() { if (!ac) return; const t = ac.currentTime;   // a dry metal click as the thread lets go
    aBurst(t, .008, .3, 'bandpass', 5200, 1.2); aRing(t, [3150, 4870], .05, .12); },
  screwHit(k = 1) { if (!ac) return; const t = ac.currentTime;   // a small steel screw landing on the boards
    aBurst(t, .025, .18 * k, 'bandpass', 2400, 1.5); aTone(t, 880, .1 * k, .04, 'triangle'); aRing(t, [3020, 4630], .03 * k, .09); },
  flutter(d = 1.05, v = .2) { if (!ac) return; const t = ac.currentTime;   // a print flapping through the air: noise chopped by a slowing flap
    const n = noise(t, d), bp = filt('bandpass', 1800, .9), am = g(0), og = g(); n.connect(bp).connect(am).connect(og).connect(master);
    const lfo = osc('square', 14, t, d); lfo.frequency.setValueAtTime(14, t); lfo.frequency.exponentialRampToValueAtTime(5, t + d); lfo.connect(g(.5)).connect(am.gain); am.gain.setValueAtTime(.5, t);
    og.gain.setValueAtTime(.0001, t); og.gain.exponentialRampToValueAtTime(v, t + d * .3); og.gain.exponentialRampToValueAtTime(.0001, t + d); },
  swell() { if (!ac) return; const t = ac.currentTime;   // a print flies out (the owner's pick, Low swell): low air, then a muted chord that blooms and fades as it stops in front of her
    SFX.whoosh(.9, .2, 150, 900); aThump(t + 1.08, 70, .25, .5);
    const t1 = t + 1.05, att = .25, d = 2.2, out = aBus(1, .6), lp = filt('lowpass', 700, .4), og = g(); og.gain.setValueAtTime(.0001, t1); og.gain.exponentialRampToValueAtTime(.16, t1 + att); og.gain.exponentialRampToValueAtTime(.0001, t1 + att + d);
    lp.connect(og).connect(out); [146.83, 220, 329.63, 369.99].forEach(fr => ['sawtooth', 'triangle'].forEach(ty => { const o = osc(ty, fr * (1 + (Math.random() - .5) * .006), t1, att + d + .1); o.connect(g(ty === 'sawtooth' ? .07 : .12)).connect(lp); })); },
  photoIn() { if (!ac) return; const t = ac.currentTime;   // the print settles in front of her
    aBurst(t, .12, .1, 'lowpass', 1400, .6); SFX.tick(.08, t + .04); },
  satin() { if (!ac) return; const t = ac.currentTime;   // the bow lets go: satin slides off with a soft hiss and drops
    const f = aBurst(t, .5, .16, 'bandpass', 3200, 1.2, master, .06); f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(1100, t + .5);
    aBurst(t + .45, .1, .12, 'lowpass', 420, .7); setTimeout(() => SFX.crinkle(.6, .06), 300); },
  rasp() { if (!ac) return; const t = ac.currentTime;   // the ribbon held tight: a short rasp of fabric on fabric
    for (let i = 0; i < 5; i++) aBurst(t + i * .025 + Math.random() * .01, .03, .06 + Math.random() * .04, 'bandpass', 2600 + Math.random() * 900, 4); },
  paperUp() { if (!ac) return; const t = ac.currentTime, f = aBurst(t, .4, .1, 'bandpass', 2500, .9, master, .1); f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(3500, t + .4); },
  paperAway() { if (!ac) return; aBurst(ac.currentTime, .3, .1, 'bandpass', 2000, .9, master, .05); },
  paperIn() { if (!ac) return; SFX.tick(.14); aBurst(ac.currentTime, .05, .08, 'lowpass', 900, .6); },
  done() { if (!ac) return; const t = ac.currentTime, o = aBus(1, .3);   // Results: a low pulse and two muted tones, a terminal confirming
    aThump(t, 60, .3, .5); aTone(t + .05, 293.66, .1, .7, 'sine', o, .02); aTone(t + .3, 440, .08, 1.1, 'sine', o, .02); aTone(t + .3, 880, .015, .6, 'sine', o, .02); },
  barTick(v = .1) { if (!ac) return; const t = ac.currentTime; aBurst(t, .012, v, 'bandpass', 3800, 2); aTone(t, 2400, v * .25, .006); },
  ting(v = .1) { if (!ac) return; const t = ac.currentTime, o = aBus(1, .35); aTone(t, 2093, v, 1.3, 'sine', o, .002); aTone(t, 4186, v * .2, .5, 'sine', o, .002); aTone(t, 5650, v * .08, .25, 'sine', o, .002); },
  boot() { if (!ac) return; const t = ac.currentTime, o = aBus(1, .3);   // power coming up: a relay, a low hum rising, a grid of data chirps
    aBurst(t, .01, .35, 'bandpass', 1800, 1.2); aThump(t, 90, .2, .05);
    const h = osc('sawtooth', 42, t + .05, 1.6); h.frequency.setValueAtTime(42, t + .05); h.frequency.exponentialRampToValueAtTime(96, t + 1.3);
    const hf = filt('lowpass', 260, .7), hg = g(); hg.gain.setValueAtTime(.0001, t + .05); hg.gain.exponentialRampToValueAtTime(.09, t + .7); hg.gain.exponentialRampToValueAtTime(.0001, t + 1.6); h.connect(hf).connect(hg).connect(o);
    aBurst(t + .55, .008, .22, 'bandpass', 2400, 1.5);
    for (let i = 0; i < 14; i++) aTone(t + .7 + i * .045 + Math.random() * .015, 5200 + Math.floor(Math.random() * 6) * 900, .025, .02, 'sine', o, .001); },
  chirp() { if (!ac) return; const t = ac.currentTime; for (let i = 0; i < 5; i++) aTone(t + i * .038 + Math.random() * .01, 6000 + Math.floor(Math.random() * 5) * 1100, .02, .018, 'sine', master, .001); },
  ready() { if (!ac) return; const t = ac.currentTime, o = aBus(1, .25); aTone(t, 880, .06, .12, 'sine', o, .003); aTone(t + .09, 1318.5, .05, .3, 'sine', o, .003); },
  darkPad() { if (!ac) return; aPad(ac.currentTime, [110, 164.81, 196, 246.94, 261.63], .18, 2.5, 7, 600, .6); },
  thud(v = 1) { if (!ac) return; const t = ac.currentTime; const o = osc('sine', 80, t, .6); o.frequency.exponentialRampToValueAtTime(34, t + .4);
    const og = g(); envAt(og, t, .005, v, .5); o.connect(og).connect(master);
    const n = noise(t, .4); const f = filt('lowpass', 350); const ng = g(); envAt(ng, t, .003, v * .7, .3); n.connect(f).connect(ng).connect(master); },
  creak(dur = 1.4, v = .5, base = 70) { if (!ac) return; const t = ac.currentTime; const o = osc('sawtooth', base, t, dur);
    const pts = 32; const curve = new Float32Array(pts); for (let i = 0; i < pts; i++) curve[i] = base * (1 + .35 * Math.sin(i * .9) + .25 * (Math.random() - .5));
    o.frequency.setValueCurveAtTime(curve, t, dur);
    const trem = osc('square', 23, t, dur); const tg = g(.5); trem.connect(tg);
    const amp = g(.5); tg.connect(amp.gain);
    const f1 = filt('bandpass', 650, 7), f2 = filt('bandpass', 1500, 9); const out = g(); envAt(out, t, dur * .2, v, dur * .8);
    o.connect(amp); amp.connect(f1).connect(out); amp.connect(f2).connect(out); out.connect(master); },
  squeak(v = .25) { if (!ac) return; const t = ac.currentTime; const o = osc('triangle', 900, t, .4); o.frequency.linearRampToValueAtTime(1700 + Math.random() * 400, t + .35);
    const vib = osc('sine', 40, t, .4); const vg = g(60); vib.connect(vg).connect(o.frequency);
    const f = filt('bandpass', 1500, 3); const og = g(); envAt(og, t, .03, v, .32); o.connect(f).connect(og).connect(master); },
  pop(v = .5, p = 1) { if (!ac) return; const t = ac.currentTime; const o = osc('sine', 1100 * p, t, .12); o.frequency.exponentialRampToValueAtTime(140, t + .09);
    const og = g(); envAt(og, t, .002, v, .1); o.connect(og).connect(master); },
  whoosh(d = .7, v = .35, f0 = 300, f1 = 2400) { if (!ac) return; const t = ac.currentTime; const n = noise(t, d); const f = filt('bandpass', f0, 1.4);
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d * .5); f.frequency.exponentialRampToValueAtTime(f0, t + d);
    const og = g(); envAt(og, t, d * .45, v, d * .55); n.connect(f).connect(og).connect(master); },
  tick(v = .3, at = 0) { if (!ac) return; const t = at || ac.currentTime; const n = noise(t, .03); const f = filt('highpass', 3500); const og = g(); envAt(og, t, .001, v, .025); n.connect(f).connect(og).connect(master); },
  crinkle(d = .5, v = .25) { if (!ac) return; const t0 = ac.currentTime; for (let i = 0; i < 14; i++) { const t = t0 + Math.random() * d; const n = noise(t, .04); const f = filt('bandpass', 2500 + Math.random() * 4000, 2); const og = g(); envAt(og, t, .001, v * Math.random(), .03); n.connect(f).connect(og).connect(master); } },
  chime(v = .28) { if (!ac) return; const t0 = ac.currentTime; [1318.5, 1975.5, 2637, 3951].forEach((f, i) => { const t = t0 + i * .07; const o = osc('sine', f, t, 1.8); const og = g(); envAt(og, t, .005, v / (1 + i * .4), 1.6); o.connect(og).connect(master); }); },
  boing(v = .3) { if (!ac) return; const t = ac.currentTime; const o = osc('sine', 180, t, .6); const vib = osc('sine', 14, t, .6); const vg = g(30); vib.connect(vg).connect(o.frequency);
    const og = g(); envAt(og, t, .01, v, .5); o.connect(og).connect(master); },
  swell(v = .22) { if (!ac) return; const t = ac.currentTime; const out = g(); out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(v, t + 2.2); out.gain.exponentialRampToValueAtTime(0.0001, t + 11);
    const f = filt('lowpass', 900, .5); f.connect(out).connect(master);
    [220, 261.63, 329.63, 493.88, 587.33].forEach(fr => { const o = osc('sawtooth', fr * (1 + (Math.random() - .5) * .004), t, 11.2); const og = g(.12); o.connect(og).connect(f); });
    [1318.5, 1760, 1975.5].forEach((fr, i) => { const tt = t + 1.4 + i * .35; const o = osc('sine', fr, tt, 3); const og = g(); envAt(og, tt, .01, .08, 2.8); o.connect(og).connect(master); }); },
  confirm(v = 1) { if (!ac) return; const t = ac.currentTime;   // the terminal's confirm: a soft click with a low tonal blip under it
    const n = noise(t, .03), nf = filt('bandpass', 2600, 1.2), ng = g(); envAt(ng, t, .001, .2 * v, .025); n.connect(nf).connect(ng).connect(master);
    [[350, .15], [700, .045]].forEach(([f, a]) => { const o = osc('sine', f, t, .26); o.frequency.exponentialRampToValueAtTime(f * .94, t + .2); const og = g(); envAt(og, t, .004, a * v, .2); o.connect(og).connect(master); }); },
  beep(f = 1200, v = .15, d = .09) { if (!ac) return; const t = ac.currentTime; const o = osc('sine', f, t, d + .05); const og = g(); envAt(og, t, .004, v, d); o.connect(og).connect(master); },
  hiss(d = 1.2, v = .35) { if (!ac) return; const t = ac.currentTime; const n = noise(t, d + .1); const f = filt('highpass', 2600, .5); const og = g(); envAt(og, t, .015, v, d); n.connect(f).connect(og).connect(master); },
  servo(d = 1.2, v = .12) { if (!ac) return; const t = ac.currentTime; const o = osc('sawtooth', 140, t, d); o.frequency.linearRampToValueAtTime(230, t + d * .8); o.frequency.linearRampToValueAtTime(170, t + d);
    const f = filt('bandpass', 900, 3); const og = g(); envAt(og, t, .08, v, d - .08); o.connect(f).connect(og).connect(master); },
  boom(v = .6) { if (!ac) return; const t = ac.currentTime; const o = osc('sine', 55, t, 2.5); o.frequency.exponentialRampToValueAtTime(30, t + 2);
    const og = g(); envAt(og, t, .02, v, 2.2); o.connect(og).connect(master);
    const n = noise(t, 1.5); const f = filt('lowpass', 200); const ng = g(); envAt(ng, t, .01, v * .5, 1.3); n.connect(f).connect(ng).connect(master); },
};
function contVoice(kind) {
  if (!ac) return { set() {}, stop() {} };
  const t = ac.currentTime;
  const out = g(0); out.connect(master);
  let src, f, zl = null, zb = null;
  if (kind === 'zip') {   // a zip: noise chopped into tooth clicks (a falling ramp per tooth) and a faint buzz at the same rate; both follow the pull's speed
    src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true; f = filt('bandpass', 2800, .8); const am = g(.5);
    zl = ac.createOscillator(); zl.type = 'sawtooth'; zl.frequency.value = 80; zl.connect(g(-.5)).connect(am.gain);
    src.connect(f).connect(am).connect(out); src.start(t); zl.start(t);
    zb = ac.createOscillator(); zb.type = 'square'; zb.frequency.value = 80; zb.connect(filt('bandpass', 1300, 4)).connect(g(.08)).connect(out); zb.start(t);
  }
  else if (kind === 'peel') { src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true; f = filt('highpass', 2400, .6); const f2 = filt('peaking', 4200, 1.5); f2.gain.value = 8; src.connect(f).connect(f2).connect(out); src.start(t); }
  else if (kind === 'silk') { src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true; f = filt('bandpass', 3400, .7); src.connect(f).connect(out); src.start(t); }
  else if (kind === 'rip') { src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true; f = filt('bandpass', 2200, .8); src.connect(f).connect(out); src.start(t); }
  else if (kind === 'scan') { src = ac.createOscillator(); src.type = 'sine'; src.frequency.value = 320; f = filt('lowpass', 3000, .7); src.connect(f).connect(out); src.start(t);
    const vib = ac.createOscillator(); vib.frequency.value = 9; const vg = g(14); vib.connect(vg).connect(src.frequency); vib.start(t); }
  else { src = ac.createOscillator(); src.type = 'sawtooth'; src.frequency.value = 120; f = filt('bandpass', 900, 4); src.connect(f).connect(out); src.start(t); }
  return {
    set(level, pitch = 0) {
      const now = ac.currentTime;
      out.gain.setTargetAtTime(level, now, .03);
      if (kind === 'zip') { const r = 45 + pitch * 230; zl.frequency.setTargetAtTime(r, now, .02); zb.frequency.setTargetAtTime(r, now, .02); f.frequency.setTargetAtTime(2200 + pitch * 1600, now, .03); }
      else if (kind === 'peel') f.frequency.setTargetAtTime(1800 + Math.random() * 1600 + pitch * 1200, now, .01);
      else if (kind === 'silk') f.frequency.setTargetAtTime(2600 + pitch * 2200, now, .04);
      else if (kind === 'rip') f.frequency.setTargetAtTime(1600 + Math.random() * 2200 + pitch * 1000, now, .02);
      else if (kind === 'scan') src.frequency.setTargetAtTime(320 + pitch * 760, now, .05);
      else { src.frequency.setTargetAtTime(90 + pitch * 260, now, .05); f.frequency.setTargetAtTime(500 + pitch * 1400, now, .05); }
    },
    stop() { out.gain.setTargetAtTime(0, ac.currentTime, .05); setTimeout(() => { for (const n of [src, zl, zb]) try { n && n.stop(); } catch (e) {} }, 400); },
  };
}
const AMB = .14;
function ambient() {
  // almost silence: the low air of a big empty room, slowly rising and falling, and a little air higher up
  const t = ac.currentTime; const out = g(0); ambOut = out; out.gain.linearRampToValueAtTime(AMB, t + 4); out.connect(master);
  const loop = () => { const n = ac.createBufferSource(); n.buffer = noiseBuf; n.loop = true; n.start(t, Math.random() * 1.5); return n; };
  const ng = g(1); loop().connect(filt('lowpass', 170, .5)).connect(ng).connect(out);
  const lfo = ac.createOscillator(); lfo.frequency.value = .04; lfo.connect(g(.2)).connect(ng.gain); lfo.start();
  loop().connect(filt('bandpass', 900, .5)).connect(g(.035)).connect(out);
}

// the order terminal, as in the game: the world's sound drops almost to nothing and a quiet steady hum (two soft tones) takes over;
// when it closes the hum fades and the world comes back
function menuAudio(on) {
  if (!ac) return; const t = ac.currentTime;
  if (ambOut) { const gn = ambOut.gain; gn.cancelScheduledValues(t); gn.setValueAtTime(gn.value, t); gn.setTargetAtTime(on ? .008 : AMB, t, on ? .08 : .5); }
  if (on && !hum) {
    const out = g(0), lp = filt('lowpass', 1500, .5); lp.connect(out).connect(master);
    const os = [[349, .02], [349.6, .012], [659, .009], [174.5, .01]].map(([f, v]) => { const o = ac.createOscillator(); o.frequency.value = f; o.connect(g(v)).connect(lp); o.start(); return o; });
    out.gain.setTargetAtTime(1, t, .25); hum = { out, os };
  } else if (!on && hum) { const h = hum; hum = null; h.out.gain.cancelScheduledValues(t); h.out.gain.setTargetAtTime(0, t, .2); setTimeout(() => h.os.forEach(o => o.stop()), 1500); }
}

// ---------------------------------------------------------------- haptics (iOS 18+ switch trick, vibrate elsewhere)
const hapLabel = document.createElement('label'); const hapInput = document.createElement('input');
hapInput.type = 'checkbox'; hapInput.setAttribute('switch', ''); hapLabel.appendChild(hapInput);
hapLabel.style.cssText = 'position:fixed;left:-100px;top:-100px;opacity:0;pointer-events:none';
document.body.appendChild(hapLabel);
function haptic(ms = 12) { if (!started) return; if (navigator.vibrate) navigator.vibrate(ms); else hapLabel.click(); }

// ---------------------------------------------------------------- sheen on touchable things (a moving glint + soft pulse)
const sheenT = { value: 0 }, sheenStep = { value: 0 };   // sheenStep: when the current parcel became the one she works on
const SHEEN_DELAY = 1.6;   // a glint starts a moment after a part becomes touchable, not the instant it does
function addSheen(mat, s = 1) {
  // the strength remembers when it last rose from zero; the shader waits SHEEN_DELAY after that (and after the parcel's start)
  const uS = { _v: s, on: sheenT.value, get value() { return this._v; }, set value(v) { if (this._v <= 0 && v > 0) this.on = sheenT.value; this._v = v; } };
  const uOn = { get value() { return Math.max(uS.on, sheenStep.value); } };
  mat.onBeforeCompile = sh => {
    sh.uniforms.uSheenT = sheenT; sh.uniforms.uSheenS = uS; sh.uniforms.uSheenOn = uOn;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSheenP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSheenP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSheenP; uniform float uSheenT; uniform float uSheenS; uniform float uSheenOn;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float ph = dot(vSheenP, vec3(0.62, 0.78, 0.2)) * 1.7 - uSheenT * 1.6;
        float b = fract(ph / 4.0);
        float band = smoothstep(0.0, 0.018, b) * (1.0 - smoothstep(0.018, 0.045, b));
        float pulse = 0.5 + 0.5 * sin(uSheenT * 4.0);
        float gate = smoothstep(${SHEEN_DELAY.toFixed(2)}, ${(SHEEN_DELAY + .8).toFixed(2)}, uSheenT - uSheenOn);
        totalEmissiveRadiance += gate * uSheenS * (vec3(1.0, 0.94, 0.78) * band * 1.5 + diffuseColor.rgb * pulse * 0.14); }`);
  };
  mat.customProgramCacheKey = () => 'sheen1';
  mat.userData.sheen = uS; return mat;
}
function sheenOff(mat) { const u = mat.userData.sheen; if (!u) return; const s0 = u.value; tween(300, k => u.value = s0 * (1 - k)); }

// ---------------------------------------------------------------- canvas textures
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, rx = 1, ry = 1) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; return t; }
function speckle(x, w, h, n, col, a = .15, s = 2) { x.fillStyle = col; for (let i = 0; i < n; i++) { x.globalAlpha = Math.random() * a; x.fillRect(Math.random() * w, Math.random() * h, s * Math.random() + .5, s * Math.random() + .5); } x.globalAlpha = 1; }
function corrugated(base, horizontal = false) {
  const [c, x] = cv(256, 256); x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++) {
    const gr = horizontal ? x.createLinearGradient(0, i * 32, 0, i * 32 + 32) : x.createLinearGradient(i * 32, 0, i * 32 + 32, 0);
    gr.addColorStop(0, 'rgba(0,0,0,.28)'); gr.addColorStop(.25, 'rgba(255,255,255,.12)'); gr.addColorStop(.55, 'rgba(255,255,255,.02)'); gr.addColorStop(.8, 'rgba(0,0,0,.18)'); gr.addColorStop(1, 'rgba(0,0,0,.3)');
    x.fillStyle = gr; horizontal ? x.fillRect(0, i * 32, 256, 32) : x.fillRect(i * 32, 0, 32, 256);
  }
  speckle(x, 256, 256, 900, '#5a2a10', .35, 3); speckle(x, 256, 256, 400, '#000', .2, 2);
  for (let i = 0; i < 6; i++) { x.globalAlpha = .18; x.fillStyle = '#7a3b16'; x.fillRect(Math.random() * 256, 200 + Math.random() * 56, 3, 30 + Math.random() * 40); } x.globalAlpha = 1;
  return c;
}
function planks(base = '#b8925f') {
  const [c, x] = cv(512, 512); x.fillStyle = base; x.fillRect(0, 0, 512, 512);
  for (let p = 0; p < 4; p++) {
    const y0 = p * 128; const shade = (Math.random() - .5) * 30;
    x.fillStyle = `rgba(${shade > 0 ? 255 : 0},${shade > 0 ? 230 : 0},${shade > 0 ? 200 : 0},${Math.abs(shade) / 255})`; x.fillRect(0, y0, 512, 128);
    for (let i = 0; i < 26; i++) { x.strokeStyle = `rgba(90,55,25,${.08 + Math.random() * .15})`; x.lineWidth = 1 + Math.random() * 2; x.beginPath(); const yy = y0 + Math.random() * 128; x.moveTo(0, yy);
      for (let xx = 0; xx <= 512; xx += 32) x.lineTo(xx, yy + Math.sin(xx * .02 + i) * 3 + (Math.random() - .5) * 2); x.stroke(); }
    if (Math.random() < .7) { const kx = Math.random() * 512, ky = y0 + 30 + Math.random() * 68; x.fillStyle = 'rgba(80,45,20,.45)'; x.beginPath(); x.ellipse(kx, ky, 10, 6, 0, 0, 7); x.fill(); }
    x.fillStyle = 'rgba(40,22,10,.55)'; x.fillRect(0, y0, 512, 3);
  }
  speckle(x, 512, 512, 1500, '#3a2210', .2, 2);
  return c;
}
function kraft(base = '#b98c5a') {
  const [c, x] = cv(512, 512); x.fillStyle = base; x.fillRect(0, 0, 512, 512);
  speckle(x, 512, 512, 6000, '#5a3a1a', .12, 2); speckle(x, 512, 512, 3000, '#fff', .08, 2);
  for (let i = 0; i < 18; i++) { x.globalAlpha = .06; x.fillStyle = '#000'; x.fillRect(0, i * 28.4, 512, 3); } x.globalAlpha = 1;
  return c;
}
function wrapping() {
  const [c, x] = cv(512, 512); x.fillStyle = '#1f4a3a'; x.fillRect(0, 0, 512, 512);
  speckle(x, 512, 512, 2500, '#000', .15, 2);
  x.fillStyle = '#d8b56a';
  for (let r = 0; r < 8; r++) for (let k = 0; k < 8; k++) { const cx = k * 64 + (r % 2) * 32 + 16, cy = r * 64 + 16; star(x, cx, cy, 9, 4); }
  x.strokeStyle = 'rgba(216,181,106,.35)'; x.lineWidth = 1.5;
  for (let r = 0; r < 8; r++) for (let k = 0; k < 8; k++) { const cx = k * 64 + ((r + 1) % 2) * 32 + 16, cy = r * 64 + 48; x.beginPath(); x.arc(cx, cy, 4, 0, 7); x.stroke(); }
  return c;
}
function satin() { // fine lengthwise weave for ribbons
  const [c, x] = cv(64, 256); x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 64; i += 2) { x.fillStyle = `rgba(0,0,0,${.03 + Math.random() * .05})`; x.fillRect(i, 0, 1, 256); }
  x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, 0, 3, 256); x.fillRect(61, 0, 3, 256);
  return c;
}
function star(x, cx, cy, R, r) { x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5; const rr = i % 2 ? r : R; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } x.closePath(); x.fill(); }
function label(w, h, draw) { const [c, x] = cv(w, h); draw(x, w, h); const t = tex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; }
function stencil(text, sub) {
  return label(1024, 256, (x, w, h) => {
    x.clearRect(0, 0, w, h); x.fillStyle = 'rgba(240,238,230,.88)'; x.font = '600 96px "Barlow Condensed"'; x.textBaseline = 'middle';
    x.fillText(text, 30, 100); x.font = '400 46px "Barlow Condensed"'; x.fillText(sub, 34, 200);
    x.globalCompositeOperation = 'destination-out'; speckle(x, w, h, 2500, '#000', .9, 4); x.globalCompositeOperation = 'source-over';
  });
}
function shippingLabel(to) {
  return label(512, 340, (x, w, h) => {
    x.fillStyle = '#f6f4ee'; x.fillRect(0, 0, w, h); x.strokeStyle = '#222'; x.lineWidth = 3; x.strokeRect(10, 10, w - 20, h - 20);
    x.fillStyle = '#222'; x.font = '600 28px "Barlow Condensed"'; x.fillText('PRIORITY', 26, 50); x.font = '300 22px "Barlow Condensed"'; x.fillText('SHIP TO:', 26, 96);
    x.font = '400 54px "Reenie Beanie"'; x.fillText(to, 40, 150);
    for (let i = 0; i < 60; i++) { const bw = Math.random() < .4 ? 4 : 2; x.fillRect(30 + i * 7.4, 200, bw, 90); }
    x.font = '400 18px "Barlow Condensed"'; x.fillText('1Z 999 251 225 0007 4012', 30, 316);
    speckle(x, w, h, 500, '#000', .08, 2);
  });
}
function fragile() {
  return label(512, 200, (x, w, h) => {
    x.fillStyle = '#c92a1f'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.fillRect(10, 10, w - 20, h - 20); x.fillStyle = '#c92a1f'; x.fillRect(18, 18, w - 36, h - 36);
    x.fillStyle = '#fff'; x.font = '700 92px "Barlow Condensed"'; x.textAlign = 'center'; x.fillText('FRAGILE', w / 2 + 40, 132);
    x.beginPath(); x.moveTo(50, 50); x.lineTo(110, 50); x.lineTo(92, 110); x.lineTo(68, 110); x.closePath(); x.fill(); x.fillRect(76, 110, 8, 40); x.fillRect(60, 148, 40, 8);
  });
}
function stamp(text, col = '#a3241b', rot = -.12) {
  return label(512, 256, (x, w, h) => {
    x.translate(w / 2, h / 2); x.rotate(rot); x.strokeStyle = col; x.fillStyle = col; x.lineWidth = 8; x.strokeRect(-220, -80, 440, 160); x.lineWidth = 3; x.strokeRect(-205, -66, 410, 132);
    let fs = 60; x.font = `700 ${fs}px "Barlow Condensed"`; while (x.measureText(text).width > 370 && fs > 20) { fs -= 2; x.font = `700 ${fs}px "Barlow Condensed"`; }
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 0, 6);
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-out'; speckle(x, w, h, 3000, '#000', .9, 5);
  });
}
function tag(text, head = 'To:', face = '"Reenie Beanie"') {
  return label(256, 400, (x, w, h) => {
    x.fillStyle = '#efe6d2'; x.beginPath(); x.moveTo(40, 0); x.lineTo(w - 40, 0); x.lineTo(w, 60); x.lineTo(w, h); x.lineTo(0, h); x.lineTo(0, 60); x.closePath(); x.fill();
    x.fillStyle = '#7a1a14'; x.beginPath(); x.arc(w / 2, 52, 16, 0, 7); x.fill(); x.fillStyle = '#efe6d2'; x.beginPath(); x.arc(w / 2, 52, 9, 0, 7); x.fill();
    x.fillStyle = '#3a1a10'; x.font = `400 64px ${face}`; x.textAlign = 'center'; if (head) x.fillText(head, w / 2, 170); else x.font = `400 84px ${face}`;
    // a long name goes on two lines, shrunk until each fits the tag
    const ws = text.split(/\s+/), half = Math.ceil(ws.length / 2), lines = ws.length > 1 && x.measureText(text).width > w - 30 ? [ws.slice(0, half).join(' '), ws.slice(half).join(' ')] : [text];
    let fs = head ? 64 : 84; while (fs > 28 && Math.max(...lines.map(l => x.measureText(l).width)) > w - 30) { fs -= 2; x.font = `400 ${fs}px ${face}`; }
    lines.forEach((l, i) => x.fillText(l, w / 2, (head ? (lines.length > 1 ? 250 : 270) : 225) + i * fs));
  });
}
const loader = new THREE.TextureLoader();
function img(path) { const t = loader.load(path); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

function decal(texture, w, h) {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2 }));
}
function std(opts) { return new THREE.MeshStandardMaterial(Object.assign({ roughness: .8, metalness: 0 }, opts)); }
function box(w, h, d, mat) { return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); }
function hitProxy(r) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); m.userData.proxy = true; return m; }

// ---------------------------------------------------------------- vinyl: grooves, track gaps, label, anisotropic shine
const vinylMaps = (() => {
  const N = 1024, c = N / 2, R = N / 2;
  const LAB = .335, WAX = .40, OUT = .975, GAPS = [.53, .645, .755, .86];
  const zone = f => f < LAB ? 'label' : f < WAX ? 'wax' : f > OUT ? 'rim' : GAPS.some(gp => Math.abs(f - gp) < .007) ? 'gap' : 'groove';
  // bump: fine concentric ridges
  const [bc, bx] = cv(N, N); bx.fillStyle = '#808080'; bx.fillRect(0, 0, N, N); bx.lineWidth = 1.1;
  for (let r = WAX * R; r < OUT * R; r += 2.1) { if (zone(r / R) !== 'groove') continue; const v = 70 + Math.random() * 30 | 0; bx.strokeStyle = `rgb(${v},${v},${v})`; bx.beginPath(); bx.arc(c, c, r, 0, 7); bx.stroke(); }
  // roughness (G) and anisotropy direction (RG) + strength (B), per pixel
  const [rc, rx] = cv(N, N), rimg = rx.createImageData(N, N);
  const [ac_, ax] = cv(N, N), aimg = ax.createImageData(N, N);
  const rough = { label: 235, wax: 70, gap: 45, groove: 120, rim: 110 };
  const aStr = { label: 0, wax: 90, gap: 160, groove: 255, rim: 120 };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const px = x - c + .5, py = -(y - c + .5), r = Math.hypot(px, py), f = r / R, z = zone(f), i = (y * N + x) * 4;
    const rv = rough[z] + (z === 'groove' ? (Math.random() * 20 - 10) : 0);
    rimg.data[i] = rv; rimg.data[i + 1] = rv; rimg.data[i + 2] = rv; rimg.data[i + 3] = 255;
    const tx = r ? -py / r : 1, ty = r ? px / r : 0;
    aimg.data[i] = (tx * .5 + .5) * 255; aimg.data[i + 1] = (ty * .5 + .5) * 255; aimg.data[i + 2] = aStr[z]; aimg.data[i + 3] = 255;
  }
  rx.putImageData(rimg, 0, 0); ax.putImageData(aimg, 0, 0);
  const mk = cnv => { const t = new THREE.CanvasTexture(cnv); t.anisotropy = 8; return t; };
  return { bump: mk(bc), rough: mk(rc), aniso: mk(ac_) };
})();
const DISCS = [
  { src: 'img/disc-red.png', edge: '#a3161b', name: 'DISC 1, SIDES 1 AND 2' },
  { src: 'img/disc-splatter.png', edge: '#b8b0a2', name: 'DISC 2, SIDES 3 AND 4' },
  { src: 'img/disc-white.png', edge: '#ddd3c2', name: 'DISC 3, SIDES 5 AND 6' },
];
const discTex = {};
function makeDisc(i) {
  const d = DISCS[i]; const map = discTex[i] ||= img(d.src);
  const face = new THREE.MeshPhysicalMaterial({ map, alphaTest: .5, roughness: 1, roughnessMap: vinylMaps.rough, bumpMap: vinylMaps.bump, bumpScale: 1.2,
    anisotropy: .85, anisotropyMap: vinylMaps.aniso, metalness: 0, specularIntensity: .9 });
  const edge = new THREE.MeshStandardMaterial({ color: d.edge, roughness: .45 });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(.94, .94, .014, 128), [edge, face, face]);
  m.castShadow = false; m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------- cloth ribbon: Verlet strip, 3 particles across, pins, shape springs, box collision
const RROWS = 3;
const _rg = new THREE.Vector3(), _ri = new THREE.Matrix4();
function Ribbon(secs, width, mat, opts = {}) {
  const RR = opts.rows ?? RROWS, MID = (RR - 1) >> 1;   // rows across the width (more rows: the cloth bends over an edge without cutting it)
  // secs: [{ c: centre, w: unit width direction }] in the owner's local space
  const n = secs.length, N = n * RR;
  const p = new Float32Array(N * 3), q = new Float32Array(N * 3), tg = new Float32Array(N * 3);
  const w = new Float32Array(N).fill(1), ks = new Float32Array(N);
  const off = r => (r / (RR - 1) - .5) * width;
  secs.forEach((s, i) => { for (let r = 0; r < RR; r++) { const k = (i * RR + r) * 3, o = off(r); p[k] = s.c.x + s.w.x * o; p[k + 1] = s.c.y + s.w.y * o; p[k + 2] = s.c.z + s.w.z * o; } });
  q.set(p); tg.set(p); const th = Float32Array.from(p);   // th: where a held point actually is, trailing the finger's target
  const C = [];
  const d0 = (a, b) => Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]);
  const link = (a, b, st) => C.push(a, b, d0(a, b), st);
  const id = (s, r) => s * RR + r;
  for (let s = 0; s < n; s++) {
    for (let r = 0; r < RR - 1; r++) link(id(s, r), id(s, r + 1), 1);
    link(id(s, 0), id(s, RR - 1), .8);
    if (s < n - 1) for (let r = 0; r < RR; r++) { link(id(s, r), id(s + 1, r), 1); if (r < RR - 1) { link(id(s, r), id(s + 1, r + 1), .9); link(id(s, r + 1), id(s + 1, r), .9); } }
    if (s < n - 2) for (let r = 0; r < RR; r++) link(id(s, r), id(s + 2, r), opts.bend ?? .45);
  }
  const seglen = new Float32Array(N); for (let s = 0; s < n - 1; s++) for (let r = 0; r < RR; r++) seglen[id(s, r)] = d0(id(s, r), id(s + 1, r));
  const nc = C.length / 4, ci = new Int32Array(nc), cj = new Int32Array(nc), cr = new Float32Array(nc), cs = new Float32Array(nc);
  for (let k = 0; k < nc; k++) { ci[k] = C[k * 4]; cj[k] = C[k * 4 + 1]; cr[k] = C[k * 4 + 2]; cs[k] = C[k * 4 + 3]; }
  // render mesh (its own position buffer, so the tail ends can be notched)
  const rp = new Float32Array(N * 3), uv = new Float32Array(N * 2), idx = [];
  let acc = 0;
  for (let s = 0; s < n; s++) {
    if (s) acc += secs[s].c.distanceTo(secs[s - 1].c);
    for (let r = 0; r < RR; r++) { const a_ = r / (RR - 1), b_ = acc / width * (opts.vScale ?? .5); uv[id(s, r) * 2] = opts.uvSwap ? b_ : a_; uv[id(s, r) * 2 + 1] = opts.uvSwap ? a_ : b_; }
    if (s < n - 1) for (let r = 0; r < RR - 1; r++) { const a = id(s, r), b = a + 1, c = a + RR, d = c + 1; idx.push(a, c, b, b, c, d); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(rp, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.userData.noCast = true;   // cloth lies a hair off its surface: casting it striped itself with shadow acne
  const R = {
    rows: RR, mid: MID, ftl: null, ftlKeep: .9, ftlPasses: 3, lateCollide: !!opts.lateCollide, n, N, p, q, tg, w, ks, mesh, secs, width, off, id, frozen: !!opts.frozen, colliders: opts.colliders || [], fric: opts.fric ?? .35, collide: true,
    grav: opts.grav ?? 26, notch: opts.notch || [], bob: null, rad: opts.rad ?? .006, selfR: opts.self || 0,
    // weight: velocity kept per substep (lower = more air drag), solver passes (more = stiffer), and how fast a held point catches up with the finger
    damp: opts.damp ?? .955, iters: opts.iters ?? 10, follow: opts.follow ?? .2, sub: opts.sub ?? 2,
    pin(s, x, y, z, W, hard = true, k = 1) { this.wake(); for (let r = 0; r < RR; r++) { const i = id(s, r), o = off(r); tg[i * 3] = x + W.x * o; tg[i * 3 + 1] = y + W.y * o; tg[i * 3 + 2] = z + W.z * o;
      if (hard) { if (w[i] !== 0) { th[i * 3] = p[i * 3]; th[i * 3 + 1] = p[i * 3 + 1]; th[i * 3 + 2] = p[i * 3 + 2]; } w[i] = 0; ks[i] = 0; } else { w[i] = 1; ks[i] = k; } } },
    pinRest(s) { this.wake(); for (let r = 0; r < RR; r++) { const i = id(s, r); w[i] = 0; th[i * 3] = tg[i * 3] = p[i * 3]; th[i * 3 + 1] = tg[i * 3 + 1] = p[i * 3 + 1]; th[i * 3 + 2] = tg[i * 3 + 2] = p[i * 3 + 2]; } },
    free(s) { this.wake(); for (let r = 0; r < RR; r++) { const i = id(s, r); w[i] = 1; ks[i] = 0; } },
    centre(s, out = V()) { const i = id(s, MID) * 3; return out.set(p[i], p[i + 1], p[i + 2]); },
    widthDir(s, out = V()) { const a = id(s, 0) * 3, b = id(s, RR - 1) * 3; return out.set(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]).normalize(); },
    kick(fn) { this.wake(); for (let i = 0; i < N; i++) { const v = fn(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); q[i * 3] -= v.x; q[i * 3 + 1] -= v.y; q[i * 3 + 2] -= v.z; } },
    // asleep: still for half a second, so nothing is computed (nor the mesh rebuilt) until a hand, a turn of the parcel or a moving box wakes it
    asleep: false, still: 0, g0: V(), cs: 0, fs: '', eps: opts.sleep ?? 2e-5,
    wake() { this.asleep = false; this.still = 0; },
    step(dt) {
      if (this.frozen) return;
      const sub = this.sub, h = dt / sub, gy = -this.grav * h * h, G = _rg.set(0, 1, 0);
      if (this.mesh.parent) G.transformDirection(_ri.copy(this.mesh.parent.matrixWorld).invert());
      if (this.ran > 150 && !shownChain(this.mesh)) { this.skip = true; return; }   // settled out of sight (a parcel not yet opened): it waits
      this.ran = (this.ran || 0) + 1;
      if (this.asleep) { if (String(this.ftl) === this.fs && G.dot(this.g0) > .9995 && colSig(this.colliders) === this.cs) { this.skip = true; return; } this.wake(); }
      this.skip = false;
      const gx = G.x * gy, gz = G.z * gy, gyy = G.y * gy;
      for (let ss = 0; ss < sub; ss++) {
        for (let i = 0; i < N; i++) {
          const k = i * 3;
          if (w[i] === 0) { q[k] = p[k]; q[k + 1] = p[k + 1]; q[k + 2] = p[k + 2]; continue; }
          for (let a = 0; a < 3; a++) { const v = (p[k + a] - q[k + a]) * this.damp; q[k + a] = p[k + a]; p[k + a] += v + (a === 0 ? gx : a === 1 ? gyy : gz); }
        }
        const fo = this.follow; for (let i = 0; i < N; i++) if (w[i] === 0) { const k = i * 3; th[k] += (tg[k] - th[k]) * fo; th[k + 1] += (tg[k + 1] - th[k + 1]) * fo; th[k + 2] += (tg[k + 2] - th[k + 2]) * fo; }
        const b = this.bob; if (b) { for (let a = 0; a < 3; a++) { const v = (b.p[a] - b.q[a]) * .97; b.q[a] = b.p[a]; b.p[a] += v + (a === 0 ? gx : a === 1 ? gyy : gz); } }
        for (let it = 0; it < this.iters; it++) {
          for (let c = 0; c < nc; c++) {
            const a = ci[c] * 3, bb = cj[c] * 3, wa = w[ci[c]], wb = w[cj[c]], ws = wa + wb; if (!ws) continue;
            const dx = p[bb] - p[a], dy = p[bb + 1] - p[a + 1], dz = p[bb + 2] - p[a + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
            const f = (l - cr[c]) / l * cs[c] / ws;
            p[a] += dx * f * wa; p[a + 1] += dy * f * wa; p[a + 2] += dz * f * wa; p[bb] -= dx * f * wb; p[bb + 1] -= dy * f * wb; p[bb + 2] -= dz * f * wb;
          }
          for (let i = 0; i < N; i++) {
            const k = i * 3;
            if (w[i] === 0) { const s = .5; p[k] += (th[k] - p[k]) * s; p[k + 1] += (th[k + 1] - p[k + 1]) * s; p[k + 2] += (th[k + 2] - p[k + 2]) * s; continue; }
            if (ks[i]) { p[k] += (tg[k] - p[k]) * ks[i]; p[k + 1] += (tg[k + 1] - p[k + 1]) * ks[i]; p[k + 2] += (tg[k + 2] - p[k + 2]) * ks[i]; }
          }
          if (b) { // the bauble hangs from one particle on a thread
            const a = b.at * 3, dx = b.p[0] - p[a], dy = b.p[1] - p[a + 1], dz = b.p[2] - p[a + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
            if (l > b.len) { const wa = w[b.at] * .35, wsum = wa + 1, f = (l - b.len) / l / wsum; p[a] += dx * f * wa; p[a + 1] += dy * f * wa; p[a + 2] += dz * f * wa; b.p[0] -= dx * f; b.p[1] -= dy * f; b.p[2] -= dz * f; }
          }
          if (this.collide && (it === this.iters - 1 || !this.lateCollide)) { for (let i = 0; i < N; i++) if (w[i]) collideP(p, q, i * 3, this.colliders, this.rad, this.fric); if (b) collideP(b.p, b.q, 0, this.colliders, b.rad, .2); }
        }
        if (this.selfR) { // self collision: sections far apart along the strip may not pass through each other (a dropped length lies on top)
          const D = this.selfR * 2, D2 = D * D;
          for (let a = 0; a < n; a++) { const ia = id(a, MID), ka = ia * 3;
            for (let b2 = a + 4; b2 < n; b2++) { const ib = id(b2, MID), kb = ib * 3, wa = w[ia], wb = w[ib], ws = wa + wb; if (!ws) continue;
              const dx = p[kb] - p[ka], dy = p[kb + 1] - p[ka + 1], dz = p[kb + 2] - p[ka + 2], d2 = dx * dx + dy * dy + dz * dz; if (d2 >= D2) continue;
              const l = Math.sqrt(d2) || 1e-6, f = (D - l) / l / ws;
              for (let r = 0; r < RR; r++) { const A = id(a, r) * 3, B = id(b2, r) * 3;
                if (w[id(a, r)]) { p[A] -= dx * f * wa; p[A + 1] -= dy * f * wa; p[A + 2] -= dz * f * wa; }
                if (w[id(b2, r)]) { p[B] += dx * f * wb; p[B + 1] += dy * f * wb; p[B + 2] += dz * f * wb; } } } }
        }
        if (this.ftl) { // the strip can't stretch: from the anchored section hi down to lo, each link is cut back to its rest length
          const [lo, hi, dir = 1] = this.ftl;
          for (let pass = 0; pass < this.ftlPasses; pass++) {   // cut back, push out of the box, again: it settles round an edge instead of cutting across it
          for (let r = 0; r < RR; r++) for (let j = 0; j < hi - lo; j++) {
            const s = dir > 0 ? hi - 1 - j : lo + 1 + j, i = id(s, r), a = i * 3, c = id(s + dir, r) * 3; if (!w[i]) continue;
            const dx = p[a] - p[c], dy = p[a + 1] - p[c + 1], dz = p[a + 2] - p[c + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz), L0 = seglen[dir > 0 ? i : id(s - 1, r)] * 1.01;
            if (l > L0) { const f = L0 / l - 1; p[a] += dx * f; p[a + 1] += dy * f; p[a + 2] += dz * f; q[a] += dx * f * this.ftlKeep; q[a + 1] += dy * f * this.ftlKeep; q[a + 2] += dz * f * this.ftlKeep; }   // q moves too, so the cut-back adds no speed
          }
          if (this.collide) for (let s = lo; s <= hi; s++) for (let r = 0; r < RR; r++) collideP(p, q, id(s, r) * 3, this.colliders, this.rad, this.fric);
          }
        }
      }
      let mv = 0; for (let k = 0; k < N * 3; k++) { const d = Math.abs(p[k] - q[k]); if (d > mv) mv = d; }   // the last substep's largest move
      if (this.bob) for (let a = 0; a < 3; a++) mv = Math.max(mv, Math.abs(this.bob.p[a] - this.bob.q[a]));
      this.mv = mv; this.still = mv < this.eps ? this.still + 1 : 0;
      if (this.still > 30) { this.asleep = true; this.g0.copy(G); this.cs = colSig(this.colliders); this.fs = String(this.ftl); }
    },
    sync() {
      if (this.skip) return;
      rp.set(p);
      for (const s of this.notch) { // dovetail cut: pull the middle of the last section back
        const m = id(s.at, MID) * 3, m2 = id(s.from, MID) * 3; for (let a = 0; a < 3; a++) rp[m + a] = p[m2 + a];
      }
      geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
    },
  };
  R.sync(); if (Q.has('perf')) (window.__ribs ||= []).push(R);
  return R;
}
const shownChain = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
const colSig = boxes => { let h = boxes.length; for (const B of boxes) h += B.min.x + B.min.y * 3 + B.min.z * 7 + B.max.x * 11 + B.max.y * 13 + B.max.z * 17; return h; };   // changes when a box moves
function collideP(p, q, k, boxes, r, fric) {
  for (const B of boxes) {
    const x = p[k], y = p[k + 1], z = p[k + 2];
    if (x < B.min.x - r || x > B.max.x + r || y < B.min.y - r || y > B.max.y + r || z < B.min.z - r || z > B.max.z + r) continue;
    if (B.round) { const R_ = B.round, cx = clamp(x, B.min.x + R_, B.max.x - R_), cy = clamp(y, B.min.y + R_, B.max.y - R_), cz = clamp(z, B.min.z + R_, B.max.z - R_);
      const dx = x - cx, dy = y - cy, dz = z - cz, l = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (l > 1e-5) { if (l >= R_ + r) continue; const push = (R_ + r - l) / l, nx = dx / l, ny = dy / l, nz = dz / l;
        p[k] += dx * push; p[k + 1] += dy * push; p[k + 2] += dz * push;
        for (const [a, nn] of [[0, nx], [1, ny], [2, nz]]) { const vq = p[k + a] - q[k + a]; q[k + a] += vq * fric; }
        const vn = (p[k] - q[k]) * nx + (p[k + 1] - q[k + 1]) * ny + (p[k + 2] - q[k + 2]) * nz; if (vn < 0) { q[k] += vn * nx; q[k + 1] += vn * ny; q[k + 2] += vn * nz; }
        continue; } }
    const pen = [x - (B.min.x - r), (B.max.x + r) - x, y - (B.min.y - r), (B.max.y + r) - y, z - (B.min.z - r), (B.max.z + r) - z];
    let m = 0; for (let i = 1; i < 6; i++) if (pen[i] < pen[m]) m = i;
    const ax = m >> 1, sgn = m & 1 ? 1 : -1;
    p[k + ax] += sgn * pen[m];
    q[k + ax] = p[k + ax];
    for (let a = 0; a < 3; a++) if (a !== ax) q[k + a] += (p[k + a] - q[k + a]) * fric;
  }
}
// resample a path (sharp corners kept when linear) into sections ~seg apart
function samplePath(pts, seg, smooth_ = true) {
  if (smooth_) { const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); const n = Math.max(2, Math.round(c.getLength() / seg)); return Array.from({ length: n + 1 }, (_, i) => c.getPointAt(i / n)); }
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const tot = L[L.length - 1], n = Math.max(2, Math.round(tot / seg)), out = [];
  for (let i = 0, j = 0; i <= n; i++) { const d = tot * i / n; while (j < pts.length - 2 && L[j + 1] < d) j++; out.push(pts[j].clone().lerp(pts[j + 1], (d - L[j]) / (L[j + 1] - L[j] || 1))); }
  return out;
}

// ---------------------------------------------------------------- flat ribbon strips (bow loops, tails)
function ribbonStrip(points, width, side, twist = 0) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', .5);
  const n = 56, pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, p = curve.getPoint(u), tg = curve.getTangent(u);
    const s = side.clone().addScaledVector(tg, -side.dot(tg)).normalize().applyAxisAngle(tg, twist * Math.sin(u * Math.PI));
    pos.push(...p.clone().addScaledVector(s, width / 2).toArray(), ...p.clone().addScaledVector(s, -width / 2).toArray());
    uv.push(0, u * 3, 1, u * 3);
    if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals(); return geo;
}

// ---------------------------------------------------------------- particles
const PMAX = 900;
function makeParticles(size, tx) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PMAX * 3), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(PMAX * 3), 3));
  const mat = new THREE.PointsMaterial({ size, vertexColors: true, map: tx, transparent: true, depthWrite: false, alphaTest: .05 });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);
  return { pts, list: [], i: 0 };
}
const dotTex = (() => { const [c, x] = cv(64, 64); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(.5, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const chunkTex = (() => { const [c, x] = cv(64, 64); x.fillStyle = '#fff'; x.beginPath(); x.ellipse(32, 32, 26, 18, .5, 0, 7); x.fill(); return new THREE.CanvasTexture(c); })();
const fine = makeParticles(.05, dotTex), chunky = makeParticles(.13, chunkTex);
function burst(sys, at, n, color, speed = 2, up = 1.5, life = 1.4, grav = 4, spread = .2) {
  const col = new THREE.Color(color);
  for (let k = 0; k < n; k++) {
    sys.list[sys.i] = { pos: at.clone().add(V((Math.random() - .5) * spread, (Math.random() - .5) * spread, (Math.random() - .5) * spread)),
      vel: V((Math.random() - .5) * speed, Math.random() * up + .2, (Math.random() - .5) * speed), life: life * (.6 + Math.random() * .6), age: 0, grav,
      col: col.clone().offsetHSL(0, 0, (Math.random() - .5) * .15) };
    sys.i = (sys.i + 1) % PMAX;
  }
}
function stepParticles(sys, dt) {
  const pos = sys.pts.geometry.attributes.position.array, col = sys.pts.geometry.attributes.color.array;
  for (let i = 0; i < PMAX; i++) {
    const p = sys.list[i];
    if (!p || p.age > p.life) { pos[i * 3 + 1] = 9999; continue; }
    p.age += dt; p.vel.y -= p.grav * dt; p.vel.multiplyScalar(1 - dt * .6); p.pos.addScaledVector(p.vel, dt);
    pos[i * 3] = p.pos.x; pos[i * 3 + 1] = p.pos.y; pos[i * 3 + 2] = p.pos.z;
    const f = 1 - smooth(.6, 1, p.age / p.life);
    col[i * 3] = p.col.r * f; col[i * 3 + 1] = p.col.g * f; col[i * 3 + 2] = p.col.b * f;
  }
  sys.pts.geometry.attributes.position.needsUpdate = true; sys.pts.geometry.attributes.color.needsUpdate = true;
}
function rebaseParticles(sys, m) { for (const p of sys.list) if (p) { p.pos.applyMatrix4(m); p.vel.transformDirection(m).multiplyScalar(p.vel.length()); } }
const SNOWN = 360;
const motes = (() => { // snowfall in front of the backdrop; how much depends on the parcel
  const geo = new THREE.BufferGeometry(), arr = new Float32Array(SNOWN * 3);
  for (let i = 0; i < SNOWN; i++) { arr[i * 3] = (Math.random() - .5) * 9; arr[i * 3 + 1] = (Math.random() - .5) * 9; arr[i * 3 + 2] = -2.5 - Math.random() * 11; }
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3)); geo.setDrawRange(0, 0);
  const m = new THREE.Points(geo, new THREE.PointsMaterial({ size: .05, map: dotTex, transparent: true, opacity: .8, depthWrite: false, color: 0xf4f7fb }));
  m.userData.speed = Float32Array.from({ length: SNOWN }, () => .25 + Math.random() * .45);
  m.frustumCulled = false; camera.add(m); return m;
})();
// ---------------------------------------------------------------- backdrops: flat, blurred, more Christmas with every parcel
const BG = [
  { src: 'img/bg/0.jpg', pos: '50% 50%', b: .78, snow: 40, hemi: '#e3e8ef', sun: '#fff6ec' },
  { src: 'img/bg/1.jpg', pos: '50% 50%', b: .8, snow: 120, hemi: '#e3e9f0', sun: '#fff6ec' },
  { src: 'img/bg/2.jpg', pos: '44% 50%', b: .8, snow: 200, hemi: '#e4e7ee', sun: '#fff4e8' },
  { src: 'img/bg/3.jpg', pos: '50% 50%', b: .7, snow: 230, hemi: '#e6e6ed', sun: '#fff3e7' },
  { src: 'img/bg/4.jpg', pos: '50% 50%', b: .85, snow: 260, hemi: '#e7e8e8', sun: '#fff2e4' },
  { src: 'img/bg/5.jpg', pos: '37% 50%', b: .92, snow: 300, hemi: '#e7e6e4', sun: '#ffefde' },
  { src: 'img/bg/6.jpg', pos: '30% 50%', b: .92, snow: 320, hemi: '#e7e5e3', sun: '#ffeedc' },
  { src: 'img/bg/7.jpg', pos: '30% 50%', b: 1, snow: 160, hemi: '#e7e4e3', sun: '#ffeedc' },
];
// (the backdrops are fetched by the preload, before she starts)
const bgWrap = document.getElementById('bg'), bgEls = [...document.querySelectorAll('.bgl')];
let bgFront = 0, bgIdx = -1;
function setBackdrop(i, instant = false) {
  i = Math.min(i, BG.length - 1); if (i === bgIdx) return; bgIdx = i; const b = BG[i];
  const old = bgEls[bgFront], nw = bgEls[1 - bgFront]; bgFront = 1 - bgFront;
  nw.style.transition = 'none'; nw.style.backgroundImage = `url(${preURL(b.src)})`; nw.style.backgroundPosition = b.pos; nw.style.filter = `brightness(${b.b * BG_DIM})`;
  nw.style.zIndex = 1; old.style.zIndex = 0; nw.style.opacity = instant ? 1 : 0; nw.style.transform = instant ? 'scale(1)' : 'scale(.86)';
  void nw.offsetWidth; nw.style.transition = '';
  nw.style.opacity = 1; nw.style.transform = 'scale(1)';
  if (instant) old.style.opacity = 0; else { old.style.transform = 'scale(1.4)'; setTimeout(() => { if (bgEls[bgFront] !== old) { old.style.transition = 'none'; old.style.opacity = 0; } }, 1800); }
  const h0 = hemi.color.clone(), s0 = sun.color.clone(), h1 = new THREE.Color(b.hemi), s1 = new THREE.Color(b.sun), n0 = motes.geometry.drawRange.count;
  if (instant) { hemi.color.copy(h1); sun.color.copy(s1); motes.geometry.setDrawRange(0, b.snow); }
  else tween(1700, k => { hemi.color.lerpColors(h0, h1, k); sun.color.lerpColors(s0, s1, k); motes.geometry.setDrawRange(0, Math.round(lerp(n0, b.snow, k))); });
}

// ---------------------------------------------------------------- camera framing
let shake = 0;
function fitDist(r) {
  const vf = THREE.MathUtils.degToRad(camera.fov);
  const hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect);
  return r / Math.sin(Math.min(vf, hf) / 2);
}
// frame a w x h box centred at cy, leaving `top`/`bottom` fractions of the screen free
function framePose(L, fr) {
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const avail = 1 - (fr.top || 0) - (fr.bottom || 0);
  const d = Math.max((fr.h / 2) / (t * avail), (fr.w / 2) / (t * camera.aspect)) * 1.05 + (fr.depth || .6);
  const Hv = 2 * d * t;
  const lookY = fr.cy + ((fr.top || 0) + avail / 2 - .5) * Hv;
  const e = L.elev, cx = fr.cx || 0, pos = V(cx, lookY + Math.sin(e) * d, Math.cos(e) * d);
  const m = new THREE.Matrix4().lookAt(pos, V(cx, lookY, 0), V(0, 1, 0));
  return { pos, quat: new THREE.Quaternion().setFromRotationMatrix(m) };
}
function viewPose(L) {
  if (L.frame) return framePose(L, L.frame);
  const d = fitDist(L.radius), e = L.elev;
  const pos = V(0, Math.sin(e) * d + L.lookY, Math.cos(e) * d);
  const m = new THREE.Matrix4().lookAt(pos, V(0, L.lookY, 0), V(0, 1, 0));
  return { pos, quat: new THREE.Quaternion().setFromRotationMatrix(m) };
}
let current = null, transitioning = false;
// a scripted turn to a set yaw also undoes her own turn, by the shortest way round
function turnTo(L, yaw, ms) {
  const y0 = L.yaw, u0 = Math.atan2(Math.sin(L.userYaw), Math.cos(L.userYaw)), p0 = L.userPitch;
  return tween(ms, k => { L.yaw = lerp(y0, yaw, k); L.userYaw = u0 * (1 - k); L.userPitch = p0 * (1 - k); });
}
function placeCamera(L) { const { pos, quat } = viewPose(L); camera.position.copy(pos); camera.quaternion.copy(quat); }
async function camToFrame(L, fr, ms) {
  L.frame = fr; const { pos, quat } = viewPose(L);
  const p0 = camera.position.clone(), q0 = camera.quaternion.clone();
  await tween(ms, k => { camera.position.lerpVectors(p0, pos, k); camera.quaternion.slerpQuaternions(q0, quat, k); });
}

// ---------------------------------------------------------------- gesture hint (a ghost fingertip showing what to do)
const finger = document.getElementById('finger');
let gestureFn = null, lastInteract = 0;
// no fingertip on a spot she can't see: something of the parcel between the camera and it (checked a few times a second)
const seenRC = new THREE.Raycaster(), seen = { t: 0, ok: true };
function gestureSeen(g_, now) {
  if (now - seen.t < 250 || !current) return seen.ok; seen.t = now;
  seen.ok = pointSeen(g_.a) && (!g_.b || pointSeen(g_.b));   // a drag must start and end in view
  return seen.ok;
}
function pointSeen(p) {
  const dir = p.clone().sub(camera.position), dist = dir.length(); seenRC.set(camera.position, dir.divideScalar(dist)); seenRC.far = dist;
  const tol = Math.max(.12, current.radius * .05);
  const ms = []; current.root.traverseVisible(o => { if (o.isMesh && !o.userData.proxy && o !== current.shadow) ms.push(o); });   // not the parcels nested inside, still hidden
  return !seenRC.intersectObjects(ms, false).some(h => {
    if (h.distance > dist - tol) return false;
    const m = Array.isArray(h.object.material) ? h.object.material[h.face?.materialIndex ?? 0] : h.object.material;
    if (!m || m.visible === false || (m.transparent && m.opacity < .05)) return false;
    for (let o = h.object; o; o = o.parent) if (!o.visible) return false;
    return true;
  });
}
const GESTURE_DELAY = AUTO ? 1600 : 20000;   // the ghost fingertip waits 20 s without progress before it shows her what to do
function showGesture(now) {
  const idle = now - lastInteract;
  if (!gestureFn || insp || transitioning || idle < GESTURE_DELAY) { finger.style.opacity = 0; return; }
  const g_ = gestureFn(); if (!g_ || !gestureSeen(g_, now)) { finger.style.opacity = 0; return; }
  const scr = w => { const v = w.clone().project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
  const c = ((idle - GESTURE_DELAY) % 2000) / 2000;
  let [x, y] = scr(g_.a), s = 1, o;
  if (g_.hold) { s = c < .15 ? 1.3 - c / .15 * .4 : .9 + .04 * Math.sin(c * 40); o = smooth(0, .1, c) * (1 - smooth(.75, .9, c)); }
  else if (g_.b) {
    const [x2, y2] = scr(g_.b), k = ease.inOut(smooth(.18, .78, c));
    x = lerp(x, x2, k); y = lerp(y, y2, k); s = c < .18 ? 1.25 - c / .18 * .3 : .95; o = smooth(0, .12, c) * (1 - smooth(.82, .95, c));
  } else { s = 1 + .35 * Math.max(0, Math.sin(c * Math.PI * 2)); o = smooth(0, .1, c) * (1 - smooth(.7, .95, c)); }
  finger.style.opacity = o; finger.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${s})`;
}

// ---------------------------------------------------------------- layer base
const shadowTex = (() => { const [c, x] = cv(128, 128); const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
function Layer(o) {
  const root = new THREE.Group(), floater = new THREE.Group(); root.add(floater);
  parking.add(root);   // parked from the start: a maker that hands the thread back mid-build must not look abandoned to its own sims
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0 }));
  shadow.rotation.x = -Math.PI / 2; shadow.visible = false; root.add(shadow);   // the soft blob under each parcel is off: the sun's own shadow is enough
  return Object.assign({ root, floater, shadow, radius: 2, elev: .2, yaw: .4, lookY: 0, interactive: [], userYaw: 0, userPitch: 0, active: false, anchor: new THREE.Group(), floorY: -1, shadowW: 3,
    exitDir: V(0, -1, -.3) }, o);
}
// when she tilts a parcel its corners swing down; the floor shadow goes down with the lowest one so nothing cuts through it
const _tb = new THREE.Box3(), _tm = new THREE.Matrix4(), _tv = V();
function parcelBox(L) {   // the parcel's own parts in floater space: not its contents, hit targets or invisible helpers
  const f = L.floater, b = new THREE.Box3(); f.updateMatrixWorld(true); const inv = f.matrixWorld.clone().invert();
  f.traverse(o => {
    if (!o.isMesh || o.userData.proxy || !o.geometry.attributes.position) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material; if (!m || m.visible === false || (m.transparent && m.opacity === 0)) return;
    for (let p = o; p && p !== f; p = p.parent) if (!p.visible || p === L.anchor) return;
    b.union(_tb.setFromBufferAttribute(o.geometry.attributes.position).applyMatrix4(_tm.multiplyMatrices(inv, o.matrixWorld)));
  });
  return b;
}
function tiltDrop(L) {
  const b = L.tiltBox ||= parcelBox(L); if (b.isEmpty()) return 0;
  _tm.makeRotationFromEuler(L.floater.rotation); let low = Infinity;
  for (let i = 0; i < 8; i++) { _tv.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(_tm); low = Math.min(low, _tv.y); }
  return Math.min(0, low - b.min.y);
}

// ================================================================= 1. CONTAINER
// helpers shared by the container and the crate: mesh shorthands, a seeded random (the same wear every visit), painted wear
const cStd = (color, rough = .7, metal = 0, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMap: caseEnv(), envMapIntensity: metal > .3 ? 1 : .35, ...o });
const RB = (w, h, d, r = .02, s = 2) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, Math.min(w, h, d) / 2 - 1e-4));
const CY = (r, h, n = 20) => new THREE.CylinderGeometry(r, r, h, n);
function cAdd(parent, geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; }
function cGrp(parent, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }
let cSeed = 7; const cRnd = () => ((cSeed = (cSeed * 16807) % 2147483647) / 2147483647);
const cFont = (px, w = 600) => `${w} ${px}px "Barlow Condensed"`;
function cTex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function cImg(u) { return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = preURL(u); }); }
function cDecal(parent, t, w, h, x, y, z, ry = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }));
  m.position.set(x, y, z); m.rotation.y = ry; parent.add(m); return m;
}
function blotches(x, w, h, n, col, a, rmin, rmax) {
  for (let i = 0; i < n; i++) { const r = rmin + cRnd() * (rmax - rmin), px = cRnd() * w, py = cRnd() * h, g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, col.replace('A', a * (.4 + cRnd() * .6))); g.addColorStop(1, col.replace('A', 0)); x.fillStyle = g; x.fillRect(px - r, py - r, 2 * r, 2 * r); }
}
function erode(x, w, h, n, s) { x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) { x.globalAlpha = cRnd() * .8; x.fillRect(cRnd() * w, cRnd() * h, 1 + cRnd() * s, 1 + cRnd() * s); } x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; }
// corrugated sheet: trapezoid profile along x, height along y, ridges toward +z, flat facets; `dent` pushes the sheet in and out
function corrGeo(len, h, per, amp, rows = 1, dent = null) {
  const n = Math.max(1, Math.round(len / per)), p = len / n, S = [];
  for (let i = 0; i < n; i++) { const s = -len / 2 + i * p; S.push([s, 0], [s + .34 * p, 0], [s + .46 * p, amp], [s + .88 * p, amp]); }
  S.push([len / 2, 0]);
  const pos = [], uv = [], P = (s, nn, y) => [s, y, nn + (dent ? dent(s, y) : 0)];
  for (let r = 0; r < rows; r++) { const y0 = -h / 2 + h * r / rows, y1 = -h / 2 + h * (r + 1) / rows;
    for (let i = 0; i < S.length - 1; i++) { const [s0, n0] = S[i], [s1, n1] = S[i + 1], q = [P(s0, n0, y0), P(s1, n1, y0), P(s1, n1, y1), P(s0, n0, y1)];
      for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...q[k]); uv.push((q[k][0] + len / 2) / len, (q[k][1] + h / 2) / h); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals(); return g;
}
// years at sea: sun-faded patches; the markings and the painted logo worn through; then road dust, rust runs, chips and scratches over everything
const C_PAINT = '#3e6a86', C_INK = '#e8e3d4';
function seaPaint(w, h, draw) {
  const [c, x] = cv(w, h); x.fillStyle = C_PAINT; x.fillRect(0, 0, w, h);
  blotches(x, w, h, 26, 'rgba(255,250,235,A)', .09, w * .04, w * .22);
  blotches(x, w, h, 18, 'rgba(20,30,40,A)', .1, w * .03, w * .15);
  if (draw) { const [c2, x2] = cv(w, h); x2.fillStyle = C_INK; x2.strokeStyle = C_INK; draw(x2, w, h); erode(x2, w, h, w * 9, 4);
    x2.globalCompositeOperation = 'destination-out'; blotches(x2, w, h, 14, 'rgba(0,0,0,A)', .3, w * .02, w * .08); x2.globalCompositeOperation = 'source-over';   // flaked patches
    x.drawImage(c2, 0, 0); }
  const d = x.createLinearGradient(0, h * .62, 0, h); d.addColorStop(0, 'rgba(92,70,48,0)'); d.addColorStop(1, 'rgba(92,70,48,.5)'); x.fillStyle = d; x.fillRect(0, 0, w, h);
  for (let i = 0; i < w / 9; i++) {
    const px = cRnd() * w, py = cRnd() < .6 ? cRnd() * h * .08 : cRnd() * h, len = 30 + cRnd() * h * .35, g = x.createLinearGradient(0, py, 0, py + len);
    g.addColorStop(0, `rgba(122,58,24,${.25 + cRnd() * .4})`); g.addColorStop(1, 'rgba(122,58,24,0)'); x.fillStyle = g; x.fillRect(px, py, 1.5 + cRnd() * 4, len);
  }
  for (let i = 0; i < w / 14; i++) { const px = cRnd() * w, py = cRnd() * h, r = 1.5 + cRnd() * 5; x.fillStyle = `rgba(${110 + cRnd() * 40},${50 + cRnd() * 20},20,${.5 + cRnd() * .4})`; x.beginPath(); x.ellipse(px, py, r * (1 + cRnd()), r, cRnd() * 3, 0, 7); x.fill(); }
  x.strokeStyle = 'rgba(210,215,205,.35)'; x.lineCap = 'round';
  for (let i = 0; i < w / 18; i++) { const px = cRnd() * w, py = cRnd() * h, a = cRnd() * Math.PI, l = 6 + cRnd() * 60; x.lineWidth = .6 + cRnd() * 1.4; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }
  return cTex(c);
}
function codeBlock(x, X, Y, px) {   // owner code, serial and the check digit in its box, then the size and type code
  x.font = cFont(px); x.textBaseline = 'alphabetic';
  x.fillText('BRDU', X, Y); const w1 = x.measureText('BRDU ').width; x.fillText('251225', X + w1, Y); const w2 = x.measureText('251225 ').width;
  x.fillText('3', X + w1 + w2 + px * .12, Y); x.lineWidth = px * .06; x.strokeRect(X + w1 + w2, Y - px * .78, px * .62, px * .86);
  x.font = cFont(px * .7); x.fillText('22G1', X + w1 + w2 + px * .05, Y + px * .86);
}
async function makeContainer() {
  const L = Layer({ title: 'SHIPPING CONTAINER', hint: 'Lift the handles', radius: 3.7, elev: .16, yaw: .55, floorY: -1.9, shadowW: 8, exitDir: V(0, -.8, -1) });
  const W = 2.4, H = 2.6, D = 6, f = L.floater; cSeed = 11;
  const logo = await cImg('img/logo-fragile.png').catch(() => null);   // one-colour grey mask of the Fragile Express mark
  const painted = (x, cx, cy, h) => { if (!logo) return; const w = h * logo.width / logo.height; x.save(); x.globalAlpha = .85; x.drawImage(logo, cx - w / 2, cy - h / 2, w, h); x.restore(); };
  const frameM = cStd('#375e77', .74, .12), castM = cStd('#3a3430', .55, .5), rodM = cStd('#8f979b', .55, .85), rubber = cStd('#141618', .9);
  const dent = (s, y) => .012 * Math.sin(s * 1.7 + y * .8) * Math.sin(y * 2.3 + 1) + (Math.abs(s - 1.3) < .5 && y < -.4 ? -.03 * Math.cos((s - 1.3) / .5 * Math.PI / 2) * (1 + y) : 0);
  // frame: posts, rails, headers, sills, eight castings with their oval apertures
  const castTex = (() => { const [c, x] = cv(128, 128); x.fillStyle = '#3a3430'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#07090a'; x.beginPath(); x.ellipse(64, 64, 34, 20, 0, 0, 7); x.fill();
    x.strokeStyle = 'rgba(255,255,255,.12)'; x.lineWidth = 2; x.beginPath(); x.ellipse(64, 66, 35, 21, 0, 0, Math.PI); x.stroke(); blotches(x, 128, 128, 6, 'rgba(120,60,24,A)', .5, 8, 26); return cTex(c); })();
  const cast = cStd('#ffffff', .6, .45, { map: castTex });
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) cAdd(f, RB(.2, .17, .2, .012), cast, sx * (W / 2 - .1), sy * (H / 2 - .085), sz * (D / 2 - .1));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cAdd(f, RB(.15, H - .34, .15, .012), frameM, sx * (W / 2 - .085), 0, sz * (D / 2 - .085));
  for (const sx of [-1, 1]) { cAdd(f, RB(.1, .12, D - .4, .01), frameM, sx * (W / 2 - .06), H / 2 - .07, 0); cAdd(f, RB(.12, .2, D - .4, .01), frameM, sx * (W / 2 - .07), -H / 2 + .1, 0); }
  for (const sz of [-1, 1]) { cAdd(f, RB(W - .4, .2, .14, .01), frameM, 0, H / 2 - .11, sz * (D / 2 - .08)); cAdd(f, RB(W - .4, .22, .16, .01), frameM, 0, -H / 2 + .11, sz * (D / 2 - .09)); }
  // walls: corrugated sides and end, shallow-ribbed roof; paint, wear and markings are one texture per sheet, so the ridges shade the logo too
  const sideH = H - .32, sideL = D - .36;
  for (const sx of [-1, 1]) {
    const t = seaPaint(2048, 820, x => { painted(x, 1000, 420, 640); codeBlock(x, 1600, 120, 70); });
    const m = cAdd(f, corrGeo(sideL, sideH, .28, .05, 8, dent), cStd('#ffffff', .82, .12, { side: THREE.DoubleSide, map: t }), sx * (W / 2 - .085), 0, 0);
    m.rotation.y = sx * Math.PI / 2;   // ridges out; the marks read front to back on the left, back to front on the right
  }
  const back = cAdd(f, corrGeo(W - .32, sideH, .28, .05, 8, dent), cStd('#ffffff', .82, .12, { side: THREE.DoubleSide, map: seaPaint(512, 600, x => codeBlock(x, 60, 120, 60)) }), 0, 0, -D / 2 + .09); back.rotation.y = Math.PI;
  const roof = cAdd(f, corrGeo(D - .36, W - .26, .5, .018), cStd('#ffffff', .82, .12, { side: THREE.DoubleSide, map: seaPaint(1024, 400) }), 0, H / 2 - .07, 0); roof.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
  cAdd(f, new THREE.BoxGeometry(W - .2, .12, D - .3), frameM, 0, -H / 2 + .08, 0);
  // inside: dark paint and a timber floor
  cAdd(f, new THREE.BoxGeometry(W - .2, H - .26, D - .3), cStd('#14181b', .92, .05, { side: THREE.BackSide }));
  const fl = cAdd(f, new THREE.PlaneGeometry(W - .24, D - .4), std({ map: tex(planks('#6e5035'), 2, 6), roughness: .9 }), 0, -H / 2 + .145, 0); fl.rotation.x = -Math.PI / 2;
  const lampAt = new THREE.Object3D(); lampAt.position.set(0, .6, D / 2 - 1.2); f.add(lampAt); const lamp = sharedLamp(PT_A, 0xffd7a0, 7, L, lampAt); L.lamp = lamp;
  // ---- doors: corrugated leaves in a frame, four hinges each, two lock rods each with cams, guides, a handle and its retainer
  const leafW = (W - .34) / 2, leafH = H - .44, doors = [], handles = [];
  L.doors = doors; L.lamp = null; L.handles = handles;
  for (const s of [1, -1]) {
    const pivot = cGrp(f, s * (W / 2 - .16), 0, D / 2 - .02), leaf = cGrp(pivot, -s * leafW / 2, 0, 0);
    const t = seaPaint(512, 1080, s > 0 ? x => { codeBlock(x, 54, 130, 70); painted(x, 256, 390, 290); } : x => {
      x.font = cFont(34, 500); const R_ = [['MAX. GROSS', '30,480 KG', '67,200 LB'], ['TARE', '2,300 KG', '5,070 LB'], ['NET', '28,180 KG', '62,130 LB'], ['CU. CAP.', '33.2 CU.M', '1,172 CU.FT']];
      R_.forEach((r, i) => { x.fillText(r[0], 190, 120 + i * 42); x.fillText(r[1], 320, 120 + i * 42); x.fillText(r[2], 420, 120 + i * 42); });
      x.fillRect(190, 330, 150, 92); x.fillStyle = C_PAINT; x.font = '15px "Share Tech Mono"'; ['CSC SAFETY APPROVAL', 'BRDU 2512253', 'MFD 2026-12', 'MAX GROSS 30480KG'].forEach((l, i) => x.fillText(l, 198, 354 + i * 19)); });
    cAdd(leaf, corrGeo(leafW - .12, leafH - .16, .25, .032, 6, dent), cStd('#ffffff', .82, .12, { side: THREE.DoubleSide, map: t }));
    cAdd(leaf, RB(leafW, .09, .07, .01), frameM, 0, leafH / 2 - .045, 0); cAdd(leaf, RB(leafW, .1, .07, .01), frameM, 0, -leafH / 2 + .05, 0);
    cAdd(leaf, RB(.07, leafH, .07, .01), frameM, -leafW / 2 + .035, 0, 0); cAdd(leaf, RB(.07, leafH, .07, .01), frameM, leafW / 2 - .035, 0, 0);
    cAdd(leaf, new THREE.BoxGeometry(.025, leafH, .04), rubber, -s * (leafW / 2 + .005), 0, 0);   // gasket on the meeting edge
    for (const hy of [-.92, -.32, .32, .92]) { cAdd(pivot, RB(.2, .07, .05, .01), frameM, -s * .08, hy, .05); cAdd(pivot, CY(.022, .1, 10), rodM, 0, hy, .045); }
    for (const fr of [.26, .72]) {
      const bx = -s * leafW * fr, rod = cGrp(pivot, bx, 0, .1);
      cAdd(rod, CY(.027, leafH + .22, 14), rodM);
      for (const ey of [-1, 1]) { cAdd(rod, RB(.07, .07, .09, .01), rodM, 0, ey * (leafH / 2 + .07), .03); cAdd(f, RB(.13, .09, .09, .01), castM, pivot.position.x + bx, ey * (leafH / 2 + .07), D / 2 + .1); }
      for (const gy of [-.62, .55]) cAdd(pivot, RB(.1, .05, .06, .008), frameM, bx, gy, .07);
      cAdd(rod, RB(.08, .08, .06, .01), rodM, 0, -.05, .02);   // hub
      const hm = addSheen(cStd('#8f979b', .5, .85)), gm = addSheen(cStd('#1d2124', .6, 0));
      const hp = cGrp(rod, 0, -.05, .045); cAdd(hp, RB(.045, .66, .028, .01), hm, 0, -.33, 0); cAdd(hp, RB(.065, .16, .05, .02), gm, 0, -.6, .01);
      const ret = cGrp(pivot, bx, -.76, .06); cAdd(ret, RB(.12, .09, .07, .01), frameM);
      const cat = cGrp(ret, 0, .05, .045); cAdd(cat, RB(.1, .1, .018, .006), rodM, 0, -.05, 0);
      const proxy = hitProxy(.42); proxy.position.set(bx, -.58, .22); pivot.add(proxy);
      const H_ = { rod, hp, cat, s, proxy, mats: [hm, gm], done: false, turn: fr > .5 ? 80 * Math.PI / 180 : Math.PI / 2, inner: fr > .5 };   // fr is measured from the hinge, so fr .72 is an inner handle: those two stop at 80 degrees
      proxy.userData.down = () => liftHandle(H_); handles.push(H_); L.interactive.push(proxy);
    }
    handles[handles.length - 1].outer = handles[handles.length - 2];   // this door's inner handle knows its outer one
    doors.push(pivot);
  }
  L.anchor.position.set(0, -H / 2 + .67, D / 2 - 1.5); L.anchor.scale.setScalar(.6); f.add(L.anchor);   // the crate on the timber floor, on its skids
  L.gesture = () => { const h = handles.find(x => !x.done); return h && { a: h.proxy.getWorldPosition(V()) }; };
  let resolveOpen; L.opened = new Promise(r => resolveOpen = r);
  // the first handle she touches brings the view in towards the doors (not all the way); once every handle is up it goes back out
  let zoomed = false;
  const zoomDoors = on => { const tok = L.zoomTok = {};   // the camera is only placed on a change, so it is moved here: from where it is to the new framing
    const hy = handles.reduce((a, h) => a + h.proxy.getWorldPosition(V()).y, 0) / handles.length;
    L.radius = on ? 2.35 : 3.7; L.lookY = on ? hy * .8 : 0; turnTo(L, on ? .22 : .55, 750);
    const { pos, quat } = viewPose(L), p0 = camera.position.clone(), q0 = camera.quaternion.clone();
    return tween(750, k => { if (L.zoomTok !== tok || transitioning) return; camera.position.lerpVectors(p0, pos, k); camera.quaternion.slerpQuaternions(q0, quat, k); }, ease.inOut); };
  async function liftHandle(h) {
    if (h.done) return; h.done = true; L.interactive = L.interactive.filter(p => p !== h.proxy); h.mats.forEach(sheenOff);
    if (!zoomed) { zoomed = true; zoomDoors(true); }
    haptic(); SFX.tick(.4);
    await tween(160, k => { h.cat.rotation.x = -1.7 * k; }, ease.out);   // the retainer's catch flips up
    await tween(260, k => { h.hp.rotation.x = -1.42 * k; }, ease.out);   // the handle comes out of the retainer
    SFX.clank(.9 + Math.random() * .2); haptic(20);
    const turn = h.inner && !h.outer.done ? 25 * Math.PI / 180 : h.turn;   // an inner handle turned first stops short, so the outer one can still swing past it
    await tween(340, k => { h.rod.rotation.y = h.s * turn * k; }, h.inner ? ease.out : ease.back);   // and turns the rod: the cams leave their keepers
    burst(fine, h.hp.getWorldPosition(V()), 8, '#9a5a2e', .4, .3, 1, 3, .05);
    if (handles.every(x => x.done) && !L.opening) { L.opening = true; zoomDoors(false); openDoors(); }
  }
  async function openDoors() {
    setHint(''); await wait(350);
    SFX.creak(2.2, .55, 55); SFX.clank(.6, .6); shake = .08; haptic(30);
    L.anchor.visible = true;
    burst(fine, f.localToWorld(V(0, 0, D / 2 + .1)), 40, '#c9c2b2', .8, .5, 2.4, .6, 2);
    // the handles drop back against the doors as they swing, so none sticks out past an edge-on door
    await tween(1900, k => { doors[0].rotation.y = k * 2.2; doors[1].rotation.y = -k * 2.2; lamp.intensity = k * 5;
      const fk = 1 - ease.inOut(smooth(0, .3, k)); handles.forEach(h => { h.hp.rotation.x = -1.42 * fk; }); }, ease.out);
    SFX.thud(.6); shake = .05;
    resolveOpen();
  }
  // the crate slides out through the doors before the container leaves
  L.anchorReveal = async () => {
    const z0 = L.anchor.position.z, y0 = L.anchor.position.y;
    SFX.whoosh(1.2, .3, 200, 1200); SFX.creak(.8, .2, 120);
    await tween(1300, k => { L.anchor.position.z = z0 + k * 3.1; L.anchor.position.y = y0 + Math.sin(k * Math.PI) * .12 + smooth(.6, 1, k) * .5; }, ease.inOut);
  };
  L.autoOpen = () => handles.forEach(liftHandle);
  return L;
}

// ================================================================= 2. CRATE
// The other cases packed in the crate around hers. The cargo glTF holds L, M and S cases in BRIDGES, Gold and Silver, but its scene
// shows only the big silver one; the rest are parsed from the same preloaded file, without their tape (hers is the only taped one),
// each flattened to one mesh per material, with 512 px textures from textures_crate/. Sizes come out in case units (the silver L is 2 long).
let crateMatesP = null;
function crateMates() {
  return crateMatesP ||= (async () => {
    await Promise.resolve(PRE.fetched);
    const j = await (await fetch(preURL(CARGO_URL))).json(), dir = CARGO_URL.slice(0, CARGO_URL.lastIndexOf('/') + 1);
    const idx = nm => j.nodes.findIndex(n => n.name === nm);
    const span = i => { const lo = V(1e9, 1e9, 1e9), hi = V(-1e9, -1e9, -1e9);
      const w = k => { const n = j.nodes[k]; if (n.mesh !== undefined) for (const p of j.meshes[n.mesh].primitives) { const a = j.accessors[p.attributes.POSITION]; lo.min(V(...a.min)); hi.max(V(...a.max)); } (n.children || []).forEach(w); };
      w(i); return hi.sub(lo); };
    const k = 2 / span(idx('Silver_L_low')).z;   // the same fit as makeCase's
    j.scenes = [{ nodes: [] }]; j.scene = 0;
    for (const im of j.images) { const b = im.uri.split('/').pop().replace(/\.\w+$/, ''); if (/^Box_(body_(BRIDGES_[LMS]|Gold_[MS]|Silver_[MS])|Picture_M|label_[MS])_t_/.test(b)) { im.uri = 'textures_crate/' + b + '.jpg'; delete im.mimeType; } }
    for (const n of j.nodes) if (n.children) n.children = n.children.filter(c => !/^tape_/.test(j.nodes[c].name || ''));
    const gl = await new GLTFLoader().parseAsync(JSON.stringify(j), dir);
    const { mergeGeometries } = await import('./vendor/utils/BufferGeometryUtils.js');
    const env = caseEnv(), out = {};
    for (const name of ['BRIDGES_L', 'BRIDGES_M', 'Gold_M', 'Silver_M', 'BRIDGES_S', 'Gold_S']) {
      const node = await gl.parser.getDependency('node', idx(name + '_low')); node.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(node), c = bb.getCenter(V());
      const toU = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
      const byMat = new Map(), body = new THREE.Box3();   // body: all but the stacking pegs (chatou) on the lid, which nest into the case above
      node.traverse(o => { if (o.isMesh) { const g = o.geometry.clone().applyMatrix4(toU.clone().multiply(o.matrixWorld)); (byMat.get(o.material) || byMat.set(o.material, []).get(o.material)).push(g);
        let p = o; while (p && !/^chatou/.test(p.name)) p = p.parent; if (!p) body.expandByObject(o); } });
      const parts = [];
      for (const [m, gs] of byMat) {
        const keep = Object.keys(gs[0].attributes).filter(a => gs.every(g => g.attributes[a]));
        gs.forEach(g => { for (const a of Object.keys(g.attributes)) if (!keep.includes(a)) g.deleteAttribute(a); g.morphAttributes = {}; });
        const merged = mergeGeometries(gs);
        m.envMap = env; m.envMapIntensity = 1.1; (merged ? [merged] : gs).forEach(g => parts.push([g, m]));
      }
      out[name] = { size: bb.getSize(V()).multiplyScalar(k), lid: (body.max.y - bb.min.y) * k, make: () => { const grp = new THREE.Group(); for (const [g, m] of parts) grp.add(new THREE.Mesh(g, m)); return grp; } };
    }
    return out;
  })().catch(e => { console.warn('crate cases', e); return null; });
}
// export crate: OSB sheets on pine battens and skids, pressed steel corners, sprayed stencils. Wood is CC0 Poly Haven (models/wood/license.txt)
const WOOD_FILES = { pine: ['pine_light_diff_1k.jpg', 'coated_pine_nor_gl_1k.jpg', 'coated_pine_rough_1k.jpg'],
  osb: ['oriented_strand_board_diff_1k.jpg', 'oriented_strand_board_nor_gl_1k.jpg', 'oriented_strand_board_rough_1k.jpg'] };
const CRATE_IMGS = [...Object.values(WOOD_FILES).flat().map(n => 'models/wood/' + n), 'img/logo-bridges.png', 'img/logo-fragile.png'];
let woodP = null;
function loadWood() {
  return woodP ||= Promise.all(Object.entries(WOOD_FILES).map(async ([k, fs]) => [k, await Promise.all(fs.map((n, i) => cImg('models/wood/' + n).then(im => {
    const t = new THREE.Texture(im); t.needsUpdate = true; if (!i) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; })))]))
    .then(Object.fromEntries).catch(e => { console.warn('wood', e); return null; });
}
// one material per board, grain along its length, each with its own offset so no two boards match; clones share the image
function woodMat(WD, kind, len, wid, o = {}) {
  if (!WD) return cStd(kind === 'osb' ? '#b58c5c' : '#d8c09a', .9);
  const sc = o.scale || 1.1, v = o.vertical, ox = cRnd(), oy = cRnd();
  const cl = b => { const t = b.clone(); t.repeat.set((v ? wid : len) / sc, (v ? len : wid) / sc); t.offset.set(ox, oy); if (v) { t.center.set(.5, .5); t.rotation = Math.PI / 2; } return t; };
  const [d, n, r] = WD[kind];
  return new THREE.MeshStandardMaterial({ map: cl(d), normalMap: cl(n), roughnessMap: cl(r), roughness: 1.15, metalness: 0, normalScale: new THREE.Vector2(.8, .8),
    color: o.tint || '#ffffff', envMap: caseEnv(), envMapIntensity: .25 });
}
function fitText(x, text, X, Y, px, maxW, w = 600) { let s = px; x.font = cFont(s, w); while (s > 10 && x.measureText(text).width > maxW) { s -= 2; x.font = cFont(s, w); } x.fillText(text, X, Y); }
function upArrows(x, X, Y, s) { for (const dx of [0, s * .9]) { x.beginPath(); x.moveTo(X + dx, Y); x.lineTo(X + dx + s * .35, Y + s * .45); x.lineTo(X + dx + s * .14, Y + s * .45); x.lineTo(X + dx + s * .14, Y + s * 1.1); x.lineTo(X + dx - s * .14, Y + s * 1.1); x.lineTo(X + dx - s * .14, Y + s * .45); x.lineTo(X + dx - s * .35, Y + s * .45); x.closePath(); x.fill(); } x.fillRect(X - s * .4, Y + s * 1.2, s * 1.7, s * .1); }
function umbrellaMark(x, X, Y, s) {   // keep dry: canopy with a scalloped edge, a hooked handle, rain above
  const cy = Y + s * .62; x.beginPath(); x.arc(X, cy, s * .5, Math.PI, 0);
  for (let i = 2; i >= 0; i--) x.arc(X - s * .5 + s / 6 + i * s / 3, cy, s / 6, 0, Math.PI, true);
  x.closePath(); x.fill();
  x.lineWidth = s * .07; x.lineCap = 'round'; x.beginPath(); x.moveTo(X, cy); x.lineTo(X, cy + s * .5); x.arc(X - s * .1, cy + s * .5, s * .1, 0, Math.PI); x.stroke();
  for (const dx of [-.34, 0, .34]) { x.beginPath(); x.moveTo(X + dx * s + s * .04, Y); x.lineTo(X + dx * s - s * .02, Y + s * .07); x.stroke(); }
  x.lineCap = 'butt';
}
function glassMark(x, X, Y, s) { x.beginPath(); x.moveTo(X - s * .35, Y); x.lineTo(X + s * .35, Y); x.quadraticCurveTo(X + s * .35, Y + s * .7, X + s * .05, Y + s * .75); x.lineTo(X + s * .05, Y + s * 1.2); x.lineTo(X + s * .3, Y + s * 1.25); x.lineTo(X - s * .3, Y + s * 1.25); x.lineTo(X - s * .05, Y + s * 1.2); x.lineTo(X - s * .05, Y + s * .75); x.quadraticCurveTo(X - s * .35, Y + s * .7, X - s * .35, Y); x.fill(); }
// sprayed through a stencil: a little overspray at the edges, then grain and thin patches where the board shows through
function stencilTex(w, h, fn, worn = .6, thin = 10) {
  const [c, x] = cv(w, h); x.fillStyle = x.strokeStyle = 'rgb(28,30,32)';
  x.globalAlpha = .1; for (let i = 0; i < 6; i++) { x.save(); x.translate((cRnd() - .5) * 5, (cRnd() - .5) * 5); fn(x, w, h); x.restore(); }
  x.globalAlpha = .9; fn(x, w, h); x.globalAlpha = 1;
  erode(x, w, h, w * h / 60 * worn, 3);
  x.globalCompositeOperation = 'destination-out'; blotches(x, w, h, thin, 'rgba(0,0,0,A)', .45, w * .03, w * .14); x.globalCompositeOperation = 'source-over';
  return cTex(c);
}
const zinc = () => cStd('#a9b0b4', .38, .85);
async function makeCrate() {
  const L = Layer({ title: 'EXPORT CRATE', hint: 'Open the latches', radius: 1.85, elev: .5, yaw: -.45, floorY: -1.05, shadowW: 4.2 });
  const W = 2.16, H = 1.5, D = 1.58, t = .08, f = L.floater; cSeed = 23;   // sized to the cases packed inside (two stacks of the big case's footprint)
  const [WD, logo] = await Promise.all([loadWood(), cImg('img/logo-bridges.png').catch(() => null)]);
  const wd = (kind, len, wid, o) => woodMat(WD, kind, len, wid, o), edge = cStd('#c79a62', .9);
  // ---- body: OSB sheets, a floor as thick as the old one so the cases sit where they did
  const tp = .03, osb = (l, w2) => wd('osb', l, w2, { scale: 1.3 });
  for (const sz of [-1, 1]) cAdd(f, new THREE.BoxGeometry(W, H, tp), [edge, edge, edge, edge, osb(W, H), osb(W, H)], 0, 0, sz * (D / 2 - tp / 2));
  for (const sx of [-1, 1]) cAdd(f, new THREE.BoxGeometry(tp, H, D - 2 * tp), [osb(D, H), osb(D, H), edge, edge, edge, edge], sx * (W / 2 - tp / 2), 0, 0);
  cAdd(f, new THREE.BoxGeometry(W - .06, t, D - .06), osb(W, D), 0, -H / 2 + t / 2, 0);
  const bw = .11, bt = .035, bat = (l, w2, vert) => wd('pine', l, w2, { vertical: vert, tint: '#e9d6b6' }), BXg = (a, b, c) => new THREE.BoxGeometry(a, b, c);
  for (const sz of [-1, 1]) { const z = sz * (D / 2 + bt / 2);
    for (const sy of [-1, 1]) cAdd(f, BXg(W - .2, bw, bt), bat(W, bw), 0, sy * (H / 2 - bw / 2 - .04), z);
    for (const sx of [-1, 1]) cAdd(f, BXg(bw, H - .2, bt), bat(H, bw, true), sx * (W / 2 - bw / 2 - .04), 0, z); }
  for (const sx of [-1, 1]) { const x = sx * (W / 2 + bt / 2);
    for (const sy of [-1, 1]) cAdd(f, BXg(bt, bw, D - .2), bat(D, bw), x, sy * (H / 2 - bw / 2 - .04), 0);
    for (const sz of [-1, 1]) cAdd(f, BXg(bt, H - .2, bw), bat(H, bw, true), x, 0, sz * (D / 2 - bw / 2 - .04)); }
  for (const sz of [-.62, .62]) cAdd(f, BXg(W + .1, .12, .13), bat(W, .13), 0, -H / 2 - .06, sz);   // skids
  const wallZ = D / 2 + bt, wallX = W / 2 + bt, latchY = H / 2 - .05;
  // ---- lid: OSB with a batten frame on top; lifts straight off once it is free
  const lid = cGrp(f, 0, H / 2, 0), lidTop = tp + bt;
  cAdd(lid, BXg(W + .02, tp, D + .02), [edge, edge, osb(W, D), edge, edge, edge], 0, tp / 2, 0);
  for (const x of [-.62, .62]) cAdd(lid, BXg(bw, bt, D - .26), bat(D, bw, true), x, tp + bt / 2, 0);
  for (const sz of [-1, 1]) cAdd(lid, BXg(W - .26, bt, bw), bat(W, bw), 0, tp + bt / 2 + .004, sz * (D / 2 - bw / 2 - .1));   // laid over the long battens: where they cross, the two top faces were one plane and flickered
  // pressed steel corners: three folded plates each
  const capM = cStd('#9aa3a8', .42, .8), cap = (parent, x, y, z, sy) => { const g = cGrp(parent, x, y, z), a = .19, th = .008, sx = Math.sign(x), sz = Math.sign(z);
    cAdd(g, RB(a, a, th, .006), capM, -sx * a / 2, -sy * a / 2, 0); cAdd(g, RB(th, a, a, .006), capM, 0, -sy * a / 2, -sz * a / 2); cAdd(g, RB(a, th, a, .006), capM, -sx * a / 2, 0, -sz * a / 2); };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { cap(f, sx * (wallX + .004), -H / 2 - .004, sz * (wallZ + .004), -1); cap(lid, sx * (W / 2 + .015), tp + .004, sz * (D / 2 + .015), 1); }
  // ---- stencils, sprayed on the sheets between the battens: handling marks on the front, her logo on the right side
  const marks = stencilTex(1600, 1000, x => {
    upArrows(x, 120, 220, 140); fitText(x, 'THIS SIDE UP', 50, 470, 84, 330);   // clear of the latches above
    x.lineWidth = 9; x.strokeRect(1080, 230, 200, 210); x.strokeRect(1320, 230, 200, 210); umbrellaMark(x, 1180, 262, 150); glassMark(x, 1420, 248, 140);
    x.lineWidth = 7; x.strokeRect(50, 540, 330, 150); x.font = cFont(64); x.fillText('IPPC', 66, 640); x.font = '40px "Share Tech Mono"'; x.fillText('US-1225', 208, 600); x.fillText('HT', 208, 660);
    fitText(x, 'HANDLE WITH CARE', 50, 930, 104, 820);
    x.lineWidth = 7; x.strokeRect(1090, 630, 450, 310); x.font = cFont(70, 500);
    [['GROSS', '85 KG'], ['NET', '71 KG'], ['TARE', '14 KG']].forEach(([a, b], i) => { const y = 720 + i * 88; x.textAlign = 'left'; x.fillText(a, 1118, y); x.textAlign = 'right'; x.fillText(b, 1512, y); });
    x.textAlign = 'left';
  });
  cDecal(f, marks, 1.8, 1.125, 0, -.02, D / 2 + .002);
  if (logo) { const lh = .95 * .84 * .8, lw = lh * logo.width / logo.height, lt = stencilTex(1064, 840, (x, w, h) => x.drawImage(logo, 0, 0, w, h), 1.1, 18);
    cDecal(f, lt, lw, lh, wallX - bt + .002, -.1, 0, Math.PI / 2).material.opacity = .9; }
  const up = stencilTex(512, 512, x => { upArrows(x, 200, 60, 150); fitText(x, 'THIS WAY UP', 70, 330, 70, 380); });
  cDecal(f, up, .7, .7, -wallX + bt - .002, .05, 0, -Math.PI / 2);
  // ---- the cargo inside: her silver case on top of the left stack, packed in with six others from the same range.
  // Left: BRIDGES M, Gold M, then hers. Right: BRIDGES L, Silver M, then a Gold S and a BRIDGES S side by side. All touching, nothing above hers.
  const s = .68, yF = -H / 2 + t, ix = W / 2 - t;   // case units -> crate units (the anchor's scale); floor top; inner half width
  const HERO = V(1.4346, 1.0087, 2);   // makeCase's silver L in case units
  L.anchor.position.set(-ix + .005 + HERO.x * s / 2, yF + HERO.y * s / 2, 0); L.anchor.scale.setScalar(s); f.add(L.anchor);   // on the floor until the others are in
  const packed = L.ready = crateMates().then(C => {   // L.ready: build waits for them, so their shaders are compiled with the rest
    if (!C) return;
    const put = (name, x, y, z, ry = 0) => { const c = C[name], o = c.make(); o.scale.setScalar(s); o.rotation.y = ry; o.position.set(x, y + c.size.y * s / 2, z); f.add(o); return y + c.lid * s + .001; };   // the next one sits on the lid, over the pegs
    const col = Math.max(...Object.values(C).map(c => c.size.x)) * s / 2, xl = -ix + .005 + col, xr = ix - .005 - col;
    let y = put('BRIDGES_M', xl, yF, 0, Math.PI); y = put('Gold_M', xl, y, 0);
    L.anchor.position.set(xl, y + HERO.y * s / 2, 0);
    y = put('BRIDGES_L', xr, yF, 0, Math.PI); y = put('Silver_M', xr, y, 0);
    const dz = C.Gold_S.size.z * s / 2 + .003; put('Gold_S', xr, y, dz); put('BRIDGES_S', xr, y, -dz, Math.PI);
  });
  // ---- the lid is held twice: two draw latches on the front, then four screws at its corners. Only what she can work right now has the sheen
  const scr = p => { const v = p.clone().project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
  const loopGeo = (() => { const Lh = .2, pts = [V(-.03, 0, 0), V(-.03, Lh * .7, 0), V(-.03, Lh, 0), V(-.015, Lh + .02, 0), V(.015, Lh + .02, 0), V(.03, Lh, 0), V(.03, Lh * .7, 0), V(.03, 0, 0)];
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', .2), 40, .0065, 6); })();
  const K = V(0, .085, .03), hang = V(0, -1, .22).normalize(), upV = V(0, 1, 0), q = new THREE.Quaternion();
  const poseL = (l, th, drop, wob = 0) => {   // lever angle; the loop rides on the lever's pin, pointing at the keeper until it slips off and hangs
    l.th = th; l.lev.rotation.x = th;
    const P = V(0, -.17 + .045 * Math.cos(th) - .012 * Math.sin(th), .028 + .045 * Math.sin(th) + .012 * Math.cos(th));
    const d = K.clone().sub(P).normalize().lerp(hang, drop).normalize(); d.x += wob;
    l.loop.position.copy(P); l.loop.quaternion.copy(q.setFromUnitVectors(upV, d.normalize()));
  };
  const SNAP = 1.15, OPEN = 2.7, latches = [];   // past SNAP the lever is over centre and throws itself open
  const tipAt = (l, th) => { const th0 = l.lev.rotation.x; l.lev.rotation.x = th; l.lev.updateWorldMatrix(true, false); const p = l.lev.localToWorld(V(0, .14, .02)); l.lev.rotation.x = th0; l.lev.updateWorldMatrix(true, false); return p; };
  for (const px of [-.62, .62]) {
    const m = addSheen(zinc()), km = zinc(), g = cGrp(f, px, latchY, wallZ + .004); g.scale.setScalar(1.35);
    cAdd(g, RB(.1, .13, .01, .004), km, 0, -.13, .005);
    for (const ex of [-.04, .04]) cAdd(g, RB(.012, .03, .03, .004), km, ex, -.17, .02);
    const lev = cGrp(g, 0, -.17, .028); cAdd(lev, RB(.075, .15, .014, .006), m, 0, .07, .008); cAdd(lev, RB(.06, .02, .03, .006), m, 0, .14, .02);
    cAdd(lev, CY(.01, .085, 10).rotateZ(Math.PI / 2), km);
    const loop = cGrp(g); cAdd(loop, loopGeo, km);
    cAdd(lid, BXg(.15, .106, .065), bat(.15, .106), px, .053, D / 2 + .0025);   // the keeper's block: the lid sheet alone is too thin and sits back from the wall battens
    const kg = cGrp(lid, px, latchY - H / 2, wallZ + .004); kg.scale.setScalar(1.35);
    cAdd(kg, RB(.08, .05, .01, .004), km, 0, .09, .005); cAdd(kg, RB(.05, .016, .03, .005), km, 0, .085, .02);
    const proxy = hitProxy(.19); proxy.position.set(0, -.08, .06); g.add(proxy);
    const l = { g, lev, loop, m, proxy, th: 0, target: 0, state: 'shut' }; poseL(l, 0, 0);
    proxy.userData.down = (hit, ev) => {
      if (l.state !== 'shut') return; l.state = 'drag'; l.target = l.th; l.drag = { x: ev.clientX, y: ev.clientY, t0: performance.now(), moved: false }; haptic(5); SFX.tick(.12);
    };
    proxy.userData.move = (hit, ev) => {   // the lever's tip follows her finger round its arc, holding back a little until it is over centre
      if (l.state !== 'drag') return; const d = l.drag; if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 7) d.moved = true;
      let best = 0, bd = Infinity; for (let i = 0; i <= 30; i++) { const th = OPEN * i / 30, [x, y] = scr(tipAt(l, th)), e = (x - ev.clientX) ** 2 + (y - ev.clientY) ** 2; if (e < bd) { bd = e; best = th; } }
      l.target = best * (1 - .2 * Math.min(best / SNAP, 1));
    };
    proxy.userData.up = () => {
      if (l.state !== 'drag') return;
      if (!l.drag.moved && performance.now() - l.drag.t0 < 450) { snapLatch(l); return; }   // a plain tap throws it the same way
      l.state = 'back'; const th0 = l.th; SFX.tick(.1);
      tween(280, (k, raw) => poseL(l, Math.max(0, th0 * (1 - k) + Math.sin(raw * Math.PI) * .015 * (1 - raw))), ease.out).then(() => { if (l.state === 'back') l.state = 'shut'; });
    };
    latches.push(l); L.interactive.push(proxy);
  }
  async function snapLatch(l) {
    if (l.state === 'snap' || l.state === 'open') return; l.state = 'snap';
    L.interactive = L.interactive.filter(p => p !== l.proxy); sheenOff(l.m);
    const th0 = l.th;
    await tween(150 + 90 * (1 - th0 / OPEN), k => poseL(l, lerp(th0, OPEN, k), 0), ease.out);   // over centre it throws itself the rest of the way
    SFX.snap(); haptic(22);
    // the lever settles against its stop while the loop lifts off the keeper, swings past and settles
    await tween(620, (k, raw) => poseL(l, OPEN - .08 * Math.sin(raw * Math.PI * 3) * (1 - raw), ease.back(raw), Math.sin(raw * 11) * .07 * (1 - raw)), ease.lin);
    SFX.clank(2.2, .18);
    l.state = 'open';
    if (latches.every(x => x.state === 'open')) startScrews();
  }
  // screws: she turns each one with a sideways rub or a circle round it, or holds it to have it spin out; about two and a half turns frees it
  const TURNS = 2.5, FULL = TURNS * 2 * Math.PI, RISE = .11, screws = [];
  L.screws = screws;
  const PROUD = .028;   // the screws already stand proud of the lid: no flicker against the wood, and they look half undone
  const head = new THREE.LatheGeometry([new THREE.Vector2(0, -.028), new THREE.Vector2(.011, -.028), new THREE.Vector2(.034, -.004), new THREE.Vector2(.034, 0), new THREE.Vector2(0, 0)], 24);
  // (points listed bottom to top so the faces point outward: the other order turned the head inside out, its flat top facing down)
  const thread = (() => { const pts = []; for (let i = 0; i <= 120; i++) { const a = i / 120 * 14 * Math.PI; pts.push(V(Math.cos(a) * .012, -.03 - i / 120 * .14, Math.sin(a) * .012)); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, .0035, 5); })();
  // the screw hole: a decal that sits a little above the board and is drawn in front of it (no flicker), dark wood bevel
  // falling into a black bore. It sits under the head the whole time and is what's left when the screw comes out
  const holeT = (() => { const [c, x] = cv(128, 128), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, '#000'); g.addColorStop(.33, '#040302'); g.addColorStop(.37, '#1e150b'); g.addColorStop(.42, '#3a2a17'); g.addColorStop(.7, '#5e4428'); g.addColorStop(.76, 'rgba(70,50,28,.9)'); g.addColorStop(.84, 'rgba(70,50,28,0)');   // crisp bore, bevel, then a short fade into the board
    x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const sinkM = new THREE.MeshStandardMaterial({ map: holeT, transparent: true, depthWrite: false, roughness: .95, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  for (const sz of [1, -1]) for (const sx of [-1, 1]) {
    const p = V(sx * .62, lidTop + .004, sz * (D / 2 - bw / 2 - .1)), m = addSheen(cStd('#e4e9ec', .24, .9), 0), dm = cStd('#111417', .6, .4), g = cGrp(lid, p.x, p.y + PROUD, p.z), spin = cGrp(g);
    g.scale.setScalar(1.8);   // well up from life, so they read on a phone; bright bare steel against the board
    cAdd(spin, head, m); cAdd(spin, CY(.009, .15, 10), m, 0, -.1, 0); cAdd(spin, thread, m);
    cAdd(spin, new THREE.BoxGeometry(.042, .004, .008), dm, 0, -.0017, 0); cAdd(spin, new THREE.BoxGeometry(.008, .004, .042), dm, 0, -.0016, 0);
    const sk = cAdd(lid, new THREE.CircleGeometry(.072, 28), sinkM, p.x, p.y + .003, p.z); sk.rotation.x = -Math.PI / 2; sk.renderOrder = 1; sk.visible = false;   // countersink and bore, shown once the screw is out (it is drawn in front, so it would cover the head)
    const proxy = hitProxy(.2); proxy.position.copy(p); lid.add(proxy);
    const s = { p, m, dm, g, spin, sk, proxy, prog: 0, shown: 0, half: 0, state: 'in', auto: false, drag: null, hold: 0 };
    proxy.userData.down = (hit, ev) => {
      if (s.state !== 'in' || s.auto) return; s.drag = { x: ev.clientX, y: ev.clientY, px: ev.clientX, a: null, moved: false, t0: performance.now() }; haptic(4);
      clearTimeout(s.hold); s.hold = setTimeout(() => { if (s.drag && !s.drag.moved) autoScrew(s); }, 380);
    };
    proxy.userData.move = (hit, ev) => {
      const d = s.drag; if (!d || s.state !== 'in' || s.auto) return;
      if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 7) { d.moved = true; clearTimeout(s.hold); }
      const [cx, cy] = scr(s.g.getWorldPosition(V())), rx = ev.clientX - cx, ry = ev.clientY - cy, a = Math.atan2(ry, rx);
      let circ = 0; if (d.a !== null && Math.hypot(rx, ry) > 18) { circ = a - d.a; circ -= Math.round(circ / (2 * Math.PI)) * 2 * Math.PI; }
      s.prog = Math.min(FULL, s.prog + Math.max(Math.abs(circ), Math.abs(ev.clientX - d.px) * .04)); d.a = a; d.px = ev.clientX;
    };
    proxy.userData.up = () => {
      const d = s.drag; s.drag = null; clearTimeout(s.hold); if (!d || s.auto || s.state !== 'in') return;
      if (!d.moved && performance.now() - d.t0 < 380) s.prog = Math.min(FULL, s.prog + Math.PI / 2);   // a short tap gives it a quarter turn
    };
    screws.push(s);
  }
  function startScrews() {
    setHint('Undo the screws');
    screws.forEach(s => { L.interactive.push(s.proxy); const u = s.m.userData.sheen; tween(300, k => u.value = k, ease.out); });
  }
  function autoScrew(s) { if (s.state !== 'in' || s.auto) return; s.auto = true; s.drag = null; haptic(8); }
  // one updater moves the levers she is dragging and the screws she is turning; display values chase their targets so nothing jumps
  const tick = dt => {
    for (const l of latches) if (l.state === 'drag') {
      poseL(l, l.th + (l.target - l.th) * (1 - Math.exp(-dt * 14)), 0);
      if (l.th > SNAP) { l.state = 'over'; snapLatch(l); }
    }
    for (const s of screws) {
      if (s.state !== 'in') continue;
      if (s.auto) s.prog = Math.min(FULL, s.prog + dt * FULL / 1.5);
      s.shown += (s.prog - s.shown) * (1 - Math.exp(-dt * 18));
      s.spin.rotation.y = s.shown; s.g.position.y = s.p.y + PROUD + s.shown / FULL * RISE;   // counter-clockwise from above, lefty-loosey, and it backs out as it turns
      const h = Math.floor(s.shown / Math.PI); if (h > s.half) { s.half = h; SFX.tick(.16); haptic(6); }   // a soft thread tick each half turn
      if (s.shown > FULL - .06) popScrew(s);
    }
  };
  updaters.add(tick);
  function popScrew(s) {
    s.state = 'out'; s.sk.visible = true; L.interactive = L.interactive.filter(p => p !== s.proxy); sheenOff(s.m);
    SFX.screwOut(); haptic(18);
    burst(fine, s.g.getWorldPosition(V()), 6, '#c49a62', .35, .25, .8, 2.5, .03);   // a pinch of wood dust from the hole
    // it tips over, drops off the crate, bounces once on the floor and fades
    const o = s.g; scene.attach(o);
    const out = o.position.clone().sub(f.getWorldPosition(V())).setY(0).normalize(), vel = out.multiplyScalar(.9).setY(1.6), wx = (Math.random() - .5) * 14, wz = 6 + Math.random() * 6;
    const floor = L.shadow.getWorldPosition(V()).y + .03, mats = [s.m, s.dm]; let bounced = false, rest = -1;
    mats.forEach(m => { m.transparent = true; m.needsUpdate = true; });
    const fn = dt => {
      if (rest < 0) {
        vel.y -= 9 * dt; o.position.addScaledVector(vel, dt); o.rotation.x += wx * dt; o.rotation.z += wz * dt;
        if (o.position.y < floor && vel.y < 0) {
          o.position.y = floor;
          if (!bounced) { bounced = true; vel.y *= -.3; vel.x *= .45; vel.z *= .45; SFX.screwHit(1); }
          else { rest = 0; SFX.screwHit(.4); }
        }
      } else { rest += dt; const k = clamp((rest - .25) / .45, 0, 1); mats.forEach(m => m.opacity = 1 - k); if (k >= 1) { updaters.delete(fn); scene.remove(o); } }
    };
    updaters.add(fn);
    if (screws.every(x => x.state === 'out') && !L.opening) { L.opening = true; openLid(); }
  }
  L.gesture = () => {
    const l = latches.find(x => x.state === 'shut');
    if (l) return { a: tipAt(l, 0), b: tipAt(l, OPEN * .75) };   // drag the lever out and down
    const s = screws.find(x => x.state === 'in' && !x.auto && !x.drag);
    if (s && L.interactive.includes(s.proxy)) { const a = s.g.getWorldPosition(V()), r = V(1, 0, 0).applyQuaternion(camera.quaternion).multiplyScalar(.2); return { a: a.clone().sub(r), b: a.clone().add(r) }; }
  };
  let resolveOpen; L.opened = new Promise(r => resolveOpen = r);
  async function openLid() {
    setHint(''); await Promise.all([wait(350), packed]);
    SFX.creak(.9, .45, 90); haptic(25);
    await tween(450, k => { lid.position.y = H / 2 + .16 * k; lid.rotation.x = -.06 * k; }, ease.out);   // it comes free
    L.anchor.visible = true;
    SFX.whoosh(.8, .3); burst(fine, f.localToWorld(V(0, H / 2, 0)), 30, '#d8c3a0', .7, .5, 2, .8, 1.5);
    await tween(900, k => { lid.position.set(0, H / 2 + .16 + 2.4 * k, -1.1 * k); lid.rotation.x = -.06 - .3 * k; }, ease.inOut);   // lifted up and away
    lid.visible = false; updaters.delete(tick);
    resolveOpen();
  }
  L.anchorReveal = async () => { const y0 = L.anchor.position.y; SFX.whoosh(1.1, .3, 200, 1400); await tween(1100, k => { L.anchor.position.y = y0 + k * 1.6; L.anchor.rotation.y = smooth(.5, 1, k) * .3; }, ease.inOut); };   // turns only once clear of the rim and its neighbours
  L.autoOpen = async () => {
    await Promise.all(latches.map((l, i) => wait(i * 300).then(() => snapLatch(l))));
    await wait(500); screws.forEach((s, i) => setTimeout(() => autoScrew(s), i * 350));
  };
  return L;
}

const tapeTex = img('img/tape.png');
let envTex = null;
function caseEnv() { if (!envTex) { const pm = new THREE.PMREMGenerator(renderer); envTex = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose(); } return envTex; }
// ---------------------------------------------------------------- glued tape: a cloth strip whose glue lets go only at the peel front
function stickerResidue() { // random left-behind bits: adhesive haze, torn paper flecks, fibres
  const [c, x] = cv(128, 2048);
  x.clearRect(0, 0, 128, 2048);
  for (let i = 0; i < 70; i++) { // haze: a faint grey film, barely there on dark metal
    const y = Math.random() * 2048, h = 20 + Math.random() * 140, w = 30 + Math.random() * 100, cx = 64 + (Math.random() - .5) * 60;
    x.fillStyle = `rgba(150,150,140,${.02 + Math.random() * .05})`; x.beginPath(); x.ellipse(cx, y, w / 2, h / 2, Math.random() * .4, 0, 7); x.fill();
  }
  for (let i = 0; i < 18; i++) { // a few torn paper flecks that stayed stuck
    const y = Math.random() * 2048, cx = Math.random() < .5 ? Math.random() * 30 : 98 + Math.random() * 30;
    x.fillStyle = `rgba(${200 + Math.random() * 20 | 0},${175 + Math.random() * 25 | 0},${60 + Math.random() * 40 | 0},${.35 + Math.random() * .3})`;
    x.beginPath(); const n = 5 + (Math.random() * 4 | 0), r0 = 2 + Math.random() * 5;
    for (let k = 0; k < n; k++) { const a = k / n * 6.283, rr = r0 * (.5 + Math.random()); x.lineTo(cx + Math.cos(a) * rr, y + Math.sin(a) * rr * 2); } x.fill();
  }
  x.strokeStyle = 'rgba(190,190,180,.07)'; x.lineWidth = 1;
  for (let i = 0; i < 50; i++) { const y = Math.random() * 2048, cx = Math.random() * 128; x.beginPath(); x.moveTo(cx, y); x.lineTo(cx + (Math.random() - .5) * 20, y + Math.random() * 40); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// project a guide onto real surfaces: each sample casts a ray inward; the tape bridges dips (it can't sink into grooves)
function surfaceTape(samples, targets, lift = .006, k = 1) {
  // samples: { o: ray origin outside, d: inward direction, face, w: across-tape direction, hw: half width }
  // the tape lies on the highest point under its whole width (centre and both edges), then a short sliding max smooths steps
  const rc = new THREE.Raycaster(), out = [];
  for (const s of samples) {
    const n = s.d.clone().negate(); let p = null;
    for (const o of s.w ? [-1, -.5, 0, .5, 1] : [0]) {
      const org = s.o.clone(); if (s.w) org.addScaledVector(s.w, o * s.hw * .9);
      rc.set(org, s.d); const h = rc.intersectObjects(targets, false)[0]; if (!h) continue;
      const q = h.point.clone(); if (s.w) q.addScaledVector(s.w, -o * s.hw * .9);
      if (!p || q.dot(n) > p.dot(n)) p = q;
    }
    if (!p) p = s.o.clone().addScaledVector(s.d, 1);
    out.push({ p, n, face: s.face });
  }
  const res = out.map(o => o.p.clone());
  for (let i = 0; i < out.length; i++) {
    let best = -1e9;
    for (let j = Math.max(0, i - k); j <= Math.min(out.length - 1, i + k); j++) if (out[j].face === out[i].face) best = Math.max(best, out[j].p.dot(out[i].n));
    res[i].addScaledVector(out[i].n, best - out[i].p.dot(out[i].n) + lift);
  }
  return res.map((p, i) => ({ p, n: out[i].n }));
}
let tapeBackT = null;
function tapeBacking() {   // the tape's underside: beige paper, faint fibres and grain
  if (tapeBackT) return tapeBackT;
  const [c, x] = cv(256, 256); x.fillStyle = '#d8cbb0'; x.fillRect(0, 0, 256, 256);
  const d = x.getImageData(0, 0, 256, 256), p = d.data;
  for (let i = 0; i < p.length; i += 4) { const v = (Math.random() - .5) * 14; p[i] += v; p[i + 1] += v; p[i + 2] += v * .8; }
  x.putImageData(d, 0, 0);
  for (let i = 0; i < 260; i++) { const t = Math.random() < .5 ? 150 : 245; x.strokeStyle = `rgba(${t},${t - 12},${t - 34},.16)`; x.lineWidth = .6 + Math.random() * .6;
    const x0 = Math.random() * 256, y0 = Math.random() * 256, a = Math.random() * Math.PI, l = 4 + Math.random() * 14;
    x.beginPath(); x.moveTo(x0, y0); x.quadraticCurveTo(x0 + Math.cos(a) * l * .5 + 2, y0 + Math.sin(a) * l * .5 - 2, x0 + Math.cos(a) * l, y0 + Math.sin(a) * l); x.stroke(); }
  tapeBackT = new THREE.CanvasTexture(c); tapeBackT.colorSpace = THREE.SRGBColorSpace; tapeBackT.wrapS = tapeBackT.wrapT = THREE.RepeatWrapping; tapeBackT.anisotropy = 4;
  return tapeBackT;
}
const tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
function Tape(path, width, mat, opts = {}) {
  // path: [{p, n}] along the surface; the first and last few sections are the free tabs
  const pts = samplePath(path.map(q => q.p), opts.seg || .035, false);
  const nrm = pts.map(p => { let best = path[0], bd = 1e9; for (const q of path) { const d = q.p.distanceToSquared(p); if (d < bd) { bd = d; best = q; } } return best.n.clone(); });
  let prevW = null;
  const secs = pts.map((c, i) => {
    const T = pts[Math.min(pts.length - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
    let W = nrm[i].clone().cross(T).normalize(); if (prevW && W.dot(prevW) < 0) W.negate(); prevW = W;
    return { c, w: W };
  });
  const R = Ribbon(secs, width, mat, { colliders: opts.colliders || [], fric: .3, bend: .85, damp: .94, iters: 14, uvSwap: true, vScale: opts.vScale ?? .12, self: opts.self ?? .008 });
  const n = R.n, rest = secs.map(s => s.c.clone());
  // the printed face on top, the backing underneath: the same moving strip drawn twice, front faces in print, back faces in beige paper
  mat.side = THREE.FrontSide;
  const underM = new THREE.MeshStandardMaterial({ map: tapeBacking(), roughness: .85, side: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: -4 });
  const under = new THREE.Mesh(R.mesh.geometry, underM); under.raycast = () => {}; under.castShadow = R.mesh.castShadow; R.mesh.add(under);
  under.onBeforeRender = () => { const m = R.mesh.material; if (underM.transparent !== m.transparent) { underM.transparent = m.transparent; underM.needsUpdate = true; } underM.opacity = m.opacity; };
  // both ends are loose tabs: she can start from either one. k = first glued section, h = last glued section
  const tab = opts.tab ?? 3, tab2 = opts.tab2 ?? tab;
  for (let s = tab; s < n - tab2; s++) R.pinRest(s);     // glued
  const lifted = [];
  for (let s = 0; s < n; s++) {                           // the loose tabs, lifted and curling off the surface; they hold that curl
    const lift = s < tab ? (tab - s) / tab : s >= n - tab2 ? (s - (n - tab2 - 1)) / tab2 : 0; if (!lift) continue;
    for (let r = 0; r < RROWS; r++) { const i = R.id(s, r) * 3; R.p[i] += nrm[s].x * lift * .07; R.p[i + 1] += nrm[s].y * lift * .07; R.p[i + 2] += nrm[s].z * lift * .07;
      R.tg[i] = R.p[i]; R.tg[i + 1] = R.p[i + 1]; R.tg[i + 2] = R.p[i + 2]; R.ks[i / 3] = .3; }
    lifted.push(s);
  }
  R.q.set(R.p);
  // residue strip underneath, revealed section by section as the glue lets go: one copy grows from each end
  const rg = R.mesh.geometry.clone(); const rp = rg.attributes.position.array, ruv = rg.attributes.uv.array;
  let acc = 0;
  for (let s = 0; s < n; s++) { if (s) acc += rest[s].distanceTo(rest[s - 1]); for (let r = 0; r < RROWS; r++) { const i = R.id(s, r), o = R.off(r) * .96; rp[i * 3] = rest[s].x + secs[s].w.x * o - nrm[s].x * .003; rp[i * 3 + 1] = rest[s].y + secs[s].w.y * o - nrm[s].y * .003; rp[i * 3 + 2] = rest[s].z + secs[s].w.z * o - nrm[s].z * .003; ruv[i * 2] = r / (RROWS - 1); ruv[i * 2 + 1] = acc; } }
  for (let i = 1; i < ruv.length; i += 2) ruv[i] /= acc || 1;
  rg.attributes.position.needsUpdate = true; rg.computeVertexNormals(); rg.setDrawRange(0, 0);
  const rg2 = rg.clone(); rg2.setDrawRange(0, 0);
  const resM = new THREE.MeshStandardMaterial({ map: stickerResidue(), transparent: true, opacity: .7, roughness: .4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  const residue = new THREE.Group(); residue.add(new THREE.Mesh(rg, resM), new THREE.Mesh(rg2, resM));
  const SEG = (RROWS - 1) * 6;
  const glue = Float32Array.from({ length: n }, () => .012 + Math.random() * .03);
  const plane = point => new THREE.Plane().setFromNormalAndCoplanarPoint(V(0, 0, -1).applyQuaternion(camera.quaternion), point);
  R.ftlKeep = 1; R.ftlPasses = 2;
  const T = { R, n, k: tab, h: n - tab2 - 1, residue, rest, nrm, done: false, grab: null, voice: null, freeT: 0, peelAcc: 0,
    get mesh() { return R.mesh; },
    restLen(i, j) { let l = 0; i = Math.max(0, i); j = Math.min(j, n - 1); for (let s = i; s < j; s++) l += rest[s + 1].distanceTo(rest[s]); return l; },
    tabPoint() { return R.centre(0); },
    endPoint() { return R.centre(n - 1); },
    // the loose end nearest to a point (local space), if it still has glue to undo
    nearEnd(local) { return local.distanceTo(R.centre(0)) <= local.distanceTo(R.centre(n - 1)) ? 0 : n - 1; },
    start(s, point) {
      for (const t of lifted) if (t < this.k || t > this.h) R.free(t);   // the tabs let go of their curl once held
      this.grab = { s, end: s < this.k ? 0 : 1, W: R.widthDir(s), hand: R.centre(s), plane: plane(point) };
      this.voice = contVoice('peel'); haptic(8); return true;
    },
    grabTab(point, s) {   // grab a loose end from a touch near it (the tab itself is only a few pixels on a phone)
      if (this.done) return false;
      return this.start(s ?? this.nearEnd(f_local(point)), point);
    },
    update(dt) {
      R.follow = this.k <= this.h ? .1 : .22;   // while glue still holds, the strip drags behind the finger
      if (this.grab) R.pin(this.grab.s, this.grab.hand.x, this.grab.hand.y, this.grab.hand.z, this.grab.W, false, .25);
      R.ftl = this.grab && this.k <= this.h ? (this.grab.end === 0 ? [0, this.k] : [this.h, n - 1, -1]) : null;
      if (this.grab && this.k <= this.h) {
        const a = V(), b = V(); let m = 0;
        const fr = this.grab.end === 0 ? this.k : this.h, nx = this.grab.end === 0 ? Math.min(fr + 1, n - 1) : Math.max(fr - 1, 0);
        const fwd = b.copy(rest[nx]).sub(rest[fr]).normalize(), pull = R.centre(this.grab.s, a).sub(this.grab.hand).negate();   // where the finger tugs the held end
        // the way to peel is off the surface and on along the tape; judged on the screen's plane, where the finger moves
        const vd = tmpV.set(0, 0, -1).applyQuaternion(camera.quaternion).applyQuaternion(R.mesh.parent.getWorldQuaternion(tmpQ).invert());
        const want = fwd.add(nrm[fr]).normalize(); want.addScaledVector(vd, -want.dot(vd)); pull.addScaledVector(vd, -pull.dot(vd));
        const dd = want.length() < .2 ? 1 : pull.normalize().dot(want.normalize()), way = clamp((dd + .8) / .35, 0, 1);   // 0 only when tugged nearly straight back the other way
        const over = R.centre(this.grab.s, a).distanceTo(this.grab.hand) - .03 - glue[fr];
        const done_ = (this.k + n - 1 - this.h) / n, fast = 1 + smooth(.28, .38, done_);   // a third of the way in, the glue gives: twice as fast
        if (over > 0 && way > 0) this.peelAcc += dt * Math.min(over * 90, 24) * way * fast; else this.peelAcc = Math.min(this.peelAcc, .5);
        // real tape lets go unevenly: now and then, under a steady pull, a stretch of glue gives at once and a few sections jump free
        if (over > .02 && way > .5 && Math.random() < dt * 1.7) { this.peelAcc += .6 + Math.random() * Math.random() * 2.6 * fast; SFX.tick(.12 + Math.random() * .08); haptic(10); }
        if (this.grab.end === 0) {   // peeling from the start: the front walks forward
          while (this.k <= this.h && this.peelAcc >= 1) { this.peelAcc -= 1; R.free(this.k); this.k++; m++; if (this.k % 2 === 0) haptic(4); if (Math.random() < .5) SFX.tick(.05 + Math.random() * .05); }
        } else {                     // from the far end: it walks back
          while (this.k <= this.h && this.peelAcc >= 1) { this.peelAcc -= 1; R.free(this.h); this.h--; m++; if (this.h % 2 === 0) haptic(4); if (Math.random() < .5) SFX.tick(.05 + Math.random() * .05); }
        }
        this.voice && this.voice.set(clamp(m * .1, 0, .3), m / 3);
        rg.setDrawRange(0, Math.max(0, this.k - 1) * SEG);
        const e0 = Math.min(n - 1, this.h + 1); rg2.setDrawRange(e0 * SEG, Math.max(0, n - 1 - e0) * SEG);
        if (this.k > this.h && !this.done) { this.done = true; rg.setDrawRange(0, Infinity); rg2.setDrawRange(0, 0); opts.onOff && opts.onOff(); }
      }
      if (this.done && !this.grab) { this.freeT += dt; if (this.freeT > .5) R.collide = false; }
      R.step(dt); R.sync();
    },
    down(hit, ev) {
      const s = Math.floor(R.mesh.geometry.index.array[hit.faceIndex * 3] / RROWS);
      if (s >= this.k && s <= this.h) {   // still stuck down here, unless a loose length lies close by: then that is what she meant
        const lp = f_local(hit.point); let best = -1, bd = .09;
        for (let t = 0; t < n; t++) if (t < this.k || t > this.h) { const d = R.centre(t).distanceTo(lp); if (d < bd) { bd = d; best = t; } }
        if (best >= 0) return this.start(best, hit.point);
        haptic(6); SFX.tick(.08); return false; }
      return this.start(s, hit.point);
    },
    move(rc, toLocal) { if (!this.grab) return; const w = V(); if (rc.ray.intersectPlane(this.grab.plane, w)) this.grab.hand.copy(toLocal(w)); },
    up() { if (!this.grab) return; R.free(this.grab.s); this.grab = null; this.voice && this.voice.stop(); this.voice = null; if (this.done) { R.kick(() => V(0, .004, 0)); } },
  };
  const f_local = p => R.mesh.parent ? R.mesh.parent.worldToLocal(p.clone()) : p.clone();
  return T;
}

// ================================================================= 3. CARGO CASE (the real model: chiwei's "Death Stranding Cargo Box-SML", big silver)
const CARGO_URL = 'models/cargo/scene.1k.gltf';   // same model, textures at 1024 (scene.gltf keeps the 2048 originals)
async function makeCase() {
  const L = Layer({ title: 'CARGO CASE', hint: 'Peel off the tamper tape', radius: 1.1, elev: .62, yaw: .55, floorY: -.85, shadowW: 3.2, exitDir: V(0, -.6, -1) });
  const f = L.floater, src = await loadModel(CARGO_URL);
  const g = src.clone(true); const M = new THREE.Group(); M.add(g); f.add(M);
  g.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(g), sz = bb.getSize(V()), ctr = bb.getCenter(V()), k = 2.0 / sz.z;
  M.scale.setScalar(k); M.position.copy(ctr).multiplyScalar(-k);
  L.radius = sz.length() * k / 2;   // the bounding sphere, so the case fits a narrow screen at any turn
  const env = caseEnv();
  const parts = {}; g.traverse(o => { if (o.isMesh) { parts[o.parent.name] ||= []; parts[o.parent.name].push(o); o.material = o.material.clone(); o.material.envMap = env; o.material.envMapIntensity = .55; } });
  // gunmetal finish (round 7, B): dark anodised blue-grey body, orange-red latches and handle metal, dark grip. The model's own
  // roughness and metalness maps are 1k JPEGs whose blocks show on a dark metal, so the body takes a brushed grain instead:
  // fine streaks along each panel for roughness, the same streaks as a faint bump, and a softer normal map
  { const BR = (() => { const [c, x] = cv(1024, 1024); x.fillStyle = '#6a6a6a'; x.fillRect(0, 0, 1024, 1024);
      for (let y = 0; y < 1024; y++) { const v = 96 + (Math.random() - .5) * 34 | 0; x.fillStyle = `rgba(${v},${v},${v},.55)`; x.fillRect(0, y, 1024, 1); }
      for (let i = 0; i < 900; i++) { const v = Math.random() < .5 ? 70 : 132, y = Math.random() * 1024, x0 = Math.random() * 1024; x.fillStyle = `rgba(${v},${v},${v},.35)`; x.fillRect(x0, y, 60 + Math.random() * 400, 1); }
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); t.anisotropy = 4; return t; })();
    const GROUP = n => ({ dakou_low: 'latch', xiaokou_low: 'latch', tishou_jinshu: 'metal', tishou_jinshu_low: 'metal', tishou_xiangjiao_low: 'grip', label_L: 'label' }[n] || 'body');
    g.traverse(o => { if (!o.isMesh) return; const m = o.material, grp = GROUP(o.parent.name);
      if (grp === 'body') { m.color.set('#5f6e7c'); m.metalness = 1; m.metalnessMap = null; m.roughness = 1.15; m.roughnessMap = BR; m.bumpMap = BR; m.bumpScale = .35; if (m.normalScale) m.normalScale.multiplyScalar(.55); }
      else if (grp === 'latch') { m.color.set('#ffb48a'); m.metalness = .25; m.roughness *= .85; m.emissive.set('#6a2a12'); }   // the latch texture is darker than the handle's: lifted more
      else if (grp === 'metal') { m.color.set('#ff9060'); m.metalness = .35; m.roughness *= .85; m.emissive.set('#40160a'); }
      else if (grp === 'grip') m.color.set('#2b2f33');
      m.needsUpdate = true; }); }
  for (const n of ['a_low', 'b_low']) (parts[n] || []).forEach(m => m.visible = false);       // the model's own tape: replaced by peelable tape
  // model units -> floater units
  const toF = (x, y, z) => V((x - ctr.x) * k, (y - ctr.y) * k, (z - ctr.z) * k);
  const fx = x => (x - ctr.x) * k, fy = y => (y - ctr.y) * k, fz = z => (z - ctr.z) * k;
  const X0 = fx(bb.min.x), X1 = fx(bb.max.x), Y0 = fy(bb.min.y), Y1 = fy(bb.max.y), Z0 = fz(bb.min.z), Z1 = fz(bb.max.z);
  const seamY = fy(.049);
  // ---- lid on its hinge (long edge, -x side)
  const piv = new THREE.Group(); piv.position.set(-.0475, .049, 0); g.add(piv);
  L.piv = piv;
  for (const n of ['gaizi_low', 'chatou_low', 'kou_low', 'label_L', 'gaiban_low']) (parts[n] || []).forEach(m => piv.attach(m));
  // ---- black foam insert with a pocket for the suitcase, egg-crate foam in the lid
  const foamBump = (() => { const [c, x] = cv(256, 256); x.fillStyle = '#808080'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 3000; i++) { const v = 90 + Math.random() * 90 | 0; x.fillStyle = `rgb(${v},${v},${v})`; x.beginPath(); x.arc(Math.random() * 256, Math.random() * 256, .8 + Math.random() * 2.2, 0, 7); x.fill(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 4); return t; })();
  const blackF = new THREE.MeshStandardMaterial({ color: '#17181a', roughness: 1, bumpMap: foamBump, bumpScale: 1.5 });
  const IX = fx(.0445), IZ0 = fz(.0895), IZ1 = fz(.2175), IZc = (IZ0 + IZ1) / 2, IZh = (IZ1 - IZ0) / 2, floorY = fy(.007);
  const PW = 1.03, PL = 1.6, PR = .16, pocketDepth = .44, yTop = seamY - .02, yel = .05;
  const rrect = (sh, w, l, r) => { sh.moveTo(-w / 2 + r, -l / 2); sh.lineTo(w / 2 - r, -l / 2); sh.quadraticCurveTo(w / 2, -l / 2, w / 2, -l / 2 + r); sh.lineTo(w / 2, l / 2 - r); sh.quadraticCurveTo(w / 2, l / 2, w / 2 - r, l / 2); sh.lineTo(-w / 2 + r, l / 2); sh.quadraticCurveTo(-w / 2, l / 2, -w / 2, l / 2 - r); sh.lineTo(-w / 2, -l / 2 + r); sh.quadraticCurveTo(-w / 2, -l / 2, -w / 2 + r, -l / 2); return sh; };
  // the pocket outline with its two finger notches as ONE path. The notches used to be separate holes that overlapped the
  // pocket and ran past the foam's outer edge, which broke the triangulation and left a stray triangle across the opening
  const pocketPts = () => rrect(new THREE.Shape(), PW, PL, PR).getSpacedPoints(320).slice(0, -1).map(p => {
    const sx = Math.sign(p.x), cx = sx * PW / 2, r = .075;   // the notch must stay inside the foam's outline (half width ~.61)
    if (Math.abs(p.y) < r) { const ex = cx + sx * Math.sqrt(r * r - p.y * p.y); if (sx * ex > sx * p.x) p.x = ex; }
    return p; });
  const foamShape = () => { const sh = rrect(new THREE.Shape(), IX * 2 - .02, IZh * 2 - .02, .08); sh.holes.push(new THREE.Path(pocketPts())); return sh; };
  const slab = (mat, y0, y1) => { const geo = new THREE.ExtrudeGeometry(foamShape(), { depth: y1 - y0, bevelEnabled: false, curveSegments: 10 }); const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.set(0, y0, IZc); f.add(m); return m; };
  L.dbgFoam = { floorY, yTop, pocketDepth, seamY, Y0, IX, IZh, PW, PL };
  slab(blackF, floorY, yTop);   // one block of black foam
  const pf = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pocketPts()), 10), blackF); pf.rotation.x = -Math.PI / 2; pf.position.set(0, yTop - pocketDepth, IZc); f.add(pf);
  // egg crate in the lid (lives on the lid pivot, so it swings with it)
  const eg = new THREE.PlaneGeometry(IX * 2 - .03, IZh * 2 - .03, 48, 64); const ep = eg.attributes.position;
  for (let i = 0; i < ep.count; i++) ep.setZ(i, (Math.sin(ep.getX(i) * 22) * Math.sin(ep.getY(i) * 22)) * .025); eg.computeVertexNormals();
  const egg = new THREE.Mesh(eg, blackF); egg.rotation.x = Math.PI / 2; egg.position.set(0, seamY + .06, IZc); f.add(egg); piv.attach(egg);
  // ---- the suitcase sits in the pocket, lying on its back
  L.anchor.position.set(0, yTop - pocketDepth + .3, IZc); L.anchor.scale.setScalar(.72); f.add(L.anchor);
  const innerAt = new THREE.Object3D(); innerAt.position.set(0, seamY + .4, 0); f.add(innerAt); const inner = sharedLamp(PT_B, 0xfff2dc, 3, L, innerAt);
  // ---- tamper tape, laid on the real surfaces
  await nextFrame(); const targets = []; g.traverse(o => { if (o.isMesh && o.visible) targets.push(o); }); f.updateMatrixWorld(true);
  { // the rays below only ever meet the model round the two tape lines and the label: against the whole model they took most of a second
    // a triangle stays if its footprint overlaps either tape's band or the label (by its extent: a big flat face has no corner near the line)
    const v = V(), over = (a0, a1, b0, b1) => a0 < b1 && a1 > b0;
    const near = (x0, x1, z0, z1) => over(x0, x1, -.16, .36) || over(z0, z1, .17, .69) || (over(x0, x1, -.58, .06) && over(z0, z1, -.92, -.28));
    for (let i = 0; i < targets.length; i++) {
      const m = targets[i], P = m.geometry.attributes.position, ix = m.geometry.index && m.geometry.index.array, n = ix ? ix.length : P.count, kept = [];
      for (let t = 0; t < n; t += 3) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
        for (let j = 0; j < 3; j++) { v.fromBufferAttribute(P, ix ? ix[t + j] : t + j).applyMatrix4(m.matrixWorld); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); }
        if (near(x0, x1, z0, z1)) for (let q = 0; q < 3; q++) kept.push(ix ? ix[t + q] : t + q); }
      const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', P); g2.setIndex(kept);
      const pm = new THREE.Mesh(g2, [].concat(m.material)[0]); pm.matrixWorld.copy(m.matrixWorld); pm.matrixAutoUpdate = false; targets[i] = pm;
    }
  }
  L.dbgTape = { targets, X0, X1, Y0, Y1, Z0, Z1 };
  // Placement comes from a raycast height map of the model: the top plugs stand ~.14 proud at x = ±.6, z = ±.95, -.15, +.05;
  // the right side has latches (z -.7..-.55, ~0, .55..7) and the handle (z -.3..+.3); a strap runs down the front at x ≈ .24.
  // So the lengthwise tape runs at x ≈ .1 (clear of plugs, label and strap) and the cross tape at z ≈ .43 (between handle and latch).
  const TW = .2, hit1 = (o, d) => { const r = new THREE.Raycaster(o, d); const h = r.intersectObjects(targets, false)[0]; return h ? h.point : null; };
  const TY = hit1(V(.1, Y1 + 1, .43), V(0, -1, 0)).y;   // the lid's top face
  { // the owner's DO NOT TAMPER label, stuck over the model's own label on the lid
    const lz = -.6, lx = -.26, top = Math.max(...[[-.12, -.18], [.12, -.18], [-.12, .18], [.12, .18], [0, 0]].map(([dx, dz]) => (hit1(V(lx + dx, Y1 + 1, lz + dz), V(0, -1, 0)) || V(0, TY, 0)).y));
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(.3, .3 * 1376 / 918), new THREE.MeshStandardMaterial({ map: img('img/label.png'), alphaTest: .5, roughness: .6, polygonOffset: true, polygonOffsetFactor: -2 }));
    lab.rotation.set(-Math.PI / 2, 0, Math.PI / 2 + .04); lab.position.set(lx, top + .003, lz); f.add(lab); piv.attach(lab);
    (parts.label_L || []).forEach(m => m.visible = false);
  }
  const S = (o, d, face, w) => ({ o, d, face, w, hw: TW / 2 });
  const XA = z => .1 - Math.tan(.035) * z, ZB = x => .43 + Math.tan(.03) * x;
  const tapeA = []; { // lengthwise, a little askew: up the near end, over the lid, down the far end
    for (let y = .0; y <= TY + .03; y += .025) tapeA.push(S(V(XA(Z1), y, Z1 + 1), V(0, 0, -1), 'front', V(1, 0, 0)));
    for (let z = Z1 - .02; z >= Z0 + .02; z -= .03) tapeA.push(S(V(XA(z), Y1 + 1, z), V(0, -1, 0), 'top', V(1, 0, 0)));
    for (let y = TY + .03; y >= .0; y -= .025) tapeA.push(S(V(XA(Z0), y, Z0 - 1), V(0, 0, 1), 'back', V(1, 0, 0)));
  }
  const tapeB = []; { // across, askew the other way: up the latch side, over, down the hinge side
    for (let y = -.05; y <= TY + .03; y += .025) tapeB.push(S(V(X1 + 1, y, ZB(X1)), V(-1, 0, 0), 'right', V(0, 0, 1)));
    for (let x = X1 - .02; x >= X0 + .02; x -= .03) tapeB.push(S(V(x, Y1 + 1, ZB(x)), V(0, -1, 0), 'top', V(0, 0, 1)));
    for (let y = TY + .03; y >= -.05; y -= .025) tapeB.push(S(V(X0 - 1, y, ZB(X0)), V(1, 0, 0), 'left', V(0, 0, 1)));
  }
  // drop samples whose rays found nothing (above the lid on a side face), so no point floats on the bounding box
  const keep = arr => arr.filter(s => { for (const o of [-1, 0, 1]) if (hit1(s.o.clone().addScaledVector(s.w, o * s.hw * .9), s.d)) return true; return false; });
  await nextFrame(); const pathB = surfaceTape(keep(tapeB), targets, .004); await nextFrame(); const pathA = surfaceTape(keep(tapeA), targets, .004); await nextFrame();
  for (const q of pathA) if (q.n.y > .9) { const dz = Math.abs(q.p.z - ZB(q.p.x)); q.p.y += .007 * Math.min(1, Math.max(0, (.24 - dz) / .1)); }   // ride over the cross tape
  tapeTex.wrapS = tapeTex.wrapT = THREE.RepeatWrapping;
  const tapeMat = () => new THREE.MeshStandardMaterial({ map: tapeTex, roughness: .4, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 });
  const hull = [{ min: V(X0, .19, Z0), max: V(X1 - .04, TY, Z1) }, { min: V(X0 + .05, Y0, Z0 + .05), max: V(X1 - .09, .19, Z1 - .05) }];   // lid with its lip, body below
  const mA = addSheen(tapeMat(), .8), mB = addSheen(tapeMat(), 0);
  const tapes = [Tape(pathB, TW, mB, { colliders: hull }), Tape(pathA, TW, mA, { colliders: hull })]; L.tapes = tapes;
  // order: the lengthwise tape lies on top, so it comes off first
  tapes.reverse(); const mats = [mA, mB];
  tapes.forEach(t => { f.add(t.mesh); f.add(t.residue); }); L.tapes = tapes;
  let ti = 0, resolveOpen; L.opened = new Promise(r => resolveOpen = r);
  const toLocal = w => f.worldToLocal(w.clone());
  const tabProxyGeo = new THREE.SphereGeometry(.16, 8, 6), proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  tapes.forEach((t, i) => {
    t.mesh.userData.down = (hit, ev) => {
      if (i !== ti || t.done && !t.grab) return;
      if (t.down(hit, ev)) return;
      // pressed on a glued stretch: close to the loose end counts as grabbing it, otherwise point her at the end
      const lp = f.worldToLocal(hit.point.clone()), e = t.nearEnd(lp);
      if (lp.distanceTo(t.R.centre(e)) < .8) t.grabTab(hit.point, e);
    };
    t.mesh.userData.move = (hit, ev, rc) => t.move(rc, toLocal);
    t.mesh.userData.up = () => { t.up(); if (t.done) nextTape(); };
    // an invisible fingertip-sized target that follows the loose end
    const px = new THREE.Mesh(tabProxyGeo, proxyMat); f.add(px); t.proxy = px;
    px.userData.down = (hit, ev) => { if (i !== ti || t.done) return; t.grabTab(hit.point); };
    px.userData.move = t.mesh.userData.move; px.userData.up = t.mesh.userData.up;
    // a second target on the far end: either end peels
    const px2 = new THREE.Mesh(tabProxyGeo, proxyMat); f.add(px2); t.proxy2 = px2;
    px2.userData.down = (hit, ev) => { if (i !== ti || t.done) return; t.grabTab(hit.point, t.n - 1); };
    px2.userData.move = t.mesh.userData.move; px2.userData.up = t.mesh.userData.up;
    const follow = () => { if (!L.root.parent && t.left) { updaters.delete(follow); return; }
      if (!t.done) { px.position.copy(t.tabPoint()); px2.position.copy(t.endPoint()); } else { px.position.set(0, -99, 0); px2.position.set(0, -99, 0); } };
    updaters.add(follow);
  });
  L.interactive = [tapes[0].proxy, tapes[0].proxy2, tapes[0].mesh];
  function nextTape() {
    const t = tapes[ti]; if (!t.done || t.left) return; t.left = true;
    setTimeout(() => tween(700, k => { t.mesh.material.transparent = true; t.mesh.material.opacity = 1 - k; }).then(() => t.mesh.visible = false), 900);
    sheenOff(mats[ti]); ti++;
    if (tapes[ti]) { L.interactive = [tapes[ti].proxy, tapes[ti].proxy2, tapes[ti].mesh]; mats[ti].userData.sheen.value = .8; lastInteract = performance.now(); setHint('Now the other tape'); }
    else latchesReady();
  }
  const sim = dt => { if (!L.root.parent) { updaters.delete(sim); return; } if (L.root.parent === parking) return; tapes.forEach(t => t.update(dt)); };
  updaters.add(sim);
  // rim light: a cool light kept off to the back left of the case as seen from the camera, so the gunmetal's edges catch an outline
  const caseRim = CASE_RIM; caseRim.target = f; L.caseRim = caseRim;
  const rimFn = dt => {
    if (!L.root.parent) { updaters.delete(rimFn); caseRim.intensity = 0; return; }
    const want = current === L ? L.rimI : 0; caseRim.intensity += (want - caseRim.intensity) * Math.min(1, dt * 3);
    const c = f.getWorldPosition(V()), d = camera.position.clone().sub(c).setY(0).normalize();
    d.applyAxisAngle(V(0, 1, 0), L.rimA); caseRim.position.copy(c).addScaledVector(d, 5).add(V(0, L.rimY, 0));
  };
  L.rimI = 4; L.rimY = .2; L.rimA = 2.1; updaters.add(rimFn);   // about 120 degrees round from the camera and level with the case: edges, not the lid
  L.gesture = () => { const t = tapes[ti]; if (!t || t.done) return null; const a = t.tabPoint(); const n = t.nrm[0]; return { a: f.localToWorld(a.clone()), b: f.localToWorld(a.clone().addScaledVector(n, .9).add(V(0, .7, 0))) }; };
  // ---- latches (+x side): flip them, then the lid
  const latchParts = [...(parts['dakou_low'] || []), ...(parts['xiaokou_low'] || [])];
  // the model has both latches in one mesh: split each mesh at the gap between them, so each latch flips on its own
  const lp = new THREE.Group(); lp.position.set(.0495, .036, 0); g.add(lp); latchParts.forEach(m => lp.attach(m));
  const latches = [0, 1].map(() => { const piv = new THREE.Group(); piv.position.copy(lp.position); g.add(piv); return { piv, mats: [], open: false, proxy: null, sum: V(), cnt: 0 }; });
  for (const m of latchParts) {
    m.updateMatrix(); const g0 = m.geometry, P = g0.attributes.position, n = g0.index ? g0.index.count : P.count, ix = i => g0.index ? g0.index.getX(i) : i;
    const cen = [], v = V(), box = new THREE.Box3();
    for (let t = 0; t < n; t += 3) { const c = V(); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(P, ix(t + k)).applyMatrix4(m.matrix)); c.multiplyScalar(1 / 3); cen.push(c); box.expandByPoint(c); }
    const sz = box.getSize(V()), ax = sz.x > sz.y && sz.x > sz.z ? 'x' : sz.y > sz.z ? 'y' : 'z', mid = (box.min[ax] + box.max[ax]) / 2;
    const lists = [[], []]; cen.forEach((c, j) => { const t = j * 3; const h = c[ax] < mid ? 0 : 1; lists[h].push(ix(t), ix(t + 1), ix(t + 2)); latches[h].sum.add(c); latches[h].cnt++; });
    lists.forEach((list, h) => { const gg = g0.clone(); gg.setIndex(list); const mat = h ? m.material.clone() : m.material;
      const mm = new THREE.Mesh(gg, mat); mm.position.copy(m.position); mm.quaternion.copy(m.quaternion); mm.scale.copy(m.scale); latches[h].piv.add(mm); addSheen(mat, 0); latches[h].mats.push(mat); });   // the sheen is in the shader from the start, so it is built with the rest and turning it on compiles nothing
    lp.remove(m);
  }
  g.updateMatrixWorld(true);
  latches.forEach(l => { const c = f.worldToLocal(l.piv.localToWorld(l.sum.clone().multiplyScalar(1 / l.cnt)));   // the centre of this latch's own triangles (the split meshes keep every vertex, so their bounds can't tell)
    l.at = V(X1 + .02, seamY - .05, c.z); l.proxy = hitProxy(.35); l.proxy.position.set(X1 + .05, seamY - .05, c.z); l.proxy.scale.set(.6, .8, 1.1); f.add(l.proxy);
    // each latch is sprung: she drags it down, it lags behind her finger and fights back, and it flips only once pulled all the way;
    // let go early and it snaps shut again
    l.proxy.userData.down = (h, ev) => { if (l.open || !L.interactive.includes(l.proxy)) return; l.drag = { y0: ev.clientY, q: 0 }; haptic(6); lastInteract = performance.now(); };
    l.proxy.userData.move = (h, ev) => { const d = l.drag; if (!d || l.open) return;
      const k = clamp((ev.clientY - d.y0) / 130, 0, 1); l.piv.rotation.z = -.75 * Math.pow(k, 1.8);
      const q = Math.floor(k * 4); if (q > d.q) { d.q = q; haptic(5); SFX.tick(.05); }
      if (k >= 1) { l.drag = null; flipLatch(l); } };
    l.proxy.userData.up = () => { const d = l.drag; l.drag = null; if (!d || l.open) return; const a0 = l.piv.rotation.z;
      if (a0 < -.04) tween(200, k => l.piv.rotation.z = a0 * (1 - k), ease.in).then(() => { SFX.clank(2.8, .12); haptic(8); }); else l.piv.rotation.z = 0; }; });
  L.latches = latches;
  function latchesReady() {
    latches.forEach(l => l.mats.forEach(m => m.userData.sheen.value = .8));
    L.interactive = latches.map(l => l.proxy); setHint('Pull the latches down'); lastInteract = performance.now();
    L.gesture = () => { const l = latches.find(x => !x.open); return l && { a: f.localToWorld(l.at.clone()), b: f.localToWorld(l.at.clone().add(V(0, -.35, 0))) }; };
  }
  async function flipLatch(l) {
    if (l.open) return; l.open = true; L.interactive = L.interactive.filter(p => p !== l.proxy); l.mats.forEach(m => sheenOff(m)); lastInteract = performance.now();
    SFX.clank(2.2 + Math.random() * .4, .4); haptic(15); const a0 = l.piv.rotation.z; await tween(240, k => l.piv.rotation.z = lerp(a0, -1.35, k), ease.back);
    if (latches.every(x => x.open) && !L.opening) { L.opening = true; L.gesture = null; open(); } else setHint('Now the other latch');
  }
  async function open() {
    setHint('');
    await wait(250); SFX.clank(2, .3); haptic(10);
    await wait(350);
    SFX.hiss(1.3, .3); shake = .015;
    L.anchor.visible = true;
    // the glue left on the lid goes up with the lid: split each residue strip at the seam, lid half onto the hinge
    for (const t of tapes) for (const m of [...t.residue.children]) {
      const g0 = m.geometry, dr = g0.drawRange, idx = g0.index.array, P = g0.attributes.position.array, end = Math.min(idx.length, dr.start + dr.count);
      if (end <= dr.start) continue;
      const up = [], down = [];
      for (let i = dr.start; i < end; i += 3) { const yc = (P[idx[i] * 3 + 1] + P[idx[i + 1] * 3 + 1] + P[idx[i + 2] * 3 + 1]) / 3; (yc > seamY ? up : down).push(idx[i], idx[i + 1], idx[i + 2]); }
      const part = list => { const g = g0.clone(); g.setIndex(list); g.setDrawRange(0, Infinity); const mm = new THREE.Mesh(g, m.material); m.parent.add(mm); return mm; };
      piv.attach(part(up)); part(down); m.parent.remove(m);
    }
    SFX.creak(1.2, .22, 140); SFX.servo(1.2, .06);
    await tween(1500, k => { piv.rotation.z = k * 1.75; inner.intensity = k * 2.5; }, ease.inOut);
    SFX.clank(1.2, .25);
    resolveOpen();
  }
  L.anchorReveal = async () => {
    const p0 = L.anchor.position.clone(); SFX.whoosh(1.1, .3, 200, 1500); SFX.crinkle(.4, .08);
    await tween(1300, k => { L.anchor.position.set(p0.x, p0.y + k * .9, p0.z); }, ease.inOut);
  };
  L.autoOpen = async () => { // scripted for testing: tear each tape up and away
    for (const t of tapes) {
      const a = t.tabPoint(); t.grab = { s: 0, end: 0, W: t.R.widthDir(0), hand: a.clone() };
      let from = a.clone(), dir = t.rest[t.n - 1].clone().sub(t.rest[0]).setY(0).normalize();
      for (let i = 0; i < 14 && !t.done; i++) { const to = from.clone().addScaledVector(dir, .35).add(V(0, .25, 0)).addScaledVector(t.nrm[0], i < 2 ? .3 : 0); const fr = from.clone(); await tween(350, k => t.grab.hand.lerpVectors(fr, to, k)); from = to; }
      t.up(); nextTape(); await wait(300);
    }
    for (const l of latches) { await flipLatch(l); await wait(250); }
  };
  return L;
}

// ================================================================= 4. SUITCASE (mint hard shell, yellow trim, 4-digit lock)
const LOCK_CODE = '6769';
function bumpCanvas(w, h, draw, blur = 3) { const [c, x] = cv(w, h); x.fillStyle = '#808080'; x.fillRect(0, 0, w, h); draw(x, w, h); const [c2, x2] = cv(w, h); x2.filter = `blur(${blur}px)`; x2.drawImage(c, 0, 0); return new THREE.CanvasTexture(c2); }
const rrect = (x, X, Y, W, H, r, col) => { x.fillStyle = col; x.beginPath(); x.roundRect(X, Y, W, H, r); x.fill(); };
// front shell: sunk squircles on a checkerboard, projected head-on. The outer columns and the top and bottom rows are centred
// on the edge, so the zipper cuts them in half; the top row reads unsunk, sunk, unsunk, sunk, unsunk and the next row the inverse
function frontSquircles(W, H) {
  const GC = 4, GR = 6, cw = W / GC, ch = H / GR, A = cw * .48, B = ch * .48, SOFT = .014;   // .48: diagonal neighbours come within about a fifth of a cell
  return (u, v) => {
    const x = (u - .5) * W, y = (v - .5) * H, c = Math.round((x + W / 2) / cw), r = Math.round((H / 2 - y) / ch);
    let h = 0;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const cc = c + dc, rr = r + dr; if (cc < 0 || cc > GC || rr < 0 || rr > GR || (cc + rr) % 2 === 0) continue;
      const px = x - (-W / 2 + cc * cw), py = y - (H / 2 - rr * ch);
      const d = (Math.pow(Math.pow(Math.abs(px) / A, 4) + Math.pow(Math.abs(py) / B, 4), .25) - 1) * Math.min(A, B);
      h = Math.min(h, -clamp(.5 - d / SOFT, 0, 1));
    }
    return h;
  };
}
function reliefBump(fn, w, h, blur = 1) {   // shading map drawn from the same height function as the geometry
  const [c, x] = cv(w, h), im = x.createImageData(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const v = 128 + fn(i / (w - 1), 1 - j / (h - 1)) * 100, k = (j * w + i) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = v; im.data[k + 3] = 255; }
  x.putImageData(im, 0, 0); const [c2, x2] = cv(w, h); x2.filter = `blur(${blur}px)`; x2.drawImage(c, 0, 0); return new THREE.CanvasTexture(c2);
}
function backBump() {    // back: raised centre panel, trolley housing, four long channels, gutters
  return bumpCanvas(560, 790, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, w, 0); [[0, '#909090'], [.07, '#5a5a5a'], [.12, '#8a8a8a'], [.88, '#8a8a8a'], [.93, '#5a5a5a'], [1, '#909090']].forEach(([o, c]) => g.addColorStop(o, c)); x.fillStyle = g; x.fillRect(0, 0, w, h);
    rrect(x, .2 * w, .12 * h, .6 * w, .86 * h, 30, '#a4a4a4');                  // centre panel
    x.fillStyle = '#5a5a5a'; x.fillRect(.2 * w - 4, .1 * h, 8, .9 * h); x.fillRect(.8 * w - 4, .1 * h, 8, .9 * h);
    rrect(x, .24 * w, 0, .52 * w, .14 * h, 20, '#b4b4b4'); x.fillStyle = '#909090'; x.beginPath(); x.ellipse(.5 * w, .14 * h, .14 * w, .05 * h, 0, 0, Math.PI); x.fill();  // trolley housing
    for (const [u0, v0, v1] of [[.35, .18, .52], [.55, .18, .52], [.35, .66, .97], [.55, .66, .97]]) rrect(x, u0 * w, v0 * h, .095 * w, (v1 - v0) * h, 12, '#555');
    for (const [u, v] of [[.23, .16], [.77, .16], [.23, .93], [.77, .93]]) { x.fillStyle = '#c0c0c0'; x.beginPath(); x.arc(u * w, v * h, 9, 0, 7); x.fill(); }
  });
}
function sideBump() {    // front shell's sides: three stacked recessed panels
  return bumpCanvas(256, 740, (x, w, h) => { for (const [v0, v1] of [[.15, .4], [.42, .64], [.66, .88]]) rrect(x, .18 * w, v0 * h, .7 * w, (v1 - v0) * h, 14, '#555'); });
}
function grime(seed = 1, yellow = false) {   // multiplies the albedo: blotches, scuffs, road dust at the bottom
  const w = 512, h = 740, [c, x] = cv(w, h); let s = seed * 9301; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(110,96,80,.16)'); g.addColorStop(1, 'rgba(110,96,80,0)'); x.save(); x.translate(rnd() * w, rnd() * h); x.scale(20 + rnd() * 90, 20 + rnd() * 60); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, 7); x.fill(); x.restore(); }
  const d = x.createLinearGradient(0, h * .72, 0, h); d.addColorStop(0, 'rgba(90,80,64,0)'); d.addColorStop(1, 'rgba(90,80,64,.35)'); x.fillStyle = d; x.fillRect(0, 0, w, h);
  x.lineCap = 'round'; for (let i = 0; i < 70; i++) { const px = rnd() * w, py = rnd() * h, a = (rnd() - .5) * 1.2 + (rnd() < .5 ? 0 : Math.PI / 2), l = 6 + rnd() * 40;
    x.strokeStyle = rnd() < .7 ? `rgba(60,55,50,${.12 + rnd() * .25})` : `rgba(255,255,255,${.25 + rnd() * .3})`; x.lineWidth = .8 + rnd() * 1.6; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(70,60,50,${rnd() * .3})`; x.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
  if (yellow) { x.globalCompositeOperation = 'multiply'; x.fillStyle = 'rgba(230,220,205,1)'; x.fillRect(0, 0, w, h); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function barcodeSticker(seed) {    // small airline claim stub: barcode, tag number, torn edge
  const W_ = 420, H_ = 260, [c, x] = cv(W_, H_); let s = seed * 7717; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  x.fillStyle = '#f3f1ea'; x.beginPath(); x.moveTo(6, 8); x.lineTo(W_ - 10, 4);
  for (let y = 4; y < H_ - 6; y += 10) x.lineTo(W_ - 6 - rnd() * 14, y);   // torn right edge
  x.lineTo(W_ - 12, H_ - 4); x.lineTo(4, H_ - 8); x.closePath(); x.fill();
  x.fillStyle = '#111'; x.font = '600 34px "Share Tech Mono", monospace';
  const num = '0' + String(100 + Math.floor(rnd() * 899)) + '  ' + String(100000 + Math.floor(rnd() * 899999));
  x.fillText(num, 22, 48);
  let bx = 22; while (bx < W_ - 60) { const bw = 1 + Math.floor(rnd() * 4); x.fillRect(bx, 62, bw, 120); bx += bw + 1 + Math.floor(rnd() * 4); }
  x.font = '500 24px "Barlow Condensed"'; x.fillText(['SOF/W6', 'SAW/PC', 'LTN/W9', 'VIE/W6'][seed % 4] + '   ' + num.replace(/\s+/, ''), 22, 214);
  x.fillStyle = '#c3007a'; x.fillRect(22, 228, 140, 10);
  x.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(90,80,60,${rnd() * .18})`; x.fillRect(rnd() * W_, rnd() * H_, 2 + rnd() * 6, 2 + rnd() * 6); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function wizzTag(to) {   // long thermal bag tag, laid out along its length
  const W_ = 1800, H_ = 300, [c, x] = cv(W_, H_);
  x.fillStyle = '#f6f5f1'; x.fillRect(0, 0, W_, H_);
  const wiz = (X) => { x.save(); x.translate(X, 0); x.fillStyle = '#c6007e'; x.fillRect(0, 0, 330, H_); x.fillStyle = '#fff'; x.font = 'italic 800 112px "Barlow Condensed"'; x.fillText('wizz', 30, 160); x.font = '600 40px "Barlow Condensed"'; x.fillText('AIR', 210, 230); x.restore(); };
  wiz(40);
  x.fillStyle = '#111'; x.font = '700 210px "Barlow Condensed"'; x.fillText(to, 420, 220);
  x.font = '500 38px "Barlow Condensed"'; x.fillText('W6 2329   24DEC', 430, 275); x.fillText('DESTINATION', 430, 50);
  let bx = 760; const bar = (y0, hh) => { bx = 760; let k = 3; while (bx < 1220) { const bw = 2 + (k * 7919 % 5); x.fillRect(bx, y0, bw, hh); bx += bw + 2 + (k * 104729 % 4); k++; } };
  bar(40, 140); x.font = '600 36px "Share Tech Mono", monospace'; x.fillText('0W6 412 937', 780, 220);
  x.save(); x.translate(1300, 30); for (let k = 3, by = 0; by < 240; k++) { const bh = 2 + (k * 7919 % 5); x.fillRect(0, by, 150, bh); by += bh + 2 + (k * 104729 % 4); } x.restore();
  x.font = '700 120px "Barlow Condensed"'; x.fillText(to, 1500, 170); wiz(1700 - 40);
  for (let i = 0; i < 600; i++) { x.fillStyle = `rgba(80,70,55,${Math.random() * .12})`; x.fillRect(Math.random() * W_, Math.random() * H_, 2 + Math.random() * 8, 1 + Math.random() * 4); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function digitsTex(turned = true, ang = Math.PI / 2) {
  const [c, x] = cv(640, 80); x.fillStyle = '#111'; x.fillRect(0, 0, 640, 80);
  x.fillStyle = '#f1f1ee'; x.font = '600 58px "Barlow Condensed"'; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let d = 0; d < 10; d++) { x.save(); x.translate(d * 64 + 32, 42); if (turned) x.rotate(ang); x.fillText(String(d), 0, 0); x.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function lining() {
  const [c, x] = cv(256, 256); x.fillStyle = '#5d6266'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 4) { x.fillStyle = 'rgba(0,0,0,.12)'; x.fillRect(i, 0, 2, 256); x.fillRect(0, i, 256, 1); }
  x.strokeStyle = 'rgba(166,223,224,.25)'; x.lineWidth = 2; for (let i = -256; i < 512; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 256, 256); x.stroke(); }
  return tex(c, 3, 4);
}
// height (-1..1, 0 = flat) read from a bump canvas, so the pressed-in shapes can be real geometry as well as shading
function reliefOf(t) {
  const c = t.image, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, w = c.width, h = c.height;
  return (u, v) => { const px = clamp(u, 0, 1) * (w - 1), py = (1 - clamp(v, 0, 1)) * (h - 1), x0 = Math.floor(px), y0 = Math.floor(py), x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1), fx = px - x0, fy = py - y0;
    const g = (x, y) => d[(y * w + x) * 4]; return ((g(x0, y0) * (1 - fx) + g(x1, y0) * fx) * (1 - fy) + (g(x0, y1) * (1 - fx) + g(x1, y1) * fx) * fy - 128) / 128; };
}
function linenBoard(base) {   // fine linen emboss and a little ink mottling on a flat colour, one tile per face; returns { map, bumpMap }
  const N = 1024, [c, x] = cv(N, N), [cb, xb] = cv(N, N); let sd = 77; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  x.fillStyle = base; x.fillRect(0, 0, N, N); xb.fillStyle = '#808080'; xb.fillRect(0, 0, N, N);
  for (let i = 0; i < 60; i++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 1), d = rnd() < .5; g.addColorStop(0, d ? 'rgba(40,0,0,.035)' : 'rgba(255,200,190,.02)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    const px = rnd() * N, py = rnd() * N, r = 40 + rnd() * 140; for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { x.save(); x.translate(px + ox, py + oy); x.scale(r, r); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, 7); x.fill(); x.restore(); } }
  for (let k = 0; k < 2; k++) for (let i = 0; i < N; i += 3) {   // warp and weft: threads of uneven weight
    const a = .25 + rnd() * .5; xb.fillStyle = `rgba(255,255,255,${a})`; x.fillStyle = `rgba(255,220,210,${a * .05})`;
    if (k) { xb.fillRect(0, i, N, 1); x.fillRect(0, i, N, 1); } else { xb.fillRect(i, 0, 1, N); x.fillRect(i, 0, 1, N); } }
  for (let i = 0; i < 36000; i++) { const v = rnd() < .5 ? 0 : 255; xb.fillStyle = `rgba(${v},${v},${v},.25)`; xb.fillRect(rnd() * N, rnd() * N, 1, 1); }   // paper tooth
  const t = new THREE.CanvasTexture(c), b = new THREE.CanvasTexture(cb); t.colorSpace = THREE.SRGBColorSpace;
  for (const q of [t, b]) { q.wrapS = q.wrapT = THREE.RepeatWrapping; q.anisotropy = 8; }
  return { map: t, bumpMap: b };
}
function zipChainM() {   // one tooth pair of a white coil zip on the aqua tape; repeats along the seam
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#7fb4be'; x.fillRect(0, 0, 64, 128);
  x.fillStyle = 'rgba(40,80,90,.18)'; for (let y = 0; y < 128; y += 4) x.fillRect(0, y, 64, 1);   // the weave of the tape
  const tooth = (tx, y0, y1, down) => {
    const g = x.createLinearGradient(tx, 0, tx + 26, 0); g.addColorStop(0, '#c9cfcc'); g.addColorStop(.45, '#f1f3f0'); g.addColorStop(1, '#b8bfbc');
    x.fillStyle = g; x.beginPath(); x.roundRect(tx, y0, 26, y1 - y0, down ? [3, 3, 9, 9] : [9, 9, 3, 3]); x.fill();
    x.fillStyle = 'rgba(30,40,45,.35)'; x.fillRect(tx, down ? y1 - 3 : y0, 26, 3); };
  tooth(3, 30, 74, true); tooth(35, 54, 98, false);
  x.fillStyle = 'rgba(30,40,45,.3)'; x.fillRect(0, 30, 64, 1); x.fillRect(0, 97, 64, 1);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, roughness: .55 });
}

function roundShell(W, H, D, r, b, bulge, capMat, wallMat, warp = (x, y) => [x, y], relief = null) {
  // one half of a hard-shell case: straight walls from the seam (z=0), a rolled edge of radius b, then a slightly domed face at z=D.
  // relief: { cap: [fn, depth], wall: [fn, depth] } presses the bump pattern into the geometry (needs a much finer mesh)
  const fine = !!relief, STEP = relief?.step || .014;
  const P = [], N = [], hw = W / 2 - r, hh = H / 2 - r, CN = fine ? 16 : 12, SN = 8;
  const cs = [[hw, hh], [-hw, hh], [-hw, -hh], [hw, -hh]];
  cs.forEach(([cx, cy], c) => {
    for (let k = 0; k <= CN; k++) { const a = (c + k / CN) * Math.PI / 2; P.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); N.push([Math.cos(a), Math.sin(a)]); }
    const [nx, ny] = cs[(c + 1) % 4], a1 = (c + 1) * Math.PI / 2, ex = cx + r * Math.cos(a1), ey = cy + r * Math.sin(a1), sx = nx + r * Math.cos(a1), sy = ny + r * Math.sin(a1);
    const sn = fine ? Math.max(SN, Math.ceil(Math.hypot(sx - ex, sy - ey) / STEP)) : SN;
    for (let k = 1; k < sn; k++) { P.push([ex + (sx - ex) * k / sn, ey + (sy - ey) * k / sn]); N.push([Math.cos(a1), Math.sin(a1)]); }
  });
  const M = P.length, prof = [], NS = fine ? 12 : 2, NE = fine ? (relief.edge ? 26 : 16) : 9;
  for (let k = 0; k <= NS; k++) prof.push([0, (D - b) * k / NS, 0]);
  if (relief?.wall) { const zs = prof.map(p => p[1]); for (const u of [.19, .21, .23, .25, .27, .29, .31]) { const z0 = u * D; if (z0 < D - b && !zs.some(z => Math.abs(z - z0) < 1e-4)) prof.push([0, z0, 0]); } prof.sort((p, q) => p[1] - q[1] || p[2] - q[2]); }   // finer rows where the buffer steps down
  for (let k = 1; k <= NE; k++) { const t = k / NE * Math.PI / 2; prof.push([b * (1 - Math.cos(t)), D - b + b * Math.sin(t), t]); }
  const K = fine ? relief.K || 70 : 12, pos = [], uv = [], idx = [];
  const [capR, capD] = relief?.cap || [null, 0], [wallR, wallD] = relief?.wall || [null, 0];
  const capZ = (x, y, s) => D + bulge * (1 - s * s) + (capR ? capR((x + W / 2) / W, (y + H / 2) / H) * capD * (relief.edge ? 1 : clamp((1 - s) / .06, 0, 1)) : 0);
  const rowsW = prof.length, rowsC = K + 1;
  for (const [ins0, z0, t] of prof) for (let i = 0; i < M; i++) { let ins = ins0 - (wallR ? wallR(z0 / D, (P[i][1] + H / 2) / H) * wallD * (relief.wallAll ? 1 : clamp((Math.abs(N[i][0]) - .7) / .3, 0, 1)) : 0), z = z0;
    if (relief?.edge && t > 0) {   // the face pattern projected head-on carries over the rolled edge, fading out towards the wall
      const hd = capR((P[i][0] - N[i][0] * ins + W / 2) / W, (P[i][1] - N[i][1] * ins + H / 2) / H) * capD * Math.sin(t);
      ins -= hd * Math.cos(t); z += hd * Math.sin(t); }
    const [x, y] = warp(P[i][0] - N[i][0] * ins, P[i][1] - N[i][1] * ins); pos.push(x, y, z); uv.push(z / D, (y + H / 2) / H); }
  for (let k = 0; k <= K; k++) { const s = 1 - k / K; for (let i = 0; i < M; i++) { const ux = (P[i][0] - N[i][0] * b) * s, uy = (P[i][1] - N[i][1] * b) * s, [x, y] = warp(ux, uy); pos.push(x, y, capZ(ux, uy, s)); uv.push((ux + W / 2) / W, (uy + H / 2) / H); } }   // texture follows the unbowed face, like the relief
  const grid = (r0, rows) => { for (let j = 0; j < rows - 1; j++) for (let i = 0; i < M; i++) { const a = (r0 + j) * M + i, bb = (r0 + j) * M + (i + 1) % M, c = a + M, d = bb + M; idx.push(a, bb, c, bb, d, c); } };
  grid(0, rowsW); const nW = idx.length; grid(rowsW, rowsC);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.addGroup(0, nW, 1); g.addGroup(nW, idx.length - nW, 0);
  g.computeVertexNormals();
  const nm = g.attributes.normal;
  if (nm.getX(0) * N[0][0] + nm.getY(0) * N[0][1] < 0) { for (let t = 0; t < idx.length; t += 3) { const tmp = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = tmp; } g.setIndex(idx); g.computeVertexNormals(); }
  const n2 = g.attributes.normal; for (let i = 0; i < M; i++) { const a = (rowsW - 1) * M + i, c = rowsW * M + i; const v = V(n2.getX(a) + n2.getX(c), n2.getY(a) + n2.getY(c), n2.getZ(a) + n2.getZ(c)).normalize(); n2.setXYZ(a, v.x, v.y, v.z); n2.setXYZ(c, v.x, v.y, v.z); }
  const m = new THREE.Mesh(g, [capMat, wallMat]); m.castShadow = true;
  m.userData.faceZ = (x, y) => { const s = Math.min(1, Math.max(Math.abs(x) / (W / 2 - b), Math.abs(y) / (H / 2 - b))); return capZ(x, y, s); };
  return m;
}
async function makeSuitcase() {   // long to build: it hands the thread back between its big steps, so the page keeps drawing
  const L = Layer({ title: 'SUITCASE', hint: 'Open the lock', radius: 1.35, elev: .72, yaw: -.62, floorY: -.62, shadowW: 2.6, exitDir: V(-.3, -.6, -1) });
  // it lies on its back the whole way, front shell up, as it lay in the cargo case: the model is built standing in f, f is laid down
  const f = new THREE.Group(); f.rotation.x = -Math.PI / 2; L.floater.add(f);
  const W = 1.38, H = 2.0, DF = .3, DB = .54, ZS = (DB - DF) / 2, R_ = .13;   // front shell is the thin one; seam at z = ZS
  const AQUA = '#7fc2cf', YEL = '#f0bf08';
  const mintM = (bump, seed, scale = 14) => new THREE.MeshPhysicalMaterial({ color: AQUA, map: grime(seed), roughness: .34, clearcoat: .6, clearcoatRoughness: .12, bumpMap: bump || null, bumpScale: bump ? scale : 0, envMap: caseEnv(), envMapIntensity: .25 });
  const plainM = mintM(null, 3);
  const yellow = new THREE.MeshPhysicalMaterial({ color: YEL, map: grime(7, true), roughness: .42, clearcoat: .5, envMap: caseEnv(), envMapIntensity: .5 });
  const black = std({ color: '#161616', roughness: .6 });
  const alu = new THREE.MeshStandardMaterial({ color: '#d0d3d6', metalness: 1, roughness: .2, envMap: caseEnv() });
  const lin = std({ map: lining(), roughness: .95 });
  const FG = frontSquircles(1.38, 2.0), bbT = backBump(); await nextFrame(); const fbT = reliefBump(FG, 552, 800); await nextFrame();
  // back shell (deep): faces px nx py ny pz nz
  const CR = .24;   // corner radius of the outline
  // the reference shell is a soft oval box: long sides bow out a little at the middle, short sides less
  const BX = .05, BY = .03, bow = (x, y) => { const u = Math.min(1, Math.abs(y) / (H / 2)), v = Math.min(1, Math.abs(x) / (W / 2)); return [x * (1 + BX * (1 - u * u)), y * (1 + BY * (1 - v * v))]; };
  const back = roundShell(W, H, DB, CR, .2, .06, mintM(bbT, 2, 3), plainM, bow, { cap: [reliefOf(bbT), .045] }); back.rotation.y = Math.PI; back.position.z = ZS; f.add(back);
  const backZ = (x, y) => ZS - back.userData.faceZ(-x, y);
  const rr = (w, h, r) => { const sh = new THREE.Shape(); sh.moveTo(-w / 2 + r, -h / 2); sh.lineTo(w / 2 - r, -h / 2); sh.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r); sh.lineTo(w / 2, h / 2 - r); sh.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2); sh.lineTo(-w / 2 + r, h / 2); sh.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); sh.lineTo(-w / 2, -h / 2 + r); sh.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2); return sh; };
  const rrO = (w, h, r) => new THREE.Shape(rr(w, h, r).getSpacedPoints(360).map(p => new THREE.Vector2(...bow(p.x, p.y))));   // spaced points, so the straight sides bow too
  // hollow: each shell is lined on the inside with a slightly smaller copy of itself, seen from within (no flat cover over the opening)
  const linIn = lin.clone(); linIn.side = THREE.BackSide;
  const hollow = (shell, D) => { const m = new THREE.Mesh(shell.geometry, [linIn, linIn]); m.scale.set((W - .035) / W, (H - .035) / H, (D - .016) / D); m.receiveShadow = true; shell.add(m); };
  hollow(back, DB); await nextFrame();
  // zipper: two yellow bands with the aqua zipper tape between, round three sides of the seam
  const band = (z) => { const sh = rrO(W + .025, H + .025, CR + .012); sh.holes.push(rrO(W - .04, H - .04, CR - .02)); const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .03, bevelEnabled: false, curveSegments: 8 }), yellow); m.position.z = z; return m; };
  f.add(band(ZS - .045)); const bandF = band(ZS + .015);   // the front band is sewn to the lid and swings open with it
  const tapeSh = rrO(W + .012, H + .012, CR + .006); tapeSh.holes.push(rrO(W - .04, H - .04, CR - .02));
  const zipTape = new THREE.Mesh(new THREE.ExtrudeGeometry(tapeSh, { depth: .03, bevelEnabled: false, curveSegments: 8 }), [std({ color: '#7fb4be', roughness: .8 }), zipChainM()]); zipTape.position.z = ZS - .015; f.add(zipTape);
  { // the white chain runs along the outer wall: u is the distance round the outline, v goes across the tape. The hinge side has no zip,
    // so it samples the plain edge of the texture
    const G = zipTape.geometry, P = G.attributes.position, UV = G.attributes.uv, g = G.groups[1];
    const pts = tapeSh.getPoints(); if (pts[0].distanceTo(pts[pts.length - 1]) < 1e-6) pts.pop();
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
    const L = cum[cum.length - 1] + pts[0].distanceTo(pts[pts.length - 1]), N = Math.round(L / .011), D = .03;
    const uOf = (x, y) => { let bi = -1, bd = .002; for (let i = 0; i < pts.length; i++) { const d = Math.hypot(pts[i].x - x, pts[i].y - y); if (d < bd) { bd = d; bi = i; } } return bi < 0 ? null : cum[bi] / L * N; };
    for (let t = g.start; t < g.start + g.count; t += 3) {
      const us = [0, 1, 2].map(k => uOf(P.getX(t + k), P.getY(t + k)));
      if (us.includes(null)) continue;
      if (Math.max(...us) - Math.min(...us) > N / 2) us.forEach((u, k) => { if (u < N / 2) us[k] = u + N; });
      for (let k = 0; k < 3; k++) { const x = P.getX(t + k), y = P.getY(t + k), hinge = x < -W / 2 + .05 && Math.abs(y) < H / 2 - .25;
        UV.setXY(t + k, us[k], hinge ? 0 : P.getZ(t + k) / D); } }
    UV.needsUpdate = true; }
  // front shell on a hinge along its left edge
  const lid = new THREE.Group(); lid.position.set(-W / 2, 0, ZS); f.add(lid);
  bandF.position.set(W / 2, 0, .015); lid.add(bandF);
  L.lid = lid;
  const front = roundShell(W, H, DF, CR, .15, .045, mintM(fbT, 4, 4), plainM, bow, { cap: [FG, .02], wall: [u => 1 - smooth(.2, .3, u), .009], wallAll: true, edge: true, step: .009, K: 110 }); front.position.set(W / 2, 0, 0); lid.add(front);
  hollow(front, DF); await nextFrame();
  // yellow corner guards (bottom only), spinner wheels with yellow hubs
  const casters = [];
  // plain copies of the two shells (no pressed pattern, so far fewer triangles) for fitting the guards; never drawn
  const rayM = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });   // the rays start inside, so they meet the shell's back faces
  const rayBack = roundShell(W, H, DB, CR, .2, .06, rayM, rayM, bow); rayBack.rotation.y = Math.PI; rayBack.position.z = ZS;
  const rayFront = roundShell(W, H, DF, CR, .15, .045, rayM, rayM, bow); rayFront.position.z = ZS;
  [rayBack, rayFront].forEach(m => { m.visible = false; f.add(m); });
  const corners = [], guards = [];
  const tyreG = (() => { const R = .075, w = .065, rr = .026, pr = [V(.03, -w / 2, 0)];   // the tread rounds over into both sidewalls
    for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + i / 8 * Math.PI / 2; pr.push(V(R - rr + Math.cos(a) * rr, -w / 2 + rr + Math.sin(a) * rr, 0)); }
    for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; pr.push(V(R - rr + Math.cos(a) * rr, w / 2 - rr + Math.sin(a) * rr, 0)); }
    pr.push(V(.03, w / 2, 0)); return new THREE.LatheGeometry(pr.map(p => new THREE.Vector2(p.x, p.y)), 28); })();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    await nextFrame();
    const cg = new THREE.Mesh(new RoundedBoxGeometry(.18, .12, .14, 4, .028), yellow);   // a small, flat-faced cap
    const z = sz > 0 ? ZS + DF - .095 : ZS - DB + .11; cg.position.set(sx * (W / 2 - .1), -H / 2 + .05, z);
    { // the case is hollow, so the guard must not poke into it: every part of the block inside the shell slides out, along a line
      // from the middle of the case, to just under the shell's surface. What is left is a cap that hugs the corner from outside
      const whole = sz > 0 ? rayFront : rayBack; f.updateMatrixWorld(true);
      // only the shell's triangles round this corner: a ray against the whole shell, once per vertex, took seconds on a phone
      const sg = whole.geometry, sp = sg.attributes.position, ix = sg.index.array, keep = [], a = V(), near = t => a.fromBufferAttribute(sp, t).applyMatrix4(whole.matrix).distanceTo(cg.position) < .3;
      for (let t = 0; t < ix.length; t += 3) if (near(ix[t]) || near(ix[t + 1]) || near(ix[t + 2])) keep.push(ix[t], ix[t + 1], ix[t + 2]);
      const part = new THREE.BufferGeometry(); part.setAttribute('position', sp); part.setIndex(keep);
      const shell = new THREE.Mesh(part, rayM); shell.matrixWorld.copy(whole.matrixWorld); shell.matrixAutoUpdate = false; corners.push(shell);
      const gg = cg.geometry = cg.geometry.clone(), P = gg.attributes.position, v = V(), C = V(0, -H / 2 + .7, sz > 0 ? ZS + DF * .3 : ZS - DB * .4), rc = new THREE.Raycaster();
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).add(cg.position);
        const d = v.clone().sub(C), len = d.length(); d.normalize();
        rc.set(f.localToWorld(C.clone()), f.localToWorld(C.clone().add(d)).sub(f.localToWorld(C.clone())).normalize());
        const h = rc.intersectObject(shell, false)[0]; if (!h) continue;
        const r = f.worldToLocal(h.point.clone()).sub(C).length() - .006;   // just inside the wall, behind its lining
        if (len < r) v.copy(C).addScaledVector(d, r);
        v.sub(cg.position); P.setXYZ(i, v.x, v.y, v.z); }
      gg.computeVertexNormals(); }
    guards.push(cg); if (sz > 0) { cg.position.x += W / 2; cg.position.z -= ZS; lid.add(cg); } else f.add(cg);
    const wh = new THREE.Group(); wh.position.set(sx * (W / 2 - .14), -H / 2 - .03, z); f.add(wh); wh.userData.onLid = sz > 0; casters.push(wh);
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(.055, .065, .08, 12), yellow); fork.position.y = -.01; wh.add(fork);
    for (const ox of [-.04, .04]) { const t = new THREE.Mesh(tyreG, black); t.rotation.z = Math.PI / 2; t.position.set(ox, -.11, 0); wh.add(t);   // a pair of wide, round tyres, almost touching
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .068, 14), yellow); hub.rotation.z = Math.PI / 2; hub.position.set(ox, -.11, 0); wh.add(hub); }
  }
  { // seat each caster on whatever is above it (a corner guard, or the bowed, rounded shell round it): a ray from below finds the underside
    f.updateMatrixWorld(true); const solid = [...guards, ...corners];
    const rc = new THREE.Raycaster();
    for (const w of casters) {
      const o = f.localToWorld(V(w.position.x, -H / 2 - .6, w.position.z)), d = f.localToWorld(V(w.position.x, 0, w.position.z)).sub(o).normalize();
      rc.set(o, d); const h = rc.intersectObjects(solid, false)[0]; if (h) w.position.y = f.worldToLocal(h.point.clone()).y - .03 + .012;   // the fork's top sinks a hair into it
    }
    casters.forEach(w => { if (w.userData.onLid) lid.attach(w); });   // the two under the front shell's guards swing up with it
  }
  [rayBack, rayFront].forEach(m => { f.remove(m); m.geometry.dispose(); });
  // trolley: two chrome tubes up the back, yellow grip
  const zB = backZ(.29, .7) - .03;
  const tubes = [];
  for (const sx of [-1, 1]) { const tube = new THREE.Mesh(new THREE.CylinderGeometry(.024, .024, .62, 12), alu); tube.position.set(sx * .29, H / 2 + .08, zB); f.add(tube); tubes.push(tube);
    const foot = new THREE.Mesh(new RoundedBoxGeometry(.12, .03, .07, 2, .01), yellow); foot.position.set(sx * .29, H / 2 - .23, zB + .01); f.add(foot); }
  const grip = new THREE.Mesh(new RoundedBoxGeometry(.72, .08, .1, 3, .03), yellow); grip.position.set(0, H / 2 + .42, zB); f.add(grip);
  // the pull-out handle travels pushed in (grip down against the top) and only extends once the case is out and on its own
  const setTrolley = e => { const y0 = H / 2 - .23, top = H / 2 + .05 + e * .34;
    tubes.forEach(t => { t.scale.y = (top - y0) / .62; t.position.y = (y0 + top) / 2; }); grip.position.y = top + .03; };
  setTrolley(0);
  // back badge plate, top carry handle
  const plateB = new THREE.Mesh(new RoundedBoxGeometry(.28, .15, .03, 2, .012), yellow); plateB.position.set(0, -.19, backZ(0, -.19) - .005); f.add(plateB);
  const HZ = ZS - .2, HY = H / 2 + .055;
  const carry = new THREE.Mesh(new RoundedBoxGeometry(.46, .05, .07, 3, .022), yellow); carry.position.set(0, HY, HZ); f.add(carry);
  for (const sx of [-1, 1]) { const post = new THREE.Mesh(new RoundedBoxGeometry(.06, .07, .08, 2, .02), yellow); post.position.set(sx * .2, H / 2 + .02, HZ); f.add(post); }
  const badge = new THREE.Mesh(new RoundedBoxGeometry(.16, .11, .02, 2, .01), new THREE.MeshStandardMaterial({ color: '#c9a64a', metalness: 1, roughness: .3, envMap: caseEnv() }));
  badge.position.set(W / 2, -.05, front.userData.faceZ(0, -.05) + .005); lid.add(badge);
  // little claim stickers stuck here and there
  const sticker = (seed, parent, pos, rotY, rotZ, s = .2) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s * 260 / 420), new THREE.MeshStandardMaterial({ map: barcodeSticker(seed), transparent: true, alphaTest: .5, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.copy(pos); m.rotation.set(0, rotY, rotZ); parent.add(m); return m; };
  sticker(1, f, V(-.36, -.62, backZ(-.36, -.62) - .003), Math.PI, .12);
  sticker(2, f, V(bow(W / 2, -.55)[0] + .002, -.55, ZS - .3), Math.PI / 2, -.08, .17);
  sticker(3, lid, V(W / 2 + .36, .66, front.userData.faceZ(.36, .66) + .003), 0, -.2, .16);
  { const top = sticker(4, f, V(.38, H / 2 + .002, ZS - .3), 0, 0, .15); top.rotation.set(-Math.PI / 2, 0, .4); }
  // ---- the side lock: a yellow pill on the back shell, just behind the seam, long side along the zip, like a store-bought
  // zipper lock. Four number dials sit in notches along its outer edge: each rim rises just above the face and past the edge.
  // A raised bridge on the seam side holds the two zipper pulls; a round push button sits at the top end
  const LY = .36, SX = W / 2, PX = .13, PY = -.03, PW = .13, PH = .36, PT = .052, BS = .009, BT = .013;   // PT: how far the lock stands off the shell; BS, BT: the rounded edge
  const side = new THREE.Group(); side.position.set(bow(SX, LY)[0], LY, ZS); side.rotation.y = Math.PI / 2; f.add(side);  // local +z out of the side face, local +x towards the back
  const plateM = yellow.clone(); addSheen(plateM, .35);
  const WR = .046, WW = .03, ND = .03, NH = .019;   // dial radius and width; notch depth and half height
  const WY = [-.096, -.052, -.008, .036], WX = PW / 2 + .01 - WR, SLOTS = [-.006, -.058];   // dial heights, dial centre across the lock, slot heights (from the lock centre)
  const CH0 = WY[0] - NH, CH1 = WY[WY.length - 1] + NH;   // the channel the dials sit in
  const plateSh = (() => { const a = PW / 2 - BS, b = PH / 2 - BS, r = a, sh = new THREE.Shape();
    sh.moveTo(-a, -b + r); sh.lineTo(-a, b - r); sh.absarc(0, b - r, r, Math.PI, 0, true);
    sh.lineTo(a, CH1 + BS); sh.lineTo(a - ND + BS, CH1 + BS); sh.lineTo(a - ND + BS, CH0 - BS); sh.lineTo(a, CH0 - BS);
    sh.lineTo(a, -b + r); sh.absarc(0, -b + r, r, 0, -Math.PI, true); return sh; })();
  const plate = new THREE.Mesh(new THREE.ExtrudeGeometry(plateSh, { depth: PT - 2 * BT, bevelEnabled: true, bevelSize: BS, bevelThickness: BT, bevelSegments: 6, curveSegments: 24 }), plateM);
  plate.position.set(PX, PY, BT + .004); side.add(plate);
  const pk = new THREE.Mesh(new THREE.BoxGeometry(ND, CH1 - CH0, .006), black); pk.position.set(PX + PW / 2 - ND / 2, PY + (CH0 + CH1) / 2, .006); side.add(pk);   // the channel's dark floor
  for (let i = 0; i < WY.length - 1; i++) {   // thin yellow walls between the dials
    const dv = new THREE.Mesh(new RoundedBoxGeometry(ND - .004, WY[i + 1] - WY[i] - WW - .002, PT - .006, 2, .002), plateM);
    dv.position.set(PX + PW / 2 - ND / 2 - .002, PY + (WY[i] + WY[i + 1]) / 2, .004 + (PT - .006) / 2); side.add(dv);
  }
  const bridge = new THREE.Mesh(new RoundedBoxGeometry(.05, .13, .022, 3, .009), plateM); bridge.position.set(PX - .03, PY + (SLOTS[0] + SLOTS[1]) / 2, PT + .002); side.add(bridge);
  const BF = PX - .055;   // the bridge's edge toward the seam: a slit for each pull, cut down into it from the outside, straight across the zip
  for (const y of SLOTS) { const sl = new THREE.Mesh(new THREE.BoxGeometry(.026, .0055, .012), black); sl.position.set(BF + .011, PY + y, PT + .009); side.add(sl); }
  const btnM = plateM.clone(); btnM.color.multiplyScalar(.86);
  const btn = new THREE.Mesh(new THREE.LatheGeometry([V(0, 0), V(.027, 0), V(.028, .004), V(.026, .008), V(.018, .011), V(0, .012)], 32), btnM);
  btn.rotation.x = Math.PI / 2; btn.position.set(PX, PY + PH / 2 - PW / 2 + .01, PT); side.add(btn);
  // zipper sliders: one comes down, one comes up, and each pull tab plugs into its slot
  const LD = LY + PY;   // the zip closes at the plate
  // a real slider, white enamel: a tapered body (shoulders toward the lock, where the two sliders meet), the arched lug on top,
  // and a flat pull with a window round the lug and a round eye at its end. Slider frame: y out of the case, z along the zip
  const zipM = std({ color: '#f1f0ec', roughness: .3, metalness: .05 });
  const sliderGeo = (() => {
    const plate = (wF, wB, l, d, b) => { const s = new THREE.Shape(), r = .003;
      s.moveTo(-wF / 2 + r, -l / 2); s.lineTo(wF / 2 - r, -l / 2); s.quadraticCurveTo(wF / 2, -l / 2, wF / 2, -l / 2 + r); s.lineTo(wB / 2, l / 2 - r); s.quadraticCurveTo(wB / 2, l / 2, wB / 2 - r, l / 2);
      s.lineTo(-wB / 2 + r, l / 2); s.quadraticCurveTo(-wB / 2, l / 2, -wB / 2, l / 2 - r); s.lineTo(-wF / 2, -l / 2 + r); s.quadraticCurveTo(-wF / 2, -l / 2, -wF / 2 + r, -l / 2);
      const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: 6 }); g.rotateX(-Math.PI / 2); return g; };
    const lo = plate(.016, .028, .04, .002, .0012), core = plate(.008, .012, .036, .006, .001), up = plate(.017, .03, .042, .004, .0022);
    core.translate(0, .002, 0); up.translate(0, .0085, 0);
    const ridge = new RoundedBoxGeometry(.008, .005, .026, 2, .002); ridge.translate(0, .0165, -.003);   // the raised spine the lug stands on
    const lug = new THREE.TorusGeometry(.0055, .0017, 6, 14, Math.PI); lug.rotateY(Math.PI / 2); lug.translate(0, .019, -.003);
    return [lo, core, up, ridge, lug];
  })();
  const LUG = V(0, .0245, -.003);   // the top of the lug's arch: the pull hangs from here
  const tabGeoOf = len => {   // along +y from the lug to the eye's centre, width along x, thin in z
    const wT = .015, wB = .024, rE = wB / 2, s = new THREE.Shape();
    s.moveTo(wT / 2, 0); s.absarc(0, 0, wT / 2, 0, Math.PI, true); s.lineTo(-wB / 2, len); s.absarc(0, len, rE, Math.PI, 0, true); s.lineTo(wT / 2, 0);
    const win = new THREE.Path(); win.absellipse(0, -.0005, .0042, .0042, 0, Math.PI * 2, true); s.holes.push(win);
    const eye = new THREE.Path(); eye.absarc(0, len, .0068, 0, Math.PI * 2, true); s.holes.push(eye);
    const g = new THREE.ExtrudeGeometry(s, { depth: .0024, bevelEnabled: true, bevelSize: .001, bevelThickness: .001, bevelSegments: 2, curveSegments: 18 }); g.translate(0, 0, -.0012); return g;
  };
  const pulls = [-1, 1].map(sy => { const g = new THREE.Group(), pivot = new THREE.Group(); g.add(pivot); pivot.position.copy(LUG);
    const body = new THREE.Group(); sliderGeo.forEach(sg => body.add(new THREE.Mesh(sg, zipM))); if (sy < 0) body.rotation.y = Math.PI; g.add(body);   // shoulders (+z) toward the lock
    f.add(g); return { g, pivot, tab: null, sy }; });
  // the pull's turn: its length along dir, its flat face toward 'face' as far as it can (along the zip: on edge, as it stands in its slit)
  const tabQ = (dir, face = V(0, 0, 1)) => { const Y = dir.clone().normalize(), Z = face.clone().addScaledVector(Y, -Y.dot(face)); if (Z.lengthSq() < 1e-6) Z.set(0, 0, 1); Z.normalize(); const X = V().crossVectors(Y, Z);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); };
  const seamAt = (u, sy) => {
    const up = [[SX, LD + SLOTS[0]], [SX, H / 2], [-W / 2, H / 2], [-W / 2, H / 2 - .25]], dn = [[SX, LD + SLOTS[1]], [SX, -H / 2], [-W / 2, -H / 2], [-W / 2, -H / 2 + .25]];
    const pts = sy > 0 ? up : dn; let tot = 0; for (let i = 0; i < 3; i++) tot += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    let d = u * tot; for (let i = 0; i < 3; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1], l = Math.hypot(bx - ax, by - ay); if (d <= l || i === 2) { const k = Math.min(1, d / l); return { x: ax + (bx - ax) * k, y: ay + (by - ay) * k, nx: i === 1 ? 0 : (i === 0 ? 1 : -1), ny: i === 1 ? sy : 0 }; } d -= l; }
  };
  const placePull = (P, u) => { const s = seamAt(u, P.sy), o = .016; [s.x, s.y] = bow(s.x, s.y); P.g.position.set(s.x + s.nx * o, s.y + s.ny * o, ZS);
    P.g.rotation.set(0, 0, Math.atan2(s.ny, s.nx) - Math.PI / 2); P.g.rotateY(Math.PI / 2); };
  pulls.forEach(P => placePull(P, 0));
  const wheelM = new THREE.MeshStandardMaterial({ map: digitsTex(true, -Math.PI / 2), roughness: .45 }), wheelSide = std({ color: '#1a1a1a', roughness: .6 });
  const wheels = WY.map((wy, i) => {
    const holder = new THREE.Group(); holder.position.set(PX + WX, PY + wy, PT + .005 - WR); side.add(holder);   // the rim's top stands just proud of the face
    const w = new THREE.Mesh(new THREE.CylinderGeometry(WR, WR, WW, 40, 1, true), wheelM);   // axis along the lock
    const spin = new THREE.Group(); spin.add(w); holder.add(spin);
    for (const sy of [-1, 1]) { const cap = new THREE.Mesh(new THREE.CircleGeometry(WR, 40), wheelSide); cap.rotation.x = -sy * Math.PI / 2; cap.position.y = sy * WW / 2; spin.add(cap); }
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(.11, .042, .11), new THREE.MeshBasicMaterial({ visible: false })); proxy.position.set(.005, 0, .02); holder.add(proxy);   // no taller than the dial spacing, so a touch never lands on the neighbour
    return { spin, proxy, val: (i * 3 + 1) % 10, ang: 0 };
  });
  // the pull tabs reach into their slots
  const aimTab = (P, toW) => { f.updateWorldMatrix(true, true); const loc = P.g.worldToLocal(toW.clone()).sub(LUG), len = Math.max(.04, loc.length());
    P.tab = new THREE.Mesh(tabGeoOf(len), zipM); P.pivot.add(P.tab); P.aimDir = loc.clone().normalize();
    P.aim = tabQ(P.aimDir); P.lift = tabQ(P.aimDir.clone().add(V(0, .7, 0))); P.pivot.quaternion.copy(P.aim); };
  pulls.forEach(P => aimTab(P, side.localToWorld(V(BF + .012, PY + (P.sy > 0 ? SLOTS[0] : SLOTS[1]), PT + .004))));   // the eye sits down in its slit
  const DIAL_OFF = .16;   // the set digit sits a little past dead centre, toward her, so the next one down is tucked away
  const digitAng = d => -(d + .5) * Math.PI / 5 + DIAL_OFF, angDigit = a => Math.round(-(a - DIAL_OFF) * 5 / Math.PI - .5);   // digit d faces the window
  wheels.forEach(w => { w.ang = digitAng(w.val); w.spin.rotation.y = w.ang; });
  // ---- the Wizz Air bag tag: a paper strip looped round the carry handle; it settles once, then stays put (stiff thermal paper)
  const tagW = .126, tagSecs = [], loopN = 10, hangN = 11, seg = .0588, tx = .06;   // 40% over the first size, round the same handle
  for (let i = 0; i < loopN; i++) { const a = Math.PI / 2 + i / (loopN - 1) * Math.PI * 2; tagSecs.push({ c: V(tx, HY + Math.sin(a) * .045, HZ + Math.cos(a) * .045), w: V(1, 0, 0) }); }
  const l0 = tagSecs[loopN - 1].c; for (let i = 1; i <= hangN; i++) tagSecs.push({ c: V(tx, l0.y, l0.z - i * seg), w: V(1, 0, 0) });   // the loop closes over the top of the handle, so the strip leaves it on the outside, heading the way it hangs (the case lies on its back: -z)
  const tagLen = .045 * Math.PI * 2 + hangN * seg;
  const tagM = new THREE.MeshStandardMaterial({ map: wizzTag(CONFIG.tagTo || 'BGY'), roughness: .55, side: THREE.DoubleSide });
  const tag = Ribbon(tagSecs, tagW, tagM, { uvSwap: true, vScale: tagW / tagLen, bend: .55, fric: .5, damp: .95,
    colliders: [new THREE.Box3(V(-W / 2 * (1 + BX), -H / 2 * (1 + BY), ZS - DB - .06), V(W / 2 * (1 + BX), H / 2 * (1 + BY), ZS + DF + .045)), new THREE.Box3(V(-.25, H / 2, HZ - .04), V(.25, HY + .02, HZ + .04)), new THREE.Box3(V(-.4, H / 2, zB - .05), V(.4, H / 2 + .5, zB + .05))] });
  for (let i = 0; i < loopN; i++) tag.pinRest(i);
  f.add(tag.mesh); f.updateWorldMatrix(true, false); for (let i = 0; i < 200; i++) tag.step(1 / 60); tag.sync(); tag.frozen = true;   // laid down first, so it settles under the real gravity
  // ---- contents: the cardboard box, top towards the opening
  L.anchor.position.set(0, -.05, ZS - .16); L.anchor.rotation.x = Math.PI / 2;   // its foot on the back shell's floor, so the top stays under the rim
  L.anchor.scale.setScalar(.45); f.add(L.anchor);
  // ---- input on the wheels
  let resolveOpen; L.opened = new Promise(r => resolveOpen = r);
  let solved = false, focused = false, tries = 0;
  const padHit = new THREE.Mesh(new THREE.BoxGeometry(.22, .44, .06), new THREE.MeshBasicMaterial({ visible: false })); padHit.position.set(PX - .02, PY, -.03); side.add(padHit);   // behind the wheel targets, so they win the tap
  const unfocused = () => !focused || (!L.frame && !L.relaxing);   // a free turn backs the camera out of the close-up; a tap on the lock brings it back
  padHit.userData.down = () => { if (unfocused()) focus(); };
  L.interactive = [...wheels.map(w => w.proxy), padHit];
  const code = () => wheels.map(w => w.val).join(''); L.wheels = wheels;
  const WHEEL_DIR = 1;   // the suitcase lies down, so the rims face sideways: a drag up or down rolls them
  wheels.forEach(w => {
    let y0 = 0, a0 = 0, last = 0;
    w.proxy.userData.down = (hit, ev) => { if (solved) return; y0 = ev.clientY; a0 = w.ang; last = angDigit(a0); haptic(5); if (unfocused()) focus(); };
    w.proxy.userData.move = (hit, ev) => {
      if (solved) return; w.ang = a0 + (ev.clientY - y0) * .02 * WHEEL_DIR; w.spin.rotation.y = w.ang;
      const d = angDigit(w.ang); if (d !== last) { last = d; SFX.tick(.12); haptic(4); }
    };
    w.proxy.userData.up = () => {
      if (solved) return; const d = ((angDigit(w.ang) % 10) + 10) % 10;
      const a1 = digitAng(d) + Math.round((w.ang - digitAng(d)) / (Math.PI * 2)) * Math.PI * 2, from = w.ang; w.val = d;
      tween(140, k => { w.ang = lerp(from, a1, k); w.spin.rotation.y = w.ang; }, ease.out); SFX.tick(.2);
      if (code() === LOCK_CODE) unlock(); else if (++tries === 8) { setHint('Turn the photos over'); const b = document.getElementById('album-btn'); b.classList.remove('pulse'); void b.offsetWidth; b.classList.add('pulse'); }
    };
  });
  async function focus() {
    focused = true; setHint('Roll the wheels'); const e0 = L.elev;
    const FY = -1.38, EF = .2; turnTo(L, FY, 900); tween(900, k => { L.elev = lerp(e0, EF, k); });
    const p = L.floater.worldToLocal(plate.localToWorld(V(0, -.03, 0)));   // where the lock will sit once turned, so the camera can centre on it
    // the camera's end pose is worked out once, up front: work it out at the end elevation (low, level with the side of the lying case)
    L.elev = EF; const go = camToFrame(L, { w: .62, h: .62, cy: p.y, cx: Math.cos(FY) * p.x + Math.sin(FY) * p.z }, 900); L.elev = e0;
    await go;
  }
  L.onEnter = () => {
    setTimeout(() => { SFX.tick(.3); tween(450, k => setTrolley(k), ease.out).then(() => { SFX.clank(2.6, .18); haptic(6); }); }, 500);
  };
  L.gesture = () => { if (solved) return null; const a = wheels[1].spin.getWorldPosition(V()); return { a, b: a.clone().add(side.localToWorld(V(PX + WX + .1, PY + WY[1], .016)).sub(a).setLength(.12)) }; };
  async function unlock() {
    solved = true; L.interactive = []; setHint(''); sheenOff(plateM);
    await wait(200); SFX.clank(2.6, .35); haptic(20);
    // the lock lets go: both pull tabs spring out of their slots
    await tween(220, k => pulls.forEach(P => P.pivot.quaternion.slerpQuaternions(P.aim, P.lift, k)), ease.back); SFX.tick(.3);
    await wait(250);
    camToFrame(L, { w: W + .8, h: H + .7, cy: 0 }, 1100);
    turnTo(L, .3, 1100);
    await wait(300);
    // the tabs fold back along the zip before the sliders run
    pulls.forEach(P => P.trail = tabQ(V(0, .12, P.sy), V(0, 1, 0)));   // back along the zip, toward the lock, lying almost flat
    await tween(300, k => pulls.forEach(P => P.pivot.quaternion.slerpQuaternions(P.lift, P.trail, ease.out(k))));
    const z = contVoice('zip');
    await tween(1500, (k, raw) => { const sp = Math.sin(raw * Math.PI); z.set(.3 * (.35 + .65 * sp), sp); pulls.forEach(P => placePull(P, k)); if (Math.random() < .3) haptic(3); }, ease.inOut);
    z.stop(); SFX.tick(.3); await wait(200);
    L.anchor.visible = true;
    SFX.whoosh(.8, .25, 300, 1600); SFX.creak(.8, .12, 200); tag.colliders[0].max.z = ZS;   // the tag drops into the opening
    await tween(1300, k => lid.rotation.y = -k * 1.95, ease.out);
    resolveOpen();
  }
  L.anchorReveal = async () => { const p0 = L.anchor.position.clone(); SFX.whoosh(1.1, .3, 200, 1500); await tween(1200, k => L.anchor.position.set(p0.x, p0.y + k * .1, p0.z + k * 1.1), ease.inOut); };
  L.autoOpen = async () => { await focus(); await wait(400); for (const [i, w] of wheels.entries()) { w.val = +LOCK_CODE[i]; w.ang = digitAng(w.val); w.spin.rotation.y = w.ang; SFX.tick(.2); await wait(150); } await wait(300); unlock(); };
  return L;
}

// ---------------------------------------------------------------- paper tape that parts where it is cut: a grid strip whose inner edge tears into a ragged, fibrous lip
function gummedTape() { // water-activated kraft tape with a criss-cross of reinforcing threads
  const [c, x] = cv(512, 128); x.fillStyle = '#93602e'; x.fillRect(0, 0, 512, 128);
  speckle(x, 512, 128, 2600, '#4e2e12', .16, 2); speckle(x, 512, 128, 1200, '#e8c48a', .12, 2);
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(90,60,30,${Math.random() * .06})`; x.fillRect(0, Math.random() * 128, 512, 1 + Math.random() * 2); }
  x.strokeStyle = 'rgba(240,222,186,.2)'; x.lineWidth = 1.3;
  for (let k = -128; k < 640; k += 32) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k + 128, 128); x.moveTo(k + 128, 0); x.lineTo(k, 128); x.stroke(); }
  for (const y of [22, 64, 106]) { x.beginPath(); x.moveTo(0, y); x.lineTo(512, y); x.stroke(); }
  x.fillStyle = 'rgba(60,35,15,.25)'; x.fillRect(0, 0, 512, 3); x.fillRect(0, 125, 512, 3);
  return tex(c, 1, 1);
}
function tornFibres(col = '#e2c594', thread = '#f4ead6') { // root at the canvas top, fibres trailing down to nothing
  const [c, x] = cv(256, 32); x.clearRect(0, 0, 256, 32); x.fillStyle = col; x.strokeStyle = col; x.lineCap = 'round';
  x.beginPath(); x.moveTo(0, 0); for (let u = 0; u <= 256; u += 3) x.lineTo(u, 4 + Math.random() * Math.random() * 16); x.lineTo(256, 0); x.fill();
  for (let i = 0; i < 160; i++) { const u = Math.random() * 256, l = 6 + Math.random() ** 2 * 24; x.globalAlpha = .5 + Math.random() * .5; x.lineWidth = .8 + Math.random() * 1.6;
    x.beginPath(); x.moveTo(u, 0); x.quadraticCurveTo(u + (Math.random() - .5) * 6, l * .5, u + (Math.random() - .5) * 10, l); x.stroke(); }
  x.strokeStyle = thread; for (let i = 0; i < 12; i++) { const u = Math.random() * 256; x.globalAlpha = .9; x.lineWidth = 1.2; x.beginPath(); x.moveTo(u, 0); x.lineTo(u + (Math.random() - .5) * 8, 22 + Math.random() * 10); x.stroke(); }
  x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
function TornTape(len, wid, cols, mats) {
  // local frame: x along the tape, +y its outward normal, body over z in [0, wid], the tearable edge at z = 0
  const R = 6, zs = [wid, wid * .66, wid * .33, 0, 0, 0], nV = (cols + 1) * R;
  const pos = new Float32Array(nV * 3), uv = new Float32Array(nV * 2), idx = [];
  const st = Array.from({ length: cols + 1 }, () => ({ c: 0, go: false, e: .007 + Math.random() * .014, fr: .004 + Math.random() * .008, lift: Math.random() }));
  const colX = i => -len / 2 + len * i / cols;
  for (let i = 0; i <= cols; i++) for (let r = 0; r < R; r++) {
    const k = i * R + r, x = colX(i); pos[k * 3] = x; pos[k * 3 + 2] = zs[r];
    uv[k * 2] = r < 4 ? x / (wid * 4) : x / .1; uv[k * 2 + 1] = r < 4 ? zs[r] / wid : r === 4 ? 1 : 0;
  }
  const quad = (i, a) => { const A = i * R + a, B = A + 1, C = A + R, D_ = B + R; idx.push(A, C, B, B, C, D_); };
  for (let i = 0; i < cols; i++) for (const a of [0, 1, 2]) quad(i, a);
  const nBody = idx.length; for (let i = 0; i < cols; i++) quad(i, 4);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
  geo.addGroup(0, nBody, 0); geo.addGroup(nBody, idx.length - nBody, 1); geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mats); mesh.receiveShadow = true;
  let live = 0;
  return {
    mesh, cols, colX, st,
    cut(i, delay = 0) { const s = st[i]; if (!s || s.go) return false; s.go = true; s.c = -delay * 7; live++; return true; },
    cutNear(x, r) { let n = 0; for (let i = 0; i <= cols; i++) if (Math.abs(colX(i) - x) < r && this.cut(i)) n++; return n; },
    cutAll(stagger = .4, fromEnd = false) { for (let i = 0; i <= cols; i++) this.cut(i, Math.random() * .05 + stagger * (fromEnd ? 1 - i / cols : i / cols)); },
    fraction() { return st.filter(s => s.go).length / st.length; },
    update(dt) {
      if (!live) return;
      for (let i = 0; i <= cols; i++) {
        const s = st[i]; if (!s.go || s.c >= 1) continue;
        s.c = Math.min(1, s.c + dt * 7); if (s.c >= 1) live--; const c = ease.out(Math.max(0, s.c)), k = i * R;
        const ze = s.e * c, ye = .0016 * c;                                     // the cut edge springs back a little and curls up
        for (const r of [3, 4]) { pos[(k + r) * 3 + 1] = ye; pos[(k + r) * 3 + 2] = ze; }
        pos[(k + 2) * 3 + 1] = ye * .3;
        pos[(k + 5) * 3 + 1] = ye + (.001 + s.lift * .003) * c; pos[(k + 5) * 3 + 2] = Math.max(.0008, ze - s.fr * c);   // fibres trail back toward the cut
      }
      geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
    },
  };
}

// ---------------------------------------------------------------- courier box look: printed band, label, scuffs, clear tape, flute edges
function cbBarcode(x, X, Y, w, h) { x.fillStyle = '#1a1a1a'; let u = 0; while (u < w) { const bw = 1 + Math.floor(Math.random() * 4) * 1.4; if (Math.random() < .6) x.fillRect(X + u, Y, bw, h); u += bw + 1 + Math.floor(Math.random() * 3) * 1.2; } }
function cbMatrix(x, X, Y, s, n = 19) {
  const c = s / n; x.fillStyle = '#1a1a1a';
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const fixed = (i < 5 && j < 5) || (i > n - 6 && j < 5) || (i < 5 && j > n - 6); if (fixed ? (i % 4 < 1 || j % 4 < 1 || (i % 4 === 2 && j % 4 === 2)) : Math.random() < .48) x.fillRect(X + i * c, Y + j * c, c, c); }
}
function cbSym(x, kind, cx, cy, s) {   // handling symbols in a square frame: up arrows, glass, umbrella
  x.fillStyle = x.strokeStyle = 'rgba(42,28,18,.82)'; x.lineWidth = s * .06; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeRect(cx - s * .62, cy - s * .62, s * 1.24, s * 1.24);
  if (kind === 'up') {
    for (const dx of [-.22, .22]) { const X = cx + dx * s; x.beginPath(); x.moveTo(X, cy - s * .46); x.lineTo(X + s * .17, cy - s * .2); x.lineTo(X + s * .07, cy - s * .2); x.lineTo(X + s * .07, cy + s * .26); x.lineTo(X - s * .07, cy + s * .26); x.lineTo(X - s * .07, cy - s * .2); x.lineTo(X - s * .17, cy - s * .2); x.closePath(); x.fill(); }
    x.fillRect(cx - s * .4, cy + s * .38, s * .8, s * .06);
  } else if (kind === 'glass') {
    x.beginPath(); x.moveTo(cx - s * .28, cy - s * .44); x.lineTo(cx + s * .28, cy - s * .44); x.quadraticCurveTo(cx + s * .28, cy + s * .02, cx, cy + s * .08); x.quadraticCurveTo(cx - s * .28, cy + s * .02, cx - s * .28, cy - s * .44); x.stroke();
    x.beginPath(); x.moveTo(cx, cy + s * .08); x.lineTo(cx, cy + s * .38); x.moveTo(cx - s * .2, cy + s * .4); x.lineTo(cx + s * .2, cy + s * .4); x.moveTo(cx - s * .28, cy - s * .2); x.lineTo(cx + s * .28, cy - s * .2); x.stroke();
  } else {
    x.beginPath(); x.arc(cx, cy + s * .02, s * .38, Math.PI, 0); for (let i = 0; i < 3; i++) x.arc(cx + s * .38 - s * .127 - i * s * .253, cy + s * .02, s * .127, 0, Math.PI); x.closePath(); x.fill();
    x.beginPath(); x.moveTo(cx, cy + s * .02); x.lineTo(cx, cy + s * .34); x.arc(cx - s * .07, cy + s * .34, s * .07, 0, Math.PI); x.stroke();
    for (const [dx, dy] of [[-.4, -.5], [-.15, -.55], [.1, -.5], [.35, -.55]]) x.fillRect(cx + dx * s * .8, cy + dy * s * .6 - s * .02, s * .04, s * .08);
  }
}
function cbLabel(x, X, Y, w, h, rot) {   // a plain printed courier label
  x.save(); x.translate(X + w / 2, Y + h / 2); x.rotate(rot); x.translate(-w / 2, -h / 2);
  x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 8; x.shadowOffsetY = 3; x.fillStyle = '#f2f0ea'; x.fillRect(0, 0, w, h); x.shadowColor = 'transparent';
  x.fillStyle = '#1d1d1d'; x.fillRect(0, 0, w, h * .13); x.fillStyle = '#f2f0ea'; x.font = `700 ${h * .1}px "Barlow Condensed"`; x.textBaseline = 'middle'; x.fillText('EXPRESS', w * .04, h * .07); x.textAlign = 'right'; x.fillText('PARCEL 1 OF 1', w * .96, h * .07); x.textAlign = 'left';
  x.fillStyle = '#1d1d1d'; x.font = `500 ${h * .06}px "Barlow Condensed"`; x.textBaseline = 'alphabetic'; x.fillText('SHIP TO', w * .04, h * .21);
  let fs = h * .11; const nm = CONFIG.recipient.toUpperCase(); x.font = `700 ${fs}px "Barlow Condensed"`; while (x.measureText(nm).width > w * .92 && fs > 10) { fs -= 2; x.font = `700 ${fs}px "Barlow Condensed"`; } x.fillText(nm, w * .04, h * .33);
  x.fillRect(w * .04, h * .38, w * .92, h * .008);
  x.font = `500 ${h * .055}px "Barlow Condensed"`; x.fillText('SERVICE  STANDARD', w * .04, h * .46); x.fillText('REF  0012 2512 2500 74', w * .04, h * .53);
  x.lineWidth = h * .012; x.strokeStyle = '#1d1d1d'; x.strokeRect(w * .7, h * .4, w * .26, h * .16); x.font = `700 ${h * .12}px "Barlow Condensed"`; x.textAlign = 'center'; x.fillText('A12', w * .83, h * .52); x.textAlign = 'left';
  cbBarcode(x, w * .04, h * .62, w * .64, h * .26); cbMatrix(x, w * .74, h * .6, h * .3);
  x.font = `500 ${h * .055}px "Barlow Condensed"`; x.fillText('0012 2512 2500 7401 2600', w * .04, h * .96);
  x.restore();
}
function cbFace(name, w, h) {   // one outside face: kraft, the teal band round the sides, prints, then scuffs and pale edges
  const [c, x] = cv(w, h); x.fillStyle = '#bf9660'; x.fillRect(0, 0, w, h);
  speckle(x, w, h, w * h / 40, '#5a3a1a', .12, 2); speckle(x, w, h, w * h / 90, '#fff', .08, 2);
  for (let i = 0; i < w * h / 9000; i++) { x.globalAlpha = .04 + Math.random() * .05; x.fillStyle = Math.random() < .5 ? '#3a2410' : '#f1d9b0'; x.fillRect(Math.random() * w, Math.random() * h, 20 + Math.random() * 60, 1); } x.globalAlpha = 1;
  const side = name !== 'top' && name !== 'bottom';
  if (side) {
    const y0 = h * .1, y1 = h * .27; x.fillStyle = '#1b6f63'; x.fillRect(0, y0, w, y1 - y0); x.fillStyle = 'rgba(0,0,0,.12)'; x.fillRect(0, y0, w, 4); x.fillRect(0, y1 - 4, w, 4);
    x.fillStyle = '#e8eee9'; x.font = `700 ${(y1 - y0) * .62}px "Barlow Condensed"`; x.textBaseline = 'middle'; x.fillText('EXPRESS   '.repeat(5), 14, (y0 + y1) / 2 + 2);
    x.save(); x.translate(0, y0); speckle(x, w, y1 - y0, w * (y1 - y0) / 30, '#000', .25, 2); x.restore();
  }
  if (name === 'front') { cbLabel(x, w * .43, h * .34, w * .52, h * .52, -.015); cbSym(x, 'up', w * .16, h * .52, 100); cbSym(x, 'glass', w * .16, h * .79, 100); }
  if (name === 'left') { cbSym(x, 'up', w * .3, h * .62, 130); cbSym(x, 'dry', w * .7, h * .62, 130); x.fillStyle = 'rgba(42,28,18,.82)'; x.font = '600 44px "Barlow Condensed"'; x.textBaseline = 'middle'; x.fillText('THIS WAY UP', w * .12, h * .88); }
  if (name === 'back') { x.fillStyle = 'rgba(42,28,18,.7)'; x.font = '600 46px "Barlow Condensed"'; x.textBaseline = 'middle'; x.fillText('OPEN HERE', w * .08, h * .6); }
  if (side) for (const [ax, ay, bx, by, rx, ry, rw, rh] of [[0, 0, 0, 40, 0, 0, w, 40], [0, h, 0, h - 40, 0, h - 40, w, 40], [0, 0, 40, 0, 0, 0, 40, h], [w, 0, w - 40, 0, w - 40, 0, 40, h]]) { const g = x.createLinearGradient(ax, ay, bx, by); g.addColorStop(0, 'rgba(232,205,160,.35)'); g.addColorStop(1, 'rgba(232,205,160,0)'); x.fillStyle = g; x.fillRect(rx, ry, rw, rh); }
  x.lineCap = 'round';
  for (let i = 0; i < w * h / 6000; i++) { const px = Math.random() * w, py = Math.random() * h, an = (Math.random() - .5) * .7, l = 10 + Math.random() * 70; x.strokeStyle = Math.random() < .75 ? `rgba(238,214,172,${.15 + Math.random() * .3})` : `rgba(60,38,20,${.1 + Math.random() * .2})`; x.lineWidth = .7 + Math.random() * 1.8; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(an) * l, py + Math.sin(an) * l); x.stroke(); }
  for (let i = 0; i < w * h / 30000; i++) { const px = Math.random() * w, py = Math.random() * h, r = 20 + Math.random() * 60, g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(235,210,165,.09)'); g.addColorStop(1, 'rgba(235,210,165,0)'); x.fillStyle = g; x.fillRect(px - r, py - r, 2 * r, 2 * r); }
  return c;
}
const cbFluteCache = {};
function cbFlute(len) {   // the cut edge of single wall board: two liners with the flutes between
  const k = len.toFixed(2); if (cbFluteCache[k]) return cbFluteCache[k];
  const S = 96, [c, x] = cv(S, S); x.fillStyle = '#3a281a'; x.fillRect(0, 0, S, S);
  x.strokeStyle = '#d6b685'; x.lineWidth = 7; x.beginPath(); for (let u = 0; u <= S; u += 2) { const yy = S / 2 + Math.sin(u / S * 2 * Math.PI) * (S - 26) / 2 * .8; u ? x.lineTo(u, yy) : x.moveTo(u, yy); } x.stroke();
  x.fillStyle = '#bd915d'; x.fillRect(0, 0, S, 13); x.fillRect(0, S - 13, S, 13);
  return cbFluteCache[k] = std({ map: tex(c, len / .045, 1), roughness: .95 });
}
function cbClearTape() {   // clear tape with a faint sheen streak texture
  const [c, x] = cv(256, 64); x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 6; i++) { const g = x.createLinearGradient(0, 0, 64, 64); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.save(); x.translate(i * 52 + Math.random() * 20, 0); x.fillStyle = g; x.fillRect(0, 0, 40, 64); x.restore(); }
  x.fillStyle = 'rgba(120,100,70,.35)'; x.fillRect(0, 0, 256, 2); x.fillRect(0, 62, 256, 2);
  return new THREE.MeshPhysicalMaterial({ color: '#f5f0e6', map: tex(c, 1, 1), transparent: true, opacity: .34, roughness: .16, clearcoat: 1, clearcoatRoughness: .08, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
}
function cbDent(w, h, d, ox, oy, oz) {   // a box with the bottom front right corner pressed in
  const g = new THREE.BoxGeometry(w, h, d, Math.max(1, Math.min(60, Math.round(w / .04))), Math.max(1, Math.min(40, Math.round(h / .04))), Math.max(1, Math.min(60, Math.round(d / .04))));
  const p = g.attributes.position, q = V(), c = V(1, -.7, .7), dir = V(-1, .7, -.7).normalize();
  for (let i = 0; i < p.count; i++) {
    q.set(p.getX(i) + ox, p.getY(i) + oy, p.getZ(i) + oz); const dist = q.distanceTo(c);
    if (dist < .34) { const k = 1 - dist / .34; q.addScaledVector(dir, .09 * k * k * (3 - 2 * k) * (1 + .18 * Math.sin(q.x * 31 + q.y * 17 + q.z * 23))); }
    p.setXYZ(i, q.x - ox, q.y - oy, q.z - oz);
  }
  g.computeVertexNormals(); return g;
}

// ================================================================= 4. CARDBOARD BOX
function makeCardboard() {
  const L = Layer({ title: 'CARDBOARD BOX', hint: 'Cut the tape', radius: 1.6, elev: .75, yaw: .35, floorY: -1.0, shadowW: 3.6 });
  const W = 2, H = 1.4, D = 1.4, t = .025, f = L.floater;
  const kr = std({ map: tex(kraft('#bf9660'), 1, 1), roughness: .95 });
  const krIn = std({ map: tex(kraft('#a98457'), 1, 1), roughness: .95 });
  const face = (n, w, h) => std({ map: tex(cbFace(n, w, h), 1, 1), roughness: .93 });
  const mFront = face('front', 1024, 717), mBack = face('back', 1024, 717), mLeft = face('left', 768, 768), mRight = face('right', 768, 768), mBottom = face('bottom', 512, 512);
  const topC = cbFace('top', 1024, 717), [topA, xa] = cv(1024, 360), [topB, xb] = cv(1024, 360);
  xa.drawImage(topC, 0, 0, 1024, 358, 0, 0, 1024, 360); xb.drawImage(topC, 0, 359, 1024, 358, 0, 0, 1024, 360);
  const mTop = [face('top', 2, 2), face('top', 2, 2)]; mTop[0].map = tex(topB, 1, 1); mTop[1].map = tex(topA, 1, 1);
  const mk = (w, h, d, x, y, z, m, dent) => { const b = box(w, h, d, m); if (dent) b.geometry = cbDent(w, h, d, x, y, z); b.position.set(x, y, z); f.add(b); return b; };
  mk(W, t, D, 0, -H / 2, 0, [krIn, krIn, krIn, mBottom, krIn, krIn], true);
  mk(W, H, t, 0, 0, D / 2, [kr, kr, kr, kr, mFront, krIn], true); mk(W, H, t, 0, 0, -D / 2, [kr, kr, kr, kr, krIn, mBack]);
  mk(t, H, D, -W / 2, 0, 0, [krIn, mLeft, kr, kr, kr, kr]); mk(t, H, D, W / 2, 0, 0, [mRight, krIn, kr, kr, kr, kr], true);
  const flaps = [1, -1].map((s, k) => {
    const p = new THREE.Group(); p.position.set(0, H / 2 + t / 2, s * D / 2); f.add(p);
    const m = [cbFlute(D / 2), cbFlute(D / 2), mTop[k], krIn, kr, kr]; m[s > 0 ? 5 : 4] = cbFlute(W);
    const fl = box(W, t, D / 2, m); fl.position.z = -s * D / 4; p.add(fl);
    return p;
  });
  // clear tape along the seam: two halves, one stuck to each flap; the cutter parts them column by column
  const tapeM = cbClearTape();
  const fibreM = new THREE.MeshBasicMaterial({ visible: false });
  const tapeLen = W + t + .004, halves = flaps.map((p, k) => {
    const s = k === 0 ? 1 : -1, h = TornTape(tapeLen, .12, 140, [tapeM, fibreM]);
    h.mesh.position.set(0, t / 2 + .0015, -s * D / 2); h.mesh.scale.z = s; p.add(h.mesh); return h;
  });
  const ends = [-1, 1].map(sx => { // down each end wall; its top edge tears off at the corner when the flaps lift
    const e = TornTape(.24, .28, 16, [tapeM, fibreM]), Nn = V(sx, 0, 0), Zd = V(0, -1, 0), X = Nn.clone().cross(Zd);
    e.mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Nn, Zd)); e.mesh.position.set(sx * (W / 2 + t / 2 + .0015), H / 2 + t + .0015, 0); f.add(e.mesh); return e;
  });
  const seam = box(W, .002, .007, std({ color: '#3b2614', roughness: 1 })); seam.position.set(0, H / 2 + t, 0); f.add(seam);   // the dark gap between the flaps, seen once the tape parts
  const tapeUpd = dt => { if (!L.root.parent) { updaters.delete(tapeUpd); return; } if (L.root.parent === parking) return; halves.forEach(h => h.update(dt)); ends.forEach(e => e.update(dt)); };
  updaters.add(tapeUpd);
  // the box cutter lies on the lid, ready to pick up; blade tip at the group's origin, pointing +x
  const cutter = new THREE.Group(); f.add(cutter);
  const yel = addSheen(std({ color: '#f2c21b', roughness: .35 }));
  // a snap-off utility knife on its side: yellow housing tapering to a steel nose, black rubber grips, a ridged thumb slider,
  // and the scored blade standing upright out of the nose, its tip at the group's origin
  const rubber = std({ color: '#1c1e21', roughness: .85 }), steel = std({ color: '#c9cfd5', metalness: 1, roughness: .28 });
  const ext = (pts, depth, bev, mat) => { const sh = new THREE.Shape(); pts.forEach(([x, y], i) => i ? sh.lineTo(x, y) : sh.moveTo(x, y)); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 4 }); g.translate(0, 0, -depth / 2); return new THREE.Mesh(g, mat); };
  const housing = ext([[-.64, .006], [-.64, .088], [-.6, .1], [-.2, .1], [-.11, .074], [-.07, .05], [-.07, .016], [-.1, .006]], .07, .014, yel); cutter.add(housing);
  for (const z of [-1, 1]) {   // rubber side panels over the back two thirds
    const gp = ext([[-.6, .02], [-.6, .084], [-.25, .084], [-.21, .06], [-.25, .02]], .006, .003, rubber); gp.position.z = z * .05; cutter.add(gp);
  }
  const cap = ext([[-.66, .012], [-.66, .094], [-.62, .1], [-.62, .006]], .082, .006, rubber); cutter.add(cap);   // the end cap
  const nose = ext([[-.115, .012], [-.075, .012], [-.075, .056], [-.115, .07]], .074, .004, steel); cutter.add(nose);   // steel nose guard
  const slider = ext([[-.33, .098], [-.25, .098], [-.26, .118], [-.32, .118]], .034, .004, rubber); cutter.add(slider);
  for (let i = 0; i < 4; i++) { const r = box(.006, .006, .036, rubber); r.position.set(-.315 + i * .018, .122, 0); cutter.add(r); }
  const bladeM = addSheen(std({ color: '#e3e7eb', metalness: 1, roughness: .16 }));
  const blade = ext([[0, 0], [-.04, .05], [-.16, .05], [-.16, .016], [-.03, .006]], .004, 0, bladeM); cutter.add(blade);
  const scoreM = new THREE.LineBasicMaterial({ color: '#6d747b' }), sc = [];
  for (const x of [-.075, -.11]) for (const z of [-.0022, .0022]) sc.push(x, .007, z, x - .04, .05, z);   // the snap lines, parallel to the tip
  const score = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(sc, 3)), scoreM); cutter.add(score);
  cutter.traverse(o => { if (o.isMesh) o.castShadow = true; }); cutter.scale.setScalar(1.3);
  const home = V(-W / 2 + .68, H / 2 + t - .008, .24);   // left lying on the lid at the start of the seam, blade toward the tape, all of it on the top face
  cutter.position.copy(home); cutter.rotation.y = .3;
  const cutProxy = hitProxy(.32); cutProxy.position.set(-.25, .05, 0); cutter.add(cutProxy); L.interactive.push(cutProxy);
  const topPlane = new THREE.Mesh(new THREE.PlaneGeometry(W + 1.6, D + 1.6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  topPlane.rotation.x = -Math.PI / 2; topPlane.position.y = H / 2 + t; f.add(topPlane);
  L.anchor.position.set(0, -H / 2 + .43, 0); L.anchor.scale.setScalar(.55); f.add(L.anchor);
  // packed in foam peanuts up to just over the gift box's lid; its bow sticks out of them. Below the top two layers, a flat bed stands in for the rest
  const pnM = std({ color: '#f1ece2', roughness: .72 }), PN = 300, pn = new THREE.InstancedMesh(peanutGeo(), pnM, PN), pcs = [], pc = new THREE.Color();
  pn.raycast = () => {}; pn.receiveShadow = true; f.add(pn);
  const GB = .58;   // the gift box's half footprint
  const IN = { x: W / 2 - t - .008, z: D / 2 - t - .008 }, PH = (pn.geometry.computeBoundingBox(), pn.geometry.boundingBox.getSize(V()).multiplyScalar(.5));   // inner wall faces; a peanut's half size
  for (let i = 0; i < PN; i++) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6.3, Math.random() * 6.3, Math.random() * 6.3)), rot = new THREE.Matrix4().makeRotationFromQuaternion(q).elements;
    const rx = Math.abs(rot[0]) * PH.x + Math.abs(rot[4]) * PH.y + Math.abs(rot[8]) * PH.z, rz = Math.abs(rot[2]) * PH.x + Math.abs(rot[6]) * PH.y + Math.abs(rot[10]) * PH.z;
    let x, z; do { x = (Math.random() * 2 - 1) * (IN.x - rx); z = (Math.random() * 2 - 1) * (IN.z - rz); } while (Math.hypot(x, z) < .2);
    const on = Math.abs(x) < GB && Math.abs(z) < GB, y = on ? .01 + Math.random() * .08 : -.1 + Math.random() * .2;
    pcs.push({ i, p: V(x, y, z), q, on });
    pn.setColorAt(i, pc.setHSL(.1, .22, .86 + Math.random() * .07));
  }
  const bedT = (() => { const [c, x] = cv(512, 352); x.fillStyle = '#8a8377'; x.fillRect(0, 0, 512, 352); x.lineCap = 'round';
    for (let i = 0; i < 240; i++) { const px = Math.random() * 512, py = Math.random() * 352, a = Math.random() * 6.3, l = 15, ca = Math.cos(a), sa = Math.sin(a), P = (u, v) => [px + ca * u - sa * v, py + sa * u + ca * v];
      for (const [w, col] of [[16, '#5d574e'], [12, `hsl(40,${15 + Math.random() * 10}%,${70 + Math.random() * 14}%)`]]) { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(...P(-l, 4)); x.bezierCurveTo(...P(-l, -10), ...P(-3, -10), ...P(0, 0)); x.bezierCurveTo(...P(3, 10), ...P(l, 10), ...P(l, -4)); x.stroke(); } }
    return tex(c, 1, 1); })();   // more of them, further down
  const bed = box(W - 2 * t, .01, D - 2 * t, std({ map: bedT, roughness: 1 })); bed.position.y = -.12; bed.raycast = () => {}; f.add(bed);
  const peanuts = looseFill(pn, pcs, { g: 7, drag: .8, wall: IN, reach: true, wallTop: H / 2, out: -H / 2, keepIn: true });
  // the cutter moves freely until it reaches the start of the tape at either end; there it drops into the seam like a rail,
  // and from then on it only runs along it, toward the far end
  const END = tapeLen / 2, Y_ON = H / 2 + t + .01;
  let rail = 0, railX = 0;   // rail: 0 free, 1 running toward +x, -1 toward -x
  L.gesture = () => !done && (rail ? { a: cutter.localToWorld(V(-.2, 0, 0)), b: f.localToWorld(V(rail * (END - .05), H / 2, 0)) }
    : { a: cutter.localToWorld(V(-.2, 0, 0)), b: f.localToWorld(V(-END + .12, H / 2, 0)) });
  let resolveOpen; L.opened = new Promise(r => resolveOpen = r);
  let rip = null, last = null, done = false, grabOff = null;
  cutProxy.userData.down = (hit, ev, rc) => {
    if (done) return; rip = contVoice('rip'); last = null; haptic(); SFX.tick(.3);
    const h = rc.intersectObject(topPlane)[0]; const lp = h ? f.worldToLocal(h.point.clone()) : cutter.position.clone();
    grabOff = cutter.position.clone().sub(lp); grabOff.y = 0; grabOff.multiplyScalar(.4);
    tween(180, k => cutter.rotation.z = -k * .2);   // nose down onto the tape, the handle lifts
  };
  cutProxy.userData.move = (hit, ev, rc) => {
    if (done) return; const h = rc.intersectObject(topPlane)[0]; if (!h) return;
    const lp = f.worldToLocal(h.point.clone()).add(grabOff);
    if (!rail) {
      cutter.position.set(lp.x, Y_ON, lp.z);
      const sp = last ? lp.distanceTo(last) : 0;
      if (last && sp > .002) cutter.rotation.y = lerp(cutter.rotation.y, Math.atan2(-(lp.z - last.z), lp.x - last.x), .25);
      last = lp; rip && rip.set(clamp(sp * 1.5, 0, .06));
      if (Math.abs(lp.z) < .22 && Math.abs(lp.x) > END - .32) {   // at the start of the tape: it drops into the seam
        rail = lp.x < 0 ? 1 : -1; railX = clamp(lp.x, -END + .02, END - .02);
        const r0 = cutter.rotation.y, r1 = rail > 0 ? 0 : Math.PI, dr = Math.atan2(Math.sin(r1 - r0), Math.cos(r1 - r0)), p0 = cutter.position.clone();
        tween(140, k => { cutter.rotation.y = r0 + dr * k; cutter.position.set(lerp(p0.x, railX, k), Y_ON - .006 * k, lerp(p0.z, 0, k)); });
        SFX.clank(2.6, .18); haptic(14); setHint('Pull it to the end');
      }
      return;
    }
    // on the rail: only along the seam, only forward
    const nx = rail > 0 ? Math.max(railX, Math.min(lp.x, END)) : Math.min(railX, Math.max(lp.x, -END)), sp = Math.abs(nx - railX);
    railX = nx; cutter.position.set(railX, Y_ON - .006, 0);
    rip && rip.set(clamp(sp * 6, 0, .6));
    const n = halves.reduce((a, hh) => a + hh.cutNear(railX, .035), 0);   // the blade parts both halves under it
    if (n && Math.random() < .35) haptic(5);
    if (n && Math.random() < .25) SFX.tick(.04 + Math.random() * .04);
    if (rail * railX >= END - .06) { done = true; halves.forEach(hh => hh.cutAll(.25)); open(); }   // through to the far end: the flaps spring up
  };
  cutProxy.userData.up = () => { rip && rip.stop(); rip = null; if (!rail) tween(180, k => cutter.rotation.z = -.2 * (1 - k)); };
  async function open() {
    rip && rip.stop(); rip = null; setHint(''); L.interactive = []; sheenOff(yel);
    // toss the cutter aside
    // off the end of the seam it stopped at, up and well clear of the box before it comes down
    const sx = cutter.position.x >= 0 ? 1 : -1, v = V(sx * 2.4, 2.6, .35).applyQuaternion(f.getWorldQuaternion(new THREE.Quaternion())); let age = 0; scene.attach(cutter);
    const fn = dt => { age += dt; v.y -= 7 * dt; cutter.position.addScaledVector(v, dt); cutter.rotation.z += 5 * dt; if (age > 1.5) { updaters.delete(fn); scene.remove(cutter); } }; updaters.add(fn);
    await wait(200); SFX.crinkle(.6, .3); SFX.whoosh(.6, .25, 500, 3000); haptic(20);
    L.anchor.visible = true;
    let torn = false;   // the halves ride up with their flaps; the end tapes tear at the corner as they go
    await tween(900, k => { flaps[0].rotation.x = k * 2.5; flaps[1].rotation.x = -k * 2.5; if (!torn && k > .04) { torn = true; seam.visible = false; ends.forEach(e => e.cutAll(.12)); SFX.tick(.12); } }, ease.back);
    SFX.tick(.3);
    resolveOpen();
  }
  L.anchorReveal = async () => {
    SFX.crinkle(1, .25); SFX.whoosh(1.1, .3, 200, 1500);
    peanuts(p => p.on, p => { const out = V(p.p.x, 0, p.p.z).normalize(); p.v = V(out.x * (.15 + Math.random() * .45), 1.4 + Math.random() * 1.4, out.z * (.15 + Math.random() * .45));   // the ones on its lid tumble off
      p.ax = V(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize(); p.spin = 4 + Math.random() * 8; p.land = -.06 + Math.random() * .1; });
    const y0 = L.anchor.position.y;
    await tween(1200, k => { L.anchor.position.y = y0 + k * 1.5; }, ease.inOut);
  };
  L.autoOpen = async () => { // scripted: the blade runs the length of the seam, then the flaps lift
    done = true; halves.forEach(h => h.cutAll(.55)); const r = contVoice('rip'); r.set(.4);
    await wait(650); r.stop(); open();
  };
  return L;
}

// ---------------------------------------------------------------- loose fill: S-shaped foam peanuts and paper confetti
// an S of foam: a tube along two opposed curls, pinched shut at both ends and a little flat
function peanutGeo() {
  const c = new THREE.CatmullRomCurve3([[-.052, -.006], [-.047, .02], [-.026, .031], [-.006, .014], [.006, -.014], [.026, -.031], [.047, -.02], [.052, .006]].map(([x, y]) => V(x * 2, y * 1.7, 0)));
  const segs = 20, rad = 9, g = new THREE.TubeGeometry(c, segs, .043, rad, false), P = g.attributes.position, ctr = V(), q = V();
  for (let i = 0; i <= segs; i++) {
    const u = i / segs, k = Math.pow(Math.sin(Math.PI / 2 * Math.min(1, u / .09, (1 - u) / .09)), .55); c.getPointAt(u, ctr);
    for (let j = 0; j <= rad; j++) { const v = i * (rad + 1) + j; q.fromBufferAttribute(P, v).sub(ctr).multiplyScalar(Math.max(k, .02) * (j % rad ? .94 + Math.random() * .1 : 1)); q.z *= .85; q.add(ctr); P.setXYZ(v, q.x, q.y, q.z); }
  }
  g.computeVertexNormals(); return g;
}
// pieces resting in a box, kicked loose when what they cover lifts out; they flutter (drag) and settle at their landing height
function looseFill(mesh, pieces, o) {
  const m4 = new THREE.Matrix4(), one = V(1, 1, 1), qa = new THREE.Quaternion(), sc = V();
  const put = p => { m4.compose(p.p, p.q, p.s || one); mesh.setMatrixAt(p.i, m4); };
  const hb = o.reach && (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox.getSize(V()).multiplyScalar(.5)), rm = new THREE.Matrix4(), e = rm.elements;
  const wallOf = (p, ax) => { if (!hb) return o.wall[ax]; rm.makeRotationFromQuaternion(p.q); const r = ax === 'x' ? 0 : 2;
    return Math.max(.01, o.wall[ax] - (Math.abs(e[r]) * hb.x + Math.abs(e[r + 4]) * hb.y + Math.abs(e[r + 8]) * hb.z)); };
  pieces.forEach(put); mesh.instanceMatrix.needsUpdate = true;
  return (pick, kick) => new Promise(done => {
    const live = pieces.filter(pick); live.forEach(kick); let age = 0;
    const fn = dt => {
      age += dt; dt = Math.min(dt, 1 / 30); let moving = 0;
      for (const p of live) {
        if (p.rest) continue; moving++;
        p.v.y -= o.g * dt; p.v.multiplyScalar(Math.exp(-o.drag * dt));
        p.p.addScaledVector(p.v, dt); if (o.flutter) p.p.x += Math.sin(age * p.w + p.ph) * o.flutter * dt;
        for (const ax of ['x', 'z']) { const wl = wallOf(p, ax); if (Math.abs(p.p[ax]) > wl && (o.keepIn || p.p.y < o.wallTop && Math.abs(p.p[ax] - p.v[ax] * dt) <= wl)) { p.p[ax] = Math.sign(p.p[ax]) * wl; p.v[ax] *= -.3; } }
        qa.setFromAxisAngle(p.ax, p.spin * dt); p.q.premultiply(qa);
        const inside = Math.abs(p.p.x) <= o.wall.x + .001 && Math.abs(p.p.z) <= o.wall.z + .001;
        if (p.v.y < 0 && p.p.y < (inside ? p.land : o.out)) { p.p.y = inside ? p.land : o.out; p.rest = true; }
        put(p);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (!moving || age > 4 || !mesh.parent) { updaters.delete(fn); done(); }
    };
    updaters.add(fn);
  });
}

// ================================================================= 4. GIFT BOX (hollow box, cloth ribbon you untie by pulling a tail)
// gift wrap: red and green candy stripes on the diagonal, the porter glyph printed white all over it (the print is a touch glossier)
function giftPaper() {
  const N = 512, P = 256, [c, x] = cv(N, N), [rc, rx] = cv(N, N);
  const map = tex(c), rough = tex(rc); rough.colorSpace = THREE.NoColorSpace; map.anisotropy = rough.anisotropy = 8;
  const spots = [[128, 96], [384, 224], [128, 352], [384, 480]], GH = 118;
  const draw = img => {
    x.fillStyle = '#1c6a3b'; x.fillRect(0, 0, N, N); x.fillStyle = '#b5191f';
    for (let o = 0; o < 2 * N; o += P) { x.beginPath(); x.moveTo(o, 0); x.lineTo(o + P / 2, 0); x.lineTo(o + P / 2 - N, N); x.lineTo(o - N, N); x.closePath(); x.fill(); }
    speckle(x, N, N, 3000, '#fff', .05, 2); speckle(x, N, N, 2500, '#000', .08, 2);
    rx.fillStyle = '#cfcfcf'; rx.fillRect(0, 0, N, N); speckle(rx, N, N, 3000, '#fff', .25, 2);
    if (img) {
      const GW = GH * img.width / img.height, [gc, gx] = cv(img.width, img.height);
      gx.drawImage(img, 0, 0); gx.globalCompositeOperation = 'source-in'; gx.fillStyle = '#5a5a5a'; gx.fillRect(0, 0, img.width, img.height);
      for (const [cx, cy] of spots) for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) {
        x.drawImage(img, cx + dx - GW / 2, cy + dy - GH / 2, GW, GH); rx.drawImage(gc, cx + dx - GW / 2, cy + dy - GH / 2, GW, GH);
      }
    }
    map.needsUpdate = rough.needsUpdate = true;
  };
  draw(null); cImg('img/glyph.png').then(draw).catch(() => {});
  return { map, rough };
}
// the lid's UVs as if one sheet of paper were folded over it: the top is the middle of the sheet and each side unfolds from its
// top edge, measured round the fillet, so the print runs on over every top edge (the vertical corners are where the paper is folded)
function wrapUV(g, W, H, R, k) {
  const p = g.attributes.position, uv = g.attributes.uv, a = W / 2 - R;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ex = Math.max(0, Math.abs(x) - a), ez = Math.max(0, Math.abs(z) - a), ey = y - (H / 2 - R);
    if (!ex && !ez) { uv.setXY(i, x * k, -z * k); continue; }
    const e = Math.max(ex, ez), d = ey > 0 ? R * Math.atan2(e, ey) : R * Math.PI / 2 - ey;
    if (ez >= ex) uv.setXY(i, x * k, -Math.sign(z) * (a + d) * k); else uv.setXY(i, Math.sign(x) * (a + d) * k, -z * k);
  }
  uv.needsUpdate = true;
}
// UVs in box-local units, k repeats per unit, so the print keeps one size on every face (a box's own UVs stretch 0..1 over each face)
function boxUV(m, k) {
  const g = m.geometry, p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
    if (Math.abs(nx) > .5) uv.setXY(i, -p.getZ(i) * Math.sign(nx) * k, p.getY(i) * k);
    else if (Math.abs(ny) > .5) uv.setXY(i, p.getX(i) * k, -p.getZ(i) * Math.sign(ny) * k);
    else uv.setXY(i, p.getX(i) * Math.sign(nz) * k, p.getY(i) * k);
  }
  uv.needsUpdate = true;
}
const BAUBLE_URL = 'models/bauble/lite/scene.gltf';   // the bauble simplified to 18k triangles (models/bauble/scene.gltf is the 93k original)
const modelCache = {};
// waits for the preload's bytes (see preload), then parses; one retry from the network if that fails
function loadModel(url) {
  const go = () => new GLTFLoader().loadAsync(url).then(g => g.scene);
  return modelCache[url] ||= Promise.resolve(PRE.fetched).then(go).catch(() => wait(800).then(go)).catch(e => { console.warn(url, e); return null; });
}
function loadBauble() { return loadModel(BAUBLE_URL); }
function makeGift() {
  const L = Layer({ title: 'GIFT BOX', hint: 'Pull the ribbon', radius: 1.5, elev: .48, yaw: -.42, floorY: -.75, shadowW: 3.4 });
  // a wide, low square box, the shape a record comes in: S across, SH tall
  const S = 1.9, SH = .8, lidH = .24, t = .022, f = L.floater, FR = .03, LS = S + .08, yT = SH / 2 + .03, yLb = yT - lidH;
  const pp = giftPaper();
  const paper = new THREE.MeshPhysicalMaterial({ map: pp.map, roughnessMap: pp.rough, roughness: 1, metalness: 0, clearcoat: .0 });
  const innerM = std({ color: '#e9e1d2', roughness: .9 });
  const satinT = tex(satin(), 1, 1);
  const ribbonM = () => new THREE.MeshPhysicalMaterial({ color: '#9c6a12', map: satinT, metalness: .7, roughness: .3, anisotropy: .6, envMap: caseEnv(), envMapIntensity: 1.1, sheen: 1, sheenRoughness: .35, sheenColor: new THREE.Color('#d9952a'), side: THREE.DoubleSide });
  // body: floor + four walls, open top
  const bodyTop = SH / 2 - .06, bodyH = bodyTop + SH / 2;
  const floor = box(S - 2 * t, t, S - 2 * t, [paper, paper, innerM, paper, paper, paper]); floor.position.y = -SH / 2 + t / 2; f.add(floor);   // inside the walls, so its edges don't show along the bottom
  for (let k = 0; k < 4; k++) {
    const g_ = new THREE.Group(); g_.rotation.y = k * Math.PI / 2; f.add(g_);
    const w = box(k % 2 ? S - 2 * t : S, bodyH, t, [paper, paper, innerM, paper, paper, innerM]); w.position.set(0, -SH / 2 + bodyH / 2, S / 2 - t / 2); g_.add(w);
  }
  // lid: a rounded shell (soft fillet FR on every edge) with its flat underside cut away, lined inside; the fillet's lower curl meets the lining
  const lid = new THREE.Group(); lid.position.y = yT; f.add(lid);
  {
    const rb = new RoundedBoxGeometry(LS, lidH, LS, 4, FR), src = rb.index ? rb.toNonIndexed() : rb, A = src.attributes, keep = { position: [], normal: [], uv: [] };
    for (let i = 0; i < A.position.count; i += 3) {
      let flat = true; for (let j = 0; j < 3; j++) if (A.position.getY(i + j) > -lidH / 2 + 1e-5) flat = false;
      if (flat) continue;
      for (let j = 0; j < 3; j++) for (const [nm, sz] of [['position', 3], ['normal', 3], ['uv', 2]]) for (let c = 0; c < sz; c++) keep[nm].push(A[nm].array[(i + j) * sz + c]);
    }
    const g = new THREE.BufferGeometry(); for (const [nm, sz] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(nm, new THREE.Float32BufferAttribute(keep[nm], sz));
    wrapUV(g, LS, lidH, FR, 1 / .95);
    const shell = new THREE.Mesh(g, paper); shell.position.y = -lidH / 2; shell.userData.wrapped = true; lid.add(shell); lid.userData.shell = shell;
    const innerB = innerM.clone(); innerB.side = THREE.BackSide;
    const lg = new THREE.BoxGeometry(LS - 2 * FR, lidH - t, LS - 2 * FR); lg.groups = lg.groups.filter(gr => gr.materialIndex !== 3);
    const lining = new THREE.Mesh(lg, innerB); lining.position.y = -t - (lidH - t) / 2; lid.add(lining);
  }
  const tg_ = decal(tag(CONFIG.giftTag, '', 'Caveat'), .26, .41); tg_.position.set(.42, -.12, S / 2 + .006); tg_.rotation.z = -.08; f.add(tg_);   // right of the vertical band
  f.traverse(o => { if (o.isMesh && !o.userData.wrapped && [].concat(o.material).includes(paper)) boxUV(o, 1 / .95); });   // one print tile per .95 units
  const lidBox = { min: V(-LS / 2, yLb, -LS / 2), max: V(LS / 2, yT, LS / 2), round: FR };
  const bodyBox = { min: V(-S / 2, -SH / 2, -S / 2), max: V(S / 2, bodyTop, S / 2) };
  const colliders = [lidBox, bodyBox];
  const RW = .15, bandM = ribbonM(), bowM = addSheen(ribbonM(), .8);

  // ---- the two bands, cut under the knot (they hang frozen until the bow comes undone)
  const band = (e, axis) => {
    const g = .06, hx = LS / 2 + e, hb = S / 2 + e, yb = -SH / 2 - e, yt = yT + e;
    const P = (a, y) => axis === 'x' ? V(a, y, 0) : V(0, y, a);
    const arc = sg => [0, 1, 2, 3].map(i => { const a_ = i / 3 * Math.PI / 2; return P(sg * (LS / 2 - FR + (FR + e) * Math.sin(a_)), yT - FR + (FR + e) * Math.cos(a_)); });
    const pts = [P(g, yt), ...arc(1), P(hx, yLb - .004), P(hb, yLb - .02), P(hb, yb), P(-hb, yb), P(-hb, yLb - .02), P(-hx, yLb - .004), ...arc(-1).reverse(), P(-g, yt)];
    const W = axis === 'x' ? V(0, 0, 1) : V(1, 0, 0);
    return Ribbon(samplePath(pts, .05, false).map(c => ({ c, w: W })), RW, bandM, { frozen: true, colliders, fric: .03, bend: .05 });
  };
  const bands = [band(.006, 'x'), band(.012, 'z')];
  const bandBoxes = [];
  for (const [e, ax] of [[.006, 'x'], [.012, 'z']]) {
    const hw = RW / 2, mk = (a0_, a1, y0, y1, b0_, b1) => bandBoxes.push(ax === 'x' ? { min: V(a0_, y0, b0_), max: V(a1, y1, b1) } : { min: V(b0_, y0, a0_), max: V(b1, y1, a1) });
    mk(-LS / 2, LS / 2, yT - .02, yT + e, -hw, hw);
    for (const sg of [1, -1]) {
      mk(sg > 0 ? LS / 2 - .02 : -LS / 2 - e, sg > 0 ? LS / 2 + e : -LS / 2 + .02, yLb, yT, -hw, hw);
      mk(sg > 0 ? S / 2 - .02 : -S / 2 - e, sg > 0 ? S / 2 + e : -S / 2 + .02, -SH / 2, yLb, -hw, hw);
    }
  }
  bands.forEach(b => f.add(b.mesh));

  // ---- the bow: one ribbon, tail A -> loop A -> loop B -> tail B, held at the knot
  const yK = yT + .05, K = V(0, yK, 0);
  const fz = LS / 2 + .014;
  const tailA = [V(.2, yT - .36, fz), V(.2, yT - .2, fz), V(.2, yT - .025, fz), V(.19, yT + .018, LS / 2 - .03), V(.16, yT + .024, .5), V(.09, yT + .03, .2), V(.03, yT + .04, .06), K.clone()];
  const loop = (sx, ry) => [K.clone(), V(.06, yT + .17, 0), V(.2, yT + .29, 0), V(.38, yT + .28, 0), V(.47, yT + .15, 0), V(.4, yT + .05, 0), V(.22, yT + .035, 0), V(.08, yT + .045, 0), K.clone()]
    .map(v => { v.x *= sx; v.sub(K).applyAxisAngle(V(0, 1, 0), ry).add(K); return v; });
  const tailB = tailA.map(v => V(-v.x, v.y, v.z)).reverse(); tailB[tailB.length - 1].y -= .02;
  const seg = .026;
  const parts = [{ pts: tailA, kind: 'tail' }, { pts: loop(1, -.35), kind: 'loop', ry: -.35 }, { pts: loop(-1, .35), kind: 'loop', ry: .35 }, { pts: tailB, kind: 'tail' }];
  const secs = [], marks = [];
  parts.forEach((pt, k) => { const s = samplePath(pt.pts, seg); (k ? s.slice(1) : s).forEach(c => secs.push({ c, kind: pt.kind, ry: pt.ry || 0 })); marks.push(secs.length - 1); });
  const [a0, b0, c0] = marks; const nB = secs.length;
  let prevW = null;
  secs.forEach((s, i) => {
    const T = secs[Math.min(nB - 1, i + 1)].c.clone().sub(secs[Math.max(0, i - 1)].c).normalize();
    let W;
    if (s.kind === 'loop') { const nL = V(0, 0, 1).applyAxisAngle(V(0, 1, 0), s.ry); W = nL.addScaledVector(T, -nL.dot(T)).normalize(); }
    else { const N_ = (s.c.z > LS / 2 - .003 && s.c.y < yT - .005) ? V(0, 0, 1) : V(0, 1, 0); W = N_.cross(T).normalize(); if (W.lengthSq() < .5) W = prevW ? prevW.clone() : V(1, 0, 0); }
    if (prevW && W.dot(prevW) < 0) W.negate();
    s.w = W; prevW = W;
  });
  const bowR = Ribbon(secs, RW, bowM, { colliders: [...colliders, ...bandBoxes], fric: .5, bend: .7, grav: 30, damp: .993, sub: 6, iters: 3, lateCollide: true, rad: .012, rows: 5, sleep: 1.5e-4, notch: [{ at: 0, from: 2 }, { at: nB - 1, from: nB - 3 }] });
  f.add(bowR.mesh); bowR.handK = .16; bowR.ftlKeep = 1;
  const restC = secs.map(s => s.c.clone()), restW = secs.map(s => s.w.clone());
  [a0, b0, c0].forEach(s => bowR.pinRest(s));
  const loopK = .14;
  for (let s = a0 + 1; s < c0; s++) if (s !== b0) for (let r = 0; r < bowR.rows; r++) bowR.ks[bowR.id(s, r)] = loopK;
  for (const s of [a0 - 1, a0 - 2, a0 - 3, c0 + 1, c0 + 2, c0 + 3]) for (let r = 0; r < bowR.rows; r++) bowR.ks[bowR.id(s, r)] = .35;
  // knot
  const knot = new THREE.Mesh(new RoundedBoxGeometry(.17, .1, .16, 2, .04), bowM); knot.position.copy(K); f.add(knot);
  // the bauble hangs off tail B on a thread
  const endB = bowR.id(nB - 1, bowR.mid), e0 = bowR.centre(nB - 1);
  bowR.bob = { p: [e0.x - .02, e0.y - .13, e0.z + .1], q: [e0.x - .02, e0.y - .13, e0.z + .1], at: endB, len: .12, rad: .1 };
  const bauble = new THREE.Group(); f.add(bauble);
  const thread = new THREE.Mesh(new THREE.CylinderGeometry(.0035, .0035, 1, 5), std({ color: '#d9b45a', metalness: .8, roughness: .3 })); f.add(thread);
  loadBauble().then(m => { if (!m) return; const c = m.clone(true); c.scale.setScalar(.082); c.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.envMap = caseEnv(); o.material.envMapIntensity = 1.4; o.castShadow = true; } }); bauble.add(c); });
  // settle the cloth before anyone sees it
  for (let i = 0; i < 90; i++) bowR.step(1 / 60);

  // the mailer lies flat in it, face up, filling most of the floor (mailer: 2.2 square, .2 deep)
  const AS = .8; L.anchor.position.set(0, -SH / 2 + t + .2 * AS / 2 + .005, 0); L.anchor.rotation.x = -Math.PI / 2; L.anchor.scale.setScalar(AS); f.add(L.anchor);
  // filled to under the rim with paper confetti in the wrap's colours, so the mailer is buried; a printed bed under the top layers stands in for the rest
  const CF = ['#d9a93a', '#d9a93a', '#cfd3d8', '#c8283a', '#2f8a4a', '#efe9dc'], CN = 2600, cIn = S / 2 - t - .02, cTop = .16;
  const cfM = std({ roughness: .4, metalness: .45, side: THREE.DoubleSide }), cf = new THREE.InstancedMesh(new THREE.PlaneGeometry(.042, .042), cfM, CN), cps = [], cc = new THREE.Color();
  cf.raycast = () => {}; cf.receiveShadow = true; f.add(cf);
  for (let i = 0; i < CN; i++) {
    const x = (Math.random() * 2 - 1) * cIn, z = (Math.random() * 2 - 1) * cIn, r2 = (x * x + z * z) / (cIn * cIn * 2);
    const y = cTop + .05 * (1 - r2) - Math.random() * .09, strip = Math.random() < .25;
    cps.push({ i, p: V(x, y, z), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + (Math.random() - .5) * 1.3, (Math.random() - .5) * 1.3, Math.random() * 6.3)), s: strip ? V(2.2, .45, 1) : V(1, 1, 1) });
    cf.setColorAt(i, cc.set(CF[i % CF.length]).offsetHSL(0, 0, (Math.random() - .5) * .08));
  }
  const bedT = (() => { const [c, x] = cv(256, 256); x.fillStyle = '#5e4c38'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) { x.fillStyle = CF[i % CF.length]; x.globalAlpha = .55 + Math.random() * .4; x.save(); x.translate(Math.random() * 256, Math.random() * 256); x.rotate(Math.random() * 6.3); x.fillRect(-3, -3, 6, Math.random() < .25 ? 2.5 : 6); x.restore(); }
    return tex(c, 3, 3); })();
  const cBedM = std({ map: bedT, roughness: .7, transparent: true }), cBed = new THREE.Mesh(new THREE.PlaneGeometry(2 * cIn + .02, 2 * cIn + .02), cBedM);
  cBed.rotation.x = -Math.PI / 2; cBed.position.y = cTop - .08; cBed.raycast = () => {}; f.add(cBed);
  const confetti = looseFill(cf, cps, { g: 4.5, drag: 2.6, flutter: .5, wall: { x: cIn, z: cIn }, wallTop: SH / 2, out: -SH / 2 - .3 });
  let resolveOpen; L.opened = new Promise(r => resolveOpen = r);
  let feedAcc = 0, a = a0, grab = null, untied = false, done = false, everGrabbed = false, silk = null, fedSince = 0, untieT = 0;
  const hand = V(), plane = new THREE.Plane(), tmp = V(), tmp2 = V();
  L.gesture = () => !everGrabbed && { a: f.localToWorld(bowR.centre(3)), b: f.localToWorld(V(.75, yT + 1.1, .55)) };
  L.interactive.push(bowR.mesh); L.bowState = () => ({ fed: a - a0, of: b0 - a0, untied }); L.tailEnd = () => f.localToWorld(bowR.centre(2));
  bowR.mesh.userData.down = (hit, ev, rc) => {
    if (done || !hit) return;
    const s = Math.floor(bowR.mesh.geometry.index.array[hit.faceIndex * 3] / bowR.rows);
    if (!untied && s >= a) { // poked a loop or the other tail: it wobbles
      const lp = f.worldToLocal(hit.point.clone());
      bowR.kick((x, y, z) => { const d = Math.hypot(x - lp.x, y - lp.y, z - lp.z); return V(0, d < .3 ? .01 * (1 - d / .3) : 0, 0); });
      SFX.rasp(); haptic(8); return;
    }
    everGrabbed = true; grab = { s, W: bowR.widthDir(s) };
    plane.setFromNormalAndCoplanarPoint(V(0, 0, -1).applyQuaternion(camera.quaternion), hit.point);
    hand.copy(f.worldToLocal(hit.point.clone()));
    silk = contVoice('silk'); haptic(10); SFX.tick(.2);
  };
  bowR.mesh.userData.move = (hit, ev, rc) => {
    if (!grab) return;
    if (rc.ray.intersectPlane(plane, tmp)) hand.copy(f.worldToLocal(tmp));
  };
  bowR.mesh.userData.up = () => { if (!grab) return; bowR.free(grab.s); grab = null; silk && silk.stop(); silk = null; if (!untied && a > a0) setHint('Keep pulling'); };
  const restLen = (i, j) => { let l = 0; for (let s = i; s < j; s++) l += restC[s + 1].distanceTo(restC[s]); return l; };
  function feedOne() {
    bowR.free(a); a++;
    fedSince++; if (fedSince % 2 === 0) { haptic(4); SFX.tick(.07); }
  }
  function retargetLoop() {
    const af = a + clamp(feedAcc, 0, 1), fK = (b0 - af) / (b0 - a0);   // af: how far the feed really is, between whole sections
    bowR.pin(a, K.x, K.y, K.z, restW[a0], true);
    for (let s = a + 1; s < b0; s++) {
      const u = (s - af) / (b0 - af), j = a0 + clamp(u, 0, 1) * (b0 - a0), j0 = Math.floor(j), fr = j - j0, j1 = Math.min(b0, j0 + 1);
      tmp.lerpVectors(restC[j0], restC[j1], fr).sub(K).multiplyScalar(fK).add(K); tmp2.lerpVectors(restW[j0], restW[j1], fr).normalize();
      bowR.pin(s, tmp.x, tmp.y, tmp.z, tmp2, false, loopK * (.4 + .6 * fK));
    }
    return fK;
  }
  function untie() {
    untied = true; untieT = clockT; setHint(''); bowR.colliders = colliders; sheenOff(bowM); L.gesture = null;
    for (let s = 0; s < nB; s++) if (!grab || s !== grab.s) bowR.free(s);
    bowR.fric = .05;
    SFX.satin(); haptic(28); shake = .02;
    const ks0 = knot.scale.clone(); tween(220, k => knot.scale.copy(ks0).multiplyScalar(1 - k), ease.in).then(() => knot.visible = false);
    bowR.kick(() => V((Math.random() - .5) * .01, .02, (Math.random() - .5) * .01));
    bands.forEach(b => { b.frozen = false; b.kick((x, y, z) => { const top = y > yT - .01; const r = Math.hypot(x, z) || 1; return top ? V(x / r * .03, .02, z / r * .03) : V(Math.sign(x) * .01 * (Math.abs(x) > .5), -.005, Math.sign(z) * .01 * (Math.abs(z) > .5)); }); });
    SFX.crinkle(.9, .12);
  }
  // ---- the lid: once the bow is off she lifts it herself; let go high enough and it drops as a rigid body that knocks against the box
  let lidReady = false, lidGrab = null, lidFree = false;
  const lidHand = V(), lidPlane = new THREE.Plane(), lidHist = [];
  function readyLid() {
    lidReady = true; done = true; if (grab) { bowR.free(grab.s); grab = null; } silk && silk.stop(); silk = null;
    const sh = lid.userData.shell; L.interactive = [sh]; setHint('Lift the lid'); lastInteract = performance.now();
    L.gesture = () => !lidGrab && !lidFree && { a: f.localToWorld(V(.45, yT, .45)), b: f.localToWorld(V(.45, yT + .9, .45)) };
    sh.userData.down = hit => {
      if (lidFree || !hit) return;
      lidPlane.setFromNormalAndCoplanarPoint(V(0, 0, -1).applyQuaternion(camera.quaternion), hit.point);
      lidGrab = { at: f.worldToLocal(hit.point.clone()), p0: lid.position.clone() }; lidHand.copy(lidGrab.at); lidHist.length = 0;
      L.anchor.visible = true; SFX.tick(.2); haptic(8);
    };
    sh.userData.move = (hit, ev, rc) => { if (lidGrab && rc.ray.intersectPlane(lidPlane, tmp)) lidHand.copy(f.worldToLocal(tmp)); };
    sh.userData.up = () => { if (!lidGrab) return; const lift = lid.position.y - yT; lidGrab = null;
      if (lift > lidH * .85) dropLid(); else tween(220, k => lid.position.y = lerp(yT + lift, yT, k), ease.in).then(() => { SFX.clank(.5, .12); haptic(6); lid.position.set(0, yT, 0); lid.quaternion.identity(); }); };
  }
  // the held lid: up freely; sideways only once its skirt clears the box
  const lidHold = dt => {
    if (!lidGrab) return;
    const d = lidHand.clone().sub(lidGrab.at), up = Math.max(0, d.y), clear = smooth(lidH * .8, lidH * 1.1, up);
    const tgt = V(lidGrab.p0.x + d.x * clear, yT + up, lidGrab.p0.z + d.z * clear);
    lid.position.lerp(tgt, Math.min(1, dt * 18));
    lid.rotation.set(-d.z * .25 * clear, 0, d.x * .25 * clear);
    lidHist.push([clockT, lid.position.clone()]); while (lidHist.length > 6) lidHist.shift();
    if (lid.position.y - yT > lidH * 1.8) { lidGrab = null; dropLid(); }
  };
  updaters.add(dt => { if (!L.root.parent) return; lidHold(dt); });
  function dropLid() {
    if (lidFree) return; lidFree = true; L.interactive = []; L.gesture = null; setHint('');
    SFX.whoosh(.6, .25); haptic(14);
    colliders.splice(colliders.indexOf(lidBox), 1);
    // velocity from the last few frames of her hand, and always a push off to one side so it falls past the box
    const v = V(); if (lidHist.length > 1) { const [t0, p0] = lidHist[0], [t1, p1] = lidHist[lidHist.length - 1]; v.copy(p1).sub(p0).divideScalar(Math.max(.016, t1 - t0)); }
    v.clampLength(0, 2.5); const side = V(v.x, 0, v.z); if (side.length() > 1.1) side.setLength(1.1); if (side.length() < .55) side.set(lid.position.x >= 0 ? 1 : -1, 0, .35).setLength(.55);
    const sdir = side.clone().normalize();
    v.x = side.x; v.z = side.z; v.y = Math.min(v.y, 1);   // slow enough sideways that one edge still comes down on the box and tips it off
    const body = { p: lid.position.clone(), q: lid.quaternion.clone(), v, w: V(v.z * 1.2, 0, -v.x * 1.2) };
    const m = 1, I = [ (lidH * lidH + LS * LS) / 12, (2 * LS * LS) / 12, (lidH * lidH + LS * LS) / 12 ];
    const pts = []; for (const sx of [-1, 0, 1]) for (const sz of [-1, 0, 1]) { if (sx || sz) pts.push(V(sx * LS / 2, -lidH, sz * LS / 2)); pts.push(V(sx * LS / 2, 0, sz * LS / 2)); }
    const B = bodyBox, corners = [V(-S / 2, bodyTop, -S / 2), V(S / 2, bodyTop, -S / 2), V(-S / 2, bodyTop, S / 2), V(S / 2, bodyTop, S / 2)];
    const R_ = new THREE.Matrix3(), invI = (r, out) => {   // world inverse inertia times a vector
      out.copy(r).applyQuaternion(body.q.clone().invert()); out.set(out.x / I[0], out.y / I[1], out.z / I[2]); return out.applyQuaternion(body.q); };
    const tmpA = V(), tmpB = V(), tmpC = V();
    const impulse = (pw, n, pen) => {   // contact at world point pw (f-local here), normal n out of the box, penetration pen
      body.p.addScaledVector(n, pen * .6);
      const r = pw.clone().sub(body.p), vp = body.v.clone().add(tmpA.copy(body.w).cross(r)), vn = vp.dot(n);
      if (vn >= 0) return false;
      const rn = tmpB.copy(r).cross(n), k = 1 / m + n.dot(invI(rn, tmpC).cross(r)), j = -(1 + .25) * vn / k;
      body.v.addScaledVector(n, j / m); body.w.add(invI(rn, tmpC).multiplyScalar(j));
      const vt = vp.clone().addScaledVector(n, -vn), vtl = vt.length();
      if (vtl > 1e-4) { const t = vt.divideScalar(vtl), rt = tmpB.copy(r).cross(t), kt = 1 / m + t.dot(invI(rt, tmpC).cross(r)), jt = Math.min(vtl / kt, .5 * j);
        body.v.addScaledVector(t, -jt / m); body.w.add(invI(rt, tmpC).multiplyScalar(-jt)); }
      return true;
    };
    let age = 0, knocks = 0;
    const fn = dt => {
      if (!L.root.parent) { updaters.delete(fn); return; }
      age += dt; const h = Math.min(dt, .033) / 4;
      for (let sub = 0; sub < 4; sub++) {
        body.v.y -= 9 * h; body.p.addScaledVector(body.v, h);
        if (Math.hypot(body.p.x, body.p.z) < S * 1.05 && body.p.y > -SH / 2) { body.v.x += sdir.x * 5 * h; body.v.z += sdir.z * 5 * h; }   // it never comes to rest on the box: it keeps sliding off that side
        const wq = new THREE.Quaternion(body.w.x * h * .5, body.w.y * h * .5, body.w.z * h * .5, 0).multiply(body.q);
        body.q.set(body.q.x + wq.x, body.q.y + wq.y, body.q.z + wq.z, body.q.w + wq.w).normalize();
        let hit = false;
        for (const lp of pts) {   // the lid's corners and edges against the box
          const pw = lp.clone().applyQuaternion(body.q).add(body.p);
          if (pw.x < B.min.x || pw.x > B.max.x || pw.y < B.min.y || pw.y > B.max.y || pw.z < B.min.z || pw.z > B.max.z) continue;
          const pen = [pw.x - B.min.x, B.max.x - pw.x, pw.y - B.min.y, B.max.y - pw.y, pw.z - B.min.z, B.max.z - pw.z]; let mi = 0; for (let i = 1; i < 6; i++) if (pen[i] < pen[mi]) mi = i;
          const n = V(); n.setComponent(mi >> 1, mi & 1 ? 1 : -1); if (impulse(pw, n, pen[mi])) hit = true;
        }
        const upW = V(0, 1, 0).applyQuaternion(body.q);
        for (const c of corners) {   // the box's top corners against the inside of the lid's top
          const lc = c.clone().sub(body.p).applyQuaternion(body.q.clone().invert());
          if (Math.abs(lc.x) > LS / 2 || Math.abs(lc.z) > LS / 2 || lc.y < -lidH || lc.y < -t) continue;
          if (impulse(c, upW, lc.y + t)) hit = true;
        }
        if (hit) window.__lidHits = (window.__lidHits || 0) + 1;
        if (hit && knocks < 3 && age > .05) { knocks++; SFX.clank(.6 + Math.random() * .3, .16); haptic(10); }
      }
      body.w.multiplyScalar(.995);
      lid.position.copy(body.p); lid.quaternion.copy(body.q);
      if ((age > 1.8 && Math.hypot(body.p.x, body.p.z) > S * 1.05) || age > 4) { updaters.delete(fn); lid.visible = false; resolveOpen(); }   // gone once it is clear of the box
    };
    updaters.add(fn);
  }
  const ribbons = [bowR, ...bands];
  L.bowR = bowR; L.bands = bands; L.giftBoxes = colliders;
  let fading = false;
  const sim = dt => {
    if (!L.root.parent) { updaters.delete(sim); return; } if (L.root.parent === parking) return;
    if (grab) bowR.pin(grab.s, hand.x, hand.y, hand.z, grab.W, false, untied ? .3 : bowR.handK);
    bowR.ftl = !untied && grab ? [0, a] : null;
    if (!untied && grab) { // tension in the pulled tail feeds loop A through the knot
      const over = bowR.centre(grab.s, tmp).distanceTo(hand) - .06;
      if (over > 0) feedAcc += dt * Math.min(over * 158, 32);   // keeps its fraction: the loop shrinks smoothly between sections
      let n = 0; while (feedAcc >= 1 && b0 - a > 1) { feedAcc -= 1; feedOne(); n++; }
      silk && silk.set(over > 0 ? clamp(over * 1.25, .025, .15) : 0, n);
    }
    bowR.follow = untied ? .22 : .09;   // while the knot holds, the tail drags behind the finger
    if (!untied && (a > a0 || feedAcc > 0)) { const fK = retargetLoop();
      knot.scale.set(1 - .3 * (1 - fK), 1 + .12 * (1 - fK), 1 - .3 * (1 - fK));   // the knot cinches as the loop shrinks into it
      if (b0 - a <= 1) untie(); }
    if (untied) {
      const age = clockT - untieT;
      if (age > 1.1 && !lidReady) readyLid();
      if (age > 1.5) ribbons.forEach(r => r.collide = false);
      if (age > 1.3 && grab) { bowR.free(grab.s); grab = null; silk && silk.stop(); silk = null; }
      if (age > 1.4 && !fading) { fading = true; tween(900, k => { [bandM, bowM].forEach(m => { m.transparent = true; m.opacity = 1 - k; }); bauble.traverse(o => { if (o.isMesh) { o.material.transparent = true; o.material.opacity = 1 - k; } }); thread.material.transparent = true; thread.material.opacity = 1 - k; })
        .then(() => { ribbons.forEach(r => r.mesh.visible = false); bauble.visible = thread.visible = false; updaters.delete(sim); }); }
    }
    for (const r of ribbons) { r.step(dt); if (!r.frozen) r.sync(); }
    // bauble + thread
    const b = bowR.bob; bauble.position.set(b.p[0], b.p[1], b.p[2]);
    const an = bowR.centre(nB - 1, tmp); tmp2.copy(an).sub(bauble.position); const len = tmp2.length();
    bauble.quaternion.setFromUnitVectors(V(0, 1, 0), tmp2.clone().normalize());
    const top_ = bauble.position.clone().addScaledVector(tmp2, .14 / Math.max(len, .14));
    thread.position.lerpVectors(top_, an, .5); thread.scale.set(1, Math.max(.001, an.distanceTo(top_)), 1);
    thread.quaternion.setFromUnitVectors(V(0, 1, 0), tmp2.normalize());
  };
  updaters.add(sim);
  // lifted straight up out of the box, then turned upright to face her once it is clear of the walls
  L.anchorReveal = async () => { const y0 = L.anchor.position.y; SFX.whoosh(1.1, .3, 200, 1500); SFX.crinkle(.8, .2);
    tween(300, k => cBedM.opacity = 1 - k).then(() => cBed.visible = false);   // the mailer comes up through the confetti and throws it about
    confetti(() => true, p => { p.v = V((Math.random() - .5) * .7, .9 + Math.random() * 2, (Math.random() - .5) * .7); p.ax = V(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize();
      p.spin = 5 + Math.random() * 10; p.w = 3 + Math.random() * 4; p.ph = Math.random() * 6.3; p.land = -SH / 2 + t + .004 + Math.random() * .02; });
    await tween(1400, k => { L.anchor.position.y = y0 + k * 1.75; L.anchor.rotation.x = -Math.PI / 2 * (1 - smooth(.45, 1, k)); }, ease.inOut); };
  L.autoOpen = () => { // scripted pull for testing: grab the tail end and draw it up and out
    everGrabbed = true; grab = { s: 0, W: bowR.widthDir(0) }; const h0 = bowR.centre(0); const h1 = V(1.3, yT + 2.2, 1.3);
    tween(3200, k => hand.lerpVectors(h0, h1, k), ease.inOut);
    (async () => { while (!lidReady) await wait(100); await wait(500);   // then lift the lid off, up and to the right
      lidGrab = { at: V(0, yT, 0), p0: lid.position.clone() }; lidHand.copy(lidGrab.at); L.anchor.visible = true;
      await tween(900, k => lidHand.set(k * .5, yT + k * .55, 0), ease.inOut);
      lid.userData.shell.userData.up(); })();
  };
  return L;
}

// ---------------------------------------------------------------- tear strip: printed face, red pull tab at the start (canvas top = tab end)
function tearStripTex(tabFrac) {
  const W_ = 128, H_ = 2048, [c, x] = cv(W_, H_), tabH = Math.round(H_ * tabFrac);
  x.drawImage(goldSheet(W_, H_), 0, 0);
  x.fillStyle = 'rgba(60,40,8,.6)'; for (let y = tabH; y < H_; y += 13) { x.fillRect(1, y, 4, 7); x.fillRect(W_ - 5, y, 4, 7); }   // perforations
  x.fillStyle = '#14110a'; x.fillRect(W_ / 2 - 3, tabH, 6, H_ - tabH);
  for (let y = tabH + 140; y < H_ - 80; y += 240) { x.beginPath(); x.moveTo(W_ / 2 - 26, y); x.lineTo(W_ / 2 + 26, y); x.lineTo(W_ / 2, y + 34); x.closePath(); x.fill(); }   // arrows: the way to pull
  x.drawImage(goldSheet(W_, tabH), 0, 0); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, tabH - 6, W_, 6);
  x.save(); x.translate(W_ / 2 + 4, tabH * .55); x.rotate(-Math.PI / 2); x.fillStyle = '#14110a'; x.font = '700 78px "Barlow Condensed"'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('PULL', 0, 0); x.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// a torn cardboard edge: a jagged fringe of fibres, grown column by column as the tear front passes
function TornLip(len, cols, mat) {
  const pos = new Float32Array((cols + 1) * 2 * 3), uv = new Float32Array((cols + 1) * 2 * 2), idx = [];
  const d = Array.from({ length: cols + 1 }, () => .005 + Math.random() ** 1.5 * .017), g = new Float32Array(cols + 1), on = new Uint8Array(cols + 1);
  const colX = i => len / 2 - len * i / cols;   // column 0 at +x: the tear runs from right to left
  for (let i = 0; i <= cols; i++) { pos[i * 6] = pos[i * 6 + 3] = colX(i); uv[i * 4] = uv[i * 4 + 2] = colX(i) / .1; uv[i * 4 + 1] = 1; uv[i * 4 + 3] = 0; }
  for (let i = 0; i < cols; i++) { const A = i * 2, B = A + 1, C = A + 2, D_ = A + 3; idx.push(A, C, B, C, D_, B); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((cols + 1) * 2 * 3).map((_, i) => i % 3 === 2 ? 1 : 0), 3));   // flat, facing out (collapsed columns have no area to derive it from)
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false;
  return {
    mesh,
    reveal(x) { for (let i = 0; i <= cols; i++) if (colX(i) > x) on[i] = 1; },
    update(dt) {
      let dirty = false;
      for (let i = 0; i <= cols; i++) if (on[i] && g[i] < 1) { g[i] = Math.min(1, g[i] + dt * 6); const k = i * 6 + 3; pos[k + 1] = -d[i] * ease.out(g[i]); pos[k + 2] = .002 * g[i]; dirty = true; }
      if (dirty) geo.attributes.position.needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------- mailer print: gold foil on black board
function goldSheet(w, h) {
  const [c, x] = cv(w, h), g = x.createLinearGradient(0, 0, w, h * 1.2);
  [[0, '#8f6a1c'], [.18, '#e1b94e'], [.34, '#fff0b3'], [.5, '#c79a38'], [.68, '#f0cf72'], [.84, '#9a7220'], [1, '#d9b04a']].forEach(([s, col]) => g.addColorStop(s, col));
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let i = 0; i < h; i += 2) { x.fillStyle = `rgba(${Math.random() < .5 ? '255,240,190' : '90,60,10'},${Math.random() * .07})`; x.fillRect(0, i, w, 1); }
  speckle(x, w, h, w * h / 200, '#3a2406', .22, 1.6);
  return c;
}
function foilize(mask) { const [c, x] = cv(mask.width, mask.height); x.drawImage(mask, 0, 0); x.globalCompositeOperation = 'source-in'; x.drawImage(goldSheet(mask.width, mask.height), 0, 0); return c; }
function mailerBoard() {
  const [c, x] = cv(1024, 1024); x.fillStyle = '#17181a'; x.fillRect(0, 0, 1024, 1024); speckle(x, 1024, 1024, 16000, '#555', .09, 2); speckle(x, 1024, 1024, 6000, '#000', .3, 2);
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(90,90,96,${Math.random() * .05})`; x.fillRect(0, Math.random() * 1024, 1024, 1 + Math.random() * 2); }
  return c;
}
const foilMat = map => new THREE.MeshStandardMaterial({ map, metalness: .85, roughness: .34, envMap: caseEnv(), envMapIntensity: 1.15, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 });
// the mailer's foil, drawn in four pieces (front and back, above and below the tear strip) so the top band can swing open; redrawn when the images arrive
function mailerFoil() {
  const K_ = 1024 / 2.2, py_ = y => (1.1 - y) * K_, px_ = x => (x + 1.1) * K_;
  const mk = (w, h) => { const [c, x] = cv(w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, x, t }; };
  const P = { ft: mk(1024, 102), fl: mk(1024, 865), bt: mk(1024, 102), bl: mk(1024, 865) };
  const draw = (logo, glyph) => {
    const [fc, fx] = cv(1024, 1024), [bc, bx] = cv(1024, 1024);
    fx.fillStyle = '#fff'; fx.strokeStyle = '#fff'; fx.lineWidth = 3; fx.strokeRect(34, 34, 956, 956);
    bx.fillStyle = '#fff'; bx.strokeStyle = '#fff'; bx.lineWidth = 3; bx.strokeRect(34, 34, 956, 956);
    if (logo) {   // the file is white with the drawing cut out, so flip it into a mask
      const [mc, mx] = cv(logo.width, logo.height); mx.fillStyle = '#fff'; mx.fillRect(0, 0, mc.width, mc.height); mx.globalCompositeOperation = 'destination-out'; mx.drawImage(logo, 0, 0);
      const LW = 420, LH = LW * logo.height / logo.width; fx.drawImage(mc, 512 - LW / 2, py_(.7), LW, LH);
    }
    const jp = [...'レコード在中　折曲厳禁'], gap = 14; fx.font = '600 34px "Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif'; fx.textBaseline = 'alphabetic';
    const tw = jp.reduce((a, ch) => a + fx.measureText(ch).width + gap, -gap); let jx = 512 - tw / 2; for (const ch of jp) { fx.fillText(ch, jx, py_(-.37)); jx += fx.measureText(ch).width + gap; }
    if (glyph) {
      const gh = 30 * glyph.height / glyph.width;
      for (let i = 0; i < 9; i++) fx.drawImage(glyph, px_(-.9 + i * .225) - 15, py_(-1.0) - gh / 2, 30, gh);
      const bh = 300 * glyph.height / glyph.width; bx.drawImage(glyph, 512 - 150, 420 - bh / 2, 300, bh);
    }
    bx.font = '600 56px "Barlow Condensed"'; bx.textAlign = 'center'; bx.fillText('HANDLE FLAT', 512, 700); bx.fillRect(512 - 160, 724, 320, 3); bx.font = '500 34px "Barlow Condensed"'; bx.fillText('DO NOT BEND', 512, 780);
    const ff = foilize(fc), bf = foilize(bc);
    for (const [p, src, y0, h] of [[P.ft, ff, 0, 102], [P.fl, ff, 159, 865], [P.bt, bf, 0, 102], [P.bl, bf, 159, 865]]) { p.x.clearRect(0, 0, 1024, h); p.x.drawImage(src, 0, y0, 1024, h, 0, 0, 1024, h); p.t.needsUpdate = true; }
  };
  draw(null, null);
  return { P, draw };
}
// the recipient label: satin charcoal with gold foil border, text and barcode
function mailerLabel() {
  const base = label(512, 340, (x, w, h) => { x.fillStyle = '#262421'; x.fillRect(0, 0, w, h); speckle(x, w, h, 1500, '#fff', .05, 2); speckle(x, w, h, 1500, '#000', .12, 2); });
  const [c, x] = cv(512, 340), w = 512; x.fillStyle = '#fff'; x.strokeStyle = '#fff'; x.lineWidth = 3; x.strokeRect(10, 10, w - 20, 320);
  x.font = '600 28px "Barlow Condensed"'; x.fillText('PRIORITY', 26, 50); x.font = '400 22px "Barlow Condensed"'; x.fillText('SHIP TO:', 26, 96); x.font = '400 54px "Reenie Beanie"'; x.fillText(CONFIG.recipient, 40, 150);
  for (let u = 0; u < 440;) { const bw = 1 + Math.floor(Math.random() * 4) * 1.4; if (Math.random() < .6) x.fillRect(30 + u, 200, bw, 84); u += bw + 1 + Math.floor(Math.random() * 3) * 1.2; }
  x.font = '400 18px "Barlow Condensed"'; x.fillText('1Z 999 251 225 0007 4012', 30, 316);
  const t = new THREE.CanvasTexture(foilize(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { base, foil: t };
}

// ================================================================= 5. LP MAILER
function makeMailer() {
  const L = Layer({ title: 'FLAT MAILER', hint: 'Pull the gold tab', radius: 1.45, elev: .1, yaw: .25, floorY: -1.45, shadowW: 3, exitDir: V(0, -1, -.8) });
  const S = 2.2, T = .2, f = L.floater, strip = .12, stripY = S / 2 - .28;
  const board = std({ map: tex(mailerBoard(), 1, 1), roughness: .96 }), edge = std({ map: tex(corrugated('#26272a'), 5, 1), roughness: .95 });
  const boardIn = std({ map: tex(kraft('#2a2b2e'), 1, 1), roughness: .95 });
  const lowH = S / 2 + stripY - strip / 2;
  const low = box(S, lowH, T, [edge, edge, edge, edge, board, board]); low.position.y = -S / 2 + lowH / 2; f.add(low);
  const topBand = new THREE.Group(); topBand.position.set(0, stripY + strip / 2, -T / 2); f.add(topBand);
  const topH = S / 2 - stripY - strip / 2;
  const tb = box(S, topH, T, [edge, edge, edge, boardIn, board, board]); tb.position.set(0, topH / 2, T / 2); topBand.add(tb);
  const foil = mailerFoil(), lb = mailerLabel(), lw = .72, lh = lw * 340 / 512, ly = -.7;
  const foilPlane = (w, h, t, parent, y, z, flip) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), foilMat(t)); m.position.set(0, y, z); if (flip) m.rotation.y = Math.PI; parent.add(m); return m; };
  foilPlane(S, lowH, foil.P.fl.t, f, -S / 2 + lowH / 2, T / 2 + .002); foilPlane(S, lowH, foil.P.bl.t, f, -S / 2 + lowH / 2, -T / 2 - .002, true);
  foilPlane(S, topH, foil.P.ft.t, tb, 0, T / 2 + .002); foilPlane(S, topH, foil.P.bt.t, tb, 0, -T / 2 - .002, true);
  const sl = decal(lb.base, lw, lh); sl.material.roughness = .3; sl.position.set(0, ly, T / 2 + .005); f.add(sl);
  foilPlane(lw, lh, lb.foil, f, ly, T / 2 + .007).material.polygonOffsetFactor = -3;
  Promise.all([cImg('img/kp-logo.png'), cImg('img/glyph.png')]).then(([a, b]) => foil.draw(a, b)).catch(() => {});
  // ---- the tear strip: a perforated band of the front skin, one cloth strip glued down until it is pulled out
  const skin = .014, corr = std({ map: tex(corrugated('#2e2f33'), 22, 1.2), roughness: 1 });
  // the faces seen once it opens are hollow: a board-thick rim round the outside, dark inside it
  const hollow = (w, d) => { const CW = 1024, CH = Math.max(16, Math.round(CW * d / w)), r = Math.max(4, Math.round(skin / w * CW)), [c, x] = cv(CW, CH);
    x.fillStyle = '#2a2b2e'; x.fillRect(0, 0, CW, CH); speckle(x, CW, CH, 1200, '#000', .18, 2);
    x.fillStyle = '#060607'; x.fillRect(r, r, CW - 2 * r, CH - 2 * r);
    const g = x.createLinearGradient(0, r, 0, r + 5); g.addColorStop(0, 'rgba(0,0,0,.8)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(r, r, CW - 2 * r, 5);
    return std({ map: tex(c, 1, 1), roughness: 1 }); };
  tb.material[3] = hollow(S, T);
  const channel = box(S, strip, T - skin, [boardIn, boardIn, hollow(S, T - skin), boardIn, corr, boardIn]); channel.position.set(0, stripY, -skin / 2); f.add(channel);
  const tabLen = .42, x0 = S / 2 + tabLen, zF = T / 2 + .0025, total = S + tabLen, tabFrac = tabLen / total;
  const stripM = addSheen(std({ map: tearStripTex(tabFrac), roughness: .4, metalness: .6, envMap: caseEnv(), envMapIntensity: .9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }), 1);
  { const ob = stripM.onBeforeCompile; stripM.onBeforeCompile = sh => { ob(sh); // the inside of the strip is bare corrugated brown; only the tab glints
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float tabMask = step(${(1 - tabFrac).toFixed(4)}, vMapUv.y);
      if (!gl_FrontFacing) diffuseColor.rgb = mix(vec3(0.55, 0.43, 0.29), vec3(0.6, 0.38, 0.08), tabMask);`).replace('totalEmissiveRadiance += gate * uSheenS *', 'totalEmissiveRadiance += gate * uSheenS * tabMask *'); };   // back of the tab: plain red, no mirrored PULL
    stripM.customProgramCacheKey = () => 'tearstrip2'; }
  const hull = [{ min: V(-S / 2 - .012, -S / 2 - .012, -T / 2 - .012), max: V(S / 2 + .012, S / 2 + .012, T / 2 + .002) }];   // a hair larger than the box, so the strip's cloth never cuts its edges
  const rest = samplePath([V(x0, stripY, zF), V(-S / 2, stripY, zF)], .04, false), Wv = V(0, -1, 0);
  const R = Ribbon(rest.map(c => ({ c, w: Wv })), strip, stripM, { colliders: hull, fric: .3, bend: .5, grav: 30, damp: .993, sub: 6, iters: 4, follow: .12 }), n = R.n;
  R.ftlKeep = 1; R.ftlPasses = 2;
  { const uvA = R.mesh.geometry.attributes.uv; let acc = 0; for (let s = 0; s < n; s++) { if (s) acc += rest[s].distanceTo(rest[s - 1]); for (let r = 0; r < RROWS; r++) uvA.setY(R.id(s, r), 1 - acc / total); } uvA.needsUpdate = true; }
  f.add(R.mesh);
  let k = 0; while (rest[k].x > S / 2 + .005) { for (let r = 0; r < RROWS; r++) R.ks[R.id(k, r)] = 0; k++; }   // the free tab is held only by its own stiffness, so it sags
  for (let s = k; s < n; s++) R.pinRest(s);                                                                       // the rest is still part of the board
  const glue = Float32Array.from({ length: n }, () => Math.random() < .15 ? .05 + Math.random() * .06 : .02 + Math.random() * .02);   // perforation bridges: a steady grip, the odd stubborn one
  glue[k] = .14;   // the first bridge takes a real tug
  const restLen = (i, j) => { let l = 0; j = Math.min(j, n - 1); for (let s = i; s < j; s++) l += rest[s + 1].distanceTo(rest[s]); return l; };
  // ragged lips left on the board above and below the channel
  const lipM = std({ map: tornFibres('#17181a', '#4a4b50'), alphaTest: .45, roughness: 1, side: THREE.DoubleSide });
  const lipTop = TornLip(S, 160, lipM), lipBot = TornLip(S, 160, lipM);
  lipTop.mesh.position.set(0, -topH / 2, T / 2 + .0008); tb.add(lipTop.mesh);   // rides on the top band when it opens
  lipBot.mesh.position.set(0, stripY - strip / 2, T / 2 + .0008); lipBot.mesh.scale.y = -1; f.add(lipBot.mesh);
  const tabProxy = hitProxy(.3); tabProxy.position.copy(R.centre(2)); f.add(tabProxy); L.interactive.push(tabProxy);
  L.anchor.position.set(0, 0, 0); L.anchor.scale.setScalar(.95); f.add(L.anchor);
  L.gesture = () => !done && !grab && { a: tabProxy.getWorldPosition(V()), b: f.localToWorld(V(-S / 2, stripY, T / 2)) };
  L.tearState = () => ({ k, n, done, grab: !!grab });
  let resolveOpen; L.opened = new Promise(r => resolveOpen = r);
  let tearAcc = 0, grab = null, rip = null, done = false, zip = false, zipT = 0, freeT = 0, fading = false;
  const hand = V(), tmp = V(), HANDLE = .38, plane = new THREE.Plane();
  let planeZ = T / 2 + .05;
  const handPlane = () => plane.setFromNormalAndCoplanarPoint(V(0, 0, 1).transformDirection(f.matrixWorld), f.localToWorld(V(0, 0, planeZ)));
  function grabAt(s) { grab = { s }; hand.copy(R.centre(s)); planeZ = hand.z; tearAcc = 0; for (let i = 0; i < k; i++) R.free(i); rip = contVoice('rip'); haptic(8); }
  function letGo() { if (!grab) return; R.free(grab.s); grab = null; rip && rip.stop(); rip = null; }
  tabProxy.userData.down = (hit) => {
    if (done) return; let best = 0, bd = 1e9; const lp = hit ? f.worldToLocal(hit.point.clone()) : R.centre(0);
    for (let s = 0; s < k; s++) { const d_ = R.centre(s, tmp).distanceTo(lp); if (d_ < bd) { bd = d_; best = s; } }
    grabAt(best);
  };
  tabProxy.userData.move = (hit, ev, ray) => { if (!grab) return; handPlane(); if (ray.ray.intersectPlane(plane, tmp)) hand.copy(f.worldToLocal(tmp)); };
  tabProxy.userData.up = () => letGo();
  function tearOne() {
    R.free(k); for (let r = 0; r < RROWS; r++) R.q[R.id(k, r) * 3 + 2] -= .002;   // each section snaps out of the board as its bridges give
    k++; if (k % 2) haptic(4); if (Math.random() < .45) SFX.tick(.04 + Math.random() * .05);
  }
  const sim = dt => {
    if (!L.root.parent) { updaters.delete(sim); return; } if (L.root.parent === parking) return;
    let m = 0;
    if (grab) {
      while (grab.s < k - 2 && restLen(grab.s, k) > HANDLE) { R.free(grab.s); grab.s++; }   // the hand works along the strip toward the tear; the torn tail hangs behind it
      R.pin(grab.s, hand.x, hand.y, hand.z, Wv, false, .25);
      const over = zip || k >= n ? 0 : hand.distanceTo(rest[k]) - restLen(grab.s, k) - glue[k];
      tearAcc = over > 0 ? tearAcc + dt * Math.min(over * 101, 27.3) : 0;   // 30% over the first rate
      while (!zip && k < n && tearAcc >= 1) { tearAcc -= 1; tearOne(); m++; }
      if (!zip && k < n && rest[k].x < -S / 2 + .35) zip = true;                                 // the last stretch gives way in one go
    }
    if (zip) { zipT += dt; while (zipT > .0108 && k < n) { zipT -= .0108; tearOne(); m++; } }
    rip && rip.set(clamp(m * .18, 0, .6), Math.min(1, m / 2));
    if (k >= n && !done) finish();
    if (done) { freeT += dt; if (freeT > .9) letGo(); if (freeT > 1.4) R.collide = false;
      if (freeT > 1.6 && !fading) { fading = true; stripM.transparent = true; tween(700, e => stripM.opacity = 1 - e).then(() => { R.mesh.visible = false; tabProxy.visible = false; }); } }
    if (!R.mesh.visible) return;
    R.ftl = !done && k < n ? [0, k] : null;   // anchored where it is still glued down
    R.qt = grab || zip || done ? 0 : (R.qt || 0) + dt;
    if (R.qt < 1.5) { R.step(dt); R.sync(); }   // left alone, the strip settles and then holds still (it only twitched along the glue line)
    const xf = k < n ? rest[k].x + .02 : -S; lipTop.reveal(xf); lipBot.reveal(xf); lipTop.update(dt); lipBot.update(dt);
    if (!grab) tabProxy.position.copy(R.centre(Math.max(1, k - 6), tmp));
  };
  updaters.add(sim);
  async function finish() {
    if (done) return; done = true; zip = false; setHint(''); L.interactive = []; sheenOff(stripM);
    SFX.whoosh(.5, .25); haptic(20); await wait(250);
    SFX.creak(.5, .25, 160);
    L.anchor.visible = true;
    await tween(700, k => { topBand.rotation.x = -k * 2.2; }, ease.back);
    resolveOpen();
  }
  // the record stays where it is; the opened mailer slides down off it and drops back, away from the screen
  L.anchorReveal = async () => { const body = new THREE.Group(); f.add(body); [...f.children].forEach(c => { if (c !== L.anchor && c !== body) body.attach(c); });
    SFX.whoosh(1.4, .35, 150, 1200); await tween(1500, k => { body.position.y = -k * 2.45; body.position.z = -smooth(.55, 1, k) * .9; }, ease.inOut); };
  L.autoOpen = async () => { // scripted: take the tab and draw it out across the face
    grabAt(0); const h0 = hand.clone(), h1 = V(-S / 2 - .5, stripY + .15, T / 2 + .25);
    await tween(1700, e => hand.lerpVectors(h0, h1, e), ease.inOut);
    zip = true;
  };
  return L;
}

// ================================================================= 6. THE RECORD
function makeRecord() {
  const L = Layer({ title: 'FRAGILE COMPONENTS', hint: 'Open the cover', radius: 1.35, elev: .42, yaw: 0, floorY: -1.6, shadowW: 2.6 });
  const S = 2, T = .028, f = L.floater;
  const edgeM = std({ color: '#7d1710', roughness: .6 });
  const art = p => std({ map: img(p), roughness: .62 });
  const plainRed = addSheen(std({ ...linenBoard('#8c1b12'), roughness: .66, bumpScale: .4 }), 0);   // the inside of the flap: uncoated board with a fine linen emboss
  const sleeve = new THREE.Group(); f.add(sleeve);
  const center = box(S, S, T, [edgeM, edgeM, edgeM, edgeM, art('img/inside-center.jpg'), art('img/cover-back.jpg')]); sleeve.add(center);
  const rPivot = new THREE.Group(); rPivot.position.set(S / 2, 0, T / 2 + .002); sleeve.add(rPivot);
  const rPanel = box(S, S, T, [edgeM, edgeM, edgeM, edgeM, plainRed, art('img/inside-right.jpg')]); rPanel.position.set(-S / 2, 0, T / 2); rPivot.add(rPanel);
  const lPivot = new THREE.Group(); lPivot.position.set(-S / 2, 0, T * 1.5 + .006); sleeve.add(lPivot);
  const coverM = addSheen(art('img/cover-front.jpg'), 0);   // dark until the record is hers to open (see onEnter)
  window.__recCover = coverM;
  const lPanel = box(S, S, T, [edgeM, edgeM, edgeM, edgeM, coverM, art('img/inside-left.jpg')]); lPanel.position.set(S / 2, 0, T / 2); lPivot.add(lPanel);
  sleeve.traverse(m => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = true; } });
  const AJAR = 12 * Math.PI / 180;   // the cover stands open a crack, so it reads as a flap: shut while it is in the mailer, opened a crack once it is out (onEnter)
  const discs = DISCS.map((d, i) => {
    const mesh = makeDisc(i);
    const holder = new THREE.Group(); holder.add(mesh); holder.position.set(0, 0, -T - .02 - i * .02); holder.rotation.x = Math.PI / 2; holder.visible = false;
    sleeve.add(holder);
    const proxy = hitProxy(.9); proxy.scale.set(1, .2, 1); holder.add(proxy);
    proxy.userData.down = () => { if (state.discsOut) { const g_ = new THREE.Group(); const m = makeDisc(i); m.rotation.x = Math.PI / 2; g_.add(m); g_.userData.h = g_.userData.w = 1.9; inspect(g_, { title: d.name, sub: 'Drag to turn.', noAlbum: true }); } };
    return { holder, mesh, proxy };
  });
  const state = { phase: 0, discsOut: false };
  const grab = hitProxy(1.5); grab.scale.set(1, 1, .25); sleeve.add(grab); L.interactive.push(grab);
  const portrait = () => camera.aspect < 1;
  const openK = () => portrait() ? .95 : .45;   // how far short of flat the side panels stop
  let drag = null;
  grab.userData.down = (hit, ev) => { if (state.phase !== 0 && state.phase !== 1) return; drag = { sx: ev.clientX, a0: state.phase === 0 ? lPivot.rotation.y : rPivot.rotation.y }; SFX.crinkle(.2, .15); haptic(); };
  grab.userData.move = (hit, ev) => {
    if (!drag) return;
    const dx = (ev.clientX - drag.sx) / (innerWidth * .5), A = Math.PI - openK();
    if (state.phase === 0) lPivot.rotation.y = clamp(drag.a0 + dx * A, -A, -AJAR);
    else if (state.phase === 1) rPivot.rotation.y = clamp(drag.a0 + dx * A, AJAR, A);
  };
  grab.userData.up = () => {
    if (!drag) return; drag = null; const A = Math.PI - openK();
    if (state.phase === 0) { if (-lPivot.rotation.y / A > .25) openLeft(); else tweenBack(lPivot); }
    else if (state.phase === 1) { if (rPivot.rotation.y / A > .25) openRight(); else tweenBack(rPivot); }
  };
  function tweenBack(p) { const a0 = p.rotation.y, a1 = p === lPivot ? -AJAR : AJAR; SFX.whoosh(.3, .12); tween(400, k => p.rotation.y = lerp(a0, a1, k), ease.out); }
  L.gesture = () => {
    if (state.phase === 0) return { a: sleeve.localToWorld(V(.75, 0, .1)), b: sleeve.localToWorld(V(-.9, 0, .1)) };
    if (state.phase === 1) return { a: sleeve.localToWorld(V(-.5, 0, .1)), b: sleeve.localToWorld(V(1.3, 0, .1)) };
    return null;
  };
  let resolveOpen; L.opened = new Promise(r => resolveOpen = r);
  const sleeveW = () => 2 * (S / 2 + S * Math.cos(openK())) + .2;
  async function openLeft() {
    songLevel(.12, 3);   // first flap: the song starts, softly
    state.phase = -1; SFX.whoosh(.6, .25, 300, 1800); haptic(15); sheenOff(coverM);
    const a0 = lPivot.rotation.y; await tween(650, k => lPivot.rotation.y = lerp(a0, -(Math.PI - openK()), k), ease.out);
    SFX.tick(.25);
    plainRed.userData.sheen.value = .6;
    wait(120).then(() => { if (state.phase !== 1 || drag) return; const r0 = rPivot.rotation.y; SFX.tick(.12); tween(380, k => { if (state.phase === 1 && !drag) rPivot.rotation.y = lerp(r0, AJAR, k); }, ease.out); });   // freed, the other side springs open a crack too
    L.elev = .05; camToFrame(L, { w: sleeveW() * 1.2, h: 2.3, cy: 0 }, 800);   // and the camera comes down level with the open sleeve
    state.phase = 1; lastInteract = performance.now(); setHint('Now the other side');
  }
  async function openRight() {
    songLevel(.42, 3);   // second flap: clearly audible
    state.phase = 2; setHint(''); L.interactive = L.interactive.filter(x => x !== grab); sheenOff(plainRed);
    SFX.whoosh(.6, .25, 300, 1800); haptic(15);
    const a0 = rPivot.rotation.y; await tween(650, k => rPivot.rotation.y = lerp(a0, Math.PI - openK(), k), ease.out);
    SFX.tick(.25);
    await discsOut();
    resolveOpen();
  }
  async function discsOut() {
    SFX.darkPad();
    const sm = L.shadow.material, so = sm.opacity; tween(700, k => sm.opacity = so * (1 - k));   // the discs settle below the sleeve's floor
    // layered 1, 2, 3 from back to front. The discs rest tilted, so what counts is the distance along their shared facing
    // direction n = (0, .48, .88): each later slot sits further along it, and as every disc arrives from in front of all the
    // earlier ones, it never passes through one. In portrait they step up to the right, each overlapping the last
    const slots = portrait() ? [V(-.78, -2.95, .9), V(0, -2.4, .9), V(.78, -1.85, .9)] : [V(-1.1, -1.87, .8), V(0, -1.75, 1.0), V(1.1, -1.87, 1.2)];
    // every disc keeps turning from the moment it leaves the sleeve, slowing to an idle turn once it has settled
    discs.forEach(d => { d.spin = false; d.spinV = 0; });
    updaters.add(dt => discs.forEach((d, i) => { if (!d.spin) return; d.spinV += ((.2 + i * .04) - d.spinV) * (1 - Math.exp(-dt * (d.settled ? .9 : .25))); d.mesh.rotation.y += dt * d.spinV; }));
    const present = V(0, -.05, 1.35);
    for (let i = 0; i < 3; i++) {
      const d = discs[i]; d.holder.visible = true;
      const p0 = d.holder.position.clone();
      SFX.whoosh(.9, .25, 250, 1300); haptic(10);
      // slide straight up until the whole disc has cleared the sleeve's top edge (sleeve top y = 1, disc radius .94)
      d.spin = true; d.spinV = 1.2; if (i === 0) songLevel(.95, 4);   // the first disc out: full
      await tween(700, k => { d.holder.position.set(p0.x, lerp(p0.y, 2.02, k), p0.z); }, ease.out);
      // present it to the camera, spinning
      setHint(DISCS[i].name); SFX.tick(.3);
      const p1 = d.holder.position.clone();
      d.spinV = 3.6;
      await tween(850, k => { const kz = smooth(0, .5, k), ky = smooth(.3, 1, k);   // forward first, clear of the sleeve, then down
        d.holder.position.set(lerp(p1.x, present.x, k), lerp(p1.y, present.y, ky), lerp(p1.z, present.z, kz)); d.holder.rotation.x = lerp(Math.PI / 2, Math.PI / 2 - .12, k); }, ease.inOut);
      await wait(900);
      // settle into its place in the row
      const p2 = d.holder.position.clone(), r2 = d.holder.rotation.x;
      // it tips to its final angle early, so it travels parallel to the discs already in place
      tween(900, k => { const ky = smooth(0, .8, k), kx = smooth(.6, 1, k);   // down first, below the sleeve, then out sideways: an open wing never meets it
        d.holder.position.set(lerp(p2.x, slots[i].x, kx), lerp(p2.y, slots[i].y, ky), lerp(p2.z, slots[i].z, k)); d.holder.rotation.x = lerp(r2, Math.PI / 2 - .5, Math.min(1, k * 2.2)); }, ease.inOut).then(() => { d.settled = true; SFX.tick(.35); haptic(8); });
      await wait(350);
    }
    await wait(600); setHint('');
    state.discsOut = true; discs.forEach(d => L.interactive.push(d.proxy));
    await camToFrame(L, portrait() ? { w: sleeveW() * 1.2, h: 4.95, cy: -1.45, top: .3, bottom: .1 } : { w: sleeveW() * 1.15, h: 3.65, cy: -.8, top: .26, bottom: .12 }, 1400);
  }
  // hard light and a black room for the last scene
  L.onEnter = () => {
    coverM.userData.sheen.value = .3;   // the glint starts its delay now, not while the mailer was still being torn
    if (state.phase === 0 && !drag) { const a0 = lPivot.rotation.y; tween(600, k => { if (!drag) lPivot.rotation.y = lerp(a0, -AJAR, k); }, ease.out); }
    document.body.classList.add('dark');
    // the record keeps the soft-edged shadows it had before the rest of the trip went to hard light
    renderer.shadowMap.type = THREE.PCFSoftShadowMap; scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => m.needsUpdate = true); });
    const h0 = hemi.intensity, s0 = sun.intensity, r0 = rim.intensity;
    const u0 = under.intensity;
    const x0 = renderer.toneMappingExposure; tween(2500, k => { renderer.toneMappingExposure = lerp(x0, 1.39, k); hemi.intensity = lerp(h0, .22, k); sun.intensity = lerp(s0, 0, k); rim.intensity = lerp(r0, 0, k); under.intensity = lerp(u0, 0, k); spot.intensity = k * 4.2; redRim.intensity = k * 1.8; motes.material.opacity = lerp(.8, .4, k); });
    SFX.boom(.35);
  };
  L.autoOpen = async () => { await openLeft(); await openRight(); };
  L.openLeft = openLeft;
  return L;
}

// ---------------------------------------------------------------- photos
// prints with a thin white border, in each photo's own shape. Only the one she is holding is full size; the parcels carry small copies
const HAND = px => `400 ${px}px "Reenie Beanie", Caveat`;   // the handwriting font has no Cyrillic: those letters come from Caveat
function wrapLines(x, text, maxW) {
  const out = [];
  for (const para of text.split('\n')) { let line = '';
    for (const w of para.split(' ')) { const t = line ? line + ' ' + w : w; if (line && x.measureText(t).width > maxW) { out.push(line); line = w; } else line = t; }
    out.push(line); }
  return out;
}
const thumbImgs = {};
async function photoTextures(n, small = false) {
  const p = PHOTOS[n], im = await (small ? (thumbImgs[n] ||= cImg(p.thumb)) : cImg(p.src));
  const ar = im.width / im.height, Lg = small ? 360 : 1280, land = ar >= 1;
  const iw = land ? Lg : Math.round(Lg * ar), ih = land ? Math.round(Lg / ar) : Lg, b = Math.round(Math.min(iw, ih) * .035);
  const W_ = iw + 2 * b, H_ = ih + 2 * b, k = 1.5 / Math.max(W_, H_), w = W_ * k, h = H_ * k;
  const [c, x] = cv(W_, H_); x.fillStyle = '#f6f4ee'; x.fillRect(0, 0, W_, H_); x.drawImage(im, b, b, iw, ih);
  x.fillStyle = 'rgba(0,0,0,.12)'; x.fillRect(b, b, iw, Math.max(1, b * .06));
  let bc;
  if (small) { [bc] = cv(8, 8); bc.getContext('2d').fillStyle = '#efece3'; bc.getContext('2d').fillRect(0, 0, 8, 8); }   // faces the parcel: never seen
  else {
    let x2; [bc, x2] = cv(W_, H_); x2.fillStyle = '#efece3'; x2.fillRect(0, 0, W_, H_); speckle(x2, W_, H_, 3000, '#9a9280', .1, 2);
    x2.save(); x2.rotate(-.35); x2.fillStyle = 'rgba(120,120,140,.11)'; x2.font = '300 24px "Barlow Condensed"';
    for (let r = -12; r < 50; r++) for (let q = -6; q < 14; q++) x2.fillText('PHOTO PAPER', q * 230 + (r % 2) * 115, r * 56); x2.restore();
    const m = Math.min(W_, H_) * .09, unit = Math.sqrt(W_ * H_);
    x2.fillStyle = '#1f2a55'; x2.textBaseline = 'alphabetic';
    const leg = n === CODE_PHOTO ? Math.min(w, h) * DOG_EAR * Math.SQRT2 / k : 0, top = leg * 1.4;   // the dog-ear's edge, in px from the corner
    if (n === CODE_PHOTO) {   // nothing on the folded corner: the caption below it, then the code, large
      const rest = p.back || '';
      const room = H_ - top - m; let fs = unit * .17, lines, codeF;   // this hand's letters stand about half their font size: the sizes are large on purpose
      for (;;) { x2.font = HAND(fs); lines = rest ? wrapLines(x2, rest, W_ - 2 * m) : []; codeF = Math.min(unit * .4, (room - lines.length * fs * 1.08) * 1.1); if (codeF >= unit * .23 || fs < unit * .08) break; fs *= .93; }
      x2.save(); x2.translate(m, top + fs * .85); x2.rotate(-.02); lines.forEach((l, i) => x2.fillText(l, 0, i * fs * 1.08)); x2.restore();
      codeF = Math.min(codeF * .85, unit * .2); x2.save(); x2.font = HAND(codeF); x2.textAlign = 'right'; x2.translate(W_ - m, H_ - m * .7 - codeF * .12);   // small, in the bottom right corner
      x2.rotate(-.03); x2.fillText(LOCK_CODE, 0, 0); x2.restore();
    } else {
      let fs = unit * .13, lines;
      for (;;) { x2.font = HAND(fs); lines = p.back ? wrapLines(x2, p.back, W_ - 2 * m) : []; if (lines.length * fs * 1.08 < (H_ - top) * .8 || fs < 20) break; fs *= .9; }
      x2.save(); x2.translate(m, top + m + fs * .85); x2.rotate(-.02); lines.forEach((l, i) => x2.fillText(l, 0, i * fs * 1.08)); x2.restore();
    }
  }
  const ft = tex(c), bt = tex(bc); [ft, bt].forEach(t => { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; });
  return { ft, bt, w, h };
}
async function makePhoto(n, o = {}) {
  const { ft, bt, w, h } = await photoTextures(n, o.small);
  const edge = std({ color: '#ece8de' });
  const frontM = new THREE.MeshPhysicalMaterial({ map: ft, roughness: .42, clearcoat: .35, clearcoatRoughness: .3, bumpMap: paperGrain(), bumpScale: .5 });   // lustre paper: a fine pebble, a soft sheen
  if (o.glint) addSheen(frontM, .35);
  const ear = n === CODE_PHOTO && !o.small, geo = new THREE.BoxGeometry(w, h, .003, ear ? 28 : 16, ear ? 28 : o.small ? 16 : 1, 1);
  bowPrint(geo, w); if (ear) dogEar(geo, w, h); else geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, [edge, edge, edge, edge, frontM, std({ map: bt, roughness: .85, bumpMap: paperGrain(), bumpScale: .4 })]);
  const g_ = new THREE.Group(); g_.add(m); g_.userData = { n, w, h, frontM };
  return g_;
}
// a print is never quite flat: a slight bow across its width, the edges towards her
function bowPrint(geo, w) { const pos = geo.attributes.position; for (let i = 0; i < pos.count; i++) { const u = pos.getX(i) / (w / 2); pos.setZ(i, pos.getZ(i) + w * .03 * u * u); } }
let grainTex = null;
function paperGrain() { if (!grainTex) { grainTex = bumpCanvas(256, 256, (x, w, h) => { speckle(x, w, h, 14000, '#fff', .35, 2); speckle(x, w, h, 14000, '#000', .35, 2); }, .7);
  grainTex.wrapS = grainTex.wrapT = THREE.RepeatWrapping; grainTex.repeat.set(5, 5); } return grainTex; }
// the code photo's top right corner is rolled forward a little, so a corner of its back (and of the code on it) shows from the front
const DOG_EAR = .2;   // how far in from the corner the roll starts, as a share of the short side
function dogEar(geo, w, h) {
  const pos = geo.attributes.position, ux = Math.SQRT1_2, uy = Math.SQRT1_2, F = Math.min(w, h) * DOG_EAR, r = F * .16, TF = 2.7;   // TF: the fold, about 155 degrees
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), s = (x - w / 2) * ux + (y - h / 2) * uy + F; if (s <= 0) continue;
    const th = Math.min(s / r, TF), e = s - r * th;   // e: how far past the roll, on the flat folded-over part
    const a = r * Math.sin(th) + e * Math.cos(th) - z * Math.sin(th) - s;
    pos.setXYZ(i, x + ux * a, y + uy * a, r * (1 - Math.cos(th)) + e * Math.sin(th) + z * Math.cos(th));
  }
  geo.computeVertexNormals();
}
// its geometry and pictures go; the materials are left undisposed, so the shaders they share with every other print stay built (one more print would rebuild them)
function disposePhoto(g_) { g_.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); [].concat(o.material).forEach(mt => { if (mt.map) mt.map.dispose(); }); }); }
async function warmPhotos() {   // the shaders of a print as it falls, as she holds it, and of the dark behind it: built in the terminal, not on her first photo
  for (const o of [{ glint: true }, {}]) { const ph = await makePhoto(0, o); renderer.compile(ph, camera, scene); renderer.compile(ph, camera, inspectScene); disposePhoto(ph); }
  renderer.compile(inspectScene, camera);
}
const collected = new Set();
const TOTAL = PHOTOS.length;
let dropsShown = 0;
async function dropPhoto(n, from) {
  const ph = await makePhoto(n, { glint: true }); ph.scale.setScalar(.05); ph.position.copy(from); scene.add(ph);
  const fwd = V(0, 0, -1).applyQuaternion(camera.quaternion), up = V(0, 1, 0).applyQuaternion(camera.quaternion);
  const target = camera.position.clone().addScaledVector(fwd, 3.2).addScaledVector(up, .15);
  const hover = Math.min(viewHeightAt(3.2) * .42 / ph.userData.h, viewWidthAt(3.2) * .62 / ph.userData.w);
  SFX.swell(); haptic(10);
  const p0 = ph.position.clone();
  await tween(1100, (k, raw) => { ph.position.lerpVectors(p0, target, k); ph.position.addScaledVector(up, Math.sin(raw * Math.PI) * .9);
    ph.scale.setScalar(lerp(.05, hover, k)); ph.rotation.y = n === CODE_PHOTO ? 0 : (1 - k) * Math.PI * 3; ph.rotation.z = Math.sin(raw * 9) * .2 * (1 - raw); }, ease.out);
  setHint('');
  const saved = current.interactive; ph.children[0].userData.down = () => tapped();
  current.interactive = [ph.children[0]];
  gestureFn = () => ({ a: ph.position.clone() }); lastInteract = performance.now() - 600;
  let tappedRes; const tappedP = new Promise(r => tappedRes = r);
  const bob = dt => { ph.userData.t = (ph.userData.t || 0) + dt; ph.position.y = target.y + Math.sin(ph.userData.t * 2) * .05; ph.rotation.y = Math.sin(ph.userData.t * 1.3) * .25; ph.rotation.x = Math.sin(ph.userData.t * 1.1) * .08; };
  updaters.add(bob);
  function tapped() { updaters.delete(bob); tappedRes(); }
  if (AUTO) setTimeout(tapped, 300);
  await tappedP;
  gestureFn = null; current.interactive = saved; setHint(''); sheenOff(ph.userData.frontM);
  await inspect(ph, { ...photoMeta(n), spin: dropsShown++ < 2 && n !== CODE_PHOTO });   // the first two start with a spin, to show they can be turned (not the code photo: its corner gives it away)
  collect(n); disposePhoto(ph);
}
function photoMeta(n) { return { title: 'Photograph ' + pad2(NO(n)), sub: 'Drag to turn.' }; }
// ---------------------------------------------------------------- prints taped to the outside of a parcel: a tap takes one
// face: [out, right, up] as she sees that side (the underside with the front edge at the top, as it is when she tips the parcel up)
const FACES = { front: [V(0, 0, 1), V(1, 0, 0), V(0, 1, 0)], back: [V(0, 0, -1), V(-1, 0, 0), V(0, 1, 0)], left: [V(-1, 0, 0), V(0, 0, 1), V(0, 1, 0)],
  right: [V(1, 0, 0), V(0, 0, -1), V(0, 1, 0)], bottom: [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)] };
function filmTex(W, H, draw) { const k = 512 / Math.max(W, H); const [c, x] = cv(Math.round(W * k), Math.round(H * k)); draw(x, c.width, c.height, k); const t = tex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; }
function filmMat(map, o = {}) { return new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: .12, metalness: 0, envMap: caseEnv(), envMapIntensity: .9, polygonOffset: true, polygonOffsetFactor: -2, ...o }); }
function plane(w, h, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.userData.noCast = true; return m; }
function tapeStrip(kind, len, wid) {   // one torn length of tape, in cm
  let mat;
  if (kind === 'clear') mat = cbClearTape();
  else mat = filmMat(filmTex(len, wid, (x, w, h) => {
    if (kind === 'gaffer') { x.fillStyle = '#1d1f21'; x.fillRect(0, 0, w, h); speckle(x, w, h, 900, '#5a5e62', .25, 2); x.fillStyle = 'rgba(255,255,255,.04)'; for (let y = 0; y < h; y += 3) x.fillRect(0, y, w, 1); }
    else { x.fillStyle = 'rgba(238,230,214,.9)'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(178,52,44,.75)'; x.lineWidth = h * .12; for (let X = -h; X < w + h; X += h * .45) { x.beginPath(); x.moveTo(X, h); x.lineTo(X + h, 0); x.stroke(); } }
    x.globalCompositeOperation = 'destination-out';   // torn ends
    for (const e of [0, w]) { x.beginPath(); x.moveTo(e, 0); for (let y = 0; y <= h; y += h / 8) x.lineTo(e + (e ? -1 : 1) * Math.random() * h * .12, y); x.lineTo(e, h); x.lineTo(e ? w + 5 : -5, h); x.lineTo(e ? w + 5 : -5, 0); x.fill(); }
  }), { roughness: kind === 'gaffer' ? .85 : .5, envMapIntensity: kind === 'gaffer' ? .15 : .4, opacity: 1 });
  const m = plane(len, wid, mat); return m;
}
async function tapedHolder(t) {   // built in cm; returns { g, photo, strips, slide, W, H }
  const ph = await makePhoto(t.n, { small: true, glint: true }), sc = t.long * .64 / 1.5; ph.scale.setScalar(sc);
  const pw = ph.userData.w * sc, phh = ph.userData.h * sc, g = new THREE.Group(); g.add(ph);
  const lid = Math.max(.3, .12 + pw * .03 + .12);   // the cover over the print sits clear of its bowed edges (bowPrint lifts them by 3% of the width)
  const out = { g, photo: ph, strips: [], slide: 0, W: pw, H: phh };
  if (t.style === 'pouch' || t.style === 'window') {
    const band = t.print ? 3.2 : 0, fr = t.style === 'window' ? 1.3 : 1, W = pw + 2 * fr, H = phh + 2 * fr + band;
    ph.position.set(0, -H / 2 + fr + phh / 2, .12); out.slide = phh + fr + band + .5; out.W = W; out.H = H; out.edge = H / 2;
    g.add(plane(W, H, filmMat(filmTex(W, H, (x, w, h, k) => {
      if (t.style === 'window') { x.fillStyle = '#2a2d31'; x.fillRect(0, 0, w, h); x.clearRect(fr * k, fr * k, w - 2 * fr * k, h - 2 * fr * k); x.fillStyle = 'rgba(255,255,255,.06)'; x.fillRect(fr * k, fr * k, w - 2 * fr * k, h - 2 * fr * k);
        x.fillStyle = '#14161a'; x.beginPath(); x.roundRect(w / 2 - 1.4 * k, .35 * k, 2.8 * k, .55 * k, .25 * k); x.fill(); }
      else { x.fillStyle = 'rgba(255,255,255,.07)'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = .35 * k; x.strokeRect(.2 * k, .2 * k, w - .4 * k, h - .4 * k);
        x.fillStyle = '#f2f0ea'; x.fillRect(0, 0, w, band * k); x.fillStyle = '#b8231c'; x.textAlign = 'center'; x.textBaseline = 'middle'; fitText(x, t.print, w / 2, band * k * .55, band * k * .62, w * .9, 700); }
    }), { roughness: t.style === 'window' ? .35 : .1 }), 0, 0, lid));
  } else if (t.style === 'sleeve' || t.style === 'envelope') {
    const env = t.style === 'envelope', W = pw + (env ? 1.6 : .8), H = phh * (env ? .86 : .7), y0 = -phh / 2 - (env ? .5 : .3);
    out.slide = phh + .8; out.W = W; out.H = phh + .6; out.edge = y0 + H;
    const col = env ? '#e6dac0' : null;
    if (env) { const fl = W * .42; g.add(plane(W, H + fl, std({ map: filmTex(W, H + fl, (x, w, h, k) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, fl * k); x.lineTo(w / 2, 0); x.lineTo(w, fl * k); x.lineTo(w, h); x.lineTo(0, h); x.fill(); speckle(x, w, h, 600, '#7a6a50', .12, 2); }), transparent: true, alphaTest: .5, roughness: .8 }), 0, y0 + (H + fl) / 2, .02)); }
    ph.position.set(0, 0, .12); ph.scale.z = sc * .1;   // pressed flat inside, so the front lies close over it (a gap between the two would show at a low angle)
    g.add(plane(W, H, env ? std({ map: filmTex(W, H, (x, w, h) => { x.fillStyle = col; x.fillRect(0, 0, w, h); speckle(x, w, h, 900, '#7a6a50', .12, 2);
        x.fillStyle = 'rgba(90,70,40,.16)'; x.beginPath(); x.moveTo(0, 0); x.lineTo(w * .5, h * .58); x.lineTo(w, 0); x.lineTo(w, h * .04); x.lineTo(w * .5, h * .64); x.lineTo(0, h * .04); x.fill(); }), roughness: .75 })
      : filmMat(filmTex(W, H, (x, w, h) => { x.fillStyle = 'rgba(236,232,222,.78)'; x.fillRect(0, 0, w, h); speckle(x, w, h, 1500, '#fff', .2, 3); x.fillStyle = 'rgba(255,255,255,.5)'; x.fillRect(0, 0, w, 2); }), { roughness: .6, envMapIntensity: .3 }),
    0, y0 + H / 2, .3));
  } else {
    ph.position.z = .1;
    const k = t.tape, tk = Math.min(1, pw / 12), wid = (k === 'gaffer' ? 3.6 : k === 'washi' ? 1.6 : 2.2) * tk;   // tape in step with the print: a small one gets narrow, short bits
    const spots = k === 'washi' ? [[-1, 1, -.785], [1, 1, .785], [-1, -1, .785], [1, -1, -.785]].map(([sx, sy, r]) => [sx * pw / 2 * .92, sy * phh / 2 * .92, r, 5.5 * tk])
      : [[0, phh / 2, 0, pw * .62], [0, -phh / 2, 0, pw * .62]];
    for (const [x0, y0, r, len] of spots) { const m = tapeStrip(k, len, wid), tz = Math.max(.2, .1 + .03 * pw * Math.min(1, (2 * Math.abs(x0) + len * Math.abs(Math.cos(r))) / pw) ** 2 + .1); m.position.set(x0, y0, tz); m.rotation.z = r + (Math.random() - .5) * .06; /* tz: over the print's bowed edge where it crosses it */ m.userData.z0 = tz; m.userData.r0 = m.rotation.z; m.userData.o0 = m.material.opacity; g.add(m); out.strips.push(m); }
    out.W = pw + 1; out.H = phh + wid;
  }
  return out;
}
async function tapePhotos(L, stage) {
  const slots = TAPED[stage]; if (!slots) return;
  const f = L.floater; f.updateMatrixWorld(true);
  const box = parcelBox(L), c = box.getCenter(V()), size = box.getSize(V()), cm = Math.max(size.x, size.y, size.z) / REAL_CM[stage];
  const solids = []; f.traverse(o => { if (!o.isMesh || o.userData.proxy) return; const m = [].concat(o.material)[0]; if (!m || m.visible === false || (m.transparent && m.opacity === 0)) return;
    for (let p = o; p && p !== f; p = p.parent) if (!p.visible || p === L.anchor) return; solids.push(o); });
  L.solids = solids; L.taped = [];
  const rc = new THREE.Raycaster(), ab = v => V(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z));
  // only the triangles that can lie under a print: every ray of its grid then tests those few, not every triangle of the parcel.
  // Exact: the same triangles with the same materials (so the same sides) and draw ranges as the meshes themselves
  const crop = (P, U, V_, N, u0, u1, v0, v1, n0, n1) => {
    const cs = []; for (const a of [u0, u1]) for (const b of [v0, v1]) for (const e of [n0, n1]) cs.push(P.clone().addScaledVector(U, a).addScaledVector(V_, b).addScaledVector(N, e));
    const out = [], M = new THREE.Matrix4(), q = V();
    for (const o of solids) {
      const g = o.geometry, pos = g.attributes.position;
      if (o.isInstancedMesh || o.isSkinnedMesh || o.morphTargetInfluences || !pos) { out.push(o); continue; }
      M.copy(o.matrixWorld).invert().multiply(f.matrixWorld);
      const bx = new THREE.Box3(); cs.forEach(c_ => bx.expandByPoint(q.copy(c_).applyMatrix4(M))); bx.expandByScalar(1e-4);
      if (!g.boundingBox) g.computeBoundingBox(); if (!g.boundingBox.intersectsBox(bx)) continue;
      if (!g.boundingSphere) g.computeBoundingSphere();
      const idx = g.index, count = idx ? idx.count : pos.count, dr = g.drawRange, arr = Array.isArray(o.material);
      const groups = arr ? g.groups : [{ start: 0, count: Infinity, materialIndex: -1 }];
      for (const gr of groups) {
        const mat = arr ? o.material[gr.materialIndex] : o.material; if (!mat) continue;
        const st = Math.max(gr.start, dr.start), en = Math.min(count, gr.start + gr.count, dr.start + dr.count), sel = [];
        for (let i = st; i < en; i += 3) {   // as three walks them
          const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c_ = idx ? idx.getX(i + 2) : i + 2;
          const x0 = pos.getX(a), x1 = pos.getX(b), x2 = pos.getX(c_); if (Math.max(x0, x1, x2) < bx.min.x || Math.min(x0, x1, x2) > bx.max.x) continue;
          const y0 = pos.getY(a), y1 = pos.getY(b), y2 = pos.getY(c_); if (Math.max(y0, y1, y2) < bx.min.y || Math.min(y0, y1, y2) > bx.max.y) continue;
          const z0 = pos.getZ(a), z1 = pos.getZ(b), z2 = pos.getZ(c_); if (Math.max(z0, z1, z2) < bx.min.z || Math.min(z0, z1, z2) > bx.max.z) continue;
          sel.push(a, b, c_);
        }
        if (!sel.length) continue;
        const tg = new THREE.BufferGeometry(); tg.setAttribute('position', pos); tg.setIndex(sel); tg.boundingSphere = g.boundingSphere; tg.boundingBox = g.boundingBox;
        const tm = new THREE.Mesh(tg, mat); tm.matrixWorld.copy(o.matrixWorld); tm.matrixAutoUpdate = false; tm.layers.mask = o.layers.mask; tm.userData.crop = true; out.push(tm);
      }
    }
    return out;
  };
  for (const t of slots) {
    const h = await tapedHolder(t); Object.assign(t, h);
    t.rot ??= ((t.n * 37 % 17) / 16 - .5) * .08;   // a slight turn of its own, the same every time
    { // its outline in cm, as it lies on the face (turned by rot), and for a print that slides out, the strip it slides over too
      h.g.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(h.g), cr = Math.cos(t.rot), sr = Math.sin(t.rot);
      const turn = (x, y) => [x * cr - y * sr, x * sr + y * cr], box = pts => { const us = pts.map(q => q[0]), vs = pts.map(q => q[1]); return [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)]; };
      const corners = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => turn(x, y));
      t.foot = box(corners(bb.min.x, bb.max.x, bb.min.y, bb.max.y));
      const pw = h.photo.userData.w * h.photo.scale.x, ph = h.photo.userData.h * h.photo.scale.y, py = h.photo.position.y;
      t.sweep = h.slide ? box([...corners(bb.min.x, bb.max.x, bb.min.y, bb.max.y), ...corners(-pw / 2, pw / 2, py - ph / 2 + h.slide, py + ph / 2 + h.slide)]) : t.foot; }
    const seat = (uF, vF, step = 12, face = t.face) => {   // where it goes on its face: inside the face with a margin, and lifted onto the highest point under it
      const [n, u, v] = FACES[face], hu = ab(u).dot(size) / 2, hv = ab(v).dot(size) / 2, mg = 1.5;
      const [u0, u1, v0, v1] = t.foot.map(x => x * cm);
      const lim = (x, lo, hi) => lo > hi ? (lo + hi) / 2 : clamp(x, lo, hi);
      const du = lim(uF * hu, -hu + mg * cm - u0, hu - mg * cm - u1), dv = lim(vF * hv, -hv + mg * cm - v0, hv - mg * cm - v1);
      const p = c.clone().addScaledVector(u, du).addScaledVector(v, dv);
      let top = -Infinity, low = Infinity, miss = 0; const hs = [];
      const na = clamp(Math.ceil((u1 - u0) / cm / 1.2), 4, step), nb = clamp(Math.ceil((v1 - v0) / cm / 1.2), 4, step);   // about every 1.2 cm under it
      const hn = ab(n).dot(size) / 2 + 2, near = crop(p, u, v, n, u0, u1, v0, v1, -hn - 1, hn + 1);
      const org = (a, b) => p.clone().addScaledVector(n, ab(n).dot(size) / 2 + 2).addScaledVector(u, u0 + (u1 - u0) * a / na).addScaledVector(v, v0 + (v1 - v0) * b / nb);
      // the grid of rays straight down onto it: each cropped triangle is tried only against the rays over it (in the parcel's space,
      // with the raycaster's own sides and maths); a mesh crop could not cut goes through the raycaster, ray by ray
      const best = new Float64Array((na + 1) * (nb + 1)).fill(-Infinity), fb = [], ray = new THREE.Ray(), dn = n.clone().negate(), A = V(), B = V(), C = V(), hit = V();
      const fInv = f.matrixWorld.clone().invert(), M = new THREE.Matrix4(), pu = p.dot(u), pv = p.dot(v), su = na / (u1 - u0), sv = nb / (v1 - v0);
      for (const m of near) {
        if (!m.userData.crop) { fb.push(m); continue; } if (!rc.layers.test(m.layers)) continue;
        M.multiplyMatrices(fInv, m.matrixWorld); const pos = m.geometry.attributes.position, ix = m.geometry.index.array, side = m.material.side;
        for (let i = 0; i < ix.length; i += 3) {
          A.fromBufferAttribute(pos, ix[i]).applyMatrix4(M); B.fromBufferAttribute(pos, ix[i + 1]).applyMatrix4(M); C.fromBufferAttribute(pos, ix[i + 2]).applyMatrix4(M);
          const ua = A.dot(u) - pu, ub = B.dot(u) - pu, uc = C.dot(u) - pu, va = A.dot(v) - pv, vb = B.dot(v) - pv, vc = C.dot(v) - pv;
          const a0 = Math.max(0, Math.floor((Math.min(ua, ub, uc) - u0) * su)), a1 = Math.min(na, Math.ceil((Math.max(ua, ub, uc) - u0) * su));
          const b0 = Math.max(0, Math.floor((Math.min(va, vb, vc) - v0) * sv)), b1 = Math.min(nb, Math.ceil((Math.max(va, vb, vc) - v0) * sv));
          for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) {
            ray.set(org(a, b), dn);
            const r = side === THREE.BackSide ? ray.intersectTriangle(C, B, A, true, hit) : ray.intersectTriangle(A, B, C, side === THREE.FrontSide, hit);
            if (r) { const k_ = a * (nb + 1) + b, hd = hit.dot(n); if (hd > best[k_]) best[k_] = hd; }
          }
        }
      }
      for (let a = 0; a <= na; a++) for (let b = 0; b <= nb; b++) {
        const k_ = a * (nb + 1) + b;
        if (fb.length) { rc.set(f.localToWorld(org(a, b)), dn.clone().transformDirection(f.matrixWorld)); const hq = rc.intersectObjects(fb, false)[0];
          if (hq) best[k_] = Math.max(best[k_], f.worldToLocal(hq.point.clone()).dot(n)); }
        const hd = best[k_]; if (hd === -Infinity) { miss++; continue; } hs.push(hd); top = Math.max(top, hd); low = Math.min(low, hd); }
      if (top > -Infinity) p.addScaledVector(n, top - p.dot(n)); else p.addScaledVector(n, ab(n).dot(size) / 2 + c.dot(n) - p.dot(n));
      return { p, n, u, v, rise: (top - low) / cm, miss, sup: hs.filter(x => top - x < cm * .35).length / Math.max(1, hs.length) };   // sup: share of it resting on something   // rise: how far, in cm, the lowest point under it is below where it sits
    };
    L.seat = L.seat || {}; L.seat[t.n] = seat;
    const { p, n, u, v } = seat(t.u, t.v);
    h.g.scale.setScalar(cm); h.g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(u, v, n)); h.g.rotateZ(t.rot);
    h.g.traverse(o => { if (!o.isMesh) return; o.renderOrder = 2; [].concat(o.material).forEach(m => { m.polygonOffset = true; m.polygonOffsetFactor = Math.min(m.polygonOffsetFactor, -6); m.polygonOffsetUnits = Math.min(m.polygonOffsetUnits, -6); }); });   // over the stencils sprayed on the same face, never under them
    h.g.position.copy(p).addScaledVector(n, cm * .05); f.add(h.g); h.g.visible = false; (L.tapedAll ||= []).push(t);   // shown once it is out of the parcel round it, or it pokes through that one's floor
    const hit_ = plane(h.W + 1, h.H + 1, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), 0, 0, .5);
    hit_.userData.proxy = true; hit_.userData.taped = t; h.g.add(hit_); t.hit = hit_;
    L.taped.push(t);
    if (t.tut) {   // the first one teaches it: the finger and the hint point at it until she takes it or starts on the parcel
      L.tutorial = t; L.hint0 = L.hint; L.hint = 'Take the photo'; const g0 = L.gesture;
      L.gesture = () => !t.done ? { a: hit_.getWorldPosition(V()) } : g0 && g0();
    }
  }
}
function endTutorial(L) { const t = L && L.tutorial; if (!t || t.done) return; t.done = true; L.hint = L.hint0; if (current === L) setHint(L.hint); }
async function takeTaped(t) {
  const L = current; if (!L || !L.taped || !L.taped.includes(t) || insp || transitioning) return;
  L.taped = L.taped.filter(x => x !== t); sheenOff(t.photo.userData.frontM); endTutorial(L); lastInteract = performance.now();
  const fullP = makePhoto(t.n);   // the full print loads while this one comes off
  haptic(8);
  if (t.strips.length) { SFX.crinkle(.35, .22); await tween(380, k => t.strips.forEach((s, i) => { s.position.z = s.userData.z0 + k * 3; s.rotation.z = s.userData.r0 + k * (i % 2 ? .7 : -.7); s.material.opacity = s.userData.o0 * (1 - k); }), ease.out); t.strips.forEach(s => s.visible = false); }
  else {   // it slides out of the sleeve's mouth; the part already out curls away from the parcel, and springs flat once it is free
    SFX.crinkle(.5, .16); const ph = t.photo, geo = ph.children[0].geometry, pos = geo.attributes.position, p0 = Float32Array.from(pos.array), y0 = ph.position.y, C = .26 / ph.userData.h;
    const z0 = ph.position.z, bend = c => { const edge = (t.edge - ph.position.y) / ph.scale.y;   // only the part past the mouth curls
      for (let i = 0; i < pos.count; i++) { const d = Math.max(0, p0[i * 3 + 1] - edge); pos.setZ(i, p0[i * 3 + 2] + c * d * d * ph.scale.x / ph.scale.z); }
      pos.needsUpdate = true; geo.computeVertexNormals(); };
    // it stays in the sleeve's plane until it is clear of the mouth, then lifts off and springs flat
    await tween(720, k => { ph.position.y = y0 + k * t.slide; bend(C * smooth(0, .4, k)); }, ease.inOut);
    await tween(280, k => { ph.position.z = z0 + k * 4; bend(C * (1 - k)); }, ease.out);
  }
  const full = await fullP;
  t.photo.updateMatrixWorld(true); t.photo.matrixWorld.decompose(full.position, full.quaternion, full.scale);
  scene.add(full); t.photo.visible = false; t.hit.removeFromParent();
  { const ms = []; t.g.traverse(o => { if (o.isMesh && o.visible) [].concat(o.material).forEach(m => { m.transparent = true; m.needsUpdate = true; ms.push([m, m.opacity]); }); });
    tween(350, k => ms.forEach(([m, o0]) => m.opacity = o0 * (1 - k))).then(() => t.g.removeFromParent()); }
  await inspect(full, photoMeta(t.n));
  collect(t.n); disposePhoto(full);
}
function collect(n) {
  if (collected.has(n)) return;
  collected.add(n); updateAlbumCount();
  const b = document.getElementById('album-btn'); b.classList.remove('pulse'); void b.offsetWidth; b.classList.add('pulse');
}
function updateAlbumCount() { document.getElementById('album-count').textContent = `${collected.size}/${TOTAL}`; }
updateAlbumCount();
function viewHeightAt(d) { return 2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2); }
function viewWidthAt(d) { return viewHeightAt(d) * camera.aspect; }

// ---------------------------------------------------------------- inspect (Silent Hill style)
const darkMat = new THREE.MeshBasicMaterial({ color: 0x050607, transparent: true, opacity: 0, depthWrite: false });
const dark = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), darkMat); dark.frustumCulled = false;
dark.material.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', 'vec4 mvPosition = vec4(position,1.0); gl_Position = vec4(position.xy, 0.999, 1.0);'); };
inspectScene.add(dark);
let insp = null;
const elInspect = document.getElementById('inspect');
function inspect(obj, meta) {
  return new Promise(async res => {
    if (obj.parent) inspectScene.attach(obj); else inspectScene.add(obj);
    const d = 1.9;
    const fit = Math.min(viewHeightAt(d) * .62 / obj.userData.h, viewWidthAt(d) * .82 / obj.userData.w)
    const fwd = V(0, 0, -1).applyQuaternion(camera.quaternion);
    const target = camera.position.clone().addScaledVector(fwd, d);
    const p0 = obj.position.clone(), s0 = obj.scale.x, q0 = obj.quaternion.clone(), q1 = camera.quaternion.clone();
    document.getElementById('inspect-title').textContent = meta.title; document.getElementById('inspect-sub').textContent = meta.sub;
    document.body.classList.add('inspecting'); elInspect.classList.remove('hidden'); document.getElementById('hud').classList.add('hidden');
    SFX.paperUp();
    await tween(600, k => { obj.position.lerpVectors(p0, target, k); obj.scale.setScalar(lerp(s0, fit, k)); obj.quaternion.slerpQuaternions(q0, q1, k); darkMat.opacity = k * .86; }, ease.out);
    // spin: one full slow turn, easing out; the frame loop keeps SPIN_K of the speed each frame (93% after a drag), so a start of
    // 2pi x (1 - k) / k (it is cut before the first step) adds up to exactly one turn and it settles facing her. A touch catches it like any drag.
    const SPIN_K = .978;
    insp = { obj, fit, zoom: 1, damp: meta.spin ? SPIN_K : .93, vel: { x: meta.spin ? Math.PI * 2 * (1 - SPIN_K) / SPIN_K : 0, y: 0 }, res };
    insp.close = async () => {
      if (!insp) return; const me = insp; insp = null;
      elInspect.classList.add('hidden');   // the overlay goes first, then the HUD comes back (style.css times both)
      setTimeout(() => { if (!elInspect.classList.contains('hidden')) return; document.body.classList.remove('inspecting'); document.getElementById('hud').classList.remove('hidden'); }, 150);
      SFX.paperAway();
      const r = document.getElementById('album-btn').getBoundingClientRect();
      const ndc = V((r.left + r.width / 2) / innerWidth * 2 - 1, -((r.top + r.height / 2) / innerHeight * 2 - 1), .5);
      const dest = meta.noAlbum ? obj.position.clone() : ndc.unproject(camera).sub(camera.position).normalize().multiplyScalar(d).add(camera.position);
      const pp = obj.position.clone(), ss = obj.scale.x, qq = obj.quaternion.clone();
      await tween(550, k => { obj.position.lerpVectors(pp, dest, k); obj.scale.setScalar(lerp(ss, ss * .06, k)); obj.quaternion.slerpQuaternions(qq, camera.quaternion, k); darkMat.opacity = (1 - k) * .86; }, ease.in);
      inspectScene.remove(obj); SFX.paperIn();
      me.res();
    };
    if (AUTO) setTimeout(() => insp && insp.close(), 400);
  });
}
document.getElementById('inspect-close').addEventListener('click', () => insp && insp.close());

// ---------------------------------------------------------------- album
const elAlbum = document.getElementById('album');
function openAlbum() {
  if (insp || !started) return;
  const grid = document.getElementById('album-grid'); grid.innerHTML = '';
  document.getElementById('album-head-count').textContent = `${collected.size}/${TOTAL}`;
  for (const i of SEQ) {
    const s = document.createElement('div'); s.className = 'slot' + (collected.has(i) ? ' have' : '');
    if (collected.has(i)) { const im = document.createElement('img'); im.src = preURL(PHOTOS[i].thumb); im.style.setProperty('--r', ((i * 37) % 9 - 4) + 'deg'); s.appendChild(im);
      s.onclick = async () => { closeAlbum(); const ph = await makePhoto(i); const fwd = V(0, 0, -1).applyQuaternion(camera.quaternion); ph.position.copy(camera.position).addScaledVector(fwd, 3); ph.scale.setScalar(.1); ph.quaternion.copy(camera.quaternion); await inspect(ph, photoMeta(i)); disposePhoto(ph); };
    } else s.textContent = 'NOT FOUND';
    const n = document.createElement('div'); n.className = 'n'; n.textContent = 'NO. ' + pad2(NO(i)); s.appendChild(n);
    grid.appendChild(s);
  }
  elAlbum.classList.remove('hidden'); SFX.crinkle(.3, .15);
}
function closeAlbum() { elAlbum.classList.add('hidden'); }
document.getElementById('album-btn').addEventListener('click', openAlbum);
document.getElementById('album-close').addEventListener('click', closeAlbum);

// ---------------------------------------------------------------- input
const raycaster = new THREE.Raycaster();
const pointers = new Map();
let active = null, freeDrag = null, pinch0 = null, tapTake = null;
function ndcOf(ev) { return new THREE.Vector2(ev.clientX / innerWidth * 2 - 1, -(ev.clientY / innerHeight) * 2 + 1); }
function rayFrom(ev) { raycaster.setFromCamera(ndcOf(ev), camera); return raycaster; }
canvas.addEventListener('pointerdown', ev => {
  canvas.setPointerCapture(ev.pointerId); pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  lastInteract = performance.now();
  if (!started) return;
  if (insp) {
    insp.damp = .93;   // her own drags slow down at the normal rate
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch0 = { d: Math.hypot(a.x - b.x, a.y - b.y), z: insp.zoom }; }
    return;
  }
  if (!current || transitioning) return;
  const rc = rayFrom(ev);
  const hits = rc.intersectObjects(current.interactive, false);
  // a taped print is taken on a tap, if no part of the parcel is in front of it; a drag that starts on it still turns the parcel
  const th = current.taped && current.taped.length ? rc.intersectObjects(current.taped.map(t => t.hit), false)[0] : null;
  const wall = th && rc.intersectObjects(current.solids, false)[0];
  if (th && !(wall && wall.distance < th.distance - .002) && !(hits.length && hits[0].distance < th.distance)) tapTake = { t: th.object.userData.taped, x: ev.clientX, y: ev.clientY };
  else if (hits.length && hits[0].object.userData.down) { endTutorial(current); active = hits[0].object; active.userData.down(hits[0], ev, rc); return; }
  freeDrag = { x: ev.clientX, y: ev.clientY, y0: current.userYaw, p0: current.userPitch };
  // turning the whole parcel from a close-up (the suitcase lock): back out to its normal view first; wide frames (the record) stay
  if (current.frame && !current.relaxing) {
    const L = current, close = viewPose(L).pos.length(), fr = L.frame; L.frame = null; const wide = viewPose(L).pos.length(); L.frame = fr;
    if (close < wide * .85) { L.relaxing = true; camToFrame(L, null, 600).then(() => L.relaxing = false); }
  }
});
canvas.addEventListener('pointermove', ev => {
  const prev = pointers.get(ev.pointerId); if (!prev) return;
  const dx = ev.clientX - prev.x, dy = ev.clientY - prev.y; prev.x = ev.clientX; prev.y = ev.clientY;
  if (pointers.size) lastInteract = performance.now();
  if (insp) {
    if (pointers.size >= 2 && pinch0) { const [a, b] = [...pointers.values()]; insp.zoom = clamp(pinch0.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch0.d, .6, 2.6); return; }
    insp.vel.x = dx * .012; insp.vel.y = dy * .012; rotInspect(insp.vel.x, insp.vel.y); return;
  }
  if (active) { const rc = rayFrom(ev); const h = rc.intersectObject(active, false)[0]; active.userData.move && active.userData.move(h || null, ev, rc); return; }
  // a turn stays where she leaves it, so a side or the underside can hold the next step
  if (freeDrag && current) { current.userYaw = freeDrag.y0 + (ev.clientX - freeDrag.x) * .006; current.userPitch = clamp(freeDrag.p0 + (ev.clientY - freeDrag.y) * .006, -1.4, 1.4); }
});
function endPointer(ev) {
  pointers.delete(ev.pointerId); if (pointers.size < 2) pinch0 = null;
  if (active) { active.userData.up && active.userData.up(ev); active = null; }
  if (tapTake && ev.type === 'pointerup' && Math.hypot(ev.clientX - tapTake.x, ev.clientY - tapTake.y) < 12) takeTaped(tapTake.t);
  tapTake = null; freeDrag = null;
}
canvas.addEventListener('pointerup', endPointer); canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', ev => { if (insp) { ev.preventDefault(); insp.zoom = clamp(insp.zoom * Math.exp(-ev.deltaY * .0015), .6, 2.6); } }, { passive: false });
function rotInspect(ax, ay) {
  const o = insp.obj; const up = V(0, 1, 0).applyQuaternion(camera.quaternion), right = V(1, 0, 0).applyQuaternion(camera.quaternion);
  o.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(up, ax)).premultiply(new THREE.Quaternion().setFromAxisAngle(right, ay));
}

// ---------------------------------------------------------------- HUD
const hintEl = document.getElementById('hint'), hintText = document.getElementById('hint-text');
// the written hint stays hidden for the first 10 s of each step: she gets to work it out first (the finger hint still helps)
const HINT_DELAY = 10000; let hintTimer = 0, hintWant = '';
function setHint(t) {
  if (!t) { hintWant = ''; clearTimeout(hintTimer); hintEl.classList.add('off'); return; }
  if (t === hintWant) return;   // same step: keep the clock running
  hintWant = t; clearTimeout(hintTimer); hintEl.classList.add('off');
  hintTimer = setTimeout(() => {
    if (hintWant !== t) return;
    hintText.textContent = t; hintEl.classList.remove('off');
    hintEl.classList.remove('new'); void hintEl.offsetWidth; hintEl.classList.add('new');   // the dot pings once per new instruction
  }, AUTO ? 0 : HINT_DELAY);
}
// cargo weight left at each stage (container ... record), kg
const WEIGHTS = [2300, 85, 24.6, 9.8, 6.1, 4.6, 2.0, 1.4];
const fmtKg = v => v.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const titleCase = s => s.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());
let kgShown = null, kgRaf = 0, cardTimer = 0;
function setOrder(i, L) {
  const n = makers.length, pad = v => String(v).padStart(2, '0');
  document.getElementById('order-n').innerHTML = `<small>ORDER</small>${pad(i + 1)}<i>/${pad(n)}</i>`;
  // the title names where the cargo is now, not what it is
  const st = STOPS[STOP_OF[i]], moved = i === 0 || STOP_OF[i] !== STOP_OF[i - 1];
  document.getElementById('order-title').textContent = st.t;
  document.getElementById('order-place').textContent = st.r;
  document.getElementById('order-bar').innerHTML = Array.from({ length: n }, (_, k) => `<i class="${k < i ? 'on' : k === i ? 'now' : ''}"></i>`).join('');
  // weight counts down to the new layer's figure
  const kgEl = document.getElementById('order-kg'), to = WEIGHTS[i] ?? WEIGHTS[WEIGHTS.length - 1], from = kgShown ?? to; kgShown = to;
  cancelAnimationFrame(kgRaf); const t0 = performance.now();
  if (from !== to) { kgEl.classList.remove('drop'); void kgEl.offsetWidth; kgEl.classList.add('drop'); }
  const step = now => { const k = clamp((now - t0) / 1100, 0, 1), e = 1 - Math.pow(1 - k, 3); kgEl.textContent = fmtKg(from + (to - from) * e); if (k < 1) kgRaf = requestAnimationFrame(step); };
  kgRaf = requestAnimationFrame(step);
  // name card, as the game introduces a chapter: only when the cargo reaches a new place
  if (!moved) return;
  const card = document.getElementById('card'); clearTimeout(cardTimer);
  document.getElementById('card-t').textContent = st.t;
  document.getElementById('card-s').textContent = st.r;
  card.classList.add('on'); cardTimer = setTimeout(() => card.classList.remove('on'), 2600);
}

// ---------------------------------------------------------------- the dive: the opened layer whooshes away, the camera follows the contents
const showTaped = L => (L.tapedAll || []).forEach(t => { if (t.g.parent) t.g.visible = true; });
function setOpacity(L, o) {
  L.root.traverse(m => {
    if (!m.isMesh) return;
    const ms = Array.isArray(m.material) ? m.material : [m.material];
    // once everything is see-through it is all drawn in one pass, sorted by distance: the decals that were see-through all along
    // (stencils, labels) keep drawing after the solid parts they sit on, or the wall behind them paints over them
    if (m.userData.r0 === undefined) { m.userData.r0 = m.renderOrder; if (ms.some(mt => mt.transparent && mt.userData.o0 === undefined)) m.renderOrder += 10; }
    ms.forEach(mt => { if (mt.userData.o0 === undefined) { mt.userData.o0 = mt.opacity; mt.transparent = true; mt.depthWrite = true; } mt.opacity = mt.userData.o0 * o; });
    if (m.userData.v0 === undefined) m.userData.v0 = m.visible;   // things hidden on purpose (peeled tape, the model's own tape) stay hidden
    m.visible = m.userData.v0 && o > .01;
  });
}
async function dive(cur, next) {
  transitioning = true; gestureFn = null;
  scene.attach(next.root);                       // contents leave the parent's frame
  const p = V(), q = new THREE.Quaternion(), s = V(); next.root.matrixWorld.decompose(p, q, s);
  const { pos, quat } = viewPose(next);
  const camPos1 = pos.clone().multiplyScalar(s.x).applyQuaternion(q).add(p);
  const camQuat1 = q.clone().multiply(quat);
  const p0 = camera.position.clone(), q0 = camera.quaternion.clone();
  // the parent accelerates away along its exit direction, tumbling a little, fading only once it's well on its way
  const dir = cur.exitDir.clone().normalize().applyQuaternion(cur.floater.getWorldQuaternion(new THREE.Quaternion()));
  let acc = cur.radius * 5; const spin = V((Math.random() - .5) * .6, (Math.random() - .5) * .6, (Math.random() - .5) * .4);
  let age = 0; cur.shadow.visible = false;
  SFX.whoosh(1.3, .4, 140, 1100); setTimeout(() => SFX.whoosh(1.2, .22, 200, 700), 250);
  const away = dt => {
    age += dt; cur.root.position.addScaledVector(dir, acc * age * dt);
    cur.root.rotation.x += spin.x * dt * age * 2; cur.root.rotation.y += spin.y * dt * age * 2; cur.root.rotation.z += spin.z * dt * age * 2;
    setOpacity(cur, 1 - smooth(.55, 1.45, age));
    if (age > 1.5) { updaters.delete(away); scene.remove(cur.root); }
  };
  updaters.add(away);
  await tween(1700, k => {
    camera.position.lerpVectors(p0, camPos1, k); camera.quaternion.slerpQuaternions(q0, camQuat1, k);
    next.floater.rotation.y = next.yaw * k;
  }, ease.inOut);
  // rebase: make the contents the new origin; move everything else by the same transform so nothing jumps
  const inv = next.root.matrixWorld.clone().invert();
  if (cur.root.parent) { cur.root.updateMatrixWorld(); cur.root.matrixWorld.premultiply(inv); cur.root.matrixWorld.decompose(cur.root.position, cur.root.quaternion, cur.root.scale); dir.transformDirection(inv); acc /= s.x; }
  rebaseParticles(fine, inv); rebaseParticles(chunky, inv);
  next.root.position.set(0, 0, 0); next.root.quaternion.identity(); next.root.scale.set(1, 1, 1);
  camera.position.copy(pos); camera.quaternion.copy(quat);
  transitioning = false;
}

// ---------------------------------------------------------------- main flow
const makers = [makeContainer, makeCrate, makeCase, makeSuitcase, makeCardboard, makeGift, makeMailer, makeRecord];
// where the cargo is while each parcel is open (map.js): the container in Austin, the crate in Ontario, the cargo case in
// Frankfurt; everything from the suitcase in is opened in Milano
const STOP_OF = [0, 1, 2, 3, 3, 3, 3, 3];
let routeMap = null, routeMapP = null;
let started = false, orderTaken = null, takeOrder = null, waiting = null;   // waiting: the first parcel, floating behind the order page before it is current
// each parcel is built once, ahead of its turn: shadows set, its shaders compiled and its textures sent to the GPU, so its first frame does not stall
const builtP = [], parking = new THREE.Group(); parking.visible = false; scene.add(parking);   // built parcels wait here, hidden: their sims stop once a parcel has no parent
// a parcel fades out by turning its materials see-through; solid ones must not pick up their textures' alpha then
// (the cases' textures carry some, and the crate's neighbours went half invisible as it left)
function opaqueAlpha(m) {
  if (m.userData.oa || m.transparent || m.alphaTest > 0 || !m.map || !('opacity' in m)) return; m.userData.oa = true;
  const pb = m.onBeforeCompile, k0 = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => { pb.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n\tdiffuseColor.a = opacity;'); };
  m.customProgramCacheKey = () => k0 + '|oa';
}
function build(i) {
  let tm = 0; const PT = [];
  return builtP[i] ||= Promise.resolve().then(() => { tm = performance.now(); return makers[i](); }).then(L => Promise.resolve(L.ready).then(() => tapePhotos(L, i)).then(() => L)).then(L => {
    PT.push(['make', performance.now() - tm]); return nextFrame().then(() => L); }).then(async L => { let tq = performance.now(); const lap = n => { const t = performance.now(); PT.push([n, t - tq]); tq = t; };
    if (!L.root.parent) parking.add(L.root);
    L.root.traverse(o => { if (o.isMesh) [].concat(o.material).forEach(m => { opaqueAlpha(m);
      if (m.side === THREE.DoubleSide && (!m.depthWrite || o.geometry.type === 'PlaneGeometry')) m.forceSinglePass = true; }); });   // see-through and two-sided: one draw (three draws back then front, and rebuilds the material twice a frame); same look for a flat sheet or one that writes no depth
    if (i < makers.length - 1) shadowify(L.root);   // the record keeps its own lighting
    const hid = []; L.root.traverse(o => { if (!o.visible) { hid.push(o); o.visible = true; } });   // parts shown later (a lid's inside, the glue) compile too
    try {
      lap('prep'); const had = new Set(renderer.info.programs); renderer.compile(L.root, camera, scene); lap('compile');
      // and the variants it will need later: see-through while it fades away in the dive, soft shadows for the record
      const ms = new Set(); L.root.traverse(o => { if (o.isMesh) [].concat(o.material).forEach(m => ms.add(m)); });
      const was = [...ms].map(m => m.transparent);
      if (i === makers.length - 1) { renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.compile(L.root, camera, scene); renderer.shadowMap.type = THREE.PCFShadowMap; }
      else { ms.forEach(m => m.transparent = true); renderer.compile(L.root, camera, scene); }
      [...ms].forEach((m, j) => { m.transparent = was[j]; m.needsUpdate = true; }); lap('compile2');
      const mine = renderer.info.programs.filter(pg => !had.has(pg));
      // the driver links them on its own threads where it can: the terminal waits for that before its draw (which would otherwise block the page), and meanwhile builds the next
      L.linked = async () => { for (let w = 0; w < 400 && !mine.every(pg => pg.isReady()); w++) await wait(10); };
    } catch (e) { console.warn('compile', e); }
    hid.forEach(o => o.visible = false);
    const seen = new Set(); L.root.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'bumpMap', 'alphaMap', 'emissiveMap', 'aoMap'])
      if (m[k] && !seen.has(m[k]) && m[k].image) { seen.add(m[k]); renderer.initTexture(m[k]); } });
    lap('tex');
    if (Q.has('perf')) console.log('perf split', i, PT.map(([n, t]) => n + ' ' + Math.round(t)).join(', '));
    return L; });
}
async function run(startAt = 0) {
  started = true;
  document.getElementById('hud').classList.remove('hidden');
  await PRE.fetched; routeMap = await routeMapP; if (routeMap && !orderTaken) routeMap.show(STOP_OF[startAt]);
  if (!termReady) warmPhotos().catch(e => console.warn('warm photos', e));   // straight in, past the terminal
  let cur = await build(startAt); scene.add(cur.root); waiting = cur; placeCamera(cur); setBackdrop(startAt, true); coverN = 0;
  for (let i = startAt; i < makers.length; i++) {
    const tb = performance.now(); const next = makers[i + 1] ? await build(i + 1) : null; if (Q.has('perf')) console.log('perf build', i + 1, Math.round(performance.now() - tb));
    if (next) { cur.anchor.add(next.root); cur.anchor.visible = false; }
    if (orderTaken && i === startAt) { (async () => { for (let k = i + 2; k < makers.length; k++) { await wait(150); await build(k); } })(); await orderTaken; }   // built and drawn once behind the order page's map, while she reads; the map folds into its tile when she takes it
    showTaped(cur); current = cur; waiting = null; cur.active = true; setOrder(i, cur); sheenStep.value = sheenT.value;
    cur.onEnter && cur.onEnter();
    const sm = cur.shadow.material; tween(800, k => sm.opacity = k);
    await wait(400); setHint(cur.hint);
    gestureFn = cur.gesture || null; lastInteract = performance.now();
    if (AUTO) setTimeout(() => cur.autoOpen(), 600);
    await cur.opened;
    gestureFn = null;
    if (cur.taped) { cur.taped.forEach(t => sheenOff(t.photo.userData.frontM)); cur.taped = []; }   // prints left on it go with it
    if (!next) break;
    await wait(300);
    for (const n of DROPS[i] || []) await dropPhoto(n, cur.anchor.getWorldPosition(V()));
    if (i === makers.length - 2) { setHint(''); await wait(400); await deliverReport(); await showResults(); await wait(300); }   // the last parcel is open: the delivery is reported first, then the results   // the last parcel is open: the results, then what was in it
    cur.active = false;
    // a new place: the opened parcel flies the leg first (the route tile opens over the screen and the place changes under it);
    // only then, at the new stop, is what was inside taken out
    if (routeMap && STOP_OF[i + 1] !== STOP_OF[i]) { setHint(''); await routeMap.fly(STOP_OF[i], () => { setBackdrop(i + 1, true); const st = STOPS[STOP_OF[i + 1]]; document.getElementById('order-title').textContent = st.t; document.getElementById('order-place').textContent = st.r; }).catch(e => console.warn('route', e)); await wait(300); }
    await cur.anchorReveal(); if (next) showTaped(next);
    setBackdrop(i + 1); await dive(cur, next);
    cur = next;
  }
  current = cur; setHint('');
  await wait(2600);
  document.getElementById('end-btns').classList.remove('hidden'); setHint('Tap a disc');
}
// Deliver and Report, as the game's terminal does it: the order with its real figures, the cargo (unnamed), hold to deliver, then Are you sure
let orderT0 = null;
const dvEl = document.getElementById('deliver'), dvGo = document.getElementById('dv-go'), dvAsk = document.getElementById('dv-ask');
function deliverReport() {
  return new Promise(res => {
    const s = Math.round((performance.now() - (orderT0 ?? 0)) / 1000), p = v => String(v).padStart(2, '0');
    document.getElementById('dv-time').textContent = `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
    document.getElementById('dv-photos').textContent = `${collected.size}/${TOTAL}`;
    const art = dvEl.querySelector('.dv-art'); if (!art.firstChild) art.appendChild(odEl.querySelector('.od-artf').cloneNode(true));
    document.body.classList.add('report'); dvEl.classList.remove('hidden'); dvAsk.classList.add('hidden'); uiSnd('sweep', .45); menuAudio(true);
    stagger([...dvEl.querySelectorAll('.dv > *')], 60, 200);
    let t0 = 0, raf = 0; const fill = dvGo.querySelector('.od-fill');
    const down = e => { if (t0 || !dvAsk.classList.contains('hidden')) return; e.preventDefault(); try { dvGo.setPointerCapture(e.pointerId); } catch (x) {} uiSnd('move', .3); fill.style.transition = 'none'; t0 = performance.now();
      const f = now => { const k = Math.min(1, (now - t0) / GO_HOLD); fill.style.transform = `scaleX(${k})`; if (k < 1) raf = requestAnimationFrame(f); else held(); }; raf = requestAnimationFrame(f); };
    const up = () => { if (!t0) return; cancelAnimationFrame(raf); t0 = 0; fill.style.transition = 'transform .2s'; fill.style.transform = 'scaleX(0)'; };
    const held = () => { t0 = 0; dvGo.classList.add('press'); uiSnd('select', .55); if (navigator.vibrate) navigator.vibrate(12);
      setTimeout(() => { dvGo.classList.remove('press'); fill.style.transition = 'none'; fill.style.transform = 'scaleX(0)'; dvAsk.classList.remove('hidden'); stagger([...dvAsk.querySelectorAll('.dv-q > *')], 50, 0); }, 450); };
    const yes = () => { uiSnd('accept', .55); if (navigator.vibrate) navigator.vibrate(12); done(); };
    const no = () => { uiSnd('move', .35); dvAsk.classList.add('hidden'); };
    const done = () => { dvGo.removeEventListener('pointerdown', down); ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => dvGo.removeEventListener(n, up));
      document.getElementById('dv-yes').removeEventListener('click', yes); document.getElementById('dv-no').removeEventListener('click', no);
      setTimeout(() => { dvEl.classList.add('hidden'); document.body.classList.remove('report'); menuAudio(false); res(); }, 300); };
    dvGo.addEventListener('pointerdown', down); ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => dvGo.addEventListener(n, up));
    document.getElementById('dv-yes').addEventListener('click', yes); document.getElementById('dv-no').addEventListener('click', no);
    if (AUTO) setTimeout(() => { held(); setTimeout(yes, 1200); }, 1800);
  });
}
// results screen, laid out like the game's Results: rows with Likes boxes, overall rating, likes from the sender
let resultsDone = () => {};
function showResults() {
  const fin = document.getElementById('finale'), closed = new Promise(r => resultsDone = r);
  document.getElementById('f-text').textContent = CONFIG.finaleText;
  const n = makers.length, kg = WEIGHTS[0], ph = collected.size;   // the gross weight at the start
  const like = '<span class="like-i"></span>';
  const rows = [
    ['big', 'Delivery completed', '', 100],
    ['big', 'Cargo condition: no damage', '0<i>%</i>', 60],
    ['h', 'Additional Likes'],
    ['sub', 'Photos found', `${ph}/${TOTAL}`, ph * 15],
    ['sub', 'Total weight', `${fmtKg(kg)}<i>kg</i>`, 25],
  ];
  const box = document.getElementById('res-rows'); box.innerHTML = '';
  let earn = 0;
  for (const [cls, k, v, l] of rows) {
    const d = document.createElement('div');
    if (cls === 'h') { d.className = 'rh'; d.textContent = k; }
    else { d.className = 'rr ' + cls; d.innerHTML = `<span class="k">${k}</span><span class="v">${v}</span><span class="l">${like}<span>${l}</span></span>`; earn += l; }
    box.appendChild(d);
  }
  fin.classList.remove('go', 'hidden'); fin.scrollTop = 0; document.body.classList.add('finale'); SFX.done();
  const count = (el, to, ms, pre = '') => { const t0 = performance.now(); const f = now => { const k = clamp((now - t0) / ms, 0, 1); el.textContent = pre + Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); };
  document.getElementById('f-earn').textContent = '+0'; document.getElementById('f-likes').textContent = '0';
  [...box.children].forEach((el, j) => setTimeout(() => { el.classList.add('on'); SFX.tick(.15); }, 400 + j * 160));
  const t1 = 400 + box.children.length * 160 + 150;
  setTimeout(() => fin.classList.add('go'), t1);
  { const bz = (a, b, s) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3, N = 26;
    for (let i = 1; i <= N; i++) { let s = 0; while (s < 1 && bz(.1, 1, s) < i / N) s += .002; setTimeout(() => SFX.barTick(.07 + .05 * i / N), t1 + bz(.3, .2, s) * 1400); }
    setTimeout(() => SFX.ting(), t1 + 1420); }
  setTimeout(() => count(document.getElementById('f-earn'), earn, 1000, '+'), t1 + 300);
  setTimeout(() => count(document.getElementById('f-likes'), 1225, 1300), t1 + 700);
  if (AUTO) setTimeout(() => document.getElementById('finale-close').click(), t1 + 2000);
  return closed;
}
document.getElementById('finale-close').addEventListener('click', () => { document.getElementById('finale').classList.add('hidden'); document.body.classList.remove('finale'); resultsDone(); });
document.getElementById('end-album').addEventListener('click', () => { SFX.tick(.2); openAlbum(); });

// ---------------------------------------------------------------- loop
let lastT = performance.now(), clockT = 0;
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h;
  camera.fov = w < h ? 44 : 36; camera.updateProjectionMatrix();
  if (current && !transitioning && !insp) placeCamera(current);
}
addEventListener('resize', resize); resize();
// if the phone cannot keep up (median frame over 40 ms, so a 30 fps Low Power cap does not count), render fewer pixels; steps down only
const gov = { d: [], wait: Q.has('fixpr') ? Infinity : 120 };   // ?fixpr: off, for measuring
function governor(ms) {
  if (document.hidden || ms > 250 || --gov.wait > 0) return;
  gov.d.push(ms); if (gov.d.length < 90) return;
  const med = gov.d.sort((a, b) => a - b)[45]; gov.d.length = 0;
  const pr = renderer.getPixelRatio();
  if (med > 40 && pr > 1.25) { renderer.setPixelRatio(Math.max(1.25, pr - .25)); gov.wait = 60; }
}
let coverN = 0, shN = 0, albN = 0;
function frame(now) {
  requestAnimationFrame(frame);
  governor(now - lastT);
  const dt = Math.min(.05, (now - lastT) / 1000); lastT = now; clockT += dt; sheenT.value = clockT;
  runTweens(now);
  for (const u of updaters) u(dt);
  stepParticles(fine, dt); stepParticles(chunky, dt);
  if ((current || waiting) && !transitioning) {   // the waiting parcel floats too, so it does not jump when it becomes current
    const L = current || waiting, r = L.radius;
    L.floater.position.y = Math.sin(clockT * .9) * .035 * Math.min(r, 1.6);
    L.floater.rotation.y = L.yaw + L.userYaw + Math.sin(clockT * .33) * .05;
    L.floater.rotation.x = L.userPitch + Math.sin(clockT * .5) * .025; L.floater.rotation.z = Math.sin(clockT * .41) * .018;
    L.shadow.position.y = L.floorY + tiltDrop(L); L.shadow.scale.setScalar(L.shadowW * (1 - L.floater.position.y * .15));
  }
  const mp = motes.geometry.attributes.position.array;
  const spd = motes.userData.speed;
  for (let i = 0, j = 0; i < mp.length; i += 3, j++) { mp[i + 1] -= dt * spd[j]; mp[i] += Math.sin(clockT * .8 + j) * dt * .08; if (mp[i + 1] < -4.5) { mp[i + 1] = 4.5; mp[i] = (Math.random() - .5) * 9; } }
  if (current) { const px = -Math.sin(current.userYaw) * 18; if (Math.abs(px - (bgWrap._px || 0)) > .3) { bgWrap._px = px; bgWrap.style.transform = `translate3d(${px.toFixed(1)}px,0,0)`; } }
  motes.geometry.attributes.position.needsUpdate = true;
  if (insp) {
    iLight.position.copy(camera.localToWorld(V(-5, 2.2, 1.2))); iLight.target.position.copy(insp.obj.position);   // from the side, so the gloss stays off the middle
    if (pointers.size === 0) { insp.vel.x *= insp.damp; insp.vel.y *= insp.damp; rotInspect(insp.vel.x, insp.vel.y); }
    insp.obj.scale.setScalar(lerp(insp.obj.scale.x, insp.fit * insp.zoom, .2));
  }
  showGesture(now);
  const sh = shake > .001 ? V((Math.random() - .5) * shake, (Math.random() - .5) * shake, 0) : null; shake *= Math.pow(.02, dt);
  if (sh) camera.position.add(sh);
  if (current || waiting) fitSunShadow((current || waiting).radius * 1.35);
  // the sun always casts (a toggle would recompile every shader); its map is only redrawn while it is lit, and when nothing is being moved
  // by hand or by a tween (only the slow float), every fourth frame; under a photo being looked at, every sixth
  const busy = tweens.size > 0 || pointers.size > 0; shN++;   // the record's discs only turn on their own axis at rest: their shadows hold
  renderer.shadowMap.needsUpdate = (spot.intensity > 0 || sun.intensity > .05) && (insp ? shN % 6 === 0 : busy || shN % 4 === 0);
  if (routeMap && routeMap.covers && routeMap.covers()) { if (sh) camera.position.sub(sh); return; }   // a flight: the map covers the whole screen
  if (document.body.classList.contains('orders') && ++coverN > 8) { if (sh) camera.position.sub(sh); return; }
  albN = elAlbum.classList.contains('hidden') ? 0 : albN + 1; if (albN > 40) { if (sh) camera.position.sub(sh); return; }   // the album covers the set (93%) once it has faded in: the last frame stays   // under the order page's map: drawn a few times (shaders compile), then left alone
  const tr = performance.now(); renderer.clear(); renderer.render(scene, camera); if (Q.has('perf')) { if (performance.now() - tr > 60) console.log('perf render', Math.round(performance.now() - tr), current && current.title); const np = renderer.info.programs.length; if (np !== frame.np) { console.log('perf programs', frame.np, '>', np, current && current.title, renderer.info.programs.slice(frame.np || 0).map(p => p.name).join(','));
      if (Q.has('perfkey')) renderer.info.programs.slice(frame.np || 0).forEach(p => { const o = renderer.info.programs.find(q => q !== p && q.name === p.name); if (o) { const a = o.cacheKey.split(','), b = p.cacheKey.split(','); console.log('perf key', p.name, b.map((x, i) => x !== a[i] ? i + ':' + a[i] + '>' + x : '').filter(Boolean).join(' ').slice(0, 400)); } }); frame.np = np; } }
  if (darkMat.opacity > .001 || inspectScene.children.length > 4) {   /* past its lights, target and dark plane: something is held */ renderer.clearDepth(); const ex = renderer.toneMappingExposure; renderer.toneMappingExposure = 1; renderer.render(inspectScene, camera); renderer.toneMappingExposure = ex; }   // photos and inspected things keep their own exposure, true to the print
  if (sh) camera.position.sub(sh);
}
requestAnimationFrame(frame);

// ---------------------------------------------------------------- preload: every file she will see arrives before the hold button opens
const PRE_FONTS = ['400 40px "Reenie Beanie"', '500 40px "Barlow Condensed"', '600 40px "Barlow Condensed"', '16px "Share Tech Mono"', '30px "PS Neon"', '300 16px "CD Mono"', '500 16px "CD Mono"', '300 20px Saira', '400 16px "Source Sans 3"', '400 40px Caveat'];
// images the scenes load later; a missing one is skipped. EXTRA is waited for, LATER (the record's art) comes in after the button opens
const PRE_EXTRA = [...PHOTOS.map(p => p.thumb), 'img/label.png', 'img/glyph.png', 'img/kp-logo.png', ...CRATE_IMGS];
const PRE_LATER = [...DROPS.flat().map(n => PHOTOS[n].src), ...PHOTOS.filter((_, n) => !DROPS.flat().includes(n)).map(p => p.src), ...DISCS.map(d => d.src), 'img/cover-front.jpg', 'img/cover-back.jpg', 'img/inside-left.jpg', 'img/inside-center.jpg', 'img/inside-right.jpg'];
// the files a glTF needs: its buffers and the images of materials that its scene uses
function gltfDeps(j, base) {
  const mats = new Set(), out = [];
  const walk = i => { const n = j.nodes[i]; if (n.mesh !== undefined) j.meshes[n.mesh].primitives.forEach(p => p.material !== undefined && mats.add(p.material)); (n.children || []).forEach(walk); };
  (j.scenes[j.scene || 0].nodes || []).forEach(walk);
  for (const b of j.buffers || []) if (b.uri && !b.uri.startsWith('data:')) out.push(base + b.uri);
  for (const m of mats) for (const [, t] of JSON.stringify(j.materials[m]).matchAll(/"index":(\d+)/g)) {
    const im = j.textures && j.textures[+t] && j.images[j.textures[+t].source];
    if (im && im.uri && !im.uri.startsWith('data:') && !out.includes(base + im.uri)) out.push(base + im.uri);
  }
  return out;
}
function preShow() {
  if (!PRE.listed) return;   // only once every file is known, so the number never stalls on a growing total
  const known = [...PRE.size.values()].filter(Boolean), est = known.length ? known.reduce((a, b) => a + b) / known.length : 3e5;
  let got = 0, tot = 0;
  for (const k of PRE.keys) { const s = PRE.size.has(k) ? PRE.size.get(k) : est; tot += s; got += Math.min(PRE.got.get(k) || 0, s); }
  const p = Math.min(99, Math.floor(100 * got / (tot || 1)));
  if (p > PRE.shown) { PRE.shown = p; const el = document.getElementById('ld-pct'); if (el) el.textContent = p; }
}
// one file into memory, with byte progress; one retry
async function fetchOne(url, need = true) {
  const key = absURL(url); if (PRE.blobs.has(key)) return true; if (!PRE.keys.includes(key)) PRE.keys.push(key);
  for (let n = 0; n < 2; n++) {
    try {
      const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status);
      const len = +r.headers.get('content-length'); if (len) PRE.size.set(key, len);
      const parts = []; let got = 0;
      if (r.body && r.body.getReader) { const rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; PRE.got.set(key, got); preShow(); } }
      else parts.push(new Uint8Array(await r.arrayBuffer()));
      const blob = new Blob(parts, { type: r.headers.get('content-type') || '' });
      PRE.size.set(key, blob.size); PRE.got.set(key, blob.size); PRE.blobs.set(key, URL.createObjectURL(blob)); preShow(); return true;
    } catch (e) {
      PRE.got.set(key, 0);
      if (n) { console.warn('preload', url, e.message); if (!need) { PRE.keys.splice(PRE.keys.indexOf(key), 1); preShow(); } return false; }
      await wait(700);
    }
  }
}
function preload() {
  const models = [CARGO_URL, BAUBLE_URL], dir = u => u.slice(0, u.lastIndexOf('/') + 1);
  PRE.fetched = (async () => {
    // the glTF files are small and name everything else, so the total is known before the big files start
    const deps = [];
    await Promise.all(models.map(async u => { if (await fetchOne(u)) { try { deps.push(...gltfDeps(await (await fetch(preURL(u))).json(), dir(u))); } catch (e) { console.warn('preload', u, e.message); } } }));
    const need = [...deps, ...BG.map(b => b.src), 'map/terrain.json', 'map/terrain.png', 'map/sat.jpg', 'map/world.json',
      ...['caution', 'offroad', 'rain', 'heat', 'shelter', 'smile', 'likes', 'baby', 'light', 'hands', 'onsen', 'wink'].map(n => `map/icons/${n}.png`)];
    [...need, ...PRE_EXTRA].forEach(u => { const k = absURL(u); if (!PRE.keys.includes(k)) PRE.keys.push(k); });
    PRE.listed = true; preShow();
    await Promise.all([...need.map(u => fetchOne(u)), ...PRE_EXTRA.map(u => fetchOne(u, false))]);
  })();
  const fonts = Promise.race([Promise.all(PRE_FONTS.map(f => document.fonts.load(f))).catch(() => {}), wait(8000)]);
  PRE.fetched.then(() => { songBytes ||= fetch(SONG_URL).then(r => r.arrayBuffer()); });   // the song loads after everything else
  PRE.fetched.then(() => { routeMapP = createRouteMap({ url: preURL, tile: document.getElementById('route-tile'), layer: document.getElementById('route'), style: 'C', icons: true, timeScale: 1.3 }).catch(e => { console.warn('route map', e); return null; }); });   // timeScale 1.3: the flights run 30% slower than map.js's default
  PRE.fetched.then(() => Promise.all([loadModel(CARGO_URL), loadBauble(), fonts])).then(([cargo]) => {
    // upload the case's textures now, so its first frame does not stall
    if (cargo) cargo.traverse(o => { if (o.isMesh) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) if (o.material[k]) renderer.initTexture(o.material[k]); });
    signReady(!!cargo);
    PRE_LATER.reduce((p, u) => p.then(() => fetchOne(u, false)), Promise.resolve());   // one at a time, in the background
  });
}
function signReady(ok) {
  const t = signBtn.querySelector('.t');
  if (!ok) {   // the case could not be loaded twice: say so in one line, a tap reloads
    signBtn.classList.add('fail'); t.textContent = 'Cargo did not arrive. Tap to try again.';
    signBtn.addEventListener('click', () => location.reload());
    if (termOpen) { termFailed = true; document.getElementById('tm-line').textContent = t.textContent; termEl.querySelector('.tm-spin').style.display = 'none'; termEl.addEventListener('click', () => location.reload()); }
    return;
  }
  PRE.ready = true; signBtn.classList.remove('wait'); readyRes();
}

// ---------------------------------------------------------------- start
document.querySelectorAll('.rcp').forEach(el => el.textContent = CONFIG.recipient);
if (DEBUG_STAGE === null) setBackdrop(0, true);
preload();   // fetch everything while she reads the slip; the hold button opens when it is all here
// iOS ignores user-scalable=no: stop pinch-zoom of the page itself (the canvas handles its own pinch)
for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, e => e.preventDefault());
// GPU context lost (iOS can drop it under memory pressure or after a long app switch): three.js restores it by itself;
// if that has not happened after a few seconds, one line and a tap reloads
let lostT = 0;
canvas.addEventListener('webglcontextlost', () => { clearTimeout(lostT); lostT = setTimeout(() => {
  const d = document.createElement('div'); d.textContent = 'Tap to reload';
  d.style.cssText = 'position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;background:rgba(6,12,18,.92);color:var(--ui);font-size:17px';
  d.addEventListener('click', () => location.reload()); document.body.appendChild(d);
}, 3000); });
canvas.addEventListener('webglcontextrestored', () => clearTimeout(lostT));
const titleEl = document.getElementById('title');
// ---------------------------------------------------------------- the passcode, before the scan
const PASSCODE = '251226';
{ const dots = [...document.querySelectorAll('#pin-dots i')], msg = document.getElementById('pin-msg'), dotsEl = document.getElementById('pin-dots'); let code = '', busy = false;
  const buzz = ms => { if (navigator.vibrate) navigator.vibrate(ms); else hapLabel.click(); };
  const show = () => dots.forEach((d, i) => d.classList.toggle('on', i < code.length));
  const press = k => { if (busy || !titleEl.classList.contains('locked')) return;
    initAudio(); ac && ac.resume && ac.resume();   // her first touch: sound may start from here
    if (k === 'del') { code = code.slice(0, -1); show(); SFX.tick(.12); return; }
    if (code.length >= PASSCODE.length) return;
    code += k; show(); SFX.tick(.16); msg.classList.remove('on');
    if (code.length < PASSCODE.length) return;
    busy = true;
    if (code === PASSCODE) { setTimeout(() => { uiSnd('accept'); buzz(12); sessionStorage.setItem('pin', '1'); titleEl.classList.remove('locked'); busy = false; }, 180); return; }
    setTimeout(() => { buzz(40); SFX.barTick(.2); msg.textContent = 'Incorrect passcode'; msg.classList.add('on'); dotsEl.classList.remove('bad'); void dotsEl.offsetWidth; dotsEl.classList.add('bad');
      setTimeout(() => { code = ''; show(); busy = false; }, 340); }, 160); };
  document.querySelectorAll('#pin-pad .pk').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); press(b.dataset.k); }));
  addEventListener('keydown', e => { if (/^[0-9]$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); });
  if (AUTO || sessionStorage.getItem('pin')) titleEl.classList.remove('locked');   // once per visit
}
async function begin(at = 0) {
  if (started) return;
  initAudio();
  try { await Promise.race([Promise.all([document.fonts.load('400 40px "Reenie Beanie"'), document.fonts.load('500 40px "Barlow Condensed"'), document.fonts.load('600 40px "Barlow Condensed"'), document.fonts.load('16px "Share Tech Mono"'), document.fonts.load('30px "PS Neon"'), document.fonts.load('300 16px "CD Mono"'), document.fonts.load('500 16px "CD Mono"'), document.fonts.load('300 20px Saira'), document.fonts.load('400 40px Caveat', 'За Али')]), wait(2500)]); } catch (e) {}
  titleEl.classList.add('hidden');
  run(at);
}
// hold to sign, release to start (the release is the gesture that lets iOS play sound)
const signBtn = document.getElementById('sign'), signFill = signBtn.querySelector('.fill');
let signRaf = 0, signed = false;
// the scan is a long hold, and it can start at once: the cargo keeps loading underneath. If she lets go before it is in, the line
// below the ring shows how much has arrived and the order opens by itself when it has
const SCAN_MS = 2130; let readyRes = () => {};
signBtn.addEventListener('pointerdown', e => {
  e.preventDefault(); if (signed || signBtn.classList.contains('fail')) return; signBtn.classList.add('press'); const t0 = performance.now(); let lastBuzz = 0;
  const tick = now => { const k = clamp((now - t0) / SCAN_MS, 0, 1); signFill.style.strokeDashoffset = String(SIGN_C * (1 - k));
    if (navigator.vibrate && now - lastBuzz > 240) { navigator.vibrate(6); lastBuzz = now; }
    if (k >= 1) { signed = true; signBtn.classList.add('done'); signBtn.querySelector('.t').innerHTML = '<span class="o"></span>Confirmed. Let go'; return; } signRaf = requestAnimationFrame(tick); };
  signRaf = requestAnimationFrame(tick);
});
const SIGN_C = 2 * Math.PI * 33;   // ring circumference (r=33 in index.html)
function signCancel() { cancelAnimationFrame(signRaf); if (!signed) { signBtn.classList.remove('press'); signFill.style.transition = 'stroke-dashoffset .25s'; signFill.style.strokeDashoffset = String(SIGN_C); setTimeout(() => signFill.style.transition = '', 260); } }
signBtn.addEventListener('pointerup', () => { signCancel(); if (!signed || ordersOpen || termOpen) return;
  initAudio(); ac && ac.resume && ac.resume();   // inside her touch, so the sound is allowed later
  showTerminal(); });
signBtn.addEventListener('pointercancel', signCancel); signBtn.addEventListener('pointerleave', signCancel);
// ---------------------------------------------------------------- the order page, after the scan
const ordersEl = document.getElementById('orders');
let ordersOpen = false;
{ // the figures on it are the real ones: the route's length, the most Likes the results can give
  const legs = STOPS.slice(1).reduce((a, b, i) => a + km(STOPS[i], b), 0);
  document.getElementById('od-km').textContent = Math.round(legs).toLocaleString('en-US');
  document.getElementById('od-likes').textContent = 100 + 60 + TOTAL * 15 + 25;
  document.getElementById('od-sender').textContent = CONFIG.sender;
}
function marquees(root) {   // text cut off by its box scrolls slowly to its end and back, as the game's lists do
  root.querySelectorAll('.scroll').forEach(el => { const sp = el.firstElementChild, dx = sp.scrollWidth - el.clientWidth;
    el.classList.toggle('mq', dx > 2); if (dx > 2) { el.style.setProperty('--dx', dx + 'px'); el.style.setProperty('--dur', (2.4 + dx / 16).toFixed(1) + 's'); } });
}
// ---------------------------------------------------------------- the delivery terminal, between the scan and the orders
// the game opens its terminal first. Here its loading line also covers the real work: every parcel is built, its shaders compiled
// and drawn once out of sight, and the map made, so nothing stalls once she is on the orders. It never runs faster than a terminal would
// what the terminal says it is doing while it loads, one after another (the first two always lead, the naughty list comes third, the rest shuffled)
const TERM_LINES = ['Confirming identity', 'Contacting Q-pid server', 'Connecting to the chiral network', 'Checking cargo manifest', 'Scanning the route for timefall',
  'Verifying recipient', 'Checking the naughty list'];
const termEl = document.getElementById('term'), tmTake = document.getElementById('tm-take'), tmPct = document.getElementById('tm-pct'), tmFill = document.getElementById('tm-fill');
let termOpen = false, termReady = false, termFailed = false;
const warmCam = new THREE.PerspectiveCamera(40, 1, .05, 80);
function warm(L) {   // one small hidden draw from where she will see it: shadow shaders and uploads happen now, not on her first frame of it
  const { pos, quat } = viewPose(L), p = L.root.parent; scene.add(L.root);
  warmCam.fov = camera.fov; warmCam.aspect = camera.aspect; warmCam.updateProjectionMatrix(); warmCam.position.copy(pos); warmCam.quaternion.copy(quat);
  // into a corner of the real canvas, two pixels big, under the terminal: a render target would need its own shader variants
  const vp = renderer.getViewport(new THREE.Vector4()); renderer.setViewport(0, 0, 2, 2); renderer.render(scene, warmCam); renderer.setViewport(vp);
  if (p) p.add(L.root); else scene.remove(L.root);
}
function showTerminal() {
  termOpen = true; SFX.boot(); menuAudio(true);
  titleEl.classList.add('hidden'); termEl.classList.remove('hidden');
  stagger([...termEl.querySelectorAll('.tm-h, .tm-sub, .tm-row')], 70, 200);
  let target = 0, shown = 0; const t0 = performance.now();
  const NL = 'Checking the naughty list', lines = [...TERM_LINES.slice(0, 2), NL, ...TERM_LINES.slice(2).filter(l => l !== NL).sort(() => Math.random() - .5)], lineEl = document.getElementById('tm-line'); let li = 0;
  const nextLine = () => { if (termReady || termFailed || li >= lines.length - 1) return; lineEl.classList.add('out');
    setTimeout(() => { lineEl.textContent = lines[++li]; lineEl.classList.remove('out'); SFX.chirp(); setTimeout(nextLine, 950); }, 160); };
  lineEl.textContent = lines[0]; setTimeout(nextLine, 1100);
  const tick = () => { shown = Math.min(target, (performance.now() - t0) / 4500 * 100, shown + 1.5);
    tmPct.textContent = Math.floor(shown); tmFill.style.transform = `scaleX(${shown / 100})`;
    if (shown >= 100) { termReady = true; termEl.classList.add('ready'); SFX.ready(); return; } requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  (async () => {
    while (!PRE.ready) { target = (PRE.shown || 0) * .25; await wait(100); }
    await PRE.fetched; target = 25;
    let pend = null;   // the last parcel's shaders link and it gets its draw while the next one is built
    for (let i = 0; i < makers.length; i++) { const L = await build(i); await nextFrame(); await pend;
      pend = (async () => { await (L.linked && L.linked()); try { const tw = performance.now(), np = renderer.info.programs.length; warm(L); if (Q.has('perf')) console.log('perf warm', i, Math.round(performance.now() - tw), 'programs', np, '>', renderer.info.programs.length, renderer.info.programs.slice(np).map(pg => pg.name).join(' ')); } catch (e) { console.warn('warm', e); } target = 25 + 70 * (i + 1) / makers.length; })(); }
    await pend;
    try { await warmPhotos(); } catch (e) { console.warn('warm photos', e); }
    await routeMapP; target = 100;
  })().catch(e => { console.warn('terminal', e); target = 100; });
}
function takeOn() { if (!termReady || ordersOpen) return; initAudio(); ac && ac.resume && ac.resume(); termEl.classList.add('hidden'); showOrders(); if (AGAIN) setTimeout(openOrder, 700); }
tmTake.addEventListener('click', takeOn);
tmTake.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') takeOn(); });
// the terminal's way of drawing a screen: its parts come in one after another, top to bottom, each with a short fade
function stagger(els, gap = 70, d0 = 0) {
  els.forEach(el => { el.style.transition = 'none'; el.style.opacity = '0'; });
  void document.body.offsetWidth;
  els.forEach((el, i) => setTimeout(() => { el.style.transition = 'opacity .16s'; el.style.opacity = ''; setTimeout(() => el.style.transition = '', 200); }, d0 + i * gap));
}
const odKids = sel => [...odEl.querySelectorAll(sel)];
function showOrders() {   // first the list with its one order; the summary and the map come when she picks it
  ordersOpen = true; uiSnd('sweep', .45); menuAudio(true);
  titleEl.classList.add('hidden'); ordersEl.classList.remove('hidden'); marquees(ordersEl);
  stagger(odKids(':scope > .od-h, :scope > .od-cols, :scope > .od-cat, :scope > #od-row, :scope > .od-lk'), 60, 220);
  if (DEBUG_STAGE === null) setTimeout(() => build(0).then(() => build(1)), 600);   // the list is still: build the first two parcels now, not while the map animates
}
const odRow = document.getElementById('od-row'), odEl = ordersEl.querySelector('.od');
odRow.addEventListener('click', openOrder);
odEl.querySelectorAll('.od-lk').forEach(r => r.addEventListener('click', () => { SFX.tick(.1); if (navigator.vibrate) navigator.vibrate([6, 40, 6]); }));   // sealed: a dull tick and nothing more
odRow.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') openOrder(); });
async function openOrder() {
  if (!odEl.classList.contains('pick') || odEl.classList.contains('swap')) return;
  uiSnd('select', .5); uiSnd('data', .3, .15); if (navigator.vibrate) navigator.vibrate(8);
  // as with Inspect Cargo: the large list clears quickly, a beat of nothing but the backdrop, then the order draws in at its normal size
  odEl.classList.add('swap'); await wait(380);
  const cats = odEl.querySelectorAll('.od-cat');   // the order moves from Available to Selected
  cats[0].after(odRow); cats[0].querySelector('b span').textContent = 1; cats[1].querySelector('b span').textContent = 0;
  odEl.classList.remove('pick'); document.body.classList.add('orders'); document.getElementById('hud').classList.remove('hidden');
  orderTaken = new Promise(r => takeOrder = r);
  stagger(odKids(':scope > .od-h, :scope > .od-cols, :scope > .od-cat, :scope > #od-row, :scope > .od-tabs, .od-or, .od-card, .od-conn, .od-from, .od-dist, .od-haz, .od-to, .od-del, .od-cond, :scope > #od-go, :scope > .od-hud'), 45, 60);
  odEl.classList.remove('swap');
  const m = await routeMapP; if (m) m.overview(mapWindow());
  await wait(400); begin(0);   // the first parcels are built behind the map while she reads, so taking the order does not wait for them
}
// one button, two steps: Inspect Cargo, then Accept Order. Each is held: a line fills it left to right, and it turns green when full
const odGo = document.getElementById('od-go'), odLbl = odGo.querySelector('span'), odFill = odGo.querySelector('.od-fill'), GO_HOLD = 900;
let goStep = 0, goRaf = 0, goT0 = 0, goBusy = false;
function armGo(label) { odLbl.textContent = label; odGo.classList.remove('press'); odFill.style.transition = 'none'; odFill.style.transform = 'scaleX(0)'; }
function goRelease() {   // let go early: the line runs back. A quick tap first throws it well along, so she sees the button fills while held
  if (goBusy || !goT0) return; cancelAnimationFrame(goRaf); const k = (performance.now() - goT0) / GO_HOLD; goT0 = 0;
  if (k < .45) { odFill.style.transition = 'transform .14s cubic-bezier(.2,.8,.3,1)'; odFill.style.transform = 'scaleX(.45)'; if (navigator.vibrate) navigator.vibrate(6);
    setTimeout(() => { if (goT0) return; odFill.style.transition = 'transform .4s cubic-bezier(.5,0,.75,0)'; odFill.style.transform = 'scaleX(0)'; }, 160); return; }
  odFill.style.transition = 'transform .2s'; odFill.style.transform = 'scaleX(0)';
}
odGo.addEventListener('pointerdown', e => {
  if (!takeOrder || goBusy || goT0) return; e.preventDefault(); try { odGo.setPointerCapture(e.pointerId); } catch {}
  uiSnd('move', .3); odFill.style.transition = 'none'; goT0 = performance.now();
  const f = now => { const k = Math.min(1, (now - goT0) / GO_HOLD); odFill.style.transform = `scaleX(${k})`; if (k < 1) goRaf = requestAnimationFrame(f); else goDone(); };
  goRaf = requestAnimationFrame(f);
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) odGo.addEventListener(ev, goRelease);
odGo.addEventListener('contextmenu', e => e.preventDefault());
function odTab(t) {   // Order Summary or Cargo Details; the map refits the room left for it
  odEl.classList.toggle('det', t === 'cargo'); odEl.querySelectorAll('.od-tab').forEach(e => e.classList.toggle('on', e.dataset.tab === t));
  marquees(ordersEl); routeMap && routeMap.overview(mapWindow());
}
odEl.querySelectorAll('.od-tab[data-tab]').forEach(e => e.addEventListener('click', () => { if (goStep >= 1 && takeOrder && !e.classList.contains('on')) { uiSnd('move', .4); odTab(e.dataset.tab); } }));
async function goDone() {
  goBusy = true; goT0 = 0; odGo.classList.add('press'); uiSnd(goStep === 0 ? 'select' : 'accept', .55); if (navigator.vibrate) navigator.vibrate(12); ac && ac.resume && ac.resume();
  if (goStep === 0) {   // the summary clears, a beat of nothing but the blurred backdrop, then the details draw in
    await wait(420); odEl.classList.add('swap'); await wait(380); goStep = 1; odTab('cargo'); armGo('Accept Order');
    const kids = odKids('.od-cargo > *, :scope > #od-go'); kids.forEach(el => { el.style.transition = 'none'; el.style.opacity = '0'; });
    await wait(30); odEl.classList.remove('swap'); stagger(kids, 65, 120); goBusy = false; return; }
  goStep = 2; const go = takeOrder; takeOrder = null; orderT0 = performance.now();
  await wait(260); ordersEl.classList.add('hidden'); menuAudio(false);
  const m = await routeMapP; await wait(150);
  document.body.classList.remove('orders');
  if (m) await m.dock(0); go();
}
// the map shows the route in the room left between the conditions and the button
function mapWindow() { const r = document.getElementById('od-win').getBoundingClientRect(); ordersEl.style.setProperty('--wt', Math.round(r.top) + 'px'); return { cy: (r.top + r.height / 2) / innerHeight, fill: .66 }; }
addEventListener('resize', () => { if (takeOrder) { marquees(ordersEl); routeMap && routeMap.overview(mapWindow()); } });
// Start from the beginning, once Results is closed: the page reloads and goes straight to the terminal, then to the order
document.getElementById('end-again').addEventListener('click', () => { try { sessionStorage.setItem('again', '1'); } catch (e) {} location.reload(); });
if (AGAIN && DEBUG_STAGE === null) { titleEl.classList.add('hidden'); showTerminal(); }
if (DEBUG_STAGE !== null) {
  Promise.race([document.fonts.ready, wait(2500)]).then(() => { titleEl.classList.add('hidden'); run(DEBUG_STAGE); });
  addEventListener('error', e => { document.body.dataset.err = (document.body.dataset.err || '') + ' | ' + e.message + ' @' + e.lineno; });
  addEventListener('unhandledrejection', e => { document.body.dataset.err = (document.body.dataset.err || '') + ' | rej ' + (e.reason && (e.reason.stack || e.reason.message || e.reason)); });
  setInterval(() => { document.body.dataset.state = `cur=${current && current.title} trans=${transitioning} insp=${!!insp} photos=${collected.size}`; }, 200);
}
window.__dbg = { get current() { return current; }, setOpacity, photoTextures, PHOTOS, makePhoto, inspect, get collected() { return collected.size; }, updaters, camera, scene, run, renderer, V: THREE.Vector3, placeCamera, build, RC: THREE.Raycaster, initAudio, songLevel, get song() { return { gain: songGain && songGain.gain.value, t: ac && ac.currentTime, state: ac && ac.state }; } };

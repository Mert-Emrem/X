// The cargo's route on a dark satellite relief, as the game's map shows the world: NASA Blue Marble colour, graded dark and
// cool (map/sat.jpg), on a mesh raised by elevation (Mapzen terrain tiles, map/terrain.png alpha), seen almost head-on.
// A small tile under the title shows the current stop; between stops the tile opens over the whole screen and the cargo flies the leg.
import * as THREE from 'three';

const D2R = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

// the porter's cursor, drawn round the origin pointing up (-y), r: the pentagon's radius in px
function drawCursor(x, r) {
  const P = Array.from({ length: 5 }, (_, k) => { const a = -Math.PI / 2 + k * Math.PI * 2 / 5; return [Math.cos(a) * r, Math.sin(a) * r]; });
  x.save(); x.lineJoin = 'round'; x.shadowColor = 'rgba(80,180,240,.95)';
  x.shadowBlur = r * .35; x.strokeStyle = 'rgba(143,216,246,.9)'; x.lineWidth = Math.max(1, r * .06);
  x.beginPath(); P.forEach(([px, py], k) => k ? x.lineTo(px, py) : x.moveTo(px, py)); x.closePath(); x.stroke();
  const q = Math.max(1.5, r * .14); x.fillStyle = '#e9eff3'; x.shadowBlur = r * .2; P.forEach(([px, py]) => x.fillRect(px - q / 2, py - q / 2, q, q));
  const a = r * .62; x.fillStyle = '#dff4fc'; x.shadowBlur = r * .3;
  x.beginPath(); x.moveTo(0, -1.15 * a); x.lineTo(.8 * a, .85 * a); x.lineTo(0, .38 * a); x.lineTo(-.8 * a, .85 * a); x.closePath(); x.fill();
  x.restore();
}
export const STOPS = [
  { t: 'Austin', r: 'Texas, United States', c: 'AUS', lat: 30.267, lon: -97.743 },
  { t: 'Ontario', r: 'Canada', c: 'YYZ', lat: 43.68, lon: -79.63 },
  { t: 'Frankfurt', r: 'Germany', c: 'FRA', up: true, bend: .55, dy: -36, lat: 50.11, lon: 8.68 },   // dy: drawn this many cells north, to give Milano's circle room
  { t: 'Milano', r: 'Lombardia, Italia', c: 'MIL', lab: 24, lat: 45.464, lon: 9.19 },
];

const vec = p => [Math.cos(p.lat * D2R) * Math.cos(p.lon * D2R), Math.cos(p.lat * D2R) * Math.sin(p.lon * D2R), Math.sin(p.lat * D2R)];
const angle = (a, b) => { const A = vec(a), B = vec(b); return Math.acos(clamp(A[0] * B[0] + A[1] * B[1] + A[2] * B[2], -1, 1)); };
export const km = (a, b) => 6371 * angle(a, b);
function gc(a, b, t) {   // the point t of the way along the great circle from a to b
  const d = angle(a, b); if (d < 1e-6) return { lat: a.lat, lon: a.lon };
  const A = vec(a), B = vec(b), s = Math.sin(d), k1 = Math.sin((1 - t) * d) / s, k2 = Math.sin(t * d) / s;
  const x = k1 * A[0] + k2 * B[0], y = k1 * A[1] + k2 * B[1], z = k1 * A[2] + k2 * B[2];
  return { lat: Math.atan2(z, Math.hypot(x, y)) / D2R, lon: Math.atan2(y, x) / D2R };
}
const tween = (ms, fn) => new Promise(res => { const t0 = performance.now(); const f = now => { const k = clamp((now - t0) / ms, 0, 1); fn(k); k < 1 ? requestAnimationFrame(f) : res(); }; requestAnimationFrame(f); });
const wait = ms => new Promise(r => setTimeout(r, ms));
const SEA = '#05091a';

// voxel looks for the map (round 6): no style keeps the smooth relief.
// base: smallest block, in cells. HS: tallest block, in cells. avg: how much of a top is the block's mean colour. curve: height curve (lower lifts the lowlands).
// cells: cells across the tile. gap: block width share (below 1 leaves a seam).
const STYLES = {
  A: { grid: 1, base: 1, HS: 8, tilt: 28, cells: 30, near: 190, gap: 1, lift: 1.25, avg: .5, curve: 1 },
  B: { grid: 2, base: 2, HS: 15, tilt: 34, cells: 40, near: 240, gap: 1, lift: 1.2, avg: .65 },
  C: { grid: 3, base: 1, HS: 10.94, tilt: 28, cells: 26, near: 170, gap: .82, lift: 1.55, band: [140, 260, 60, 100] },
  D: { grid: 4, base: 1, HS: 10, tilt: 30, cells: 30, near: 200, gap: 1, lift: 1.2, step: 1, avg: .3, curve: 1.1 },
};   // band: cells over which the mosaic dissolves into the outlines, at its left, top, right and bottom edge (Milano sits 76 cells from the right one)
// near: camera distance at the start and end of a flight (the relief map uses 300)

// icons: the game's map signs (the owner's own pictures, map/icons), keyed off their backgrounds and set at real places off the route
const SIGNS = ['caution', 'offroad', 'rain', 'heat', 'shelter', 'smile', 'likes', 'baby', 'light', 'hands', 'onsen', 'wink'];
// all on land, gathered round the route's cities (about 12 cells apart in a cluster), sparse in between
const ICONS = [
  // Texas and the Gulf coast
  { s: 'heat', lat: 31, lon: -102.5 }, { s: 'smile', lat: 36, lon: -99.5 }, { s: 'likes', lat: 29.75, lon: -95.36 }, { s: 'light', lat: 27.83, lon: -97.82 },
  { s: 'hands', lat: 30.68, lon: -90.07 }, { s: 'wink', lat: 32.8, lon: -96.8 },
  // between
  { s: 'offroad', lat: 39.6, lon: -106 }, { s: 'baby', lat: 41.9, lon: -87.6 },
  // the Great Lakes and Toronto
  { s: 'light', lat: 44.02, lon: -77.03 }, { s: 'smile', lat: 42.55, lon: -83.33 }, { s: 'onsen', lat: 45, lon: -80.8 }, { s: 'likes', lat: 41.48, lon: -81.67 },
  { s: 'hands', lat: 45.14, lon: -75.43 }, { s: 'wink', lat: 45.54, lon: -73.3 },
  // between
  { s: 'smile', lat: 44.91, lon: -63.55 }, { s: 'shelter', lat: 53.5, lon: -61 }, { s: 'rain', lat: 53, lon: -8 },
  // the Rhine and Frankfurt
  { s: 'hands', lat: 50.62, lon: 10.72 }, { s: 'likes', lat: 51.38, lon: 7.29 }, { s: 'light', lat: 48.58, lon: 7.75 }, { s: 'smile', lat: 49.94, lon: 7.05 },
  { s: 'baby', lat: 49.32, lon: 9.85 }, { s: 'wink', lat: 49.13, lon: 13.71 },
  // the Alps and the Po valley
  { s: 'onsen', lat: 47.51, lon: 10.96 }, { s: 'caution', lat: 47.1, lon: 7.96 }, { s: 'offroad', lat: 46.44, lon: 12.51 }, { s: 'shelter', lat: 46.03, lon: 6.4 },
  { s: 'likes', lat: 43.65, lon: 6.74 }, { s: 'baby', lat: 44.48, lon: 11.34 }, { s: 'smile', lat: 44.95, lon: 7.97 }, { s: 'hands', lat: 45.89, lon: 10.45 },
  // beside the flight paths, on land, a degree or so off the line (the route line itself is kept clear: see pickSigns)
  { s: 'likes', lat: 32.2, lon: -95.3 }, { s: 'light', lat: 34, lon: -92 }, { s: 'onsen', lat: 36.6, lon: -90.6 }, { s: 'hands', lat: 37.9, lon: -88.6 },
  { s: 'smile', lat: 39.2, lon: -86.5 }, { s: 'wink', lat: 40.8, lon: -84.9 }, { s: 'shelter', lat: 42.9, lon: -81.2 },
  { s: 'baby', lat: 46.2, lon: -74.6 }, { s: 'likes', lat: 48.4, lon: -71.1 }, { s: 'onsen', lat: 49.2, lon: -68.2 }, { s: 'light', lat: 51.4, lon: -63.2 }, { s: 'wink', lat: 53, lon: -59 },
  { s: 'smile', lat: 54.6, lon: -7.3 }, { s: 'hands', lat: 53.8, lon: -9.3 }, { s: 'baby', lat: 53, lon: -1.2 }, { s: 'onsen', lat: 52.2, lon: .1 },
  { s: 'shelter', lat: 51.6, lon: 4.8 }, { s: 'wink', lat: 51, lon: 5.6 }, { s: 'light', lat: 48.6, lon: 10 }, { s: 'likes', lat: 46.6, lon: 9.9 },
];
const DIM_SIGNS = ['caution', 'offroad', 'rain', 'heat'];   // the red ones, held back
// alpha from how far a pixel stands above its background (the median of the border), faded out toward the corners
function keySign(im, cell) {
  const w = im.width, h = im.height, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, w, h), p = d.data, ring = [];
  for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) if (X < 3 || y < 3 || X >= w - 3 || y >= h - 3) ring.push(y * w + X);
  const bg = [0, 1, 2].map(k => { const v = ring.map(i => p[i * 4 + k]).sort((a, b) => a - b); return v[v.length >> 1] / 255; });
  const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) {
    const i = (y * w + X) * 4, rgb = [p[i] / 255, p[i + 1] / 255, p[i + 2] / 255];
    const sig = Math.max(rgb[0] - bg[0], rgb[1] - bg[1], rgb[2] - bg[2], 0);
    const a = ss(.12, .34, sig) * ss(.5, .44, Math.hypot((X + .5) / w - .5, (y + .5) / h - .5));
    for (let k = 0; k < 3; k++) p[i + k] = clamp((rgb[k] - bg[k] * (1 - a)) / Math.max(a, .05), 0, 1) * 255;
    p[i + 3] = a * 255;
  }
  x.putImageData(d, 0, 0);
  const o = document.createElement('canvas'); o.width = o.height = cell; const ox = o.getContext('2d'), k = (cell - 4) / Math.max(w, h);
  ox.imageSmoothingQuality = 'high'; ox.drawImage(c, (cell - w * k) / 2, (cell - h * k) / 2, w * k, h * k); return o;
}

// frame: an element to fit the map into instead of the window (lab pages). timeScale stretches the flight (shots).
export async function createRouteMap({ url = u => u, tile, layer, tilt, style, frame, timeScale = 1, icons = false }) {
  const S = style ? STYLES[style] : null; tilt = tilt ?? (S ? S.tilt : 16);
  const meta = await (await fetch(url('map/terrain.json'))).json();
  const img = src => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url(src); });
  const [hIm, satIm] = await Promise.all([img('map/terrain.png'), img('map/sat.jpg')]);
  const signIms = icons ? await Promise.all(SIGNS.map(n => img(`map/icons/${n}.png`))) : [];
  const hc = document.createElement('canvas'); hc.width = hIm.width; hc.height = hIm.height; const hx = hc.getContext('2d'); hx.drawImage(hIm, 0, 0);
  const pix = hx.getImageData(0, 0, hc.width, hc.height).data;
  let liftK = 1;   // the overview draws a stop dy cells off (room for Milano's circle); once the map is in its tile every stop is back where it is
  const cellOf = p => { const n = 2 ** meta.z, r = p.lat * D2R; return [((p.lon + 180) / 360 * n - meta.x0) * 256 / meta.cell, ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n - meta.y0) * 256 / meta.cell + (p.dy || 0) * liftK]; };
  const HS = S ? S.HS : 4.5;   // relief: the highest ground stands this many cells tall
  const hAt = (x, y) => { x = clamp(Math.round(x), 0, meta.w - 1); y = clamp(Math.round(y), 0, meta.h - 1); const a = pix[(y * meta.w + x) * 4 + 3]; return a ? .12 + Math.pow(a / 255, 1.4) * HS : 0; };

  // its own canvas over the scene, clipped to the tile until a leg opens it
  const clipBox = document.createElement('div'); clipBox.id = 'route-clip'; layer.append(clipBox);
  const cv = document.createElement('canvas'); cv.id = 'route-map'; clipBox.append(cv);
  const vig = document.createElement('div'); vig.id = 'route-vig'; clipBox.append(vig);
  const fx = document.createElement('canvas'); fx.id = 'route-fx'; clipBox.append(fx);   // the overview's moving dashes and ghost cursor (2D, so the map is not redrawn for them)
  const lab = document.createElement('div'); lab.id = 'route-labels'; clipBox.append(lab);
  const leg = document.createElement('div'); leg.id = 'route-leg'; leg.innerHTML = '<div><div class="kick">Distance</div><div class="km num"></div></div><div class="to"></div>'; layer.append(leg);
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'low-power' });
  r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); r.outputColorSpace = THREE.SRGBColorSpace;
  const sc = new THREE.Scene(); sc.background = new THREE.Color(SEA);
  const cam = new THREE.PerspectiveCamera(34, 1, 1, 6000);
  sc.add(new THREE.HemisphereLight('#ffffff', '#ffffff', 2.1)); const sun = new THREE.DirectionalLight('#ffffff', 1.1); sun.position.set(-1, 1.1, -.7); sc.add(sun);

  const satT = new THREE.Texture(satIm); satT.colorSpace = THREE.SRGBColorSpace; satT.anisotropy = r.capabilities.getMaxAnisotropy(); satT.needsUpdate = true;
  let vox = null;
  if (S) { vox = voxels(sc, meta, pix, satT, S, r.getPixelRatio()); coasts(sc, meta, await (await fetch(url('map/world.json'))).json(), cellOf, vox.uniforms); }
  else {
    // the relief: one mesh, half the height grid's resolution, the full satellite mosaic on it
    const SX = meta.w / 2, SZ = meta.h / 2, geo = new THREE.PlaneGeometry(meta.w, meta.h, SX, SZ); geo.rotateX(-Math.PI / 2); geo.translate(meta.w / 2, 0, meta.h / 2);
    const P = geo.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, hAt(P.getX(i), P.getZ(i)));
    geo.computeVertexNormals();
    sc.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: satT })));
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000), new THREE.MeshBasicMaterial({ color: SEA })); sea.rotation.x = -Math.PI / 2; sea.position.set(meta.w / 2, -.02, meta.h / 2); sc.add(sea);
  }

  // overlay marks: drawn last, over the relief, flat on the map like the game's
  const LINE_Y = HS + .4, top = m => { m.renderOrder = 10; m.material.depthTest = false; m.material.transparent = true; return m; };
  const CY = new THREE.Color('#5cc8f2'), WH = new THREE.Color('#e9eff3');
  // bend: how much of the great circle's bulge a leg keeps (the Atlantic one is flattened toward the straight line, the owner's choice)
  const legPts = (a, b, t1 = 1) => { const A = cellOf(a), B = cellOf(b), w = b.bend ?? 1;
    return Array.from({ length: 97 }, (_, i) => { const t = i / 96 * t1, [x, z0] = cellOf(gc(a, b, t)), z = z0 + lerp(a.dy || 0, b.dy || 0, t) * liftK, sx = A[0] + (B[0] - A[0]) * t, sz = A[1] + (B[1] - A[1]) * t;
      return new THREE.Vector3(sx + (x - sx) * w, LINE_Y, sz + (z - sz) * w); }); };
  const flat = g => { g.rotateX(-Math.PI / 2); return g; };
  // Milano's pin is the Duomo, as on the order page: neon blue, windows cut out, lying on the map like the signs
  const duomoTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 160; const x = c.getContext('2d');
    x.translate(16, 16); x.scale(128 / 80, 128 / 80); x.translate(-10, -8);
    x.shadowColor = 'rgba(80,180,240,.95)'; x.shadowBlur = 10; x.fillStyle = '#5ab8f0'; x.fill(new Path2D('M15 86V48L17 40L19 48V86ZM20 86V45L22 37L24 45V86ZM33 86V31L35 23L37 31V86ZM37.5 86V28L39.5 20L41.5 28V86ZM58.5 86V28L60.5 20L62.5 28V86ZM63 86V31L65 23L67 31V86ZM76 86V45L78 37L80 45V86ZM81 86V48L83 40L85 48V86ZM24 86V52L33 45V86ZM76 86V52L67 45V86ZM41.5 86V40L50 30L58.5 40V86ZM48.3 31V13H51.7V31ZM45 17H55V20.4H45Z'));
    x.shadowBlur = 0; x.globalCompositeOperation = 'destination-out'; x.fill(new Path2D('M26 65V58.5A2.5 2.5 0 0 1 31 58.5V65ZM26 79V72.5A2.5 2.5 0 0 1 31 72.5V79ZM69 65V58.5A2.5 2.5 0 0 1 74 58.5V65ZM69 79V72.5A2.5 2.5 0 0 1 74 72.5V79ZM46.5 57V49.5A3.5 3.5 0 0 1 53.5 49.5V57ZM46.5 75V67.5A3.5 3.5 0 0 1 53.5 67.5V75Z'));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
  const pins = STOPS.map((p, i) => { const g = new THREE.Group();
    if (i === STOPS.length - 1) { const d = top(new THREE.Mesh(flat(new THREE.PlaneGeometry(5.4, 5.4)), new THREE.MeshBasicMaterial({ map: duomoTex, transparent: true, depthTest: false, depthWrite: false })));
      d.userData.keep = true; d.position.z = .5; g.add(d); sc.add(g); return g; }
    g.add(top(new THREE.Mesh(flat(new THREE.RingGeometry(1.25, 1.55, 40)), new THREE.MeshBasicMaterial({ color: CY }))));
    g.add(top(new THREE.Mesh(flat(new THREE.CircleGeometry(.6, 24)), new THREE.MeshBasicMaterial({ color: CY })))); sc.add(g); return g; });
  const range = top(new THREE.Mesh(flat(new THREE.RingGeometry(13.8, 14, 96)), new THREE.MeshBasicMaterial({ color: CY, opacity: .45 }))); sc.add(range);
  // the cargo, as the game marks the porter: an arrowhead inside a pentagon, a small square on each of its corners, a blue glow
  const cursorTex = (() => { const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
    x.translate(N / 2, N / 2); drawCursor(x, N * .27); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
  const marker = top(new THREE.Mesh(flat(new THREE.PlaneGeometry(8.5, 8.5)), new THREE.MeshBasicMaterial({ map: cursorTex, depthWrite: false }))); sc.add(marker);
  // map signs: hidden in the tile, faded in as the map opens
  const ICON_PX = 44, iconG = new THREE.Group(); iconG.visible = false; sc.add(iconG);
  const iconM = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, opacity: 0 });
  if (icons) {   // one atlas, 4 by 3 signs
    const CELL = 96, at = document.createElement('canvas'); at.width = CELL * 4; at.height = CELL * 3; const ax = at.getContext('2d');
    signIms.forEach((im, k) => ax.drawImage(keySign(im, CELL), k % 4 * CELL, Math.floor(k / 4) * CELL));
    const t = new THREE.CanvasTexture(at); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; iconM.map = t;
    ICONS.forEach(ic => {
      const k = SIGNS.indexOf(ic.s), g = flat(new THREE.PlaneGeometry(1, 1)), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (k % 4 + uv.getX(i)) / 4, 1 - (Math.floor(k / 4) + 1 - uv.getY(i)) / 3);
      const m = new THREE.Mesh(g, iconM.clone()); m.renderOrder = 9; m.userData.o = 0; m.userData.k = DIM_SIGNS.includes(ic.s) ? .6 : 1; const [x, z] = cellOf(ic); m.position.set(x, LINE_Y, z); iconG.add(m);
    });
  }
  const labOff = STOPS.map(p => p.lab ?? 14), labLeft = STOPS.map(() => 0);   // labLeft: px left of the pin, for a name set beside it
  const labels = STOPS.map(p => { const d = document.createElement('div'); d.className = 'rl'; d.textContent = p.t; lab.append(d); return d; });
  const dimLines = STOPS.slice(1).map((b, i) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(legPts(STOPS[i], b)), new THREE.LineDashedMaterial({ color: WH, opacity: .5, dashSize: 1.2, gapSize: 1.2 })); l.computeLineDistances(); top(l); sc.add(l); return l; });
  const routeG = new THREE.Group(); sc.add(routeG); const tubeM = new THREE.MeshBasicMaterial({ color: CY, depthTest: false, transparent: true });
  let lineW = .16;
  function route(legI, t) {
    routeG.children.forEach(c => c.geometry.dispose()); routeG.clear();
    for (let i = 0; i < STOPS.length - 1; i++) {
      const k = i < legI ? 1 : i === legI ? t : 0;
      if (k > .001) { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(legPts(STOPS[i], STOPS[i + 1], k)), 64, lineW, 5), tubeM); m.renderOrder = 11; routeG.add(m); }
    }
    const here = legI + (t >= 1 ? 1 : 0);
    STOPS.forEach((p, i) => { const [x, z] = cellOf(p); pins[i].position.set(x, LINE_Y, z); pins[i].children.forEach(m => m.userData.keep || m.material.color.copy(i <= here ? CY : WH)); });
    let pos, dir;
    if (legI < STOPS.length - 1) { const pts = legPts(STOPS[legI], STOPS[legI + 1], Math.max(t, 1e-3)), n = pts.length; pos = pts[n - 1]; dir = pts[n - 1].clone().sub(pts[n - 2]);
      if (t < .01) { const q = legPts(STOPS[legI], STOPS[legI + 1], .02); dir = q[q.length - 1].clone().sub(q[0]); } }
    else { const [x, z] = cellOf(STOPS[STOPS.length - 1]); pos = new THREE.Vector3(x, LINE_Y, z); dir = new THREE.Vector3(0, 0, -1); }
    marker.position.copy(pos); marker.position.y += .1; marker.rotation.y = Math.atan2(-dir.x, -dir.z);
  }
  const W = () => frame ? frame.clientWidth : innerWidth, H = () => frame ? frame.clientHeight : innerHeight;
  // the tile's box in the map's own pixels (a lab frame may be scaled by CSS)
  const tileRect = () => { const t = tile.getBoundingClientRect(); if (!frame) return t;
    const f = frame.getBoundingClientRect(), k = frame.clientWidth / f.width, o = (a, b) => (a - b) * k;
    return { left: o(t.left, f.left), right: o(t.right, f.left), top: o(t.top, f.top), bottom: o(t.bottom, f.top), width: t.width * k, height: t.height * k }; };
  function size() { r.setSize(W(), H(), false); cam.aspect = W() / H(); cam.updateProjectionMatrix(); }
  size(); addEventListener('resize', () => { size(); if (over) api.overview(over); else if (shown) { if (!flying) show(curStop); else draw(); } });
  const TILT = tilt * D2R;
  function look(tx, tz, dist) { cam.position.set(tx, dist * Math.cos(TILT), tz + dist * Math.sin(TILT)); cam.lookAt(tx, 0, tz); }
  // offset the camera so the stop sits in the middle of the tile, not of the screen
  function tileLook(x, z, d) {
    const R = tileRect(), ndc = new THREE.Vector2((R.left + R.width / 2) / W() * 2 - 1, -((R.top + R.height / 2) / H() * 2 - 1));
    look(x, z, d); cam.updateMatrixWorld(); const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, cam);
    const p = new THREE.Vector3(); ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p); look(x - (p.x - x), z - (p.z - z), d);
  }
  // marks keep their size on screen: scale them with the camera distance
  const markScale = () => { const s = cam.position.y / 260; pins.forEach((p, i) => p.scale.setScalar(i === pins.length - 1 && !liftK ? s * 1.5 : s));   // the Duomo is drawn larger once the map has left the order page marker.scale.setScalar(s * 1.1); lineW = .16 * s;
    if (icons) { const k = ICON_PX * 2 * cam.position.y / Math.cos(TILT) * Math.tan(cam.fov / 2 * D2R) / H(); iconG.children.forEach(m => m.scale.setScalar(k)); } };
  const v = new THREE.Vector3();
  let clipK = 0, docking = false;
  // the signs are chosen once and then stay put: a sign is kept only if it has room round it (off the pins, the route line and the
  // signs kept before it) in every frame of every flight, so none comes or goes while the camera moves. Hidden in the tile and the overview.
  let routeAll = STOPS.slice(1).flatMap((b, i) => legPts(STOPS[i], b)); const px = p => { v.copy(p).project(cam); return [(v.x + 1) / 2 * W(), (1 - v.y) / 2 * H(), v.z]; };
  let signsFor = '';
  function pickSigns() {
    const key = W() + 'x' + H(); if (!icons || signsFor === key) return; signsFor = key;
    const p0 = cam.position.clone(), q0 = cam.quaternion.clone(), near = S ? S.near : 300, poses = [];
    for (let i = 0; i < STOPS.length - 1; i++) {
      const a = STOPS[i], b = STOPS[i + 1], A = cellOf(a), B = cellOf(b), far = farOf(Math.hypot(A[0] - B[0], A[1] - B[1]), near);
      for (let s = 0; s <= 12; s++) { const e = s / 12, hump = Math.sin(Math.PI * e), pts = legPts(a, b, Math.max(e, 1e-3)), m = pts[pts.length - 1];
        poses.push([lerp(m.x, (A[0] + B[0]) / 2, hump * .75), lerp(m.z, (A[1] + B[1]) / 2, hump * .75), lerp(near, far, hump)]); }
    }
    const tiles = STOPS.map(p => { const [x, z] = cellOf(p); tileLook(x, z, tileD()); return cam.position.clone(); });   // where each flight opens from and lands
    const pinW = STOPS.map(p => { const [x, z] = cellOf(p); return new THREE.Vector3(x, LINE_Y, z); });
    const frames = [...poses, ...tiles].map(P => { if (P.isVector3) { cam.position.copy(P); cam.lookAt(P.x, 0, P.z - P.y * Math.tan(TILT)); } else look(...P); cam.updateMatrixWorld(); return { pins: pinW.map(px), route: routeAll.map(px), icons: iconG.children.map(m => px(m.position)) }; });
    const kept = [];
    iconG.children.forEach((m, j) => {
      const ok = frames.every(f => { const [x, y, z] = f.icons[j]; if (z > 1 || x < -30 || y < -30 || x > W() + 30 || y > H() + 30) return true;
        return f.pins.every(q => Math.hypot(q[0] - x, q[1] - y) > 44) && f.route.every(q => Math.hypot(q[0] - x, q[1] - y) > 26)
          && kept.every(k => Math.hypot(f.icons[k][0] - x, f.icons[k][1] - y) > 47); });
      if (ok) kept.push(j); m.userData.on = ok; m.material.opacity = m.userData.k;
    });
    cam.position.copy(p0); cam.quaternion.copy(q0); cam.updateMatrixWorld();
  }
  // the order page's first look at the map: blocks rise in a wave out of Austin, the route steps out stop by stop behind it, dash by dash,
  // and the three-part circle closes in on Milano last. Timed from intro.t0, so a refit (tab, resize) picks it up where it is.
  let intro = null;
  const DASH = 11, CIRC = { gap: 110, dur: 450, turn: 22000 };   // the circle's sections come in 110 ms apart; it turns once in 22 s
  function startIntro() {
    if (intro || !vox) return;
    const cs = STOPS.map(cellOf), O = cs[0], dAt = c => Math.hypot(c[0] - O[0], c[1] - O[1]), Dm = Math.max(...cs.map(dAt));
    let far = Dm; const ray = new THREE.Raycaster(), g = new THREE.Vector3(), pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    for (const c of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ray.setFromCamera(new THREE.Vector2(...c), cam); if (ray.ray.intersectPlane(pl, g)) far = Math.max(far, dAt([g.x, g.z])); }
    const WB = Dm * .09, speed = Dm / 1500, reach = d => (d + WB * .5) / speed;   // ms for the wave to reach d cells out; Milano's distance in 1.5 s
    vox.uniforms.uWO.value.set(O[0], O[1]); vox.uniforms.uWB.value = WB; vox.uniforms.uWF.value = Dm * 1.25; vox.uniforms.uWave.value = 0;
    const legs = []; let t = 120;
    for (let i = 0; i < STOPS.length - 1; i++) { const a = Math.max(t + 80, reach(dAt(cs[i]))), b = Math.max(a + 320, reach(dAt(cs[i + 1])) + 120); legs.push([a, b]); t = b; }
    intro = { t0: performance.now(), legs, WB, speed, waveEnd: (far + WB * 4.5) / speed, ring: t + 120, done: false };
    intro.end = intro.ring + 2 * CIRC.gap + CIRC.dur;
    pins.forEach(p => p.visible = false); marker.visible = false; labels.forEach(l => l.style.opacity = '0');
  }
  function endIntro() { if (!intro || intro.done) return; intro.done = true; intro.fin = performance.now(); if (vox) vox.uniforms.uWave.value = 1e5; pins.forEach(p => p.visible = true); marker.visible = true; labels.forEach(l => l.style.opacity = ''); }
  // the overview: the route's dashes run toward Milano, and a faint cursor travels the whole route on a loop (the owner's request)
  let fxRaf = 0;
  function flow() {
    cancelAnimationFrame(fxRaf); cam.updateMatrixWorld();
    const dpr = Math.min(devicePixelRatio || 1, 2), w = W(), h = H(), c = fx.getContext('2d'); fx.width = w * dpr; fx.height = h * dpr;
    const P = routeAll.map(px), cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const total = cum[cum.length - 1], LOOP = 6500;
    const legAt = i => [cum[i * 97], cum[i * 97 + 96]];   // each leg is 97 points of routeAll
    // the circle round Milano: just clear of the Duomo if it fits inside Frankfurt's pin (a section starts 1.25 times out); if not, round both pins,
    // passing between Frankfurt's pin and its name. The names move off it: Milano's below, Frankfurt's above where a section starts.
    const last = STOPS.length - 1, M = px(pins[last].position), F = px(pins[last - 1].position), sc0 = pins[last].scale.x;
    const half = q => { const a = px(pins[q].position.clone().add(new THREE.Vector3(1, 0, 0))), b = px(pins[q].position); return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    const duomoR = 2.6 * sc0 * half(last), finR = 1.55 * pins[last - 1].scale.x * half(last - 1);
    const LW = 2.5, dF = Math.hypot(F[0] - M[0], F[1] - M[1]);
    const R0 = duomoR + 2 + LW / 2, R = 1.25 * R0 + LW / 2 + finR + 2 <= dF ? R0 : Math.max(duomoR + 4, dF + finR + LW + 5);
    STOPS.forEach((p, i) => labOff[i] = p.lab ?? 14);
    labLeft.fill(0); labLeft[last] = Math.round(R + LW - 12);   // Milano's name left of the circle (the label box has 16 px of padding)
    if (R > dF) labOff[last - 1] = Math.max(labOff[last - 1], Math.round(1.25 * R + LW + 4 - (M[1] - F[1])));
    const ease3 = k => 1 - Math.pow(1 - k, 3);
    const ring = (now, el) => {
      const rot = now / CIRC.turn * Math.PI * 2;
      c.save(); c.translate(M[0], M[1]); c.lineWidth = LW; c.lineCap = 'butt'; c.strokeStyle = 'rgba(92,200,242,.95)'; c.shadowColor = 'rgba(80,180,240,.9)'; c.shadowBlur = 8;
      for (let j = 0; j < 3; j++) {
        const k = intro && !intro.done ? clamp((el - intro.ring - j * CIRC.gap) / CIRC.dur, 0, 1) : 1; if (!k) continue;
        const e = ease3(k), a0 = rot + j * Math.PI * 2 / 3, gap = .26;
        c.globalAlpha = e; c.beginPath(); c.arc(0, 0, R * (1.25 - .25 * e), a0 + gap / 2, a0 + Math.PI * 2 / 3 - gap / 2); c.stroke();
      }
      c.restore();
    };
    // the route drawn up to D px along it
    const path = D => { c.beginPath(); c.moveTo(P[0][0], P[0][1]);
      for (let i = 1; i < P.length; i++) { if (cum[i] <= D) { c.lineTo(P[i][0], P[i][1]); continue; } const k = (D - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]); c.lineTo(P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k); break; }
      c.stroke(); };
    const at = d => { let i = 1; while (i < P.length - 1 && cum[i] < d) i++; const a = P[i - 1], b = P[i], k = (d - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2]; };
    const f = now => {
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
      if (!over || docking) return;
      const el = intro ? now - intro.t0 : 1e9;
      if (intro && !intro.done) {   // the wave, the stops as the route reaches them
        vox.uniforms.uWave.value = el * intro.speed;
        const seen = STOPS.map((_, i) => i === 0 ? el > 100 : el >= intro.legs[i - 1][1]);
        pins.forEach((p, i) => p.visible = seen[i]); marker.visible = seen[0]; labels.forEach((l, i) => l.style.opacity = seen[i] ? '' : '0');
        draw();
        if (el > Math.max(intro.end, intro.waveEnd)) { endIntro(); draw(); }
      }
      const live = !intro || intro.done, t0 = live && intro ? intro.fin : 0;
      c.lineWidth = 1.5; c.lineJoin = 'round'; c.strokeStyle = 'rgba(233,239,243,.62)'; c.setLineDash([5, 6]); c.lineDashOffset = live ? -(now - t0) / 1000 * 16 : 0;
      let D = total;
      if (!live) { D = 0; intro.legs.forEach(([a, b], i) => { const [s0, s1] = legAt(i), k = clamp((el - a) / (b - a), 0, 1); if (k > 0) D = k < 1 ? s0 + Math.floor(k * (s1 - s0) / DASH) * DASH : s1; }); }
      if (D > 0) path(D); c.setLineDash([]);
      ring(now, el);
      if (!live || now - t0 < 0) { fxRaf = requestAnimationFrame(f); return; }
      const k = (now - t0) % LOOP / LOOP, [x, y, r] = at(k * total), s = 6;
      c.save(); c.translate(x, y); c.rotate(r); c.globalAlpha = .5 * Math.min(1, k / .06, (1 - k) / .08);
      drawCursor(c, s * 1.6); c.restore();
      fxRaf = requestAnimationFrame(f);
    };
    fxRaf = requestAnimationFrame(f);
  }
  function placeSigns() { if (clipK > .01 && !over) pickSigns(); iconG.children.forEach(m => m.visible = !!m.userData.on); }
  function draw() {
    if (vox) { const R = tileRect(), w = W(), h = H(), nx = px => px / w * 2 - 1, ny = py => 1 - py / h * 2;   // build blocks only for what the clip shows
      vox.update(cam, [lerp(nx(R.left), -1, clipK), lerp(ny(R.bottom), -1, clipK), lerp(nx(R.right), 1, clipK), lerp(ny(R.top), 1, clipK)]); }
    iconG.visible = icons && clipK > .01 && !over && !docking; if (iconG.visible) placeSigns();
    r.render(sc, cam);
    pins.forEach((p, i) => { v.copy(p.position).project(cam); const on = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1; labels[i].style.display = on ? '' : 'none'; const up = STOPS[i].up; const sx = (v.x + 1) / 2 * W(), sy = (1 - v.y) / 2 * H();
      labels[i].style.transform = labLeft[i] ? `translate(${(sx - labLeft[i]).toFixed(1)}px, ${sy.toFixed(1)}px) translate(-100%, -50%)` : `translate(${sx.toFixed(1)}px, ${(sy + (up ? -labOff[i] : labOff[i])).toFixed(1)}px) translate(-50%, ${up ? -100 : 0}%)`; }); }
  function clip(k) { const R = tileRect(), w = W(), h = H(); clipK = k;
    clipBox.style.clipPath = `inset(${lerp(R.top, 0, k)}px ${lerp(w - R.right, 0, k)}px ${lerp(h - R.bottom, 0, k)}px ${lerp(R.left, 0, k)}px)`; }
  const TILE_CELLS = S ? S.cells : 56;   // the tile shows about this many cells across
  const tileD = () => TILE_CELLS * H() / Math.max(40, tileRect().width) / (2 * Math.tan(cam.fov / 2 * D2R));
  const wf = () => 2 * Math.tan(cam.fov / 2 * D2R) * cam.aspect;   // view width per unit of distance
  // the hump of a flight frames the whole leg; with a style, a leg over 300 cells (the Atlantic) frames about 60% of it and the camera follows the cargo
  const farOf = (L, near) => Math.max(near * 1.25, (S && L > 300 ? L * .6 : L * 1.25) / wf());
  let shown = false, flying = false, curStop = 0, over = null;
  function show(i) { curStop = i; shown = true; const [x, z] = cellOf(STOPS[i]);
    tileLook(x, z, tileD()); markScale(); route(i, 0); range.visible = false; clip(0); lab.style.display = 'none'; layer.classList.add('on', 'tile'); draw(); }
  const api = {
    STOPS, show, timeScale,
    covers: () => shown && !over && clipK > .999,   // the map fills the whole screen, opaque: nothing under it needs drawing
    blocks: () => vox ? vox.stats() : null,   // instances drawn now, and the block size in cells
    hide() { shown = false; over = null; layer.classList.remove('on'); },
    // the whole route over the whole screen, before the order is taken (the order page). cy: where its middle sits, 0 top to 1 bottom
    overview(o = {}) {
      over = o; shown = true; curStop = 0; layer.classList.add('on'); layer.classList.remove('tile'); lab.style.display = ''; clip(1);
      const cs = STOPS.map(cellOf), xs = cs.map(c => c[0]), zs = cs.map(c => c[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
      const fill = o.fill ?? .86, d = Math.max((x1 - x0) / fill / wf(), (z1 - z0) / fill / (2 * Math.tan(cam.fov / 2 * D2R)) * 1.6);
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, ny = 1 - (o.cy ?? .5) * 2;
      look(cx, cz, d); cam.updateMatrixWorld(); const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(0, ny), cam);
      const p = new THREE.Vector3(); ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p); look(cx - (p.x - cx), cz - (p.z - cz), d);
      range.visible = false;
      dimLines.forEach(l => l.visible = false); markScale(); route(0, 0); startIntro(); draw(); flow();
    },
    // from the overview down into the tile, on stop i (the order is taken)
    async dock(i = 0) {
      if (!over) return show(i);
      over = null; endIntro(); STOPS.forEach((p, k) => labOff[k] = Math.round((p.lab ?? 14) * (k === STOPS.length - 1 ? 1.6 : 1.3))); labLeft.fill(0); const [x, z] = cellOf(STOPS[i]), p0 = cam.position.clone(); tileLook(x, z, tileD()); const p1 = cam.position.clone(); cam.position.copy(p0);
      lab.style.display = 'none'; range.visible = false; docking = true; dimLines.forEach(l => l.visible = true);
      await tween(900, k => { const e = ease(k); clip(1 - e); cam.position.lerpVectors(p0, p1, e); cam.lookAt(cam.position.x, 0, cam.position.z - cam.position.y * Math.tan(TILT)); markScale(); route(i, 0); draw(); });
      liftK = 0; dimLines.forEach((l, k) => { l.geometry.setFromPoints(legPts(STOPS[k], STOPS[k + 1])); l.geometry.computeBoundingSphere(); l.computeLineDistances(); });   // Frankfurt back on Frankfurt
      routeAll = STOPS.slice(1).flatMap((b, k) => legPts(STOPS[k], b)); signsFor = '';   // the signs make room for the real route
      docking = false; show(i);
    },
    // a still of the leg from stop i, t of the way, framed as fly() frames it (for lab shots; headless frames come too slowly for the tween)
    pose(i, t) {
      const a = STOPS[i], b = STOPS[i + 1], A = cellOf(a), B = cellOf(b), L = Math.hypot(A[0] - B[0], A[1] - B[1]);
      const near = S ? S.near : 300, far = farOf(L, near), hump = Math.sin(Math.PI * t);
      shown = true; layer.classList.add('on'); layer.classList.remove('tile'); lab.style.display = ''; clip(1);
      range.visible = true; range.position.set(B[0], LINE_Y, B[1]); route(i, t); const m = marker.position;
      look(lerp(m.x, (A[0] + B[0]) / 2, hump * .75), lerp(m.z, (A[1] + B[1]) / 2, hump * .75), lerp(near, far, hump)); markScale(); route(i, t); draw();
      leg.querySelector('.to').innerHTML = `<span class="kick">${a.t} to</span><b>${b.t}</b>`; leg.classList.add('on');
      leg.querySelector('.km').innerHTML = `${Math.round(km(a, b) * t).toLocaleString('en-US')}<span class="unit">km</span>`;
    },
    // fly the leg from stop i to i + 1, over the whole screen; onCovered runs once the map fills it
    async fly(i, onCovered) {
      flying = true;
      const a = STOPS[i], b = STOPS[i + 1], A = cellOf(a), B = cellOf(b), L = Math.hypot(A[0] - B[0], A[1] - B[1]), dist = km(a, b);
      const kmEl = leg.querySelector('.km'); leg.querySelector('.to').innerHTML = `<span class="kick">${a.t} to</span><b>${b.t}</b>`;
      const near = S ? S.near : 300, far = farOf(L, near);
      range.visible = true; range.position.set(B[0], LINE_Y, B[1]); lab.style.display = ''; layer.classList.remove('tile');
      const x0 = cam.position.x, z0 = cam.position.z - cam.position.y * Math.tan(TILT), d0 = cam.position.y / Math.cos(TILT);
      await tween(560 * api.timeScale, k => { const e = ease(k); clip(e); look(lerp(x0, A[0], e), lerp(z0, A[1], e), lerp(d0, near, e)); markScale(); route(i, 0); draw(); });
      leg.classList.add('on'); onCovered && onCovered();
      await tween(3000 * api.timeScale, k => { const e = ease(k), hump = Math.sin(Math.PI * e), m = marker.position;
        look(lerp(m.x, (A[0] + B[0]) / 2, hump * .75), lerp(m.z, (A[1] + B[1]) / 2, hump * .75), lerp(near, far, hump)); markScale(); route(i, e); draw();
        kmEl.innerHTML = `${Math.round(dist * e).toLocaleString('en-US')}<span class="unit">km</span>`; });
      await wait(400 * api.timeScale); leg.classList.remove('on');
      // land back in the tile, now centred on the new stop
      const [bx, bz] = cellOf(b); tileLook(bx, bz, tileD()); const p1 = cam.position.clone(); look(B[0], B[1], near); const p0 = cam.position.clone();
      await tween(560 * api.timeScale, k => { const e = ease(k); clip(1 - e); cam.position.lerpVectors(p0, p1, e); cam.lookAt(cam.position.x, 0, cam.position.z - cam.position.y * Math.tan(TILT)); markScale(); route(i + 1, 0); draw(); });
      flying = false; show(i + 1);
    },
  };
  if (!frame) window.__routeMap = api;   // the app's map, for stills from the headless driver
  return api;
}

// ---------------------------------------------------------------- voxel terrain (styles A to D)
// Blocks stand on a ground plane that carries the mosaic and the grid. They are rebuilt for what the camera sees, and far out
// they merge 2x2, 4x4 and so on, so no more than MAX_BLOCKS are drawn, in one draw call. Tops take the mosaic at full resolution.
const MAX_BLOCKS = 30000;
function blur(src, w, h, r) {   // three box passes, about a gaussian
  const a = Float32Array.from(src), b = new Float32Array(src.length), d = 2 * r + 1;
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) { const o = y * w; let acc = 0;
      for (let x = -r; x <= r; x++) acc += a[o + clamp(x, 0, w - 1)];
      for (let x = 0; x < w; x++) { b[o + x] = acc / d; acc += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let acc = 0;
      for (let y = -r; y <= r; y++) acc += b[clamp(y, 0, h - 1) * w + x];
      for (let y = 0; y < h; y++) { a[y * w + x] = acc / d; acc += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; } }
  }
  return a;
}
// 1 inside the mosaic, falling to 0 across the band at its edges: the blocks thin out, sink and grey, and the coast outlines take over
const EDGE_GLSL = /* glsl */`
uniform vec2 uMap; uniform vec4 uBand; uniform float uWave, uWB, uWF; uniform vec2 uWO;
float waveK(vec2 p) { return clamp((uWave - distance(p, uWO)) / uWB, 0., 1.); }   // 0 ahead of the wave, 1 once it has passed
float waveF(vec2 p) { float u = (uWave - distance(p, uWO)) / uWB, f = pow(clamp(1. - uWave / uWF, 0., 1.), 1.5);   // its crest and a weaker one behind, fading as it travels
  return (exp(-(u - .5) * (u - .5) * 10.) + .45 * exp(-(u - 2.4) * (u - 2.4) * 6.)) * f; }
float riseOf(float u) { if (u < .22) { float k = u / .22; return 3.4 * k * (2. - k); }   // a block's height factor across the wave: up to 3.4 times,
  float v = (u - .22) / .78; return 1. + 2.4 * exp(-3.5 * v) * cos(v * 7.8) * (1. - v); }   // then down past 1, a small rebound, still
float edgeAt(vec2 p) { vec4 k = smoothstep(0., 1., clamp(vec4(p, uMap - p) / uBand, 0., 1.)); return k.x * k.y * k.z * k.w; }
vec3 inkOf(vec3 c) { return dot(c, vec3(.3, .55, .15)) * vec3(.55, .7, .85); }   // the satellite colour pulled to the outlines' grey-blue
`;
const VOX_GLSL = EDGE_GLSL + /* glsl */`
uniform sampler2D uSat, uMask; uniform vec3 uSea, uGrid; uniform float uLift, uGap, uHS, uPx, uAvg;
vec3 satAt(vec2 p) { return texture2D(uSat, vec2(p.x / uMap.x, 1. - p.y / uMap.y)).rgb; }
vec4 maskAt(vec2 p) { float inside = step(0., p.x) * step(p.x, uMap.x) * step(0., p.y) * step(p.y, uMap.y); return texture2D(uMask, p / uMap) * inside * edgeAt(p); }
// a grid line every sp cells: a hairline core and a soft falloff, gone when the lines crowd closer than a few pixels
float lineG(vec2 p, float sp) {
  vec2 fw = max(fwidth(p), vec2(1e-5));
  vec2 g = abs(fract(p / sp + .5) - .5) * sp / fw / uPx; float d = min(g.x, g.y);   // css px
  return (exp(-d * d * 2.) * .7 + exp(-d * d / 6.) * .3) * smoothstep(10., 24., sp / max(fw.x, fw.y) / uPx);
}
float dotG(vec2 p, float sp) {
  vec2 fw = max(fwidth(p), vec2(1e-5));
  vec2 g = (fract(p / sp + .5) - .5) * sp / fw / uPx; float d2 = dot(g, g);
  return (exp(-d2 * .35) * .9 + exp(-d2 / 10.) * .35) * smoothstep(10., 24., sp / max(fw.x, fw.y) / uPx);
}
// m: r land, g land blurred, b height blurred. hn: this block's height, 0 to 1
float gridAt(vec2 p, vec4 m, float hn) {
  float land = m.g;
#if GRID == 1
  return max(lineG(p, 32.) * .6, lineG(p, 8.) * land);
#elif GRID == 2
  return max(max(lineG(p, 32.) * .6, lineG(p, 8.) * land * .8), lineG(p, 2.) * smoothstep(.22, .5, hn) * .9);
#elif GRID == 3
  return max(lineG(p, 32.) * .45 * (1. - land * .8), dotG(p, 8.) * land);
#else
  float hi = smoothstep(.12, .3, m.b);
  return max(max(lineG(p, 32.) * .55, lineG(p, 8.) * land * .7), max(lineG(p, 4.) * hi * .55, dotG(p, 8.) * land * .9));
#endif
}`;
function voxels(sc, meta, pix, satT, S, px) {
  const w = meta.w, h = meta.h, N = w * h, hn = new Float32Array(N);   // normalised height, -1 for water
  for (let i = 0; i < N; i++) { const a = pix[i * 4 + 3]; hn[i] = a ? Math.pow(a / 255, S.curve || 1.4) : -1; }
  const worldH = v => { const y = .12 + v * S.HS; return S.step ? Math.max(S.step, Math.ceil(y / S.step) * S.step) : y; };
  // block heights for blocks of 1, 2, 4... cells: a merged block is land when a quarter of its cells are, at their mean height
  const LV = {};
  for (let s = S.base; s <= 16; s *= 2) {
    const W = Math.ceil(w / s), H = Math.ceil(h / s), L = new Float32Array(W * H).fill(-1);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let n = 0, sum = 0;
      for (let y = j * s; y < Math.min(h, j * s + s); y++) for (let x = i * s; x < Math.min(w, i * s + s); x++) { const v = hn[y * w + x]; if (v >= 0) { n++; sum += v; } }
      if (n && n >= s * s * .25) L[j * W + i] = worldH(sum / n); }
    LV[s] = { W, H, L };
  }
  // land cells in a box, at once (summed area)
  const SA = new Int32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += hn[y * w + x] >= 0 ? 1 : 0; SA[(y + 1) * (w + 1) + x + 1] = SA[y * (w + 1) + x + 1] + row; } }
  const landIn = (x0, z0, x1, z1) => { x0 = clamp(Math.floor(x0), 0, w); x1 = clamp(Math.ceil(x1), 0, w); z0 = clamp(Math.floor(z0), 0, h); z1 = clamp(Math.ceil(z1), 0, h);
    return SA[z1 * (w + 1) + x1] - SA[z0 * (w + 1) + x1] - SA[z1 * (w + 1) + x0] + SA[z0 * (w + 1) + x0]; };

  // the mask the grid reads: land, land blurred (the grid thickens in over the coast), height blurred
  const land = new Float32Array(N), ht = new Float32Array(N);
  for (let i = 0; i < N; i++) { land[i] = hn[i] >= 0 ? 1 : 0; ht[i] = Math.max(0, hn[i]); }
  const bl = blur(land, w, h, 4), bh = blur(ht, w, h, 3), md = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) { md[i * 4] = land[i] * 255; md[i * 4 + 1] = Math.min(255, bl[i] * 255); md[i * 4 + 2] = Math.min(255, bh[i] * 255); md[i * 4 + 3] = 255; }
  const maskT = new THREE.DataTexture(md, w, h); maskT.magFilter = maskT.minFilter = THREE.LinearFilter; maskT.needsUpdate = true;

  const uniforms = { uSat: { value: satT }, uMask: { value: maskT }, uMap: { value: new THREE.Vector2(w, h) }, uSea: { value: new THREE.Color(SEA) },
    uGrid: { value: new THREE.Color('#3f9be8') }, uLift: { value: S.lift }, uGap: { value: S.gap }, uHS: { value: S.HS }, uPx: { value: px }, uAvg: { value: S.avg || 0 }, uBand: { value: new THREE.Vector4(...(S.band || [44, 44, 44, 44])) },
    uWave: { value: 1e5 }, uWB: { value: 30 }, uWF: { value: 1 }, uWO: { value: new THREE.Vector2() } };
  const defines = { GRID: S.grid };

  const groundM = new THREE.ShaderMaterial({ uniforms, defines,
    vertexShader: `varying vec3 vW; void main() { vec4 p = modelMatrix * vec4(position, 1.); vW = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: VOX_GLSL + `
varying vec3 vW;
void main() {
  vec2 p = vW.xz; vec4 m = maskAt(p); float inside = step(0., p.x) * step(p.x, uMap.x) * step(0., p.y) * step(p.y, uMap.y);
  float e = inside * edgeAt(p); vec3 sat = satAt(p);
  vec3 c = mix(uSea, mix(inkOf(sat), sat, e), smoothstep(0., .6, e));
  c *= mix(1., GRID == 3 ? .55 : .3, m.r);   // land under the blocks shows only in the seams
#if GRID == 4
  c += uGrid * m.g * (1. - m.r) * .12;   // a faint halo off the coast
#endif
  c += uGrid * gridAt(p, m, 0.) * .2;
  c = mix(uSea, c + uGrid * (gridAt(p, m, 0.) * 1.4 + .06) * waveF(p), smoothstep(0., .5, waveK(p)));
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}` });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000), groundM); ground.rotation.x = -Math.PI / 2; ground.position.set(w / 2, 0, h / 2); sc.add(ground);

  const blockM = new THREE.ShaderMaterial({ uniforms, defines,
    vertexShader: EDGE_GLSL + `
uniform float uGap; attribute vec4 inst; attribute vec4 nb;   // inst: corner x, corner z, height, size. nb: neighbour heights +x, -x, +z, -z
varying vec3 vW, vN, vL; varying vec4 vNb; varying float vS, vH, vE, vPop; varying vec2 vC;
void main() {
  float s = inst.w; vC = inst.xy + s * .5; vec3 p = position; vE = edgeAt(vC);
  vec3 wp = vec3(inst.x + s * (.5 + p.x * uGap), p.y * inst.z * mix(.15, 1., vE), inst.y + s * (.5 + p.z * uGap));   // sinking toward the edge
  float wk = clamp((uWave - distance(vC, uWO)) / (uWB * 4.), 0., 1.); float wv = (wk - .22) / .78, pop = wk < .22 ? sin(1.5708 * wk / .22) : exp(-3.5 * wv) * cos(wv * 7.8) * (1. - wv);
  wp.y = max(0., wp.y * riseOf(wk) + p.y * s * 5. * pop); vPop = max(pop, 0.); wp.xz = vC + (wp.xz - vC) * min(1., wk * 14.);   // blocks shoot up as the wave passes (by their own size too, so it shows from far out), then settle
  vW = wp; vN = normal; vL = p; vNb = nb; vS = s; vH = inst.z;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.);
}`,
    fragmentShader: VOX_GLSL + `
varying vec3 vW, vN, vL; varying vec4 vNb; varying float vS, vH, vE, vPop; varying vec2 vC;
void main() {
  vec2 p = vW.xz; vec4 m = maskAt(p); float top = step(.5, vN.y), hn = clamp((vH - .12) / uHS, 0., 1.);
  vec3 c = satAt(p) * uLift;
  c = mix(c, textureLod(uSat, vec2(vC.x / uMap.x, 1. - vC.y / uMap.y), log2(4. * vS)).rgb * uLift, uAvg);   // part the block's mean colour, so each block reads
#if GRID == 4
  float l = dot(c, vec3(.3, .55, .15)); c = mix(c, l * vec3(.72, .9, 1.2), .45) * (1. + hn * .6);   // toward the game's cool grey, higher is lighter
#endif
  float sh = top > .5 ? 1. : vN.x < -.5 ? .62 : vN.x > .5 ? .34 : vN.z > .5 ? .46 : .5;   // sides darker, lit from the upper left
  sh *= mix(mix(.5, 1., clamp(vL.y, 0., 1.)), 1., top);   // and darker toward the foot
  c *= sh;
  vec2 fw = max(fwidth(p), vec2(1e-5)), ed = (.5 - abs(vL.xz)) * uGap * vS / fw / uPx;   // css px to the top's edges
#if GRID == 1
  vec2 eP = (.5 - vL.xz) * vS / fw / uPx, eN = (.5 + vL.xz) * vS / fw / uPx;   // a bevel: dark on the lower right edges, light on the upper left
  c *= 1. - .28 * top * max(exp(-eP.x * eP.x * 1.5), exp(-eP.y * eP.y * 1.5));
  c += .035 * top * max(exp(-eN.x * eN.x * 1.5), exp(-eN.y * eN.y * 1.5));
#endif
#if GRID == 3
  c *= mix(1., mix(.6, 1., smoothstep(.5, 2., min(ed.x, ed.y))), top);   // edges darkened, each block on its own
#endif
#if GRID == 4
  vec4 lower = step(vNb + .01, vec4(vH));   // a light rim where the block steps down to its neighbour
  vec2 ex = exp(-ed * ed * .5);
  float rim = (lower.x * step(0., vL.x) + lower.y * step(vL.x, 0.)) * ex.x + (lower.z * step(0., vL.z) + lower.w * step(vL.z, 0.)) * ex.y;
  c += vec3(.06, .1, .15) * min(rim, 1.) * top;
#endif
  c = mix(uSea, mix(inkOf(c) * .8, c, vE), smoothstep(0., .45, vE));
  c += uGrid * gridAt(p, m, hn) * .17 * top;
  c += uGrid * waveF(vC) * .5 + uGrid * vPop * .3;   // lit while it is up
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}` });
  const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, .5, 0);
  const geo = new THREE.InstancedBufferGeometry(); geo.index = box.index; geo.setAttribute('position', box.attributes.position); geo.setAttribute('normal', box.attributes.normal);
  const instA = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BLOCKS * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const nbA = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BLOCKS * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('inst', instA); geo.setAttribute('nb', nbA); geo.instanceCount = 0;
  const blocks = new THREE.Mesh(geo, blockM); blocks.frustumCulled = false; sc.add(blocks);

  let built = null, count = 0;
  const band = S.band || [44, 44, 44, 44], sm = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const edgeF = (x, z) => sm(x / band[0]) * sm(z / band[1]) * sm((w - x) / band[2]) * sm((h - z) / band[3]);
  const hash = (x, z) => { const v = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return v - Math.floor(v); };
  function fill(b) {
    const s = b.s, L = LV[s], I = instA.array, B = nbA.array, at = (i, j) => i < 0 || j < 0 || i >= L.W || j >= L.H ? 0 : Math.max(0, L.L[j * L.W + i]);
    const i0 = Math.floor(b.x0 / s), i1 = Math.min(L.W - 1, Math.ceil(b.x1 / s)), j0 = Math.floor(b.z0 / s), j1 = Math.min(L.H - 1, Math.ceil(b.z1 / s));
    let n = 0;
    for (let j = j1; j >= j0 && n < MAX_BLOCKS; j--) for (let i = i0; i <= i1 && n < MAX_BLOCKS; i++) {   // near rows first
      const y = L.L[j * L.W + i]; if (y < 0) continue;
      const f = edgeF(i * s + s / 2, j * s + s / 2); if (f < 1 && hash(i * s, j * s) > f * 1.15) continue;
      const k = n * 4; I[k] = i * s; I[k + 1] = j * s; I[k + 2] = y; I[k + 3] = s;
      B[k] = at(i + 1, j); B[k + 1] = at(i - 1, j); B[k + 2] = at(i, j + 1); B[k + 3] = at(i, j - 1); n++;
    }
    geo.instanceCount = count = n;
    for (const A of [instA, nbA]) { A.clearUpdateRanges(); A.addUpdateRange(0, n * 4); A.needsUpdate = true; }
  }
  const ray = new THREE.Vector3(), top = S.HS + 1;
  // the ground the view rect sees, with room for the tallest blocks
  function footprint(cam, [ax, ay, bx, by]) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; const o = cam.position;
    for (const [nx, ny] of [[ax, ay], [bx, ay], [ax, by], [bx, by]]) {
      ray.set(nx, ny, .5).unproject(cam).sub(o);
      if (ray.y > -1e-4) return [0, 0, w, h];
      for (const y of [0, top]) { const t = (y - o.y) / ray.y, x = o.x + ray.x * t, z = o.z + ray.z * t; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    }
    return [x0, z0, x1, z1];
  }
  return {
    uniforms,
    stats: () => ({ n: count, s: built ? built.s : 0 }),
    update(cam, ndc) {
      cam.updateMatrixWorld();
      let [x0, z0, x1, z1] = footprint(cam, ndc);
      x0 = clamp(x0, 0, w); x1 = clamp(x1, 0, w); z0 = clamp(z0, 0, h); z1 = clamp(z1, 0, h);
      if (x1 - x0 < 1 || z1 - z0 < 1) { geo.instanceCount = count = 0; built = null; return; }
      const n1 = landIn(x0, z0, x1, z1);
      let s = S.base; while (s < 16 && n1 / (s * s) > MAX_BLOCKS * .85) s *= 2;
      if (built && built.s === s && x0 >= built.x0 && z0 >= built.z0 && x1 <= built.x1 && z1 <= built.z1) return;
      // a margin round the view, so small moves keep the blocks; less of it when the blocks would run out
      for (const mg of [.3, .12, 0]) {
        const mx = (x1 - x0) * mg + 4 * s, mz = (z1 - z0) * mg + 4 * s;
        const b = { s, x0: clamp(x0 - mx, 0, w), z0: clamp(z0 - mz, 0, h), x1: clamp(x1 + mx, 0, w), z1: clamp(z1 + mz, 0, h) };
        if (mg && landIn(b.x0, b.z0, b.x1, b.z1) / (s * s) > MAX_BLOCKS * .9) continue;
        fill(b); built = b; return;
      }
    },
  };
}

// the rest of the world as hairline coasts on the sea (world-atlas 50m land), dissolving into the mosaic at its edges and gone over it
function coasts(sc, meta, world, cellOf, uniforms) {
  const pts = [];
  for (const ring of world.land) for (let i = 0; i + 3 < ring.length; i += 2) {
    const lon0 = ring[i], lat0 = clamp(ring[i + 1], -84, 84), lon1 = ring[i + 2], lat1 = clamp(ring[i + 3], -84, 84);
    if (Math.abs(lon1 - lon0) > 180) continue;   // across the date line
    const a = cellOf({ lat: lat0, lon: lon0 }), b = cellOf({ lat: lat1, lon: lon1 }); pts.push(a[0], .03, a[1], b[0], .03, b[1]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const m = new THREE.ShaderMaterial({ uniforms: { ...uniforms, uLine: { value: new THREE.Color('#7f9db4') } }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: EDGE_GLSL + `uniform vec3 uLine; varying vec2 vP;
void main() {
  gl_FragColor = vec4(uLine, .42 * (1. - edgeAt(vP)) * waveK(vP));
  #include <colorspace_fragment>
}` });
  const l = new THREE.LineSegments(g, m); l.frustumCulled = false; l.renderOrder = 1; sc.add(l);
}

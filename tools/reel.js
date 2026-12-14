// Showreel renderer (dev only): drives the hero scene shot by shot on a 128 bpm grid and sends each
// composited frame to a local sink. At 32 fps a beat is exactly 15 frames, so every cut lands on a beat.
// The score (scratch music2.py) uses the same grid: b0-8 build, b8 drop, b24 colour, b32 roll, b35.5 silence, b36 impact.
import { createScene } from '../src/scene.js';

const W = 1280, H = 720, FPS = 32, BPM = 128, BEAT = 60 / BPM, SINK = 'http://127.0.0.1:5199/frame';
const END = 36, DURATION = END * BEAT + 3.5;
const BAR = Math.round((H - W / 2.35) / 2);          // cinemascope bars
const PAINTS = [
  { color: '#d2d6db', metalness: 0.75, roughness: 0.26 },
  { color: '#0b0b0c', metalness: 0.35, roughness: 0.2 },
  { color: '#c8141e', metalness: 0.2, roughness: 0.22 },
  { color: '#1f9bd6', metalness: 0.3, roughness: 0.22 },
  { color: '#16583f', metalness: 0.55, roughness: 0.25 },
  { color: '#c49d62', metalness: 0.8, roughness: 0.25 },
];
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => k * k * (3 - 2 * k);
const easeOut = (k) => 1 - (1 - k) ** 3;
const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
const orbit = (r, y, deg) => [Math.cos(deg * Math.PI / 180) * r, y, Math.sin(deg * Math.PI / 180) * r];

// [start beat, beats, caption, (k) => { cam, at, rot?, roll? }]  k runs 0..1 over the shot
const SHOTS = [
  // build: macro details lit only by the lamp flashes
  [0, 2, '01  Build', (k) => ({ cam: mix([3.4, 0.78, 1.6], [3.05, 0.74, 1.25], k), at: [2.0, 0.66, 0.55] })],
  [2, 2, '01  Build', (k) => ({ cam: mix([2.0, 0.28, 2.4], [1.55, 0.3, 2.1], k), at: [1.35, 0.34, 0.8] })],
  [4, 2, '01  Build', (k) => ({ cam: mix([-3.4, 0.95, 1.5], [-3.05, 0.9, 1.75], k), at: [-2.1, 0.85, 0.5] })],
  [6, 2, '01  Build', (k) => ({ cam: mix([0.4, 4.4, 0.7], [-0.4, 4.0, 0.5], k), at: [0, 0.8, 0], roll: lerp(-0.4, 0.2, k) })],
  // drop: one angle per beat
  [8, 1, '02  Drop', (k) => ({ cam: mix([5.7, 0.35, 4.5], [5.3, 0.4, 4.2], k), at: [0.3, 0.6, 0] })],
  [9, 1, '02  Drop', (k) => ({ cam: mix([-5.3, 2.4, -4.7], [-5.0, 2.2, -4.3], k), at: [0, 0.6, 0] })],
  [10, 1, '02  Drop', (k) => ({ cam: mix([0, 0.6, 7.8], [0, 0.6, 7.2], k), at: [0, 0.62, 0] })],
  [11, 1, '02  Drop', (k) => ({ cam: mix([7.8, 0.42, 0], [7.2, 0.45, 0], k), at: [0, 0.6, 0] })],
  // groove: two beats per shot, every one a different move
  [12, 2, '03  Line', (k) => { const x = lerp(-3.2, 2.2, ease(k)); return { cam: [x, 0.45, 3.1], at: [x + 0.8, 0.55, 0] }; }],
  [14, 2, '03  Line', (k) => ({ cam: orbit(6.3, 1.0, lerp(20, 68, ease(k))), at: [0.2, 0.6, 0] })],
  [16, 2, '04  Stance', (k) => ({ cam: mix([2.6, 0.3, 2.7], [1.3, 3.2, 3.4], ease(k)), at: [0.3, 0.6, 0] })],
  [18, 2, '04  Stance', (k) => ({ cam: mix([-7.4, 0.4, 2.2], [-5.6, 0.5, 1.5], ease(k)), at: [0, 0.6, 0] })],
  [20, 2, '04  Stance', (k) => ({ cam: [0.01, 7.2, 0.02], at: [0, 0, 0], rot: lerp(0, 1.0, ease(k)) })],
  [22, 2, '04  Stance', (k) => ({ cam: mix([4.9, 0.7, 3.7], [3.9, 0.7, 2.9], ease(k)), at: [0.4, 0.6, 0], roll: 0.2 })],
  // colour: one continuous orbit, a new paint on every beat
  [24, 8, '05  Colour', (k) => ({ cam: orbit(7.6, 1.1, lerp(-35, 125, k)), at: [0, 0.6, 0] })],
  // roll into the end
  [32, 2, '06  Studio', (k) => ({ cam: mix([0, 0.8, 9.4], [0, 0.75, 7.4], ease(k)), at: [0, 0.65, 0] })],
  [34, 1, '06  Studio', (k) => ({ cam: mix([3.3, 0.76, 1.45], [3.1, 0.74, 1.3], k), at: [2.0, 0.66, 0.55] })],
  [35, 1, '06  Studio', (k) => ({ cam: mix([1.9, 0.3, 2.3], [1.6, 0.3, 2.15], k), at: [1.35, 0.34, 0.8] })],
  [36, 99, '', (k) => ({ cam: mix([0, 1.2, 8.6], [0, 1.7, 11.5], easeOut(Math.min(1, k * 8))), at: [0, 0.7, 0] })],
];
const WORDS = [[8, 'PRECISION'], [16, 'PROTECTION'], [24, 'PERFECTION']];   // big type hits, two beats each
const INTRO_FLASH = [0, 3, 4, 7, 8, 10, 11, 12, 13, 14, 15];             // eighth-note steps, same as the score

// lamp levels for both bars at beat b
function lamps(b) {
  const decay = (age, d) => Math.exp(-age / d);
  if (b < 8) {
    const base = 0.06 + 0.12 * b / 8;
    const step = Math.floor(b * 2), age = (b * 2 - step) * BEAT / 2;
    const hit = INTRO_FLASH.includes(step) ? decay(age, 0.12) : 0;
    return [Math.max(base, step % 2 ? hit * 0.6 : hit), Math.max(base, step % 2 ? hit : hit * 0.6)];
  }
  if (b < 32) return [1, 1];
  if (b < 35.5) { const sub = b < 34 ? 2 : 4, age = (b * sub % 1) * BEAT / sub; const v = 0.15 + 0.85 * decay(age, 0.07); return [v, v]; }
  if (b < 36) return [0, 0];
  return [1, 1];
}

const status = document.getElementById('status');
const out = document.getElementById('out');
const g = out.getContext('2d');
await new FontFace('Clash', 'url(/fonts/clash-display-500.woff2)', { weight: '500' }).load().then((f) => document.fonts.add(f));

const glCanvas = document.querySelector('canvas.gl');
let loaded;
const ready = new Promise((res) => (loaded = res));
// onReady never resolves, so the hero's own animation loop never starts: this script draws every frame
const api = createScene(glCanvas, { paint: PAINTS[0], onReady: () => { loaded(); return new Promise(() => {}); }, onError: (e) => { status.textContent = 'error ' + e; } });
await ready;
const { renderer, scene, camera, car, applyLevels, setPaint } = api.rig;
renderer.setPixelRatio(2);                       // supersample, then scale down into the frame
dispatchEvent(new Event('resize'));

const grain = [0, 1, 2, 3].map(() => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const x = c.getContext('2d'), d = x.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0); return c;
});
const MARK = ['M3 19.5h26', 'M5 18c3-.4 5.2-6.6 11-6.6 4.6 0 7.4 3.4 10.6 6', 'M5 21c3 .4 5.2 6.6 11 6.6 4.6 0 7.4-3.4 10.6-6'].map((d) => new Path2D(d));
const shotAt = (b) => SHOTS.find(([s, n]) => b >= s && b < s + n) || SHOTS[SHOTS.length - 1];
const shake = (b, amp) => { const age = (b % 1) * BEAT; const e = amp * Math.exp(-age / 0.09); return [Math.sin(b * 91.7) * e, Math.cos(b * 53.3) * e]; };

let lastPaint = -1;
function drawFrame(n) {
  const t = n / FPS, b = t / BEAT;
  const [s0, len, caption, fn] = shotAt(b);
  const k = Math.min(1, (b - s0) / len);
  const s = fn(k);
  const paint = b >= 24 && b < 32 ? (Math.floor(b) - 23) % 6 : 0;
  if (paint !== lastPaint) { setPaint(PAINTS[paint]); lastPaint = paint; }
  applyLevels(lamps(b));
  car.rotation.y = s.rot ?? 0;

  // camera: the shot's move, a kick of shake and a lens punch on the drop beats
  const groove = b >= 8 && b < 32;
  const [sx, sy] = groove ? shake(b, b < 12 ? 0.05 : 0.025) : [0, 0];
  camera.aspect = W / H;
  camera.fov = 30 - (b >= 8 && b < 12 ? 3.5 * Math.exp(-(b % 1) * BEAT / 0.15) : 0);
  camera.clearViewOffset();
  camera.position.set(s.cam[0] + sx, s.cam[1] + sy, s.cam[2]);
  const roll = s.roll ?? 0;
  camera.up.set(Math.sin(roll), Math.cos(roll), 0);
  camera.lookAt(...s.at);
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);

  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  g.drawImage(renderer.domElement, 0, 0, W, H);
  const v = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.6)');
  g.fillStyle = v; g.fillRect(0, 0, W, H);
  g.globalAlpha = 0.05; g.globalCompositeOperation = 'overlay';
  for (let y = 0; y < H; y += 256) for (let x = 0; x < W; x += 256) g.drawImage(grain[n % 4], x, y);
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';

  // big type hits, cut out of the picture with a difference blend
  for (const [wb, word] of WORDS) {
    if (b < wb || b >= wb + 2) continue;
    const e = (b - wb) / 2, punch = 1 + 0.12 * Math.exp(-e * 12);
    g.save(); g.translate(W / 2, H / 2 + 40); g.scale(punch, punch);
    g.globalCompositeOperation = 'difference'; g.globalAlpha = e > 0.85 ? (1 - e) / 0.15 : 1;
    g.fillStyle = '#fff'; g.font = '500 132px Clash'; g.textAlign = 'center'; g.letterSpacing = `${lerp(14, 2, easeOut(e))}px`;
    g.fillText(word, 0, 0);
    g.restore(); g.letterSpacing = '0px';
  }
  // flashes: every cut, every colour beat, bigger on the drop and the impact
  const cutAge = (b - s0) * BEAT;
  const beatAge = (b % 1) * BEAT;
  let flash = s0 > 0 ? 0.45 * Math.exp(-cutAge / 0.05) : 0;
  if (b >= 24 && b < 32) flash = Math.max(flash, 0.35 * Math.exp(-beatAge / 0.05));
  for (const hit of [8, 36]) if (b >= hit) flash = Math.max(flash, Math.exp(-(b - hit) * BEAT / 0.18));
  if (flash > 0.01) { g.fillStyle = `rgba(255,255,255,${Math.min(1, flash)})`; g.fillRect(0, 0, W, H); }
  g.fillStyle = '#000'; g.fillRect(0, 0, W, BAR); g.fillRect(0, H - BAR, W, BAR);
  if (caption) {
    g.fillStyle = '#fff'; g.font = '500 14px Clash'; g.letterSpacing = '4px';
    g.fillText(caption.toUpperCase(), 56, H - BAR - 32);
    g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(56, H - BAR - 24, 36 + 120 * ((b % 4) / 4), 1);   // fills every bar of four beats
    g.letterSpacing = '0px';
  }
  // end title on the impact: the car sinks into black, the mark draws, the name settles
  if (b >= END) {
    const e = t - END * BEAT;
    g.fillStyle = `rgba(0,0,0,${0.82 * ease(Math.min(1, e / 0.9))})`; g.fillRect(0, BAR, W, H - 2 * BAR);
    g.save(); g.translate(W / 2 - 40, H / 2 - 110); g.scale(2.5, 2.5);
    g.strokeStyle = '#fff'; g.lineWidth = 1.6; g.lineCap = 'round';
    g.setLineDash([40, 40]); g.lineDashOffset = 40 * (1 - easeOut(Math.min(1, e / 0.8)));
    MARK.forEach((p, i) => { g.globalAlpha = i === 2 ? 0.35 : 1; g.stroke(p); });
    g.restore();
    const r = easeOut(Math.min(1, Math.max(0, (e - 0.3) / 0.8)));
    g.globalAlpha = r; g.fillStyle = '#fff'; g.textAlign = 'center';
    g.font = '500 64px Clash'; g.letterSpacing = `${lerp(24, -1, r)}px`;
    g.fillText('LuxureDetails', W / 2, H / 2 + 30);
    const r2 = easeOut(Math.min(1, Math.max(0, (e - 0.9) / 0.8)));
    g.globalAlpha = r2; g.fillStyle = 'rgba(255,255,255,.7)'; g.font = '500 16px Clash'; g.letterSpacing = '6px';
    g.fillText('LOVE IN EVERY DETAIL', W / 2, H / 2 + 76);
    g.globalAlpha = 1; g.textAlign = 'left'; g.letterSpacing = '0px';
  }
  const edge = Math.min((DURATION - t) / 0.8, 1);
  if (edge < 1) { g.fillStyle = `rgba(0,0,0,${1 - Math.max(0, edge)})`; g.fillRect(0, 0, W, H); }
}

console.assert(Math.abs(BEAT * FPS - 15) < 1e-9, 'a beat is 15 frames');
const total = Math.round(DURATION * FPS);
const preview = new URLSearchParams(location.search).get('b');
if (preview !== null) { drawFrame(Math.round(+preview * BEAT * FPS)); status.textContent = 'preview beat ' + preview; }
else {
  for (let n = 0; n < total; n++) {
    drawFrame(n);
    const blob = await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.95));
    await fetch(`${SINK}?i=${n}`, { method: 'POST', body: blob });
    status.textContent = `frame ${n + 1} / ${total}`;
  }
  status.textContent = 'done';
}

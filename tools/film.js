// The street film (dev only, not part of the site). Our 911, rigged in film-car.js, drives a choreographed run on the
// wet night road of film-street.js: launch, a right-hand drift, a pendulum into a left-hand drift, flat out into the fog.
// The motion comes from three curves (speed, racing line, drift angle); steering, wheel spin, rear slip, tyre smoke,
// skid marks and body roll / pitch (springs and dampers) all follow from it. Every frame is many sub-frames across a
// 180° shutter (motion blur, depth of field, anti-aliasing) in linear HDR, then bloom, grade and ACES.
// ?part=street|studio  ?scale=0.25 (1 = 7680x4320)  ?f=N | ?from=A&to=B&step=K  ?sub=N  ?p=1 (preview folder)  ?meta=1
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { makePath, buildStreet, noise2 } from './film-street.js';
import { rigCar, addLamps } from './film-car.js';
import { createScene } from '../src/scene.js';

const q = new URLSearchParams(location.search);
const PART = q.get('part') || 'street';
const SCALE = Number(q.get('scale') || 1);
const W = Math.round(7680 * SCALE / 2) * 2, H = Math.round(4320 * SCALE / 2) * 2;
const FPS = 24, BEAT = 60 / 144;                 // 144 BPM: one beat is exactly 10 frames
const STREET_FRAMES = 400, FRAMES = 528;         // street b0-40, studio b40-48 plus a 2 s tail
const SHUTTER = 1 / 48;                          // 180° shutter
const SINK = 'http://127.0.0.1:5198';
const status = document.getElementById('status');
const log = (m) => { status.textContent = m; return fetch(SINK + '/log', { method: 'POST', body: String(m) }).catch(() => {}); };
const yieldNow = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
const rng = mulberry(11);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };

// slow motion: beats 20-22 play the run at 0.3x. t = edit time, ct = the car's time
const SLOW0 = 20 * BEAT, SLOW1 = 22 * BEAT, SLOW = 0.3;
const ctOf = (t) => (t < SLOW0 ? t : t < SLOW1 ? SLOW0 + (t - SLOW0) * SLOW : t - (SLOW1 - SLOW0) * (1 - SLOW));

const canvas = document.querySelector('canvas.gl');
canvas.width = W; canvas.height = H;
// one context for both parts: no MSAA (sub-frames anti-alias), kept after drawing so toBlob can read it
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
const setup = (r) => { r.setPixelRatio(1); r.setSize(W, H, false); r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; };

const part = PART === 'studio' ? await studioPart() : await streetPart();
const { renderer, camera } = part;
const post = makePost(renderer);

if (q.has('meta')) { await fetch(SINK + '/meta', { method: 'POST', body: JSON.stringify(part.meta()) }); log('meta sent'); }
const SUB = Number(q.get('sub') || 0);
const lo = PART === 'studio' ? STREET_FRAMES : 0, hi = PART === 'studio' ? FRAMES - 1 : STREET_FRAMES - 1;
const from = Math.max(lo, Number(q.get('from') ?? q.get('f') ?? lo)), to = Math.min(hi, Number(q.get('to') ?? q.get('f') ?? from)), step = Number(q.get('step') || 1);
const started = performance.now();
for (let f = from; f <= to && !q.has('meta'); f += step) {
  const t0 = performance.now();
  await renderFrame(f);
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.95));
  await fetch(`${SINK}/frame?i=${f}${q.has('p') ? '&p=1' : ''}`, { method: 'POST', body: blob });
  await log(`${PART} frame ${f} in ${((performance.now() - t0) / 1000).toFixed(1)}s`);
}
const out = document.getElementById('out'); out.width = 960; out.height = 540;
out.getContext('2d').drawImage(canvas, 0, 0, 960, 540);
await log(`${PART} done ${from}-${to} in ${((performance.now() - started) / 60000).toFixed(1)} min`);
document.title = 'done';

// ---------------------------------------------------------------- frame: sub-frames across the shutter
async function renderFrame(f) {
  const t = f / FPS, bt = f / Math.round(BEAT * FPS);          // beats counted in whole frames: cuts land exactly
  const shot = part.shots.find((s) => bt < s.b[1]) ?? part.shots.at(-1), n = SUB || Math.round((shot.sub || 20) * 1.5);
  part.perFrame?.(t);
  post.begin();
  for (let i = 0; i < n; i++) {
    const ti = t + ((i + 0.5) / n - 0.5) * SHUTTER;
    const ct = part.pose(ti);
    placeCamera(shot, ti, i, n);
    part.afterCamera?.(ct);
    post.add(part.scene, camera, 1 / n);
    if (i % 4 === 3) await yieldNow();
  }
  const b0 = shot.b[0] * BEAT, b1 = shot.b[1] * BEAT;
  const fade = (shot.fadeIn ? smooth(0, shot.fadeIn * BEAT, t - b0) : 1) * (shot.fadeOut ? smooth(0, shot.fadeOut * BEAT, b1 - t) : 1);
  post.finish({ fade, exposure: shot.exp ?? 1.15, seed: f, titles: part.titles?.(t) });
}

// a shot: eye and target move from their first to their second spec over the shot; specs live in the part's frames
function placeCamera(shot, t, i, n) {
  const u = clamp((t / BEAT - shot.b[0]) / (shot.b[1] - shot.b[0]));
  const e = shot.ease === 'in' ? u * u * u : u * u * (3 - 2 * u);
  const pick = (a) => (a.length === 1 ? part.resolve(a[0], t) : part.resolve(a[0], t).lerp(part.resolve(a[1], t), e));
  const eye = pick(shot.eye), at = pick(shot.at);
  if (shot.shake) {
    const sh = (k) => (noise2(t * 1.9, k * 13.1) - 0.5) * 2 + 0.45 * (noise2(t * 7.3, k * 7.7) - 0.5) * 2;
    eye.add(new THREE.Vector3(sh(1), sh(2), sh(3)).multiplyScalar(shot.shake));
    at.add(new THREE.Vector3(sh(4), sh(5), sh(6)).multiplyScalar(shot.shake * 0.5));
  }
  camera.fov = shot.fov.length === 1 ? shot.fov[0] : shot.fov[0] + (shot.fov[1] - shot.fov[0]) * e;
  camera.aspect = W / H;
  camera.position.copy(eye); camera.lookAt(at);
  // depth of field: each sub-frame looks through another point of the lens (golden-angle spiral), focused on the target
  const ang = i * 2.39996, rad = (shot.ap || 0) * Math.sqrt((i + 0.5) / n);
  camera.position.add(new THREE.Vector3(Math.cos(ang) * rad, Math.sin(ang) * rad, 0).applyQuaternion(camera.quaternion));
  camera.lookAt(at);
  camera.setViewOffset(W, H, halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5, W, H);   // sub-pixel jitter: anti-aliasing
  camera.updateProjectionMatrix();
  return { eye, at };
}

// ---------------------------------------------------------------- the street
async function streetPart() {
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl });
  setup(renderer);
  renderer.shadowMap.autoUpdate = false;           // shadows once per sub-frame (pose), not again for the mirror pass
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, W / H, 0.08, 1000);

  // our model, same materials as the approved concept, rigged
  const gltf = await new GLTFLoader().setDRACOLoader(new DRACOLoader()).loadAsync('/models/porsche-911.glb');
  const model = gltf.scene;
  const paint = new THREE.MeshPhysicalMaterial({ color: 0xc9cdd3, metalness: 0.7, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.02 });
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    const m = o.material;
    if (m.name === 'paint') o.material = paint;
    else if (m.name === 'window') Object.assign(m, { color: new THREE.Color(0x020304), roughness: 0.02, metalness: 0.1, opacity: 0.97 });
    else if (m.name === 'glass') Object.assign(m, { color: new THREE.Color(0x0a0a0a), roughness: 0, metalness: 0.9 });
    else if (m.name === 'silver') Object.assign(m, { roughness: 0.18, metalness: 1 });
    else if (m.name === 'rubber') Object.assign(m, { color: new THREE.Color(0x0e0e0e), roughness: 0.85, metalness: 0 });
    else if (m.name === 'coat') Object.assign(m, { roughness: 0.25, metalness: 1 });
    else if (m.name === 'lights') Object.assign(m, { emissive: new THREE.Color(0xeaf2ff), emissiveIntensity: 6 });
    else if (m.name === 'license') o.visible = false;
  });
  normalise(model);
  const car = new THREE.Group();
  scene.add(car);
  const rig = rigCar(car, model);
  const lamps = addLamps(rig, puffTex());
  const front = rig.wheels.find((w) => w.front), rear = rig.wheels.find((w) => !w.front);
  const A_F = front.hub.x, B_R = -rear.hub.x, R = rear.radius;

  // ---- speed (m/s) over car time; the car waits 8 beats, launches on the drop, brakes into each bend ----
  const DT = 1 / 600, CT_MAX = 17.6, N = Math.round(CT_MAX / DT) + 1;
  const speedAt = pchip([[0, 0], [8 * BEAT, 0], [3.6, 5], [4.4, 15], [5.1, 23], [5.55, 24], [5.95, 19.5], [6.4, 18], [8.8, 18.5], [9.6, 21.5], [10.5, 22], [11.0, 18.5], [11.4, 17], [12.9, 17.5], [13.6, 25], [14.6, 31], [16, 35], [CT_MAX, 37]]);
  const V = new Float64Array(N), S = new Float64Array(N);
  for (let i = 0; i < N; i++) { V[i] = speedAt(i * DT); if (i) S[i] = S[i - 1] + (V[i - 1] + V[i]) / 2 * DT; }
  const lt = (A, ct) => { const f = clamp(ct / DT, 0, N - 1.000001), i = Math.floor(f); return A[i] + (A[i + 1] - A[i]) * (f - i); };
  const S0 = 60;                                   // 60 m of road behind the start line
  const sAt = (ct) => S0 + lt(S, ct);
  const ctAtS = (s) => { let a = 0, b = N - 1; while (b - a > 1) { const m = (a + b) >> 1; if (S0 + S[m] < s) a = m; else b = m; } return b * DT; };

  // ---- the road: built so each bend starts exactly where the car is on its beat ----
  const E1 = 14 * BEAT, E2 = ctOf(28 * BEAT), K1 = 1 / 38, K2 = -1 / 28;
  const sE1 = sAt(E1), L1 = sAt(E2) - sE1 - 75;
  console.assert(L1 > 10, 'no room between the bends', L1);
  const path = makePath([
    { len: sE1, k0: 0, k1: 0 }, { len: 12, k0: 0, k1: K1 }, { len: 51, k0: K1, k1: K1 }, { len: 12, k0: K1, k1: 0 },
    { len: L1, k0: 0, k1: 0 }, { len: 10, k0: 0, k1: K2 }, { len: 22, k0: K2, k1: K2 }, { len: 10, k0: K2, k1: 0 }, { len: 420, k0: 0, k1: 0 },
  ]);
  const sX1 = sE1 + 75, sE2 = sX1 + L1, sX2 = sE2 + 42, X1 = ctAtS(sX1), X2 = ctAtS(sX2);
  const street = buildStreet(scene, renderer, path, { curves: [{ sE: sE1, sX: sX1, sign: 1 }, { sE: sE2, sX: sX2, sign: -1 }], W, H, rng });
  const mirror = scene.children.find((o) => o.isReflector);

  // racing line (metres right of the centre line): wide, clip the inside, wide again; the S swaps sides in between
  const latAt = pchip([[0, -1.3], [sE1 - 30, -1.6], [sE1 - 6, -3.2], [sE1 + 33, 2.6], [sX1 + 3, -3.0], [sE2 - 1, 3.0], [sE2 + 21, -2.6], [sX2 + 10, 2.4], [sX2 + 70, 1.8], [path.length + 10, 1.8]]);
  // drift angle (rad, + = nose further right than the travel): a launch fishtail, a flick into each bend, a pendulum between
  const betaKeys = [[0, 0], [8 * BEAT + 0.05, 0], [3.75, 0.05], [4.05, -0.035], [4.35, 0.02], [4.8, 0],
    [E1 - 0.55, 0], [E1 - 0.22, -0.12], [E1 + 0.2, 0.42], [E1 + 0.55, 0.7], [E1 + 0.95, 0.6], [E1 + 1.5, 0.66], [E1 + 2.1, 0.58], [E1 + 2.7, 0.64],
    [X1 - 0.9, 0.6], [X1 - 0.2, 0.45], [E2 - 0.35, 0.3], [E2 + 0.15, -0.35], [E2 + 0.5, -0.72], [E2 + 0.9, -0.6], [E2 + 1.4, -0.66],
    [X2 - 0.5, -0.55], [X2 - 0.1, -0.2], [X2 + 0.3, 0.07], [X2 + 0.7, -0.02], [X2 + 1.1, 0], [CT_MAX, 0]];
  console.assert(betaKeys.every((k, i) => !i || k[0] > betaKeys[i - 1][0]), 'drift keys out of order', betaKeys);
  const betaKey = pchip(betaKeys);
  const betaAt = (ct) => { const b = betaKey(ct); return b + (0.03 * (noise2(ct * 2.1, 3.7) - 0.5) * 2 + 0.015 * (noise2(ct * 5.3, 9.1) - 0.5) * 2) * Math.min(1, Math.abs(b) / 0.4); };
  const REVS = [3, 4, 5, 6, 6.5, 7].map((b) => b * BEAT);    // throttle blips while it waits
  const rev = (ct) => REVS.reduce((a, r) => { const x = ct - r; return x < 0 ? a : a + (1 - Math.exp(-x / 0.04)) * Math.exp(-x / 0.35); }, 0);
  const launchSlip = (ct) => { const x = ct - 8 * BEAT; return x < 0 ? 0 : 6 * Math.min(1, x / 0.05) * Math.max(0, 1 - x / 1.3) ** 2; };

  // ---- the whole run, every 1/600 s: pose, steering, wheels, springs, smoke, marks, engine ----
  const PX = new Float64Array(N), PZ = new Float64Array(N), HD = new Float64Array(N), CHI = new Float64Array(N), BETA = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const ct = i * DT, s = sAt(ct), a = path.at(s), lat = latAt(s);
    CHI[i] = a.psi + Math.atan(latAt(s + 0.5) - latAt(s - 0.5));
    BETA[i] = betaAt(ct); HD[i] = CHI[i] + BETA[i];
    PX[i] = a.x - Math.sin(a.psi) * lat; PZ[i] = a.z + Math.cos(a.psi) * lat;
  }
  const d = (A, i, k) => { const a = Math.max(0, i - k), b = Math.min(N - 1, i + k); return (A[b] - A[a]) / ((b - a) * DT); };
  const VX = new Float64Array(N), VZ = new Float64Array(N), OM = new Float64Array(N);
  for (let i = 0; i < N; i++) { VX[i] = d(PX, i, 18); VZ[i] = d(PZ, i, 18); OM[i] = d(HD, i, 12); }
  const STEER = new Float64Array(N), TF = new Float64Array(N), TR = new Float64Array(N), BRK = new Float64Array(N), SMK = new Float64Array(N);
  const RX = new Float64Array(N), RZ = new Float64Array(N), HY = new Float64Array(N), RPM = new Float64Array(N), GEAR = new Uint8Array(N), THR = new Float32Array(N), SLIDE = new Float32Array(N);
  const GEARS = [3.91, 2.29, 1.65, 1.3, 1.08, 0.88, 0.62], FINAL = 3.44;
  const puffs = [], marks = [[], []], shifts = [];
  let rx = 0, rxv = 0, rz = 0, rzv = 0, hy = 0, hyv = 0, gear = 0;
  for (let i = 0; i < N; i++) {
    const ct = i * DT, v = V[i], h = HD[i], b = BETA[i], w = OM[i], ch = Math.cos(h), sh = Math.sin(h);
    const ax = d(VX, i, 18), az = d(VZ, i, 18), aF = ax * ch + az * sh, aR = -ax * sh + az * ch;
    // axle velocities in the car's frame (forward, right): the rear slides out, the fronts point where they travel
    const vF = v * Math.cos(b), vfR = -v * Math.sin(b) + w * A_F, vrR = -v * Math.sin(b) - w * B_R;
    const steer = Math.atan2(vfR, Math.max(vF, 0.05)) + 0.05 * Math.tanh(aR / 6);
    STEER[i] = clamp(0.1 + (steer - 0.1) * smooth(0.3, 2.5, v), -0.75, 0.75);     // parked with a little lock on
    const drifting = smooth(0.1, 0.25, Math.abs(b));
    const slip = launchSlip(ct) + vF * (0.2 + 0.8 * Math.min(1, Math.abs(b) / 0.55)) * drifting;   // tyre surface speed over the road
    if (i) { TF[i] = TF[i - 1] + vF / R * DT; TR[i] = TR[i - 1] + (vF + slip) / R * DT; }
    SLIDE[i] = Math.hypot(vrR, slip);
    SMK[i] = Math.max(clamp((Math.abs(vrR) - 1.5) / 6), clamp((slip - 2) / 8));
    BRK[i] = clamp((-aF - 2) / 4);
    // body on springs: rolls out of the turn, squats under power, dives under braking, rocks with each blip
    const bump = smooth(0, 5, v) * (noise2(sAt(ct) * 0.9, 1.3) - 0.5);
    const tRx = -0.0045 * aR + 0.01 * rev(ct) + 0.004 * bump, tRz = 0.0032 * aF, tHy = -0.001 * Math.abs(aF) + 0.006 * bump;
    const wr = 2 * Math.PI * 1.6, wp = 2 * Math.PI * 1.8, wh = 2 * Math.PI * 2.2;
    rxv += (wr * wr * (tRx - rx) - 2 * 0.45 * wr * rxv) * DT; rx += rxv * DT;
    rzv += (wp * wp * (tRz - rz) - 2 * 0.5 * wp * rzv) * DT; rz += rzv * DT;
    hyv += (wh * wh * (tHy - hy) - 2 * 0.5 * wh * hyv) * DT; hy += hyv * DT;
    RX[i] = rx; RZ[i] = rz; HY[i] = hy;
    // engine: 7-speed box, shifts at 7500, drops a gear when braking hard; for the sound design
    const wheelRpm = (vF + slip) / R * 60 / (2 * Math.PI);
    if (wheelRpm * FINAL * GEARS[gear] > 7500 && gear < 6) { gear++; shifts.push(ct); }
    if (BRK[i] > 0.4 && gear > 1 && wheelRpm * FINAL * GEARS[gear - 1] < 6800) { gear--; shifts.push(-ct); }
    RPM[i] = v < 0.5 ? 950 + 5600 * Math.min(1, rev(ct)) : Math.max(wheelRpm * FINAL * GEARS[gear], ct < 8 * BEAT + 1.2 ? 5200 : 2200);
    GEAR[i] = gear + 1; THR[i] = aF > 0.5 || drifting > 0.5 ? 1 : BRK[i] > 0.1 ? 0 : 0.35;

    // tyre smoke from the rear contact patches; spray off all four tyres at speed on the wet road
    const fx = ch, fz = sh, rX = -sh, rZ = ch;
    const at = (hx, hz) => ({
      x: PX[i] + fx * hx + rX * hz, z: PZ[i] + fz * hx + rZ * hz,
      vx: VX[i] + w * (rX * hx - fx * hz), vz: VZ[i] + w * (rZ * hx - fz * hz),
    });
    if (i % 10 === 0 && SMK[i] > 0.04) for (const wh2 of rig.wheels.filter((x) => !x.front)) {
      const p = at(wh2.hub.x - 0.2, wh2.hub.z);
      puffs.push({ tb: ct, x: p.x, y: 0.2, z: p.z, vx: p.vx * 0.3 + (rng() - 0.5) * 1.2 - fx * slip * 0.12, vy: 0.35 + rng() * 0.6, vz: p.vz * 0.3 + (rng() - 0.5) * 1.2 - fz * slip * 0.12,
        life: 2.2 + rng() * 1.3, s0: 0.5 + rng() * 0.3, grow: 1.5 + rng() * 0.9, op: (0.13 + rng() * 0.1) * SMK[i], k: Math.floor(rng() * 4), rot: rng() * 6.28, sr: (rng() - 0.5) * 0.8, seed: rng() * 100, spray: false });
    }
    if (i % 15 === 0 && v > 9) for (const wh2 of rig.wheels) {
      const p = at(wh2.hub.x - 0.35, wh2.hub.z * 1.05);
      puffs.push({ tb: ct, x: p.x, y: 0.12, z: p.z, vx: p.vx * 0.55 + (rng() - 0.5) * 0.8, vy: 0.25 + rng() * 0.3, vz: p.vz * 0.55 + (rng() - 0.5) * 0.8,
        life: 0.6 + rng() * 0.35, s0: 0.3, grow: 1.6, op: (wh2.front ? 0.015 : 0.03) * smooth(9, 30, v), k: Math.floor(rng() * 4), rot: rng() * 6.28, sr: 0, seed: rng() * 100, spray: true });
    }
    if (i % 20 === 0) rig.wheels.filter((x) => !x.front).forEach((wh2, j) => {
      const p = at(wh2.hub.x, wh2.hub.z), sp = Math.hypot(p.vx, p.vz) || 1;
      marks[j].push(SMK[i] > 0.08 ? { x: p.x, z: p.z, dx: p.vx / sp, dz: p.vz / sp, wd: 0.24 + 0.3 * Math.abs(vrR) / (Math.hypot(vrR, vF) || 1), a: Math.min(1, SMK[i]) * 0.5, ct } : null);
    });
  }
  scene.add(skidMesh(marks));
  const skidCt = scene.getObjectByName('skids').material.userData.ct;

  // ---- smoke sprites, lit by the street lamps (forward scattering) and the tail lights ----
  const smokeTex = [0, 1, 2, 3].map(() => cloudTex());
  const POOL = 900;
  const sprites = Array.from({ length: POOL }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex[0], transparent: true, depthWrite: false, fog: true })); s.visible = false; scene.add(s); return s; });
  const WIND = new THREE.Vector3(0.5, 0, 0.25);
  let lit = [];
  const lightsOn = (ct) => (ct < 0.625 ? 0 : ct < 0.665 ? 0.7 : ct < 0.705 ? 0.1 : 1);
  const tails = rig.tails.map(() => new THREE.Vector3());
  function poseSmoke(ct) {
    const cam = camera.position;
    rig.tails.forEach((p, k) => tails[k].copy(p).applyMatrix4(car.matrixWorld));
    const tailI = 2.5 * lightsOn(ct) * (1 + 2.2 * lt(BRK, ct));
    let lo2 = 0, hi2 = puffs.length;
    while (lo2 < hi2) { const m = (lo2 + hi2) >> 1; if (puffs[m].tb < ct - 3.6) lo2 = m + 1; else hi2 = m; }
    let n = 0;
    for (let j = lo2; j < puffs.length && puffs[j].tb <= ct && n < POOL; j++) {
      const p = puffs[j], age = ct - p.tb;
      if (age > p.life) continue;
      const fd = (1 - Math.exp(-1.4 * age)) / 1.4, size = p.s0 + p.grow * age ** 0.75;
      const x = p.x + p.vx * fd + WIND.x * age + 0.35 * age * (noise2(p.seed, age * 0.8) - 0.5) * 2;
      const z = p.z + p.vz * fd + WIND.z * age + 0.35 * age * (noise2(p.seed + 50, age * 0.8) - 0.5) * 2;
      const y = Math.max(p.y + p.vy * fd + (p.spray ? 0.1 : 0.32) * age, size * 0.32);
      const dc = Math.hypot(cam.x - x, cam.y - y, cam.z - z);
      const op = p.op * smooth(0, p.spray ? 0.05 : 0.15, age) * (1 - age / p.life) ** 1.5 * smooth(0.2, 1.2, dc - size * 0.5);
      if (op < 0.002) continue;
      let r = 0.025, g = 0.03, b = 0.045;
      for (const L of lit) {
        if (!L.intensity) continue;
        const lx = L.pos.x - x, ly = L.pos.y - y, lz = L.pos.z - z, dl = Math.hypot(lx, ly, lz);
        const cosT = -(lx * (cam.x - x) + ly * (cam.y - y) + lz * (cam.z - z)) / (dl * dc);   // light travel vs view direction
        const e = L.intensity / (dl * dl) * smooth(0.45, 0.75, ly / dl) * (0.5 + 0.5 * 0.75 / (1.25 - cosT) ** 1.5) * 0.35 / Math.PI;
        r += e * 0.87; g += e * 0.92; b += e;
      }
      for (const tp of tails) { const d2 = Math.max(0.3, tp.distanceToSquared(new THREE.Vector3(x, y, z))); r += tailI / d2 * 0.05; g += tailI / d2 * 0.002; }
      const s = sprites[n++], m = s.material;
      s.visible = true; s.position.set(x, y, z); s.scale.set(size, size, 1);
      m.map = smokeTex[p.k]; m.opacity = op; m.rotation = p.rot + p.sr * age;
      const k = p.spray ? 0.85 : 0.7;
      m.color.setRGB(Math.min(r * k, 3), Math.min(g * k, 3), Math.min(b * k, 3));
    }
    for (; n < POOL && sprites[n].visible; n++) sprites[n].visible = false;
  }

  // the car reflects the street around it: a cube map from the car's position, once per frame
  const cubeRT = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType });
  const cubeCam = new THREE.CubeCamera(0.1, 1000, cubeRT);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const carMats = new Set();
  car.traverse((o) => o.isMesh && carMats.add(o.material));
  let envRT = null;

  const shots = [
    // ignition: the car waits under the lamps, lights come on, the engine blips
    { b: [0, 2], eye: [['c', 2.8, 0.33, 2.05], ['c', 2.4, 0.3, 1.85]], at: [['c', 1.2, 0.36, 0.8]], fov: [30], ap: 0.016, fadeIn: 0.8 },
    { b: [2, 4], eye: [['c', -4.4, 0.42, -2.5], ['c', -3.8, 0.4, -2.15]], at: [['c', -1.6, 0.72, -0.35]], fov: [30], ap: 0.022 },
    { b: [4, 6], eye: [['c', 1.0, 1.05, -9.8], ['c', -0.4, 1.0, -9.6]], at: [['c', 0.2, 0.7, 0]], fov: [26], ap: 0.035 },
    { b: [6, 8], eye: [['c', 5.4, 0.24, 1.1], ['c', 4.7, 0.3, 0.8]], at: [['c', 1.7, 0.55, 0.15]], fov: [33], ap: 0.02 },
    // launch
    { b: [8, 10], eye: [['r', 3.34, -6.5, 0.38, -2.2]], at: [['c', -0.5, 0.55, 0], ['c', 0, 0.6, 0]], fov: [30, 25], ap: 0.02, sub: 28 },
    { b: [10, 12], eye: [['p', 1.2, 0.68, 6.0], ['p', -0.6, 0.68, 6.0]], at: [['p', 0.3, 0.55, 0]], fov: [28], ap: 0.03, shake: 0.012, sub: 36 },
    { b: [12, 14], eye: [['p', 9.5, 0.95, 1.0], ['p', 7.6, 0.85, 0.5]], at: [['p', 0, 0.6, 0]], fov: [30], ap: 0.03, shake: 0.016, sub: 32 },
    // the right-hander: flicked in, held sideways
    { b: [14, 16], eye: [['r', 6.6, 6, 4.2, -6.2]], at: [['c', 0.3, 0.5, 0]], fov: [32], ap: 0.03, sub: 28 },
    { b: [16, 18], eye: [['r', 7.55, 1.5, 0.45, -5.9]], at: [['c', 0, 0.55, 0]], fov: [30], ap: 0.025, sub: 32 },
    { b: [18, 20], eye: [['c', 3.5, 0.6, -2.0], ['c', 3.15, 0.52, -1.75]], at: [['c', 1.2, 0.36, -0.75]], fov: [30], ap: 0.018, shake: 0.012, sub: 28 },
    { b: [20, 22], eye: [['p', 11, 0.5, -1.4], ['p', 10.4, 0.48, -1.3]], at: [['p', 0, 0.65, 0.3]], fov: [26, 24], ap: 0.05, sub: 24 },   // slow motion
    { b: [22, 24], eye: [['p', -7.8, 1.6, -0.9], ['p', -6.6, 1.45, -0.5]], at: [['p', 0, 0.7, 0.2]], fov: [32], ap: 0.03, shake: 0.02, sub: 28 },
    // into the back of the car: black
    { b: [24, 26], eye: [['c', -9.5, 1.15, -0.5], ['c', -2.4, 0.74, 0]], at: [['c', -1.4, 0.72, 0], ['c', -1.8, 0.7, 0]], fov: [30, 38], ease: 'in', ap: 0.02, shake: 0.015, fadeOut: 0.35, sub: 28 },
    // the S: a pendulum into the left-hander
    { b: [26, 28], eye: [['r', 11.55, 5, 0.5, -6.4]], at: [['c', 0.6, 0.6, 0]], fov: [30], ap: 0.025, fadeIn: 0.3, sub: 28 },
    { b: [28, 30], eye: [['p', 4, 6.4, 4.6], ['p', -0.6, 6.0, 4.0]], at: [['p', -0.3, 0.3, -0.2]], fov: [38], ap: 0.03, shake: 0.01, sub: 28 },
    { b: [30, 32], eye: [['c', -3.5, 0.32, 2.25], ['c', -3.15, 0.3, 2.0]], at: [['c', -1.25, 0.34, 0.8]], fov: [34], ap: 0.018, shake: 0.014, sub: 28 },
    { b: [32, 34], eye: [['c', -10.5, 1.4, 0.9], ['c', -2.4, 0.74, 0]], at: [['c', -1.4, 0.72, 0], ['c', -1.8, 0.7, 0]], fov: [30, 38], ease: 'in', ap: 0.02, shake: 0.015, fadeOut: 0.35, sub: 28 },
    // flat out, then gone into the fog
    { b: [34, 36], eye: [['r', 15.05, 0, 0.26, 0.3]], at: [['c', 1.2, 0.5, 0]], fov: [28], ap: 0.02, fadeIn: 0.2, sub: 36 },
    { b: [36, 38], eye: [['p', 0.8, 0.55, -4.8], ['p', -0.5, 0.55, -4.8]], at: [['p', 0, 0.55, 0]], fov: [30], ap: 0.03, shake: 0.02, sub: 36 },
    { b: [38, 40], eye: [['r', 15.9, -8, 1.25, 0.2]], at: [['c', 0, 0.6, 0]], fov: [24, 20], ap: 0.02, fadeOut: 1.0, sub: 28 },
  ];

  function pose(t) {
    const ct = ctOf(t);
    car.position.set(lt(PX, ct), 0, lt(PZ, ct)); car.rotation.y = -lt(HD, ct);
    rig.body.rotation.set(lt(RX, ct), 0, lt(RZ, ct)); rig.body.position.y = lt(HY, ct);
    const st = lt(STEER, ct), tf = lt(TF, ct), tr = lt(TR, ct);
    for (const w of rig.wheels) { w.steer.rotation.y = w.front ? -st * (1 + 0.07 * Math.sign(st) * w.side) : 0; w.spin.rotation.z = -(w.front ? tf : tr); }
    lamps.set(lightsOn(ct), lt(BRK, ct));
    car.updateMatrixWorld(true);
    lit = street.update(car.position);
    skidCt.value = ct;
    renderer.shadowMap.needsUpdate = true;
    return ct;
  }

  // ['c', x, y, z] car frame (with the drift), ['p', ...] travel frame (without), ['r', t, ds, y, lat] a fixed road point
  function resolve([k, a, b, c, dd], t) {
    if (k === 'r') return path.point(sAt(ctOf(a)) + b, dd, c);
    const ct = ctOf(t), h = k === 'c' ? lt(HD, ct) : lt(CHI, ct), ch = Math.cos(h), sh = Math.sin(h);
    return new THREE.Vector3(lt(PX, ct) + ch * a - sh * c, b, lt(PZ, ct) + sh * a + ch * c);
  }

  return {
    renderer, scene, camera, shots, pose, resolve,
    perFrame(t) {
      pose(t);
      car.visible = false; mirror.visible = false;
      cubeCam.position.set(car.position.x, 1.0, car.position.z);
      cubeCam.update(renderer, scene);
      envRT = pmrem.fromCubemap(cubeRT.texture, envRT);
      car.visible = true; mirror.visible = true;
      for (const m of carMats) { m.envMap = envRT.texture; m.envMapIntensity = 1.5; }
    },
    afterCamera(ct) {
      const to = camera.position.clone().sub(car.position).setY(0).normalize(), h = lt(HD, ct);
      const face = Math.cos(h) * to.x + Math.sin(h) * to.z;
      lamps.set(lightsOn(ct), lt(BRK, ct), clamp(face), clamp(-face));
      if (q.has('noglare')) rig.body.traverse((o) => o.isSprite && (o.visible = false));
      if (q.has('nosmoke')) return;
      street.sky.position.copy(camera.position);
      street.hills.position.set(camera.position.x, 0, camera.position.z);
      poseSmoke(ct);
    },
    meta() {
      // the sound design reads this: per 1/120 s of edit time, what the car and the camera are doing
      const rows = [];
      for (let t = 0; t < STREET_FRAMES / FPS; t += 1 / 120) {
        const ct = ctOf(t), shot = shots.find((s) => t < s.b[1] * BEAT);
        pose(t); placeCamera(shot, t, 0, 1);
        const p = car.position.clone().setY(0.6), dist = p.distanceTo(camera.position), sc = p.clone().project(camera);
        rows.push([t, ct, lt(V, ct), lt(RPM, ct), GEAR[Math.round(ct / DT)], lt(THR, ct), lt(SLIDE, ct), lt(SMK, ct), lt(BRK, ct), dist, clamp(sc.x, -1.5, 1.5), shots.indexOf(shot)].map((x) => Math.round(x * 1000) / 1000));
      }
      return {
        fps: FPS, beat: BEAT, cols: ['t', 'ct', 'v', 'rpm', 'gear', 'thr', 'slide', 'smoke', 'brake', 'dist', 'pan', 'shot'], rows,
        cuts: shots.map((s) => s.b[0] * BEAT).concat([40, 44].map((b) => b * BEAT)),
        blacks: [26, 34, 40].map((b) => b * BEAT), slowmo: [SLOW0, SLOW1, SLOW], revs: REVS, lightsOn: 0.625, launch: 8 * BEAT,
        shifts: shifts.map((c) => [c < 0 ? -1 : 1, Math.abs(c) < SLOW0 ? Math.abs(c) : Math.abs(c) + (SLOW1 - SLOW0) * (1 - SLOW)]),
        studio: { start: 40 * BEAT, stop: 18.2, decel: 3, lights: 42 * BEAT, titles: [44 * BEAT, 46 * BEAT], end: FRAMES / FPS },
        puffs: puffs.length, maxActive: Math.max(...Array.from({ length: 170 }, (_, k) => puffs.filter((p) => p.tb <= k / 10 && p.tb + p.life > k / 10).length)),
      };
    },
  };
}

// ---------------------------------------------------------------- the studio ending: the site's own hero scene
async function studioPart() {
  let ready; const loaded = new Promise((r) => (ready = r));
  const api = createScene(canvas, { paint: { color: '#d2d6db', metalness: 0.75, roughness: 0.26 }, onReady: () => { ready(); return new Promise(() => {}); } });
  await loaded; await document.fonts.ready;
  const { renderer, scene, camera, car, setLights } = api.rig;
  setup(renderer);
  scene.children.find((o) => o.isReflector).getRenderTarget().setSize(W / 2, H / 2);
  const rig = rigCar(car, car.children.find((o) => !o.isMesh));
  const lamps = addLamps(rig, puffTex());
  // it rolls in out of the dark with its lights on, brakes to a stop on its 135° mark, the bars flicker on, titles
  const HERO = -Math.PI / 4, DIR = new THREE.Vector3(Math.cos(Math.PI / 4), 0, Math.sin(Math.PI / 4));
  const TS = 18.2, DEC = 3, TL = 42 * BEAT, T0 = 16, DT = 1 / 600;
  const left = (t) => (t < TS ? 0.5 * DEC * (TS - t) ** 2 : 0);
  const PITCH = [];
  for (let t = T0, rz = 0, v = 0; t < 22.2; t += DT) { const w = 2 * Math.PI * 1.5, tgt = t < TS ? -0.0045 * DEC : 0; v += (w * w * (tgt - rz) - 2 * 0.35 * w * v) * DT; rz += v * DT; PITCH.push(rz); }
  const R = rig.wheels[0].radius;

  const fonts = [['400', 'clash-display-400'], ['500', 'clash-display-500']].map(([w, f]) => new FontFace('Clash Display', `url(/fonts/${f}.woff2)`, { weight: w }));
  for (const f of fonts) document.fonts.add(await f.load());
  const tc = document.createElement('canvas'); tc.width = W; tc.height = H;
  const tx = tc.getContext('2d');
  const titleTex = new THREE.CanvasTexture(tc);

  return {
    renderer, scene, camera,
    shots: [
      { b: [40, 44], eye: [['w', 3.6, 0.5, 6.9], ['w', 3.0, 0.56, 6.2]], at: [['w', -0.4, 0.5, -0.4], ['w', 0, 0.58, 0]], fov: [30], ap: 0.02, fadeIn: 0.5, sub: 24 },
      { b: [44, 52.8], eye: [['w', 0.4, 1.05, 10.2], ['w', 0, 0.98, 9.0]], at: [['w', 0, 0.5, 0]], fov: [32], ap: 0.025, fadeOut: 2, sub: 16 },
    ],
    resolve: ([, x, y, z]) => new THREE.Vector3(x, y, z),
    pose(t) {
      const l = left(t);
      car.rotation.y = HERO; car.position.copy(DIR).multiplyScalar(-l);
      rig.body.rotation.z = PITCH[clamp(Math.round((t - T0) / DT), 0, PITCH.length - 1)];
      for (const w of rig.wheels) w.spin.rotation.z = -(20 - l) / R;
      lamps.set(1, t < TS ? 0.8 : 0);
      setLights(t - TL);
      return t;
    },
    titles(t) {
      const a1 = smooth(44 * BEAT, 44 * BEAT + 0.7, t), a2 = smooth(46 * BEAT, 46 * BEAT + 0.6, t);
      tx.clearRect(0, 0, W, H);
      if (a1 > 0) {
        tx.textAlign = 'center'; tx.textBaseline = 'alphabetic';
        tx.font = `500 ${Math.round(H * 0.046)}px "Clash Display"`;
        tx.letterSpacing = `${(H * 0.046 * (0.02 + 0.25 * (1 - a1) ** 2)).toFixed(1)}px`;
        tx.fillStyle = `rgba(255,255,255,${a1})`;
        tx.fillText('LuxureDetails', W / 2, H * 0.922);
        tx.font = `400 ${Math.round(H * 0.018)}px "Clash Display"`;
        tx.letterSpacing = `${(H * 0.018 * 0.16).toFixed(1)}px`;
        tx.fillStyle = `rgba(200,200,200,${a2})`;
        tx.fillText('DESIGNED & CODED BY SOHEIL SOHRABI', W / 2, H * 0.962);
      }
      titleTex.needsUpdate = true;
      return titleTex;
    },
  };
}

// ---------------------------------------------------------------- HDR accumulation, bloom, grade
function makePost(renderer) {
  const opts = { type: THREE.HalfFloatType, depthBuffer: false };
  const rtScene = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
  const rtAcc = new THREE.WebGLRenderTarget(W, H, opts);
  const mips = [1, 2, 3, 4, 5, 6].map((k) => new THREE.WebGLRenderTarget(Math.max(2, W >> k), Math.max(2, H >> k), opts));
  const fsScene = new THREE.Scene(), fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const quad = new THREE.Mesh(tri); quad.frustumCulled = false; fsScene.add(quad);
  const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const add = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation };
  const shader = (body, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VS, depthTest: false, depthWrite: false, uniforms: { tSrc: { value: null }, texel: { value: new THREE.Vector2() }, ...uniforms }, ...extra,
    fragmentShader: `uniform sampler2D tSrc; uniform vec2 texel; varying vec2 vUv; vec3 s(vec2 o) { return texture2D(tSrc, vUv + o * texel).rgb; }\n${body}` });
  const accM = shader('uniform float w; void main() { gl_FragColor = vec4(s(vec2(0.0)) * w, 1.0); }', { w: { value: 1 } }, add);
  const preM = shader(`uniform float thr; void main() {
    vec3 c = (s(vec2(-1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0))) * 0.25;
    float br = max(c.r, max(c.g, c.b)), knee = 0.5, soft = clamp(br - thr + knee, 0.0, 2.0 * knee);
    soft = soft * soft / (4.0 * knee + 1e-4);
    c = c * max(soft, br - thr) / max(br, 1e-4);
    gl_FragColor = vec4(c == c ? min(c, vec3(300.0)) : vec3(0.0), 1.0); }   // a stray NaN never reaches the bloom`, { thr: { value: 1.0 } });
  const downM = shader('void main() { gl_FragColor = vec4((s(vec2(0.0)) * 4.0 + s(vec2(-1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0))) / 8.0, 1.0); }', {});
  const upM = shader(`void main() { gl_FragColor = vec4((s(vec2(-1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0))
    + 2.0 * (s(vec2(0.0, -1.0)) + s(vec2(0.0, 1.0)) + s(vec2(-1.0, 0.0)) + s(vec2(1.0, 0.0))) + 4.0 * s(vec2(0.0))) / 16.0, 1.0); }`, {}, add);
  const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true;
  const finalM = new THREE.ShaderMaterial({
    vertexShader: VS, depthTest: false, depthWrite: false,
    uniforms: { tAcc: { value: rtAcc.texture }, tBloom: { value: mips[0].texture }, tTitle: { value: blank }, fade: { value: 1 }, seed: { value: 0 }, res: { value: new THREE.Vector2(W, H) }, bars: { value: (1 - (W / H) / 2.39) / 2 } },
    fragmentShader: `uniform sampler2D tAcc, tBloom, tTitle; uniform float fade, seed, bars; uniform vec2 res; varying vec2 vUv;
      float hash(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
      void main() {
        vec2 dv = vUv - 0.5; float ca = dot(dv, dv) * 0.004;                       // a little lateral colour at the edges
        vec3 c = vec3(texture2D(tAcc, vUv - dv * ca).r, texture2D(tAcc, vUv).g, texture2D(tAcc, vUv + dv * ca).b);
        vec3 b = texture2D(tBloom, vUv).rgb;
        c += b * 0.045 + b * vec3(0.03, 0.006, 0.0);                                // bloom, and a warm halation
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(c * vec3(0.9, 1.0, 1.1), c * vec3(1.06, 1.0, 0.93), smoothstep(0.03, 1.2, l));   // cool shadows, warm highlights
        dv.x *= res.x / res.y; c *= 1.0 - smoothstep(0.4, 1.15, length(dv)) * 0.55;    // lens falloff
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += (hash(gl_FragCoord.xy + seed * 17.0) - 0.5) * 0.012;   // fine grain, also kills banding in the fog
        if (vUv.y < bars || vUv.y > 1.0 - bars) gl_FragColor.rgb = vec3(0.0);   // 2.39:1
        vec4 tt = texture2D(tTitle, vUv); gl_FragColor.rgb = mix(gl_FragColor.rgb, tt.rgb, tt.a);   // titles sit on the black bar, clear of the floor reflection
        gl_FragColor.rgb *= fade;
      }`,
  });
  const draw = (m, target, src, texel) => {
    m.uniforms.tSrc && (m.uniforms.tSrc.value = src);
    texel && m.uniforms.texel.value.copy(texel);
    quad.material = m; renderer.setRenderTarget(target);
    const ac = renderer.autoClear; renderer.autoClear = false;
    renderer.render(fsScene, fsCam);
    renderer.autoClear = ac;
  };
  const tex = (rt) => new THREE.Vector2(1 / rt.width, 1 / rt.height);
  return {
    begin() { renderer.setRenderTarget(rtAcc); renderer.setClearColor(0x000000, 1); renderer.clear(); },
    add(scene, camera, w) {
      renderer.setRenderTarget(rtScene); renderer.setClearColor(0x000000, 1);
      renderer.render(scene, camera);
      accM.uniforms.w.value = w;
      draw(accM, rtAcc, rtScene.texture);
    },
    finish({ fade, exposure, seed, titles }) {
      draw(preM, mips[0], rtAcc.texture, tex(rtAcc));
      for (let k = 1; k < mips.length; k++) draw(downM, mips[k], mips[k - 1].texture, tex(mips[k - 1]));
      for (let k = mips.length - 1; k > 0; k--) draw(upM, mips[k - 1], mips[k].texture, tex(mips[k]));
      finalM.uniforms.fade.value = fade; finalM.uniforms.seed.value = seed % 97; finalM.uniforms.tTitle.value = titles ?? blank;
      renderer.toneMappingExposure = exposure;
      quad.material = finalM; renderer.setRenderTarget(null); renderer.render(fsScene, fsCam);
    },
  };
}

// ---------------------------------------------------------------- helpers
function normalise(model) {      // same as the hero: 4.5 m long, nose to +x, wheels on the ground, centred
  const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3());
  const s = 4.5 / Math.max(size.x, size.z), c = box.getCenter(new THREE.Vector3()).multiplyScalar(s);
  model.scale.setScalar(s);
  model.position.set(-c.x, -box.min.y * s, -c.z);
  if (size.z > size.x) { model.rotation.y = Math.PI / 2; model.position.set(-c.z, -box.min.y * s, c.x); }
  model.updateMatrixWorld(true);
}
// dark rubber laid where the rear tyres slid; each piece appears at the moment it was laid (birth time vs car time)
function skidMesh(tracks) {
  const pos = [], col = [], birth = [], idx = [];
  for (const tr of tracks) for (let i = 1; i < tr.length; i++) {
    const a = tr[i - 1], b = tr[i];
    if (!a || !b) continue;
    const base = pos.length / 3;
    for (const p of [a, b]) for (const side of [-1, 1]) {
      pos.push(p.x - p.dz * p.wd / 2 * side, 0.006, p.z + p.dx * p.wd / 2 * side);
      col.push(0, 0, 0, p.a); birth.push(p.ct);
    }
    idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setAttribute('birth', new THREE.Float32BufferAttribute(birth, 1));
  g.setIndex(idx);
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.userData.ct = { value: 0 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uCt = m.userData.ct;
    sh.vertexShader = 'attribute float birth; varying float vBirth;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBirth = birth;');
    sh.fragmentShader = 'uniform float uCt; varying float vBirth;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\nif (vBirth > uCt) discard;');
  };
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'skids'; mesh.renderOrder = 2; mesh.frustumCulled = false;
  return mesh;
}
// monotone cubic through the keys: smooth, never overshoots between them
function pchip(keys) {
  const n = keys.length, x = keys.map((k) => k[0]), y = keys.map((k) => k[1]), h = [], dd = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) { h[i] = x[i + 1] - x[i]; dd[i] = (y[i + 1] - y[i]) / h[i]; }
  m[0] = dd[0]; m[n - 1] = dd[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (dd[i - 1] * dd[i] <= 0) m[i] = 0;
    else { const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / dd[i - 1] + w2 / dd[i]); }
  }
  return (t) => {
    if (t <= x[0]) return y[0];
    if (t >= x[n - 1]) return y[n - 1];
    let i = 0; while (t > x[i + 1]) i++;
    const hh = h[i], s = (t - x[i]) / hh, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * y[i] + (s3 - 2 * s2 + s) * hh * m[i] + (-2 * s3 + 3 * s2) * y[i + 1] + (s3 - s2) * hh * m[i + 1];
  };
}
function halton(i, b) { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }
function puffTex() {           // round glow for the lamp glare
  const n = 256, cv = document.createElement('canvas'); cv.width = cv.height = n;
  const x = cv.getContext('2d'), gr = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, '#fff'); gr.addColorStop(0.15, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, n, n);
  return new THREE.CanvasTexture(cv);
}
function cloudTex() {          // a smoke puff: fractal noise inside a soft falloff, so overlapping puffs read as a cloud
  const n = 256, cv = document.createElement('canvas'); cv.width = cv.height = n;
  const x = cv.getContext('2d'), img = x.createImageData(n, n), o = rng() * 100;
  for (let py = 0; py < n; py++) for (let px = 0; px < n; px++) {
    const u = px / n - 0.5, v = py / n - 0.5, r = Math.hypot(u, v) * 2;
    let f = 0, a = 0.5, fr = 3;
    for (let k = 0; k < 5; k++, a *= 0.5, fr *= 2) f += a * noise2(px / n * fr + o + f * 1.5, py / n * fr - o);
    const al = smooth(1, 0.15, r + (f - 0.5) * 0.5) * smooth(0.25, 0.75, f);
    const i = (py * n + px) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = al * 255;
  }
  x.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(cv);
}
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

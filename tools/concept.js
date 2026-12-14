// Street concept (dev only): the site's 911 model rigged as a drivable car (body + 4 wheel pivots that steer and spin),
// drifting through a curve on a wet night road. Renders one motion-blurred, supersampled still with bloom.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

const q = new URLSearchParams(location.search);
const W = 1920, H = 1080, SUB = Number(q.get('sub') || 32);
const PAINT = { silver: [0xc9cdd3, 0.7, 0.3], red: [0xb3101a, 0.25, 0.32], black: [0x08080a, 0.4, 0.28] }[q.get('paint') || 'silver'];
const R = 60;                                     // curve radius of the road centre line
const DRIFT = THREE.MathUtils.degToRad(Number(q.get('drift') || 38));
const SPEED = 19;                                 // m/s through the curve
const SHUTTER = 1 / 50;
const rng = mulberry(7);

const canvas = document.querySelector('canvas.gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = Number(q.get('exp') || 1.1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0b1424, 0.014);
const camera = new THREE.PerspectiveCamera(Number(q.get('fov') || 28), W / H, 0.1, 400);

// path: circle centred at (0,0,R); P(θ) starts at the origin heading +x and bends towards +z
const P = (th, r = R) => new THREE.Vector3(r * Math.sin(th), 0, R - r * Math.cos(th));

// ---- sky and reflections ----
const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.MeshBasicMaterial({ map: gradient(['#010205', '#050b16', '#14243d', '#2a4263'], [0, 0.42, 0.5, 0.56]), side: THREE.BackSide, fog: false }));
scene.add(sky);
const envScene = new THREE.Scene();
envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 16, 8), new THREE.MeshBasicMaterial({ map: gradient(['#000', '#05080f', '#1a2740', '#243655'], [0, 0.48, 0.55, 1]), side: THREE.BackSide })));
for (let i = 0; i < 9; i++) {           // warm street-lamp strips all around, a cool sky band
  const a = i / 9 * Math.PI * 2, m = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 0.92, 1).multiplyScalar(6), side: THREE.DoubleSide }));
  m.position.set(Math.cos(a) * 30, 14, Math.sin(a) * 30); m.lookAt(0, 0, 0); envScene.add(m);
}
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(envScene, 0.02).texture;
scene.environmentIntensity = 0.8;
scene.add(new THREE.HemisphereLight(0x2a3b5e, 0x050505, 0.35));

// ---- wet road: a mirror under a translucent asphalt skin; puddles let more reflection through ----
const TH0 = -0.9, TH1 = 1.4;
// Reflector wants its plane facing +z locally: build the band, stand it up, then lay the mirror flat
const mirror = new Reflector(strip(R - 7, R + 7, TH0, TH1, 160).rotateX(Math.PI / 2), { textureWidth: W, textureHeight: H, color: 0x8a8f99 });
mirror.rotation.x = -Math.PI / 2;
mirror.position.y = -0.001;
scene.add(mirror);
const asphalt = new THREE.Mesh(strip(R - 7, R + 7, TH0, TH1, 160), new THREE.MeshStandardMaterial({ map: asphaltTex(), roughness: 0.55, metalness: 0, transparent: true, depthWrite: false }));
asphalt.receiveShadow = true;
scene.add(asphalt);
const kerbMat = new THREE.MeshStandardMaterial({ color: 0x4a4a4e, roughness: 0.7 });
for (const r of [R - 7.15, R + 7.15]) scene.add(Object.assign(new THREE.Mesh(strip(r - 0.15, r + 0.15, TH0, TH1, 160, 0.14), kerbMat), { receiveShadow: true }));
const verge = new THREE.MeshStandardMaterial({ color: 0x0c140c, roughness: 0.95 });
scene.add(new THREE.Mesh(strip(R + 7.3, R + 40, TH0, TH1, 80), verge), new THREE.Mesh(strip(R - 40, R - 7.3, TH0, TH1, 80), verge));

// ---- street lamps on the outside of the curve, trees in rows on both sides ----
const poleMat = new THREE.MeshStandardMaterial({ color: 0x222326, roughness: 0.5, metalness: 0.6 });
const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 0.92, 1).multiplyScalar(14), toneMapped: true });
const lamps = [];
for (let th = TH0 + 0.05; th < TH1; th += 0.2) {
  const base = P(th, R + 8.2), arm = P(th, R + 3.5);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 9, 10), poleMat);
  pole.position.copy(base).setY(4.5); pole.castShadow = true;
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 4.9), poleMat);
  bar.position.copy(base.clone().lerp(arm, 0.5)).setY(8.95); bar.lookAt(arm.clone().setY(8.95));
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.35), headMat);
  head.position.copy(arm).setY(8.85); head.lookAt(base.clone().setY(8.85));
  scene.add(pole, bar, head);
  lamps.push({ th, pos: arm.clone().setY(8.8) });
}
// real lights only for the lamps near the car (a spot each, one casts the shadow)
for (const l of lamps.filter((l) => Math.abs(l.th - 0.02) < 0.8)) {
  const s = new THREE.SpotLight(0xdfe9ff, 1100, 50, 1.05, 0.8, 2);
  s.position.copy(l.pos); s.target.position.copy(l.pos).setY(0);
  if (Math.abs(l.th - 0.05) < 0.11) { s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.bias = -0.0002; s.shadow.radius = 4; }
  scene.add(s, s.target);
}
trees();

// ---- the car: our model, rigged ----
const car = new THREE.Group(), body = new THREE.Group();
car.add(body);
scene.add(car);
const wheels = [];
const flakes = flakeTex();
const paint = new THREE.MeshPhysicalMaterial({ color: PAINT[0], metalness: PAINT[1], roughness: PAINT[2], normalMap: flakes, normalScale: new THREE.Vector2(0.12, 0.12), clearcoat: 1, clearcoatRoughness: 0.02 });
const smoke = [];

const status = document.getElementById('status');
const gltf = await new GLTFLoader().setDRACOLoader(new DRACOLoader()).loadAsync('/models/porsche-911.glb');
const model = gltf.scene;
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
// same normalisation as the hero: 4.5 m long, nose to +x, wheels on the ground
const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3());
const s = 4.5 / Math.max(size.x, size.z);
model.scale.setScalar(s);
const c = box.getCenter(new THREE.Vector3()).multiplyScalar(s);
model.position.set(-c.x, -box.min.y * s, -c.z);
if (size.z > size.x) { model.rotation.y = Math.PI / 2; model.position.set(-c.z, -box.min.y * s, c.x); }
body.add(model);
model.updateMatrixWorld(true);

// the model ships each axle as one mesh (both wheels): bake to car space, split by side, re-pivot on each hub
const parts = [];
model.traverse((o) => { if (o.isMesh && /^Cylinder00[01]/.test(o.name)) parts.push(o); });
for (const o of [...parts]) {
  const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
  for (const side of [1, -1]) parts.push({ split: true, g: half(g, side), mat: o.material, front: center(g).x > 0, side });
  o.removeFromParent();
}
const pieces = parts.filter((p) => p.split);
for (const front of [true, false]) for (const side of [1, -1]) {
  const set = pieces.filter((p) => p.front === front && p.side === side);
  const tyre = set.find((p) => p.mat.name === 'rubber');
  tyre.g.computeBoundingBox();
  const hub = tyre.g.boundingBox.getCenter(new THREE.Vector3()), radius = (tyre.g.boundingBox.max.y - tyre.g.boundingBox.min.y) / 2;
  const pivot = new THREE.Group(), steer = new THREE.Group(), spin = new THREE.Group();
  pivot.position.copy(hub); pivot.add(steer); steer.add(spin);
  for (const p of set) {
    const m = new THREE.Mesh(p.g.translate(-hub.x, -hub.y, -hub.z), p.mat);
    m.castShadow = m.receiveShadow = true;
    (p.mat.name === 'Material.001' ? steer : spin).add(m);   // calipers turn with the wheel but do not spin
  }
  car.add(pivot);
  wheels.push({ front, side, steer, spin, radius, hub });
}
console.assert(wheels.length === 4 && wheels.every((w) => w.spin.children.length >= 3), 'wheel rig incomplete');

// headlights: two spots aimed down the car's nose; a red glow behind
const fb = new THREE.Box3();
model.traverse((o) => { if (o.isMesh && o.material.name === 'glass') { const b = new THREE.Box3().setFromObject(o), cc = b.getCenter(new THREE.Vector3()); if (cc.x > 1 && cc.y > 0.5) fb.union(b); } });
for (const side of [1, -1]) {
  const h = new THREE.SpotLight(0xe8f0ff, 260, 60, 0.42, 0.5, 2);
  h.position.set(fb.max.x - 0.1, (fb.min.y + fb.max.y) / 2, side * (fb.max.z - 0.25));
  h.target.position.set(fb.max.x + 20, -0.6, side * 1.6);
  body.add(h, h.target);
  const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex(true), color: new THREE.Color(0.9, 0.95, 1).multiplyScalar(3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  flare.position.copy(h.position).add(new THREE.Vector3(0.05, 0, 0)); flare.scale.setScalar(0.13);
  body.add(flare);
  const tail = new THREE.PointLight(0xff1a1a, 2.2, 4, 2);
  tail.position.set(-2.35, 0.78, side * 0.55);
  body.add(tail);
}

// ---- pose: drifting through the curve ----
const TH_CAR = 0;
const smokeTex = puffTex();
function pose(th, wheelTurn) {
  const p = P(th);
  car.position.copy(p);
  car.rotation.y = -th - DRIFT;                    // nose points into the bend, the rear steps out
  body.rotation.x = -0.035;                        // rolls onto the outside wheels
  body.rotation.z = 0.012;                         // slight squat under power
  body.position.y = 0.01;
  for (const w of wheels) {
    if (w.front) w.steer.rotation.y = DRIFT * 0.85;      // opposite lock: front wheels follow the travel direction
    w.spin.rotation.z = -wheelTurn * (w.front ? 1 : 1.6); // rears spin faster than the road: wheelspin
  }
}
// tyre smoke: puffs left along the path behind both rear wheels, growing and fading with age
pose(TH_CAR, 0);
car.updateMatrixWorld(true);
const smokeMat = (o) => new THREE.SpriteMaterial({ map: smokeTex, color: 0x5d646d, transparent: true, opacity: o, depthWrite: false, fog: true, rotation: rng() * 6.28 });
for (let i = 0; i < 420; i++) {
  const age = rng() ** 1.3 * 1.8;                       // seconds since the puff left the tyre
  const th = TH_CAR - age * SPEED / R;
  const w = wheels.filter((w) => !w.front)[i % 2];
  // where that wheel was `age` ago: same car-space hub, posed at the earlier point on the path
  const local = w.hub.clone().add(new THREE.Vector3(-0.45, -0.2, 0));
  const wp = local.applyAxisAngle(new THREE.Vector3(0, 1, 0), -th - DRIFT).add(P(th));
  const out = new THREE.Vector3(Math.sin(th), 0, -Math.cos(th)).multiplyScalar(age * (1.5 + rng() * 3.5));    // (sin, -cos) is outward: the cloud rolls out of the bend
  const sp = new THREE.Sprite(smokeMat(Math.min(1, age / 0.35) * Math.max(0, 0.22 - age * 0.1) * (0.3 + rng() * 0.9)));   // fresh smoke is thin, then thickens and fades
  const sz = 0.8 + age * 3.4 + rng() * 1.0;
  sp.scale.set(sz, sz * 0.75, 1);
  sp.position.copy(wp).add(out).add(new THREE.Vector3((rng() - 0.5) * 0.6, 0.35 + age * 0.9 + rng() * 0.3, (rng() - 0.5) * 0.6));
  scene.add(sp);
}
// skid marks: two dark arcs behind the rear tyres
for (const w of wheels.filter((w) => !w.front)) {
  const off = w.hub.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -DRIFT);
  const r = R - off.z;
  const mark = new THREE.Mesh(strip(r - 0.12, r + 0.12, TH_CAR - 0.5, TH_CAR - 0.02, 60, 0.003), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false }));
  scene.add(mark);
}

// the car reflects the street it is in: a cube map of the real scene (sky, tree line, lamps) taken from the car
car.visible = false;
const cubeRT = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType });
const cubeCam = new THREE.CubeCamera(0.1, 400, cubeRT);
cubeCam.position.copy(P(TH_CAR)).setY(1.1);
cubeCam.update(renderer, scene);
const streetEnv = pmrem.fromCubemap(cubeRT.texture).texture;
car.visible = true;
car.traverse((o) => { if (o.isMesh) { o.material.envMap = streetEnv; o.material.envMapIntensity = 1.6; } });

// ---- render: jittered sub-frames across the shutter = motion blur + anti-aliasing ----
const CAM = { off: (q.get('cam') || '7.6,0.55,-4.2').split(',').map(Number), at: (q.get('at') || '0,0.62,0.2').split(',').map(Number) };
const APERTURE = Number(q.get('ap') || 0.06);
const acc = new Float32Array(W * H * 4), px = new Uint8Array(W * H * 4);
const gl = renderer.getContext();
for (let i = 0; i < SUB; i++) {
  const dt = (i / SUB - 0.5) * SHUTTER, th = TH_CAR + dt * SPEED / R;
  pose(th, (TH_CAR * R + dt * SPEED) / wheels[0].radius);
  // the camera tracks the car (car-space offset turned with the road, not with the drift)
  const frame = (v) => new THREE.Vector3(...v).applyAxisAngle(new THREE.Vector3(0, 1, 0), -th).add(P(th));
  const focus = frame(CAM.at), eye = frame(CAM.off);
  camera.position.copy(eye); camera.lookAt(focus);
  const ang = i * 2.39996, rad = APERTURE * Math.sqrt((i + 0.5) / SUB);          // golden-angle spiral over the lens
  camera.position.add(new THREE.Vector3(Math.cos(ang) * rad, Math.sin(ang) * rad, 0).applyQuaternion(camera.quaternion));
  camera.lookAt(focus);
  camera.setViewOffset(W, H, rng() - 0.5, rng() - 0.5, W, H);
  renderer.render(scene, camera);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
  for (let k = 0; k < px.length; k++) acc[k] += px[k];
  status.textContent = `sub-frame ${i + 1}/${SUB}`;
  await new Promise((r) => setTimeout(r));
}

// ---- grade: flip, bloom from the highlights, vignette, grain, scope bars ----
const out = document.getElementById('out'); out.width = W; out.height = H;
const g = out.getContext('2d');
const img = g.createImageData(W, H), hi = g.createImageData(W, H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const s0 = ((H - 1 - y) * W + x) * 4, d = (y * W + x) * 4;
  for (let ch = 0; ch < 3; ch++) {
    const v = acc[s0 + ch] / SUB;
    img.data[d + ch] = v;
    hi.data[d + ch] = Math.max(0, v - 170) * 3;
  }
  img.data[d + 3] = hi.data[d + 3] = 255;
}
g.putImageData(img, 0, 0);
const hc = document.createElement('canvas'); hc.width = W; hc.height = H; hc.getContext('2d').putImageData(hi, 0, 0);
g.globalCompositeOperation = 'screen';
for (const [b, a] of [[8, 0.55], [28, 0.45], [70, 0.35]]) { g.filter = `blur(${b}px)`; g.globalAlpha = a; g.drawImage(hc, 0, 0); }
g.filter = 'none'; g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
const vg = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.6)');
g.fillStyle = vg; g.fillRect(0, 0, W, H);
const gr = g.getImageData(0, 0, W, H);
for (let k = 0; k < gr.data.length; k += 4) { const n = (rng() - 0.5) * 10; gr.data[k] += n; gr.data[k + 1] += n; gr.data[k + 2] += n; }
g.putImageData(gr, 0, 0);
const bar = Math.round((H - W / 2.39) / 2);
g.fillStyle = '#000'; g.fillRect(0, 0, W, bar); g.fillRect(0, H - bar, W, bar);
if (q.has('i')) await fetch('http://127.0.0.1:5199/frame?i=' + q.get('i'), { method: 'POST', body: await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.95)) });
status.textContent = 'done';

// ---- helpers ----
function half(g, side) {           // the triangles on one side of the car (z sign), as their own geometry
  const pos = g.attributes.position, idx = g.index.array, keep = [];
  for (let t = 0; t < idx.length; t += 3) {
    const z = (pos.getZ(idx[t]) + pos.getZ(idx[t + 1]) + pos.getZ(idx[t + 2])) / 3;
    if (Math.sign(z) === side) keep.push(idx[t], idx[t + 1], idx[t + 2]);
  }
  const h = g.clone(); h.setIndex(keep); return h;
}
function center(g) { g.computeBoundingBox(); return g.boundingBox.getCenter(new THREE.Vector3()); }
function strip(r0, r1, t0, t1, n, y = 0) {     // a flat band along the curve, u along the road, v across
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const th = t0 + (t1 - t0) * i / n;
    for (const [r, v] of [[r0, 0], [r1, 1]]) { const p = P(th, r); pos.push(p.x, y, p.z); uv.push(th * R / 14, v); }
    if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  if (g.attributes.normal.getY(0) < 0) { g.setIndex(idx.map((_, k) => idx[k - (k % 3) + [0, 2, 1][k % 3]])); g.computeVertexNormals(); }
  return g;
}
function asphaltTex() {               // grain, darker tyre lines, dashed centre line; alpha is "how dry": puddles are clearer
  const cw = 1024, ch = 1024, cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const x = cv.getContext('2d'), d = x.createImageData(cw, ch);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = 18 + rng() * 22, px2 = (i / 4) % cw, py = Math.floor(i / 4 / cw);
    const n = noise2(px2 / 90, py / 60) + 0.5 * noise2(px2 / 30, py / 22), puddle = Math.min(1, Math.max(0, (n - 0.5) / 0.35));
    d.data[i] = v - 2; d.data[i + 1] = v; d.data[i + 2] = v + 4;
    d.data[i + 3] = (175 + rng() * 45) * (1 - puddle) + 105 * puddle;
  }
  x.putImageData(d, 0, 0);
  x.fillStyle = 'rgba(230,226,215,.85)';
  x.fillRect(0, ch / 2 - 7, cw * 0.55, 14);                                 // centre dash (u repeats every 14 m)
  for (const yy of [0.035, 0.965]) x.fillRect(0, ch * yy - 6, cw, 12);      // edge lines
  const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function flakeTex() {                 // metallic flake: tiny random normals under the clear coat
  const n = 512, cv = document.createElement('canvas'); cv.width = cv.height = n;
  const x = cv.getContext('2d'), d = x.createImageData(n, n);
  for (let i = 0; i < d.data.length; i += 4) { d.data[i] = 128 + (rng() - 0.5) * 120; d.data[i + 1] = 128 + (rng() - 0.5) * 120; d.data[i + 2] = 255; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(30, 30);
  return t;
}
function puffTex(round) {
  const n = 256, cv = document.createElement('canvas'); cv.width = cv.height = n;
  const x = cv.getContext('2d');
  if (round) { const gr = x.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, '#fff'); gr.addColorStop(0.15, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, n, n); return new THREE.CanvasTexture(cv); }
  for (let i = 0; i < 40; i++) {
    const r = 20 + rng() * 60, px2 = n / 2 + (rng() - 0.5) * 90, py = n / 2 + (rng() - 0.5) * 70;
    const gr = x.createRadialGradient(px2, py, 0, px2, py, r);
    gr.addColorStop(0, 'rgba(255,255,255,.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, n, n);
  }
  return new THREE.CanvasTexture(cv);
}
function gradient(colors, stops) {
  const cv = document.createElement('canvas'); cv.width = 4; cv.height = 256;
  const x = cv.getContext('2d'), gr = x.createLinearGradient(0, 256, 0, 0);
  colors.forEach((col, i) => gr.addColorStop(stops[i], col));
  x.fillStyle = gr; x.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function trees() {                    // painted silhouettes (pines and broadleaf) on camera-facing cards; fog sets their depth
  const kinds = [0, 1, 2, 3].map((k) => treeTex(k % 2 === 0, k));
  for (let i = 0; i < 520; i++) {
    const inner = rng() < 0.45, r = inner ? R - 10 - rng() * 22 : R + 11 + rng() * 24, th = TH0 + rng() * (TH1 - TH0);
    const k = Math.floor(rng() * 4), h = (k % 2 === 0 ? 11 : 8) * (0.75 + rng() * 0.6);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: kinds[k], color: 0x0a100d, transparent: true, alphaTest: 0.4, fog: true }));
    sp.scale.set(h * (k % 2 === 0 ? 0.55 : 0.95), h, 1);
    sp.position.copy(P(th, r)).setY(h / 2 - 0.2);
    scene.add(sp);
  }
}
function treeTex(pine, seed) {
  const w = 256, h = 512, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const x = cv.getContext('2d'); x.fillStyle = '#fff';
  x.fillRect(w / 2 - 5, h * 0.75, 10, h * 0.25);                       // trunk
  if (pine) {
    for (let t = 0; t < 26; t++) {                                     // ragged tiers, wider towards the base
      const y = 10 + t / 26 * h * 0.8, half = 6 + t / 26 * w * 0.46 * (0.75 + rng() * 0.5);
      x.beginPath(); x.moveTo(w / 2, y - 26);
      for (let j = 0; j <= 8; j++) { const k = j / 8; x.lineTo(w / 2 - half + k * half * 2, y + 22 + Math.sin(k * 9 + t) * 6 + rng() * 10); }
      x.closePath(); x.fill();
    }
  } else {
    for (let c = 0; c < 70; c++) {                                     // canopy from overlapping leaf clumps
      const a = rng() * 6.28, d = Math.sqrt(rng()) * w * 0.36;
      x.beginPath(); x.arc(w / 2 + Math.cos(a) * d, h * 0.42 + Math.sin(a) * d * 1.05, 14 + rng() * 26, 0, 6.28); x.fill();
    }
    x.lineWidth = 7; x.strokeStyle = '#fff'; x.beginPath(); x.moveTo(w / 2, h); x.lineTo(w / 2, h * 0.5); x.stroke();
  }
  return new THREE.CanvasTexture(cv);
}
function noise2(x, y) {            // smooth value noise, 0..1
  const h = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v;
}
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

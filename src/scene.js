import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

const BASE = import.meta.env.BASE_URL;
// black studio: two LED bars hang over the car, blink a few times, then stay on; the car sits on a wet mirror floor
const BAR_Y = 2.1, BAR_LEN = 3.8, BARS_Z = [-0.35, 0.35];
const LAMP_DELAY = [0.1, 0.4];    // back bar, then the front one
const CAR_LENGTH = 4.5;
const HERO_ROT = -Math.PI / 4;     // front three-quarter, nose to the right, turned towards the viewer

// a tube that blinks a few times before it holds: [from second, level]; slow enough to read as a real tube striking
const BLINKS = [[0, 1], [0.07, 0], [0.22, 0.85], [0.3, 0.1], [0.5, 1]];
const ALL_ON = LAMP_DELAY[1] + 0.55;
const DIM = 0.07;                  // lights 'off' still leave a faint glow so the car never vanishes
const IDLE_MS = 5000;
export function flicker(x, blink = true) {
  if (x < 0) return 0;
  if (!blink) { const k = Math.min(1, x / 0.55); return k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2; }   // eased like switching off, done by ALL_ON
  let v = 0;
  for (const [at, level] of BLINKS) if (x >= at) v = level;
  return v;
}
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

export function createScene(canvas, { car: firstCar, paint: initialPaint, onReady, onLit, onError, onProgress, onSpots, onSlow, safeTop = () => 0 }) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // phones get a smaller mirror; 1x desktop screens are supersampled for a crisp car (frames are only drawn while something moves)
  const lite = matchMedia('(pointer: coarse)').matches || innerWidth < 800;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const dpr = lite ? Math.min(devicePixelRatio, 2) : Math.min(Math.max(devicePixelRatio, 1.5), 2);
  renderer.setPixelRatio(dpr);
  // a software renderer (no real GPU) can never hold the showroom smooth
  const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const software = /swiftshader|llvmpipe|software|basic render/i.test(dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '');
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 80);
  const look = new THREE.Vector3(0, 0.7, 0);

  // reflections: a softbox overhead and two long side strips, baked once into an environment map
  const studio = new THREE.Scene();
  const panel = (w, h, pos, rot, v) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(v), side: THREE.DoubleSide }));
    m.position.set(...pos); m.rotation.set(...rot); studio.add(m);
  };
  panel(9, 4, [0, 5, 0], [Math.PI / 2, 0, 0], 8);         // softbox above the roof
  panel(14, 2.2, [0, 3.2, 7], [-0.35, 0, 0], 1.1);        // soft fill from the viewer's side
  panel(10, 0.25, [0, 1.9, 6], [0, 0, 0], 2.8);           // strip in front: the line along the doors
  panel(10, 0.25, [0, 1.9, -6], [0, 0, 0], 1.6);          // strip behind
  panel(0.3, 3, [-7, 2.2, 0], [0, Math.PI / 2, 0], 2);    // nose and tail rims
  panel(0.3, 3, [7, 2.2, 0], [0, -Math.PI / 2, 0], 2);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(studio, 0.02).texture;
  pmrem.dispose();
  scene.environmentIntensity = 0;

  // two LED light bars hang over the car: metal housing, a diffuser that glows, a halo, a beam through
  // the air and a pool of light on the wet floor; a spotlight in each lights the car from above
  const housing = new THREE.MeshStandardMaterial({ color: 0x1d1d20, metalness: 0.85, roughness: 0.35 });
  const halo = radial(['rgba(255,255,255,.9)', 'rgba(255,255,255,.16)', 'rgba(255,255,255,0)'], [0, 0.22, 1]);
  const beamTex = fadeDown();
  const additive = (map) => ({ map, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const lamps = BARS_Z.map((z) => {
    const bar = new THREE.Group();
    bar.position.set(0, BAR_Y, z);
    const box = new THREE.Mesh(new THREE.BoxGeometry(BAR_LEN, 0.07, 0.11), housing);
    bar.add(box);
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(BAR_LEN - 0.08, 0.075), new THREE.MeshBasicMaterial({ color: 0x0a0a0a, toneMapped: false }));
    lens.rotation.x = Math.PI / 2;   // faces down
    lens.position.y = -0.036;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial(additive(halo)));
    glow.scale.set(BAR_LEN * 1.8, 1, 1);
    glow.position.y = -0.04;
    const beamGeo = new THREE.PlaneGeometry(BAR_LEN, BAR_Y);
    const p = beamGeo.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setX(i, p.getX(i) * 1.4);
    const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ ...additive(beamTex), side: THREE.DoubleSide }));
    beam.position.y = -BAR_Y / 2;
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(BAR_LEN * 2, 2.6), new THREE.MeshBasicMaterial(additive(halo)));
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = -BAR_Y + 0.003;
    pool.renderOrder = 1;
    const cables = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints([-1.6, 1.6].flatMap((x) => [new THREE.Vector3(x, 0.035, 0), new THREE.Vector3(x, 8, 0)])),
      new THREE.LineBasicMaterial({ color: 0x2a2a2a })
    );
    const spot = new THREE.SpotLight(0xffffff, 0, 14, 1.1, 0.9, 0);
    spot.position.set(0, -0.05, 0);
    spot.target.position.set(0, -BAR_Y, -z * 0.4);
    bar.add(lens, glow, beam, pool, cables, spot, spot.target);
    scene.add(bar);
    return { lens, glow, beam, pool, spot, seen: [box, lens, glow, beam, cables] };
  });
  // a low rim light from behind picks out the roofline once the bars are on
  const rim = new THREE.DirectionalLight(0xdfe7ff, 0);
  rim.position.set(-4, 2.5, -5);
  scene.add(rim);

  // one lamp level (0 to 1) per bar drives everything that bar lights; `power` dims both (switch, swaps, film)
  let levels = [0, 0], power = 1, powerTo = 1;
  function applyLevels(v) {
    levels = v;
    const w = v.map((x) => x * power);
    lamps.forEach((l, i) => {
      l.lens.material.color.setScalar(0.04 + w[i] * 1.8);
      l.glow.material.opacity = w[i] * 0.9;
      l.beam.material.opacity = w[i] * 0.08;
      l.pool.material.opacity = w[i] * 0.4;
      l.spot.intensity = w[i] * 3.6;
    });
    const level = (w[0] + w[1]) / 2;
    scene.environmentIntensity = level * 1.4;
    rim.intensity = level * 1.2;
    drops.forEach((d) => (d.material.opacity = level));
  }

  // wet floor: a mirror that fades into black, with fine droplets catching the light
  const mirror = new Reflector(new THREE.PlaneGeometry(16, 16), { textureWidth: 512, textureHeight: 512, color: 0x707070 });
  mirror.rotation.x = -Math.PI / 2;
  const fade = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshBasicMaterial({
    map: radial(['rgba(0,0,0,.2)', 'rgba(0,0,0,.6)', 'rgba(0,0,0,1)'], [0, 0.42, 0.95]), transparent: true, depthWrite: false, toneMapped: false,
  }));
  fade.rotation.x = -Math.PI / 2;
  fade.position.y = 0.002;
  fade.renderOrder = 1;
  // two layers: many pin-sharp specks and a few larger beads
  const drops = [droplets(lite ? 2600 : 6000, 0.012, 1), droplets(lite ? 300 : 700, 0.03, 0.7)];
  scene.add(mirror, fade, ...drops);
  // the wet floor mirrors the car only: the bars and their glow stay out of the reflection
  const mirrorDraw = mirror.onBeforeRender;
  mirror.onBeforeRender = function (...a) {
    lamps.forEach((l) => l.seen.forEach((o) => (o.visible = false)));
    mirrorDraw.apply(this, a);
    lamps.forEach((l) => l.seen.forEach((o) => (o.visible = true)));
  };

  // ---- cars: one at a time on the turntable, each model kept once loaded ----
  const car = new THREE.Group();
  scene.add(car);
  // satin/matte finish: no mirror clearcoat, so the light bars read as soft sheen, not hard reflections
  const paint = new THREE.MeshPhysicalMaterial({ clearcoat: 0.15, clearcoatRoughness: 0.5, sheen: 0.3, sheenRoughness: 0.8 });
  // texture spots painted in the factory colour (blue wheel lips) follow the chosen paint
  const tints = [];
  const tint = (t) => {
    const c = paint.color.clone().convertLinearToSRGB(), r = c.r * 255, g = c.g * 255, b = c.b * 255;
    for (const i of t.mask) { t.px.data[i] = r; t.px.data[i + 1] = g; t.px.data[i + 2] = b; }
    t.ctx.putImageData(t.px, 0, 0);
    t.tex.needsUpdate = true;
  };
  function addTint(mat) {
    const img = mat.map?.image;
    if (!img?.width) return;
    const cv = document.createElement('canvas');
    cv.width = img.width; cv.height = img.height;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, cv.width, cv.height), d = px.data, mask = [];
    for (let i = 0; i < d.length; i += 4) if (d[i + 2] > d[i] + 60 && d[i + 2] > d[i + 1] + 30) mask.push(i);
    if (!mask.length) return;
    const tex = new THREE.CanvasTexture(cv);
    for (const k of ['flipY', 'colorSpace', 'wrapS', 'wrapT', 'channel', 'anisotropy']) tex[k] = mat.map[k];
    mat.map = tex;
    const t = { ctx, px, mask, tex };
    tints.push(t);
    tint(t);
  }
  const setPaint = (p) => { paint.color.set(p.color); paint.metalness = Math.min(p.metalness, 0.4); paint.roughness = Math.max(p.roughness, 0.55); paint.sheenColor.set(p.color); tints.forEach(tint); };
  setPaint(initialPaint);

  const gltf = new GLTFLoader().setDRACOLoader(new DRACOLoader());
  const cache = new Map();
  const has = (name, list) => list.some((k) => name.includes(k));
  function prepare(cfg, model) {
    const m = cfg.mats || {};
    const paintN = m.paint || ['paint', 'body', 'carpaint', 'car_paint', 'exterior'], glassN = m.glass || ['glass', 'window'];
    const tyreN = m.tyre || ['tire', 'tyre', 'rubber'], chromeN = m.chrome || ['chrome'], hideN = m.hide || ['license', 'plate'];
    const lampMeshes = [];
    model.traverse((o) => {
      if (!o.isMesh) return;
      const n = (o.material.name || '').toLowerCase();
      o.userData.part = has(n, paintN) ? 'paint' : has(n, glassN) ? 'glass' : has(n, tyreN) ? 'tyre' : '';
      if (o.userData.part === 'paint') o.material = paint;
      else if (o.userData.part === 'glass') Object.assign(o.material, { color: new THREE.Color(0x050608), roughness: 0, metalness: 0.2 });
      else if (o.userData.part === 'tyre') Object.assign(o.material, { color: new THREE.Color(0x141414), roughness: 0.75, roughnessMap: null });
      else if (has(n, chromeN)) Object.assign(o.material, { roughness: 0.3, metalness: 1 });
      if (has(n, hideN)) o.visible = false;
      if (has(n, m.lamp || ['light', 'red_glass', 'brake']) && !has(n, ['interior'])) lampMeshes.push(o);
      if (m.tint && has(n, m.tint) && !o.material.userData.tinted) { o.material.userData.tinted = true; addTint(o.material); }
    });
    // normalise: nose-to-tail = CAR_LENGTH along x, wheels on the floor, centred
    const holder = new THREE.Group();
    holder.add(model);
    let box = new THREE.Box3().setFromObject(model);
    let size = box.getSize(new THREE.Vector3());
    if (size.z > size.x) { model.rotation.y = Math.PI / 2; box = new THREE.Box3().setFromObject(model); size = box.getSize(new THREE.Vector3()); }
    const s = CAR_LENGTH / size.x;
    model.scale.multiplyScalar(s);
    box = new THREE.Box3().setFromObject(model);
    const c = box.getCenter(new THREE.Vector3());
    model.position.sub(new THREE.Vector3(c.x, box.min.y, c.z));
    size = box.getSize(new THREE.Vector3());
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(CAR_LENGTH * 1.1, size.z * 1.25),
      new THREE.MeshBasicMaterial({ map: radial(['rgba(0,0,0,.9)', 'rgba(0,0,0,.5)', 'rgba(0,0,0,0)'], [0, 0.5, 1]), transparent: true, depthWrite: false, toneMapped: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.004;
    shadow.renderOrder = 2;
    holder.add(shadow);
    holder.userData.spots = findSpots(model, size);
    // night drive: each light mesh gets its own material that can glow, white at the nose (+x), red at the tail
    holder.userData.lamps = lampMeshes.map((o) => {
      const mat = o.material = o.material.clone();
      const red = /red|brake|rear|tail/.test(mat.name.toLowerCase()) || new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).x < -0.3;
      if (!mat.emissiveMap && mat.map) mat.emissiveMap = mat.map;
      return { mat, base: mat.emissive.clone(), baseI: mat.emissiveIntensity, glow: new THREE.Color(red ? 0xff1a10 : 0xfff3e0) };
    });
    return holder;
  }
  function load(cfg, progress) {
    if (!cache.has(cfg.id)) cache.set(cfg.id, new Promise((ok, fail) => gltf.load(BASE + 'models/' + cfg.file, (g) => ok(prepare(cfg, g.scene)), (e) => e.total && progress?.(e.loaded / e.total), fail)));
    return cache.get(cfg.id);
  }

  // ---- hotspots: service markers pinned to the car (front wheel, door, windscreen), in car space at rotation 0 ----
  // named parts give exact places; a model without them falls back to the car's proportions
  function findSpots(model, size) {
    model.updateWorldMatrix(true, true);
    const boxes = (part) => { const out = []; model.traverse((o) => o.isMesh && o.userData.part === part && out.push(new THREE.Box3().setFromObject(o))); return out; };
    const byX = (a, b) => b.getCenter(new THREE.Vector3()).x - a.getCenter(new THREE.Vector3()).x;
    const wheel = boxes('tyre').sort(byX)[0], glass = boxes('glass').sort(byX)[0];   // nose points to +x
    const L = size.x, H = size.y, W = size.z;
    const wc = wheel ? wheel.getCenter(new THREE.Vector3()) : new THREE.Vector3(L * 0.32, H * 0.25, 0);
    const gc = glass ? glass.getCenter(new THREE.Vector3()) : new THREE.Vector3(L * 0.08, H * 0.8, 0);
    return [
      { id: 'wheels', p: new THREE.Vector3(wc.x, wc.y, wheel ? wheel.max.z : W / 2), n: new THREE.Vector3(0, 0, 1) },
      { id: 'paint', p: new THREE.Vector3(-L * 0.08, H * 0.5, W / 2), n: new THREE.Vector3(0, 0, 1) },
      { id: 'glass', p: new THREE.Vector3(gc.x, (glass ? glass.max.y : H * 0.9) - 0.12, 0), n: new THREE.Vector3(1, 1.4, 0).normalize() },
    ];
  }
  let spots = [], showSpots = false;
  const _p = new THREE.Vector3(), _n = new THREE.Vector3(), _v = new THREE.Vector3();
  function placeSpots(w, h) {
    onSpots(spots.map(({ id, p, n }) => {
      _p.copy(p).applyMatrix4(car.matrixWorld);
      _n.copy(n).transformDirection(car.matrixWorld);
      const facing = showSpots && mode === 'show' && _n.dot(_v.subVectors(camera.position, _p).normalize()) > 0.2;
      _p.project(camera);
      return { id, x: (_p.x + 1) / 2 * w, y: (1 - _p.y) / 2 * h, show: facing };
    }));
  }

  // ---- motion: tweens run inside the frame loop ----
  const tweens = new Set();
  const tween = (ms, fn) => new Promise((done) => tweens.add({ t0: performance.now(), ms: reduced ? 1 : ms, fn, done }));
  function runTweens(now) {
    for (const tw of tweens) {
      const x = Math.min(1, (now - tw.t0) / tw.ms);
      tw.fn(x);
      if (x === 1) { tweens.delete(tw); tw.done(); }
    }
  }

  let current = null, swapping = null;
  // headlight beams and a red tail glow ride with the car; dark until night drive
  const nightRig = new THREE.Group();
  const heads = [0.62, -0.62].map((z) => {
    const s = new THREE.SpotLight(0xfff1dc, 0, 16, 0.42, 0.65, 0);
    s.position.set(CAR_LENGTH * 0.46, 0.62, z);
    s.target.position.set(CAR_LENGTH * 2.2, 0, z * 1.6);
    nightRig.add(s, s.target);
    return s;
  });
  const tail = new THREE.PointLight(0xff2010, 0, 3.2, 1.5);
  tail.position.set(-CAR_LENGTH * 0.55, 0.55, 0);
  nightRig.add(tail);
  // the floor is a mirror, which real lights can't brighten: soft additive pools stand in for the beams on the ground
  const pool = (w, d, color, x) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: radial([color, 'rgba(0,0,0,0)'], [0, 1]), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.012, 0);
    m.renderOrder = 3;
    nightRig.add(m);
    return m;
  };
  const pools = [pool(7, 3.4, 'rgba(255,242,220,.55)', CAR_LENGTH * 0.5 + 3.1), pool(2.6, 2.6, 'rgba(255,30,16,.45)', -CAR_LENGTH * 0.5 - 0.6)];
  let night = 0, nightTo = 0;
  function applyNight() {
    for (const l of car.children[0]?.userData.lamps || []) {
      l.mat.emissive.copy(l.base).lerp(l.glow, night);
      l.mat.emissiveIntensity = l.baseI + (5 - l.baseI) * night;
    }
    heads.forEach((s) => (s.intensity = night * 14));
    tail.intensity = night * 4;
    pools.forEach((p) => (p.material.opacity = night));
    dirty = true;
  }
  function setNight(on) {
    nightTo = on ? 1 : 0;
    const from = night;
    return tween(800, (x) => { night = from + (nightTo - from) * x; applyNight(); });
  }

  async function show(cfg) {
    const holder = await load(cfg, onProgress);
    car.clear();
    car.add(holder, nightRig);
    applyNight();
    car.position.x = 0;
    current = cfg;
    spots = holder.userData.spots;
    dirty = true;
  }
  // swap: the car drives off to the right as the lights dim, the next one rolls in from the left
  function swap(cfg) {
    if (cfg.id === current?.id) return Promise.resolve();
    const next = load(cfg);
    const run = (swapping || Promise.resolve()).then(async () => {
      const from = power;
      await tween(650, (x) => { car.position.x = ease(x) * 9; power = from + (0.2 - from) * x; applyLevels(levels); });
      try { await next; } catch (e) { onError?.(e); }
      await show(cfg).catch(() => {});
      car.position.x = -9;
      await tween(1100, (x) => { car.position.x = -9 + 9 * (1 - (1 - x) ** 3); power = 0.2 + (powerTo - 0.2) * x; applyLevels(levels); });
    });
    swapping = run.finally(() => { if (swapping === run) swapping = null; });
    return run;
  }

  // ---- timeline ----
  let start = 0, lit = false, dirty = true;
  let blinky = Math.random() < 0.4;   // the tubes stutter on two starts in five; otherwise they simply switch on
  let floor = DIM;   // the lamps always strike from the dim glow, never from black
  const setLights = (t) => applyLevels(LAMP_DELAY.map((d) => floor + (1 - floor) * flicker(t - d, blinky)));
  // the light switch: off fades out, on strikes the tubes again
  function setPower(on, ms = 700) {
    powerTo = on ? 1 : DIM;
    const from = power;
    if (on && from <= DIM + 0.01) { power = 1; floor = DIM; blinky = Math.random() < 0.4; start = performance.now() / 1000; lit = false; return Promise.resolve(); }
    return tween(ms, (x) => { power = from + (powerTo - from) * x; applyLevels(levels); });
  }

  // drag to turn the car, with inertia; the wheel or a pinch zooms in explore mode
  let rot = HERO_ROT, target = HERO_ROT, dragging = false, lastX = 0, vel = 0, zoom = 1, zoomTo = 1, touched = 0;
  const poke = () => (touched = performance.now());
  const pts = new Map();
  canvas.addEventListener('pointerdown', (e) => { poke(); pts.set(e.pointerId, e.clientX); dragging = true; lastX = e.clientX; vel = 0; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging || pts.size > 1) return;
    poke();
    const dx = e.clientX - lastX; lastX = e.clientX;
    vel = dx * 0.009; target += vel;
  });
  const end = (e) => { pts.delete(e.pointerId); dragging = pts.size > 0; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', (e) => { if (mode !== 'explore') return; poke(); e.preventDefault(); zoomTo = THREE.MathUtils.clamp(zoomTo * (1 + e.deltaY * 0.001), 0.45, 1.3); }, { passive: false });
  let pinch = 0;
  canvas.addEventListener('touchmove', (e) => {
    if (mode !== 'explore' || e.touches.length !== 2) return;
    const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    if (pinch) zoomTo = THREE.MathUtils.clamp(zoomTo * pinch / d, 0.45, 1.3);
    pinch = d;
  }, { passive: true });
  canvas.addEventListener('touchend', () => { pinch = 0; });
  canvas.tabIndex = 0;
  canvas.addEventListener('keydown', (e) => {
    poke();
    if (e.key === 'ArrowLeft') target -= 0.25;
    if (e.key === 'ArrowRight') target += 0.25;
    if (mode === 'explore' && (e.key === '+' || e.key === '=')) zoomTo = Math.max(0.45, zoomTo * 0.85);
    if (mode === 'explore' && e.key === '-') zoomTo = Math.min(1.3, zoomTo / 0.85);
  });

  // show: the framed hero shot. explore: a slow cinematic camera drifting round the car, with zoom
  let mode = 'show', exploreT = 0, blend = 0, w0 = 1, h0 = 1, spill = 0, homeD = 10;
  const home = new THREE.Vector3(), cam = new THREE.Vector3(), aimAt = new THREE.Vector3();
  function aim(w, h) {
    w0 = w; h0 = h;
    camera.aspect = w / h;
    // keep the whole car (plus its reflection) in view on narrow screens; closer than before for a bigger car
    homeD = Math.max(8.6, 2.75 / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect));
    home.set(0, 0.9, homeD);
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  function frameShot() {
    // slide the picture down so the light bars and their glow sit under the hero copy (show mode only)
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    let shift = 0;
    if (blend < 0.999) {
      // the top of the bars' glow, not the bars themselves, has to clear the text
      const glowTop = (1 - new THREE.Vector3(0, BAR_Y + 0.45, BARS_Z[1]).project(camera).y) / 2 * h0;
      shift = Math.max(0, (Math.min(safeTop() + 12, h0 * 0.5) - glowTop) * (1 - blend));
    }
    // the shot is framed for the hero; the canvas runs on below it (spill) so the floor light fades out instead of ending in a line
    if (shift > 0 || spill > 0) camera.setViewOffset(w0, h0, 0, -shift, w0, h0 + spill);
  }
  function placeCamera(dt) {
    blend += ((mode === 'explore' ? 1 : 0) - blend) * Math.min(1, dt * 2.2);
    zoom += (zoomTo - zoom) * Math.min(1, dt * 4);
    if (mode === 'explore') exploreT += dt;
    const t = exploreT;
    // a figure-of-eight drift: low along the flank, up over the bonnet, close past a wheel
    const a = t * 0.16, d = (6.2 + 1.6 * Math.sin(t * 0.23)) * zoom, y = 0.55 + 0.75 * (0.5 + 0.5 * Math.sin(t * 0.31));
    cam.set(Math.sin(a) * d * 0.55, y, Math.cos(a) * d);
    cam.lerpVectors(home, cam, ease(blend));
    camera.position.copy(cam);
    aimAt.set(Math.sin(t * 0.19) * 0.6 * blend, look.y - 0.15 * blend, 0);
    camera.lookAt(aimAt);
    frameShot();
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    spill = Math.max(0, h - canvas.parentElement.clientHeight);
    renderer.setSize(w, h, false);
    // the mirror follows the canvas size so the reflection is as sharp as the car
    const m = (lite ? 0.6 : 1) * dpr;
    mirror.getRenderTarget().setSize(Math.min(2048, Math.round(w * m)), Math.min(2048, Math.round(h * m)));
    aim(w, h - spill);
    dirty = true;
  }
  addEventListener('resize', resize);
  document.fonts?.ready.then(resize);
  resize();
  canvas.style.visibility = 'hidden';

  let visible = true, held = false, waiting = true;   // waiting: the showroom is shown with the lamps off until the page says go
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; dirty = true; }).observe(canvas);

  // frame-time watch: only back-to-back drawn frames count (a still car draws nothing); a median under 24 fps
  // over ~2 s of motion means the device is struggling. 30 fps battery-saver caps stay above the line.
  let drewLast = 0, slowSent = false;
  const gaps = [];
  function sample(ms) {
    gaps.push(Math.min(ms, 250));
    if (gaps.length > 90) gaps.shift();
    if (slowSent) return;
    const med = gaps.length >= 50 ? [...gaps].sort((a, b) => a - b)[gaps.length >> 1] : 0;
    if (software || med > 1000 / 24) { slowSent = true; onSlow?.(); }
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!visible || held) return;
    const t = now / 1000 - start;
    const intro = !waiting && t < ALL_ON + 0.2;
    if (intro && powerTo > 0) setLights(t);
    if (!waiting && !lit && t > ALL_ON) {
      lit = true;
      setLights(99);
      dirty = true;   // a tab hidden during the intro skips straight here: draw the lit car once
      onLit?.();
    }
    const busy = tweens.size > 0;
    runTweens(now);
    if (!dragging) { target += vel; vel *= 0.92; }
    // keep to the front-facing arc; left alone for a while, the car eases back to its hero angle
    // full turn; left alone, ease back to the nearest hero angle (shortest way round)
    if (touched && !dragging && now - touched > IDLE_MS) { touched = 0; target = HERO_ROT + Math.round((rot - HERO_ROT) / (Math.PI * 2)) * Math.PI * 2; vel = 0; zoomTo = 1; }
    const moving = dragging || Math.abs(target - rot) > 1e-4 || Math.abs(vel) > 1e-5;
    rot += (target - rot) * 0.06;
    car.rotation.y = rot;
    const cameraMoving = mode === 'explore' || blend > 0.001 || Math.abs(zoomTo - zoom) > 1e-3;
    // a still car is not redrawn: no work while the page just sits there
    if (intro || moving || busy || cameraMoving || dirty) {
      placeCamera(dt);
      renderer.render(scene, camera);
      if (onSpots && spots.length) placeSpots(canvas.clientWidth, canvas.clientHeight);
      if (drewLast && !waiting && document.visibilityState === 'visible') sample(now - drewLast);
      drewLast = now;
    } else drewLast = 0;
    dirty = false;
  }

  show(firstCar).then(() => {
    canvas.style.visibility = '';
    setLights(-1);   // bars, car and floor visible, lamps off
    dirty = true;
    renderer.setAnimationLoop(frame);
    // the page holds the lamps back until the loader is gone and the title has landed
    Promise.resolve(onReady?.()).then(() => {
      start = performance.now() / 1000;
      if (reduced) start -= 99;
      waiting = false;
    });
  }, onError);

  return {
    setPaint(p) { setPaint(p); dirty = true; },
    // stop drawing while a film plays, so the GPU and decoder go to the video
    hold(on) { held = on; dirty = true; },
    get blinks() { return blinky; },
    get slow() { return slowSent; },
    setNight,
    setCar: swap,
    // download + upload textures/shaders to the GPU ahead of time, so a later swap is instant
    preload: (cfg, progress) => load(cfg, progress).then((h) => {
      h.traverse((o) => o.isMesh && Object.values(o.material).forEach((v) => v?.isTexture && renderer.initTexture(v)));
      return renderer.compileAsync(h, camera, scene);
    }).catch(() => {}),
    setPower,
    get powered() { return powerTo > DIM; },
    setSpots(on) { showSpots = on; dirty = true; },
    setMode(m) { mode = m; if (m === 'show') zoomTo = 1; dirty = true; },
    // for the showreel tool, which drives camera and lights itself
    rig: { renderer, scene, camera, car, setLights, applyLevels, setPaint },
  };
}

// radial gradient texture: stops from centre to edge
function radial(colors, stops, size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  colors.forEach((col, i) => grad.addColorStop(stops[i], col));
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

// vertical fade, white at the top: the beam under each bar
function fadeDown() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.45, 'rgba(255,255,255,.22)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 256);
  // soft side edges, so the beam reads as light in the air rather than a shape
  g.globalCompositeOperation = 'destination-in';
  const side = g.createLinearGradient(0, 0, 128, 0);
  side.addColorStop(0, 'rgba(0,0,0,0)'); side.addColorStop(0.3, 'rgba(0,0,0,1)'); side.addColorStop(0.7, 'rgba(0,0,0,1)'); side.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = side; g.fillRect(0, 0, 128, 256);
  return new THREE.CanvasTexture(c);
}

// water drops on the floor: tiny additive points with a hard bright core, brighter near the car where the light falls
function droplets(n, size, gain) {
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = (Math.random() * 2 - 1) * 6.5, z = -1.8 + Math.random() * 6.3;   // none far behind: perspective would pack them into a line
    pos.set([x, 0.006, z], i * 3);
    const v = gain * Math.random() ** 2.5 * Math.max(0.08, 1 - Math.hypot(x / 6.5, z / 4.5));
    col.set([v, v, v], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const dot = radial(['rgba(255,255,255,1)', 'rgba(255,255,255,.9)', 'rgba(255,255,255,.12)', 'rgba(255,255,255,0)'], [0, 0.18, 0.45, 1], 64);
  dot.generateMipmaps = false;
  dot.minFilter = THREE.LinearFilter;
  const m = new THREE.PointsMaterial({ size, map: dot, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const p = new THREE.Points(geo, m);
  p.renderOrder = 3;
  return p;
}

if (import.meta.env.DEV) {
  console.assert(flicker(-1) === 0 && flicker(0.01) === 1 && flicker(0.1) === 0 && flicker(5) === 1 && flicker(0.5) === 1, 'flicker timeline');
  console.assert(flicker(0.55, false) === 1 && flicker(0.275, false) === 0.5 && flicker(-1, false) === 0, 'no-blink timeline');
}

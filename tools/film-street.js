// Night street for the film (dev only): an S-bend road built along a curvature profile, wet asphalt over a mirror,
// LED street lamps with light cones, chevron boards and guard rails on the outside of each bend, painted tree silhouettes.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

// ---- path: segments of linearly changing curvature (clothoid ramps), integrated every ds metres ----
export function makePath(segs, ds = 0.1) {
  let x = 0, z = 0, psi = 0;
  const X = [0], Z = [0], PSI = [0], K = [segs[0].k0];
  for (const { len, k0, k1 } of segs) {
    const n = Math.max(1, Math.round(len / ds));
    for (let i = 1; i <= n; i++) {
      const k = k0 + (k1 - k0) * (i - 0.5) / n;
      const mid = psi + k * ds / 2;
      psi += k * ds; x += Math.cos(mid) * ds; z += Math.sin(mid) * ds;
      X.push(x); Z.push(z); PSI.push(psi); K.push(k0 + (k1 - k0) * i / n);
    }
  }
  const last = X.length - 1, length = last * ds;
  const at = (s) => {
    const f = Math.min(Math.max(s / ds, 0), last - 1e-6), i = Math.floor(f), u = f - i;
    const L = (A) => A[i] + (A[i + 1] - A[i]) * u;
    return { x: L(X), z: L(Z), psi: L(PSI), k: L(K) };
  };
  // lateral offsets are along n = (-sin ψ, 0, cos ψ): the driver's right
  const point = (s, lat = 0, y = 0) => { const a = at(s); return new THREE.Vector3(a.x - Math.sin(a.psi) * lat, y, a.z + Math.cos(a.psi) * lat); };
  const dir = (s) => { const a = at(s); return new THREE.Vector3(Math.cos(a.psi), 0, Math.sin(a.psi)); };
  return { length, at, point, dir, ds };
}

// a flat band between two lateral offsets; u runs along the road (one repeat per `rep` metres), v across
export function band(path, s0, s1, lat0, lat1, y = 0, step = 0.5, rep = 14) {
  const pos = [], uv = [], idx = [];
  const n = Math.max(1, Math.round((s1 - s0) / step));
  for (let i = 0; i <= n; i++) {
    const s = s0 + (s1 - s0) * i / n;
    for (const [lat, v] of [[lat0, 0], [lat1, 1]]) { const p = path.point(s, lat, y); pos.push(p.x, p.y, p.z); uv.push(s / rep, v); }
    if (i < n) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (g.attributes.normal.getY(0) < 0) {          // keep every band facing up whatever the turn direction
    for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]];
    g.setIndex(idx); g.computeVertexNormals();
  }
  return g;
}

// a vertical ribbon along the road (guard rail beam)
function ribbon(path, s0, s1, lat, y0, y1, step = 0.5) {
  const pos = [], idx = [];
  const n = Math.max(1, Math.round((s1 - s0) / step));
  for (let i = 0; i <= n; i++) {
    const s = s0 + (s1 - s0) * i / n;
    for (const y of [y0, y1]) { const p = path.point(s, lat, y); pos.push(p.x, p.y, p.z); }
    if (i < n) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export function buildStreet(scene, renderer, path, { curves, W, H, rng }) {
  const L = path.length;
  scene.fog = new THREE.FogExp2(0x0b1424, 0.011);
  const mid = path.point(L * 0.35);

  // sky: deep blue with a city glow at the horizon; a far ridge of hills
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), new THREE.MeshBasicMaterial({ map: gradient(['#010205', '#040912', '#0f1d33', '#243b5c', '#2d4669'], [0, 0.4, 0.49, 0.53, 0.56]), side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.position.copy(mid);
  scene.add(sky);
  const ridge = [];
  for (let i = 0; i <= 256; i++) {
    const a = i / 256 * Math.PI * 2, h = 26 + 22 * noise1(i * 0.07) + 9 * noise1(i * 0.31 + 7);
    ridge.push(new THREE.Vector3(Math.cos(a) * 520, 0, Math.sin(a) * 520), h);
  }
  const rp = [], ri = [];
  for (let i = 0; i <= 256; i++) { const p = ridge[i * 2], h = ridge[i * 2 + 1]; rp.push(p.x, -20, p.z, p.x, h, p.z); if (i < 256) { const a = i * 2; ri.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setIndex(ri);
  const hills = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0x050a12, side: THREE.DoubleSide, fog: false }));
  hills.position.copy(mid).setY(0);
  scene.add(hills);

  // environment for everything but the car (the car gets a live cube map of the street)
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 16, 8), new THREE.MeshBasicMaterial({ map: gradient(['#000', '#04070d', '#15233a', '#20314d'], [0, 0.48, 0.55, 1]), side: THREE.BackSide })));
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2, m = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 0.92, 1).multiplyScalar(5), side: THREE.DoubleSide }));
    m.position.set(Math.cos(a) * 30, 14, Math.sin(a) * 30); m.lookAt(0, 0, 0); envScene.add(m);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(envScene, 0.02).texture;
  scene.environmentIntensity = 0.7;
  scene.add(new THREE.HemisphereLight(0x2a3b5e, 0x050505, 0.3));

  // wet road: mirror under a translucent asphalt skin; puddles let more of the mirror through
  const mirrorGeo = band(path, 0, L, -7, 7, 0, 1).rotateX(Math.PI / 2);    // Reflector wants a plane facing +z locally
  const mirror = new Reflector(mirrorGeo, { textureWidth: Math.round(W / 2), textureHeight: Math.round(H / 2), color: 0x8a8f99, clipBias: 0.002 });
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.y = -0.03;                       // a few cm under the asphalt skin: no depth fight far away
  scene.add(mirror);
  const asphalt = new THREE.Mesh(band(path, 0, L, -7, 7), new THREE.MeshStandardMaterial({ map: asphaltTex(rng), roughness: 0.5, metalness: 0, transparent: true, depthWrite: false }));
  asphalt.receiveShadow = true;
  asphalt.renderOrder = 1;
  scene.add(asphalt);
  const kerb = new THREE.MeshStandardMaterial({ color: 0x45464a, roughness: 0.75 });
  for (const lat of [-7.2, 7.2]) { const m = new THREE.Mesh(band(path, 0, L, lat - 0.2, lat + 0.2, 0.12, 1), kerb); m.receiveShadow = true; scene.add(m); }
  const grass = new THREE.MeshStandardMaterial({ color: 0x0a120b, roughness: 0.95 });
  for (const [a, b] of [[7.4, 70], [-70, -7.4]]) { const m = new THREE.Mesh(band(path, 0, L, a, b, 0.02, 2), grass); m.receiveShadow = true; scene.add(m); }

  // lamps: staggered on both sides, a pool of real spot lights follows the action
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1d1e21, roughness: 0.45, metalness: 0.7 });
  const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 0.92, 1).multiplyScalar(22) });
  // the beam in the mist: brightest at the lamp, and soft at its edges (it fades where you look along the cone wall)
  const coneMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vN, vV; varying float vY; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vY = uv.y; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec3 vN, vV; varying float vY; void main() { float f = pow(clamp(abs(dot(vN, vV)), 0.0, 1.0), 3.0) * pow(clamp(vY, 0.0, 1.0), 1.6);   /* clamped: pow of a tiny negative is NaN on D3D */ gl_FragColor = vec4(vec3(0.81, 0.88, 1.0) * f * 0.25, 1.0); }',
  });
  const lamps = [];
  for (let s = 8; s < L - 5; s += 15) {
    const side = Math.round(s / 15) % 2 ? 1 : -1;
    const base = path.point(s, side * 8.6), arm = path.point(s, side * 4.2);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 9, 12), poleMat);
    pole.position.copy(base).setY(4.5); pole.castShadow = true;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 4.5), poleMat);
    bar.position.copy(base.clone().lerp(arm, 0.5)).setY(8.95); bar.lookAt(arm.clone().setY(8.95));
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.95), poleMat);
    housing.position.copy(arm).setY(8.93); housing.lookAt(base.clone().setY(8.93));
    const head = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.8), headMat);
    head.position.copy(arm).setY(8.87); head.rotation.set(Math.PI / 2, 0, 0); head.lookAt(arm.clone().setY(0));
    // the visible beam in the mist
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 3.6, 8.7, 24, 1, true), coneMat);
    cone.position.copy(arm).setY(4.45);
    scene.add(pole, bar, housing, head, cone);
    lamps.push({ s, pos: arm.clone().setY(8.8) });
  }
  // the 3 lamps nearest the car cast shadows, the next 9 only light; a fixed light count keeps the shaders compiled once
  const pool = Array.from({ length: 12 }, (_, i) => {
    const l = new THREE.SpotLight(0xdfe9ff, 0, 55, 1.05, 0.8, 2);
    if (i < 3) { l.castShadow = true; l.shadow.mapSize.set(4096, 4096); l.shadow.bias = -0.0002; l.shadow.radius = 5; l.shadow.camera.near = 1; l.shadow.camera.far = 30; }
    scene.add(l, l.target); return l;
  });

  // bends: guard rail and chevron boards on the outside
  const railMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.28, metalness: 0.9, side: THREE.DoubleSide });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.6, metalness: 0.5 });
  const chevTex = [chevronTex(1), chevronTex(-1)];
  for (const c of curves) {
    const out = -c.sign * 8.1, s0 = c.sE - 10, s1 = c.sX + 10;
    for (const [y0, y1] of [[0.55, 0.68], [0.7, 0.83]]) scene.add(Object.assign(new THREE.Mesh(ribbon(path, s0, s1, out, y0, y1), railMat), { castShadow: true, receiveShadow: true }));
    for (let s = s0; s <= s1; s += 2) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.85, 0.1), postMat); p.position.copy(path.point(s, out - 0.12, 0.42)); scene.add(p); }
    for (let s = c.sE; s <= c.sX; s += 7) {
      const board = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.62), new THREE.MeshStandardMaterial({ map: chevTex[c.sign > 0 ? 0 : 1], roughness: 0.4, emissive: 0xffffff, emissiveMap: chevTex[c.sign > 0 ? 0 : 1], emissiveIntensity: 0.12 }));
      const p = path.point(s, out + 0.6, 1.25);
      board.position.copy(p);
      board.lookAt(p.clone().sub(path.dir(s).multiplyScalar(4)).add(path.point(s, 0).sub(p).setY(0).normalize().multiplyScalar(1.2)));
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.0, 0.07), postMat); post.position.copy(p).setY(0.5);
      scene.add(board, post);
    }
  }

  // trees: painted silhouettes on camera-facing cards, kept clear of every part of the road
  const tex = [0, 1, 2, 3, 4, 5].map((k) => treeTex(k % 2 === 0, rng));
  const samples = [];
  for (let s = 0; s <= L; s += 2) samples.push(path.point(s));
  const clear = (p) => samples.every((q) => (q.x - p.x) ** 2 + (q.z - p.z) ** 2 > 110);
  let placed = 0;
  for (let i = 0; i < 6000 && placed < 1500; i++) {
    const s = rng() * L, lat = (rng() < 0.5 ? -1 : 1) * (11 + rng() ** 1.4 * 55);
    const p = path.point(s, lat);
    if (!clear(p)) continue;
    const k = Math.floor(rng() * 6), h = (k % 2 === 0 ? 12 : 9) * (0.7 + rng() * 0.7);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex[k], color: 0x070c09, alphaTest: 0.45, fog: true }));
    sp.scale.set(h * (k % 2 === 0 ? 0.5 : 0.95), h, 1);
    sp.position.copy(p).setY(h / 2 - 0.3);
    scene.add(sp);
    placed++;
  }

  return {
    lamps, sky, hills,
    // put the pooled lights on the lamps nearest the action; far ones fade out so nothing pops when the pool moves on
    update(focus) {
      const near = lamps.map((l) => [l, Math.sqrt(l.pos.distanceToSquared(focus))]).sort((a, b) => a[1] - b[1]);
      return pool.map((sp, i) => {
        const [l, d] = near[i];
        sp.position.copy(l.pos); sp.target.position.copy(l.pos).setY(0);
        sp.intensity = 1300 * (1 - THREE.MathUtils.smoothstep(d, 60, 85));
        return { pos: l.pos, intensity: sp.intensity };
      });
    },
  };
}

function gradient(colors, stops) {
  const cv = document.createElement('canvas'); cv.width = 4; cv.height = 1024;
  const x = cv.getContext('2d'), gr = x.createLinearGradient(0, 1024, 0, 0);
  colors.forEach((c, i) => gr.addColorStop(stops[i], c));
  x.fillStyle = gr; x.fillRect(0, 0, 4, 1024);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function noise2(x, y) {
  const h = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v;
}
const noise1 = (x) => noise2(x, 0.5);
function asphaltTex(rng) {
  // 14 m of road per tile: grain, darker tyre tracks, dashed centre line, edge lines; alpha is "how dry" (puddles clear)
  const cw = 4096, ch = 4096, cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const x = cv.getContext('2d'), d = x.createImageData(cw, ch);
  for (let i = 0; i < cw * ch; i++) {
    const px = i % cw, py = (i / cw) | 0;
    const n = noise2(px / 340, py / 240) + 0.5 * noise2(px / 110, py / 90), puddle = Math.min(1, Math.max(0, (n - 0.62) / 0.3));
    const track = Math.exp(-(((py / ch) - 0.3) ** 2) / 0.003) + Math.exp(-(((py / ch) - 0.7) ** 2) / 0.003);   // polished wheel paths
    const v = 16 + rng() * 22 - track * 4;
    d.data[i * 4] = v - 2; d.data[i * 4 + 1] = v; d.data[i * 4 + 2] = v + 4;
    d.data[i * 4 + 3] = (205 + rng() * 40) * (1 - puddle) * (1 - track * 0.15) + 130 * puddle;
  }
  x.putImageData(d, 0, 0);
  x.fillStyle = 'rgba(232,228,218,.9)';
  x.fillRect(0, ch / 2 - 24, cw * 0.45, 48);
  for (const yy of [0.04, 0.96]) x.fillRect(0, ch * yy - 20, cw, 40);
  const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  return t;
}
function chevronTex(dir) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 176;
  const x = cv.getContext('2d');
  x.fillStyle = '#0a0a0a'; x.fillRect(0, 0, 256, 176);
  x.fillStyle = '#f2f2f2';
  for (const cx of [70, 150]) {
    x.beginPath();
    const a = dir > 0 ? 1 : -1;
    x.moveTo(cx - 30 * a, 25); x.lineTo(cx + 30 * a, 88); x.lineTo(cx - 30 * a, 151); x.lineTo(cx - 5 * a, 151); x.lineTo(cx + 55 * a, 88); x.lineTo(cx - 5 * a, 25);
    x.closePath(); x.fill();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function treeTex(pine, rng) {
  const w = 256, h = 512, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const x = cv.getContext('2d'); x.fillStyle = '#fff';
  x.fillRect(w / 2 - 5, h * 0.75, 10, h * 0.25);
  if (pine) {
    for (let t = 0; t < 26; t++) {
      const y = 10 + t / 26 * h * 0.8, half = 6 + t / 26 * w * 0.46 * (0.75 + rng() * 0.5);
      x.beginPath(); x.moveTo(w / 2, y - 26);
      for (let j = 0; j <= 8; j++) { const k = j / 8; x.lineTo(w / 2 - half + k * half * 2, y + 22 + Math.sin(k * 9 + t) * 6 + rng() * 10); }
      x.closePath(); x.fill();
    }
  } else {
    for (let c = 0; c < 70; c++) {
      const a = rng() * 6.28, d = Math.sqrt(rng()) * w * 0.36;
      x.beginPath(); x.arc(w / 2 + Math.cos(a) * d, h * 0.42 + Math.sin(a) * d * 1.05, 14 + rng() * 26, 0, 6.28); x.fill();
    }
    x.lineWidth = 7; x.strokeStyle = '#fff'; x.beginPath(); x.moveTo(w / 2, h); x.lineTo(w / 2, h * 0.5); x.stroke();
  }
  return new THREE.CanvasTexture(cv);
}

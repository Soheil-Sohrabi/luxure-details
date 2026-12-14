// Car rig for the film (dev only). The 911 model ships each axle as one mesh holding both wheels; this bakes them to
// car space, splits them by side and hangs each on its own hub: pivot -> steer (yaw) -> spin (roll about the axle).
// The rest of the model goes under `body`, which can roll, pitch and heave over the wheels.
import * as THREE from 'three';

export function rigCar(car, model) {
  car.updateMatrixWorld(true);
  const toCar = car.matrixWorld.clone().invert();
  const body = new THREE.Group();
  car.add(body);
  body.add(model);
  model.updateMatrixWorld(true);

  const axleMeshes = [];
  model.traverse((o) => { if (o.isMesh && /^Cylinder00[01]/.test(o.name)) axleMeshes.push(o); });
  const pieces = [];
  for (const o of axleMeshes) {
    const g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(toCar, o.matrixWorld));
    g.computeBoundingBox();
    const front = g.boundingBox.getCenter(new THREE.Vector3()).x > 0;   // nose points to +x
    for (const side of [1, -1]) pieces.push({ g: half(g, side), mat: o.material, front, side });
    o.removeFromParent();
  }
  const wheels = [];
  for (const front of [true, false]) for (const side of [1, -1]) {
    const set = pieces.filter((p) => p.front === front && p.side === side);
    const tyre = set.find((p) => p.mat.name === 'rubber');
    tyre.g.computeBoundingBox();
    const hub = tyre.g.boundingBox.getCenter(new THREE.Vector3());
    const radius = (tyre.g.boundingBox.max.y - tyre.g.boundingBox.min.y) / 2;
    const pivot = new THREE.Group(), steer = new THREE.Group(), spin = new THREE.Group();
    pivot.position.copy(hub); pivot.add(steer); steer.add(spin);
    for (const p of set) {
      const m = new THREE.Mesh(p.g.translate(-hub.x, -hub.y, -hub.z), p.mat);
      m.castShadow = m.receiveShadow = true;
      (p.mat.name === 'Material.001' ? steer : spin).add(m);    // calipers turn with the wheel but never spin
    }
    car.add(pivot);
    wheels.push({ front, side, steer, spin, radius, hub });
  }
  if (wheels.length !== 4 || wheels.some((w) => w.spin.children.length < 3)) throw new Error('wheel rig incomplete');

  // lamp positions in car space, from the headlight glass and the body box
  // (the model carries a stray plane behind the bumper, so the tail comes from the painted body shell, not the overall box)
  const head = new THREE.Box3(), all = new THREE.Box3(), shell = new THREE.Box3();
  model.traverse((o) => {
    if (!o.isMesh) return;
    const b = new THREE.Box3().setFromObject(o).applyMatrix4(toCar);
    if (o.material.name !== 'license' && b.max.x - b.min.x < 10) all.union(b);
    const c = b.getCenter(new THREE.Vector3());
    if (o.material.name === 'glass' && c.x > 1 && c.y > 0.5) head.union(b);
    if (o.material.name === 'coat') shell.union(b);
  });
  const heads = [1, -1].map((s) => new THREE.Vector3(head.max.x - 0.14, (head.min.y + head.max.y) / 2, s * (head.max.z - 0.24)));
  const tails = [1, -1].map((s) => new THREE.Vector3(shell.min.x + 0.07, 0.74, s * 0.66));
  return { body, wheels, heads, tails, box: all, wheelbase: wheels[0].hub.x - wheels[2].hub.x };
}

function half(g, side) {
  const pos = g.attributes.position, idx = g.index.array, keep = [];
  for (let t = 0; t < idx.length; t += 3) {
    const z = (pos.getZ(idx[t]) + pos.getZ(idx[t + 1]) + pos.getZ(idx[t + 2])) / 3;
    if (Math.sign(z) === side) keep.push(idx[t], idx[t + 1], idx[t + 2]);
  }
  const h = g.clone(); h.setIndex(keep); return h;
}

// headlights (spots + glare) and tail lights (red glow, brighter under braking)
export function addLamps(rig, glareTex) {
  const glare = (color, size) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glareTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.scale.setScalar(size); return s;
  };
  const head = rig.heads.map((p) => {
    const spot = new THREE.SpotLight(0xeef3ff, 0, 90, 0.45, 0.55, 2);
    spot.position.copy(p); spot.target.position.copy(p).add(new THREE.Vector3(20, -0.9, Math.sign(p.z) * 1.2));
    const g = glare(new THREE.Color(0.9, 0.95, 1), 0.13);
    g.position.copy(p).add(new THREE.Vector3(0.06, 0, 0));
    rig.body.add(spot, spot.target, g);
    return { spot, g };
  });
  const tail = rig.tails.map((p) => {
    const light = new THREE.PointLight(0xff1010, 0, 5, 2);
    light.position.copy(p).add(new THREE.Vector3(-0.15, 0, 0));
    rig.body.add(light);          // no glare sprite: the lamp texture and the bloom already glow
    return { light };
  });
  return {
    // front / back: how squarely the camera faces the nose / tail (0-1); the glare only blooms when you look into the lamp
    set(on, brake, front = 1, back = 1) {
      head.forEach(({ spot, g }) => { spot.intensity = 600 * on; g.material.color.setRGB(0.9, 0.95, 1).multiplyScalar(5 * on * front ** 2); g.visible = on * front > 0.01; });
      tail.forEach(({ light }) => { light.intensity = 2.5 * on * (1 + 2.2 * brake); });
    },
  };
}

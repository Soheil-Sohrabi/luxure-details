// Still renderer (dev only): one lit frame of the hero scene from a given camera, sent to the frame sink.
import { createScene } from '../src/scene.js';

const q = new URLSearchParams(location.search);
const num = (k, d) => (q.has(k) ? q.get(k).split(',').map(Number) : d);
const [W] = num('w', [1600]), [H] = num('h', [1000]);
const PAINTS = [
  { color: '#d2d6db', metalness: 0.75, roughness: 0.26 }, { color: '#0b0b0c', metalness: 0.35, roughness: 0.2 },
  { color: '#c8141e', metalness: 0.2, roughness: 0.22 }, { color: '#1f9bd6', metalness: 0.3, roughness: 0.22 },
];
const gl = document.querySelector('canvas.gl');
gl.style.width = W + 'px'; gl.style.height = H + 'px';
let loaded; const ready = new Promise((r) => (loaded = r));
const api = createScene(gl, { paint: PAINTS[num('paint', [0])[0]], onReady: () => { loaded(); return new Promise(() => {}); } });
await ready;
const { renderer, scene, camera, car, applyLevels } = api.rig;
renderer.setPixelRatio(2);
dispatchEvent(new Event('resize'));
applyLevels([1, 1]);
car.rotation.y = num('rot', [0])[0];
camera.aspect = W / H; camera.fov = num('fov', [30])[0];
camera.clearViewOffset();
camera.position.set(...num('cam', [6, 1, 6]));
camera.lookAt(...num('at', [0, 0.6, 0]));
camera.updateProjectionMatrix();
renderer.render(scene, camera);
const out = document.getElementById('out'); out.width = W; out.height = H;
out.getContext('2d').drawImage(gl, 0, 0, W, H);
const blob = await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.95));
if (q.has('i')) await fetch('http://127.0.0.1:5199/frame?i=' + q.get('i'), { method: 'POST', body: blob });
document.getElementById('status').textContent = 'done';

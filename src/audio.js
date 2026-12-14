// Engine sounds and effects through Web Audio. Calls take the clip's URL and stay silent when it fails to load. Browsers only allow sound after a tap, so the loader's "Start engine"
// button calls unlock(); "Enter without sound" leaves it locked and every call here stays silent.
let ctx = null, master = null;
const buffers = new Map();

export const enabled = () => !!ctx;

export function unlock() {
  if (ctx) return;
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(ctx.destination);
}

function buffer(url) {
  if (!url) return Promise.reject(new Error('no clip'));
  if (!buffers.has(url)) buffers.set(url, fetch(url).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)));
  return buffers.get(url);
}
// fetch a car's clips ahead of time, so a tap plays at once
export const warm = (urls) => ctx && Object.values(urls).forEach((u) => buffer(u).catch(() => {}));

export async function play(url, { gain = 1, at = 0, from = 0 } = {}) {
  if (!ctx) return 0;
  const b = await buffer(url).catch(() => null);
  if (!b) return 0;
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = b; g.gain.value = gain;
  src.connect(g).connect(master);
  src.start(ctx.currentTime + at, Math.min(from, b.duration));
  return b.duration;
}

// the engine run: one long clip (start, revs, settle) played once; it fades itself out at the end.
// Resolves when the clip ends or is stopped.
let runSrc = null;
export function stopRun() {
  if (!runSrc) return;
  const { src, g } = runSrc;
  runSrc = null;
  g.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
  src.stop(ctx.currentTime + 0.8);
}
export async function run(url) {
  if (!ctx) return;
  stopRun();
  const b = await buffer(url).catch(() => null);
  if (!b) return;
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = b; g.gain.value = 0.85;
  src.connect(g).connect(master);
  const me = { src, g };
  runSrc = me;
  src.start();
  await new Promise((r) => (src.onended = r));
  if (runSrc === me) runSrc = null;
}

export function mute(on) { if (master) master.gain.setTargetAtTime(on ? 0 : 0.9, ctx.currentTime, 0.1); }

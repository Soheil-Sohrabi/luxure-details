import { CARS } from './cars.js';
import * as sound from './audio.js';

// per-car overrides (photos, film, sounds, a car switched off) set in the admin panel of soheilsohrabi.com;
// the files in /img/cars/<id>/, /video/<id>.mp4 and /audio/<id>-*.mp3 are the defaults
const MEDIA_URL = 'https://soheilsohrabi.com/api/content/luxure';
const FILMS = new Set(['gt3', 'dodge', 'camaro', 'f812', 'amg', 'f12', 'g63', 'gt500']);
// effects, each with one job: riser into the opening, impact + whoosh as it opens, a lamp thunk per light bar, a whoosh on a car swap
const FX = { riser: '/audio/fx-riser.mp3', impact: '/audio/fx-impact.mp3', pass: '/audio/fx-pass.mp3', lamp: '/audio/fx-lamp.mp3', lampSoft: '/audio/fx-lamp-soft.mp3', swap: '/audio/fx-swap.mp3' };
const RISER = 2.93, CHARGE = 1400;   // riser length (s); the tube's final flare (ms), the riser's last stretch plays over it
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, el = document) => el.querySelector(s);

let media = {};
const live = () => CARS.filter((c) => !(media[c.id] || {}).disabled);
// a shared link (?car=f812&paint=rosso-corsa) opens that car in that colour; otherwise every visit opens on the Porsche
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const asked = new URLSearchParams(location.search);
let car = CARS.find((c) => c.id === asked.get('car')) || CARS[0];
{ const t = car.paints.find((x) => slug(x.name) === asked.get('paint')); if (t) localStorage.setItem('paint:' + car.id, t.id); }
const paintOf = (c) => c.paints.find((t) => t.id === localStorage.getItem('paint:' + c.id)) || c.paints[0];
// a swap keeps the colour: the new car takes its paint nearest the one on show (silver stays silver, red stays red)
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const nearest = (c, t) => c.paints.reduce((a, b) => {
  const d = (x) => rgb(x.color).reduce((n, v, i) => n + (v - rgb(t.color)[i]) ** 2, 0) + ((x.metalness - t.metalness) * 200) ** 2;   // metal flake counts: silver never turns chalk
  return d(b) < d(a) ? b : a;
});
// each paint is also a site theme: the accent colour follows the car
const applyTheme = (t) => {
  document.documentElement.style.setProperty('--accent', t.accent);
  document.documentElement.dataset.theme = t.id;
};
applyTheme(paintOf(car));
const clips = (c = car) => {
  const a = (media[c.id] || {}).audio || {}, own = (k) => `/audio/${c.id}-${k}.mp3`;
  return { start: a.start || own('start'), run: a.run || own('run'), rev: a.rev || own('rev') };
};

// ---- loader: the choice; a speedometer and a light tube follow the download of every car; at the red line
// headlights streak past and uncover the name, the tube flares, and the screen opens from that line ----
const loader = $('.loader');
const site = [$('header'), $('main'), $('footer')];
site.forEach((el) => (el.inert = true));
const wait = (ms) => new Promise((r) => setTimeout(r, reduced ? 0 : ms));
let modelReady, sceneReady = new Promise((r) => (modelReady = r));
let allDone, allLoaded = new Promise((r) => (allDone = r));
let introDone;
const intro = new Promise((r) => (introDone = r));
const tube = $('.ignite__tube'), pct = $('.ignite__meta b');
let loadP = 0;
const setLoad = (p) => { loadP = Math.max(loadP, p); tube.style.setProperty('--p', loadP.toFixed(3)); pct.textContent = Math.round(loadP * 100) + '%'; };
$('.ignite__name').textContent = car.name;
// every car downloads behind the loader, so a swap never waits: progress is the average over all of them
const parts = Object.fromEntries(CARS.map((c) => [c.id, 0]));
const track = (id, p) => { parts[id] = p; const all = Object.values(parts); setLoad(all.every((v) => v >= 1) ? 1 : 0.1 + 0.89 * all.reduce((a, b) => a + b, 0) / all.length); };

// speedometer: ticks every 10 km/h, numbers every 60, the arc runs from -135° to +135°
const MAX = 330;
const ticks = $('.speedo__ticks');
for (let v = 0; v <= MAX; v += 10) {
  const a = (-135 + (v / MAX) * 270) * Math.PI / 180, major = v % 60 === 0;
  const r1 = major ? 104 : 110, x = (r) => 150 + Math.sin(a) * r, y = (r) => 150 - Math.cos(a) * r;
  ticks.insertAdjacentHTML('beforeend', `<line x1="${x(r1)}" y1="${y(r1)}" x2="${x(118)}" y2="${y(118)}" class="${v >= 270 ? 'red' : ''}"/>` + (major ? `<text x="${x(88)}" y="${y(88) + 5}">${v}</text>` : ''));
}
const needle = $('.speedo__needle'), readout = $('.speedo__read b'), arc = $('.speedo__arc');
// the needle: a blip, then a climb that never passes the download, so it reaches the red line as the last car is in
const speed = (t) => t < 0.5 ? Math.sin(t / 0.5 * Math.PI) * 35 : MAX * Math.min(1, (t - 0.5) / 1.6) ** 1.8;
function sweep() {
  if (reduced) return Promise.resolve();
  return new Promise((done) => {
    const t0 = performance.now();
    let shown = 0;
    const step = (now) => {
      const t = (now - t0) / 1000;
      const v = Math.min(speed(t), t < 0.5 ? MAX : MAX * Math.max(loadP, 0.12));
      shown += (v - shown) * 0.25;
      needle.style.transform = `rotate(${-135 + (shown / MAX) * 270}deg)`;
      arc.style.strokeDashoffset = 100 - (shown / MAX) * 100;
      readout.textContent = Math.round(shown);
      loader.classList.toggle('is-redline', shown > 300);
      t > 2.2 && shown > MAX - 2 ? setTimeout(done, 250) : requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}
// headlights streak along the tube; the name is uncovered behind them
function pass() {
  const lamps = $('.pass__car'), name = $('.ignite__name');
  if (reduced) { name.style.clipPath = 'none'; return Promise.resolve(); }
  return new Promise((done) => {
    loader.classList.add('is-pass');
    const t0 = performance.now();
    const step = (now) => {
      const r = lamps.getBoundingClientRect(), n = name.getBoundingClientRect();
      const shown = Math.min(1, Math.max(0, (r.right - n.left) / n.width));
      name.style.clipPath = `inset(-100% ${(1 - shown) * 100}% -100% -50%)`;
      if (now - t0 < 1000) return requestAnimationFrame(step);
      name.style.clipPath = 'none';
      done();
    };
    requestAnimationFrame(step);
  });
}

// the loader's car name flies up and becomes the hero title
function flyName() {
  const from = $('.ignite__name'), to = $('.hero__title');
  if (reduced || !to.offsetWidth) return Promise.resolve();
  to.style.cssText = 'opacity:1;transform:none;transition:none;visibility:hidden';
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  const fly = from.cloneNode(true);
  fly.classList.add('name-fly');
  Object.assign(fly.style, { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', clipPath: 'none' });
  document.body.append(fly);
  from.style.opacity = 0;
  const s = parseFloat(getComputedStyle(to).fontSize) / parseFloat(getComputedStyle(from).fontSize);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
  return fly.animate([{ transform: 'none' }, { transform: `translate(${dx}px, ${dy}px) scale(${s})` }], { duration: 1300, easing: 'cubic-bezier(.65,0,.2,1)', fill: 'forwards' })
    .finished.then(() => { to.style.visibility = ''; fly.animate([{ opacity: 1 }, { opacity: 0 }], 250).finished.then(() => fly.remove()); return wait(250); });
}

async function runIntro(withSound) {
  if (withSound) { sound.unlock(); sound.warm({ ...FX, ...clips() }); sound.play(clips().start, { gain: 0.9 }); }
  loader.classList.add('is-going');
  await wait(450);
  loader.classList.add('is-loading');
  await sweep();
  await Promise.all([sceneReady, allLoaded]);
  setLoad(1);
  loader.classList.remove('is-redline');
  if (withSound) sound.play(FX.pass, { gain: 0.45, at: 0.15 });
  await pass();
  loader.classList.add('is-charged');
  if (withSound) sound.play(FX.riser, { gain: 0.55, from: Math.max(0, RISER - CHARGE / 1000) });
  await wait(CHARGE);
  if (withSound) sound.play(FX.impact, { gain: 0.7 });
  site.forEach((el) => (el.inert = false));
  document.body.classList.add('is-entering');
  // the screen opens from the tube's own line
  loader.style.setProperty('--at', (tube.getBoundingClientRect().top + 1.5) / innerHeight * 100 + '%');
  loader.classList.add('is-open');
  setTimeout(() => (loader.hidden = true), reduced ? 0 : 1700);
  flyName().then(introDone);   // the lamps strike only once the name has landed as the title
}
loader.querySelectorAll('[data-start]').forEach((b) => b.addEventListener('click', () => runIntro(b.dataset.start === 'sound'), { once: true }));
// the cards' light follows the pointer
loader.querySelectorAll('.gate__card').forEach((b) => b.addEventListener('pointermove', (e) => {
  const r = b.getBoundingClientRect();
  b.style.setProperty('--mx', e.clientX - r.left + 'px');
  b.style.setProperty('--my', e.clientY - r.top + 'px');
}));
$('.gate__go').focus();

// ---- the 3D scene ----
const hero = $('.hero');
const spotEls = [...hero.querySelectorAll('.spot')];
const setSpot = (el, open) => { el.classList.toggle('is-open', open); el.querySelector('.spot__dot').setAttribute('aria-expanded', open); };
// hotspots ride on the car: the scene sends their screen positions whenever it draws a frame
const onSpots = (list) => list.forEach(({ id, x, y, show }) => {
  const el = hero.querySelector(`[data-spot="${id}"]`);
  if (!el) return;
  el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  el.classList.toggle('is-shown', show);
  el.classList.toggle('is-left', x > hero.clientWidth - 300);
  if (!show) setSpot(el, false);
});
spotEls.forEach((el) => el.querySelector('.spot__dot').addEventListener('click', () => {
  const open = !el.classList.contains('is-open');
  spotEls.forEach((o) => setSpot(o, false));
  setSpot(el, open);
}));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { spotEls.forEach((o) => setSpot(o, false)); closePicks(); } });
const noScene = () => { setLoad(1); modelReady(); allDone(); intro.then(() => hero.classList.add('is-ready', 'is-lit')); hero.querySelector('.hero__poster').hidden = false; hero.querySelector('.hero__hint').textContent = ''; spotEls.forEach((el) => el.remove()); $('.tools').hidden = true; $('.pickers').hidden = true; };
// a lamp thunk as each light bar strikes (silent without sound)
// blinking tubes get the clack + hum; a smooth start only the soft hum tail
const lampSounds = (blink) => { const f = blink ? FX.lamp : FX.lampSoft; sound.play(f, { gain: 0.45, at: 0.1 }); sound.play(f, { gain: 0.35, at: 0.4 }); };
// three.js loads as its own chunk, so the question and the page UI show before it arrives
const scene = import('./scene.js').then(({ createScene }) => { setLoad(0.1); return createScene(hero.querySelector('.hero__gl'), {
  car,
  paint: paintOf(car),
  // the tube covers the 3D code arriving (first 10 %) and the car model download (the rest)
  onProgress: (p) => track(car.id, p),
  onReady: () => { track(car.id, 1); modelReady(); return intro.then(() => { hero.classList.add('is-ready'); scene.then((s) => lampSounds(s.blinks)); }); },
  onLit: () => hero.classList.add('is-lit'),
  onSlow: () => askFlat(),
  onSpots,
  safeTop: () => hero.querySelector('.hero__copy').getBoundingClientRect().bottom - hero.getBoundingClientRect().top,
  onError: noScene,
}); });
// no WebGL or a failed download must never leave the loader up
scene.catch(noScene);
// the other cars load alongside the first; the loader waits for all of them
// first car gets the full bandwidth; the rest download right after it
if (import.meta.env.DEV) scene.then((s) => (window.__s = s));   // dev only: lets tooling render car thumbnails
sceneReady.then(() => scene).then((s) => Promise.all(CARS.filter((c) => c !== car).map((c) => s.preload(c, (p) => track(c.id, p)).then(() => track(c.id, 1))))).then(allDone, allDone);

// ---- the car's words: name, tagline, specs, highlights, hotspot cards ----
const specs = $('.specs');
const filmTitle = $('.player__title b');
const form = $('#quote form');
function fillCar() {
  document.querySelectorAll('[data-car]').forEach((el) => (el.textContent = car[el.dataset.car]));
  specs.replaceChildren(...car.specs.map(([k, v]) => {
    const d = document.createElement('div');
    d.append(Object.assign(document.createElement('dt'), { textContent: k }), Object.assign(document.createElement('dd'), { textContent: v }));
    return d;
  }));
  car.highlights.forEach(([t, p], i) => { $(`[data-hi="${i}"]`).textContent = t; $(`[data-hi-p="${i}"]`).textContent = p; });
  car.spots.forEach((t, i) => ($(`[data-car-spot="${i}"]`).textContent = t));
  filmTitle.textContent = car.name;
  document.title = `${car.name} | Luxure showroom`;
  form.car.replaceChildren(...live().map((c) => new Option(c.name, c.name, false, c === car)));
}
fillCar();

// ---- pickers: a car button and a paint button; each opens its list, choosing closes it ----
const picks = [...hero.querySelectorAll('.pick')];
const openPick = (pk, open) => { pk.classList.toggle('is-open', open); pk.querySelector('.pick__btn').setAttribute('aria-expanded', open); };
function closePicks() { picks.forEach((o) => openPick(o, false)); }
picks.forEach((pk) => pk.querySelector('.pick__btn').addEventListener('click', () => {
  const open = !pk.classList.contains('is-open');
  closePicks();
  openPick(pk, open);
}));
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.spot')) spotEls.forEach((o) => setSpot(o, false));
  if (!e.target.closest('.pick')) closePicks();
});

const pname = hero.querySelector('.paint__name');
const swatch = hero.querySelector('.pick__swatch');
const dots = hero.querySelector('.paint__dots');
function paints() {
  const now = paintOf(car);
  dots.replaceChildren(...car.paints.map((t) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', t === now);
    b.style.setProperty('--c', t.color);
    b.innerHTML = '<i></i>';
    b.append(t.name);
    b.addEventListener('click', () => {
      dots.querySelectorAll('button').forEach((o) => o.setAttribute('aria-checked', o === b));
      showPaint(t);
      applyTheme(t);
      localStorage.setItem('paint:' + car.id, t.id);
      syncUrl();
      scene.then((s) => s.setPaint(t));
      closePicks();
    });
    return b;
  }));
  showPaint(now);
}
const showPaint = (t) => { pname.textContent = t.name; swatch.style.setProperty('--c', t.color); };
paints();

const garage = $('.garage');
function cars() {
  garage.replaceChildren(...live().map((c) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', c === car);
    b.className = 'car-opt';
    b.innerHTML = `<img src="/img/cars/${c.id}/thumb.webp" alt="" width="160" height="60" loading="lazy" decoding="async">`;
    b.append(c.short);
    b.addEventListener('click', () => { closePicks(); pickCar(c); });
    return b;
  }));
}
cars();

// ---- per-car photos, film and sounds: the admin panel's uploads first, else the car's own files ----
const film = $('[data-film]');
const slots = [...document.querySelectorAll('[data-slot]')];
const preview = $('.reel__preview');
let previewSeen = false;
const fmtLen = (s) => (isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '');
preview.addEventListener('loadedmetadata', () => ($('.reel__len').textContent = fmtLen(preview.duration)));
const filmSection = $('#film');
const filmSrc = () => (media[car.id] || {}).video || (FILMS.has(car.id) ? `/video/${car.id}.mp4` : '');
function applyMedia() {
  const m = media[car.id] || {};
  slots.forEach((img) => {
    const k = img.dataset.slot;
    const src = (m.img || {})[k] || (k === 'poster' && m.poster) || `/img/cars/${car.id}/${k}.webp`;
    img.alt = k === 'poster' ? `${car.name}, from the film` : car.name;
    if (img.getAttribute('src') === src) return;
    img.classList.add('is-swapping');
    const next = new Image();
    next.onload = next.onerror = () => { img.src = src; img.classList.remove('is-swapping'); };
    next.src = src;
  });
  const src = filmSrc();
  film.poster = m.poster || `/img/cars/${car.id}/poster.webp`;
  if (film.getAttribute('src')) { film.removeAttribute('src'); film.load(); }
  filmSection.hidden = !src;
  tool('film').hidden = !src;
  // the muted preview plays the same film in the frame while it is on screen
  preview.classList.remove('is-on');
  $('.reel__len').textContent = '';
  preview.pause();
  if (src) preview.src = src; else { preview.removeAttribute('src'); preview.load(); }
  if (previewSeen) playPreview();
}

// ---- car swap ----
async function pickCar(c) {
  if (c === car) return;
  if (engine) engineOn(false);
  const t = nearest(c, paintOf(car));
  car = c;
  localStorage.setItem('car', c.id);
  localStorage.setItem('paint:' + c.id, t.id);
  syncUrl();
  sound.play(FX.swap, { gain: 0.5 });
  applyTheme(t);
  cars();
  paints();
  fillCar();
  hero.querySelector('.hero__copy').animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.22,1,.36,1)' });
  applyMedia();
  sound.warm(clips());
  if (flat) { still.src = stillSrc(); return; }   // the 3D car catches up when the 3D view comes back
  const s = await scene;
  s.setPaint(t);
  shown3D = c;
  await s.setCar(c);
}

// ---- showroom tools ----
const tool = (k) => $(`[data-tool="${k}"]`);
const press = (k, on) => tool(k).setAttribute('aria-pressed', on);
let engine = false, runs = 0;
// the engine button plays the car's run once (start, revs, settle) and switches itself off when it ends
function engineOn(on) {
  engine = on;
  press('engine', on);
  tool('rev').hidden = !on;
  if (!on) return sound.stopRun();
  const me = ++runs;
  sound.run(clips().run).then(() => engine && me === runs && engineOn(false));
}
tool('engine').addEventListener('click', () => { sound.unlock(); engineOn(!engine); });

// ---- night drive: studio lamps off, the car's own head and tail lights on ----
tool('night').addEventListener('click', async () => {
  const s = await scene, on = tool('night').getAttribute('aria-pressed') !== 'true';
  press('night', on);
  hero.classList.toggle('is-night', on);
  if (on === s.powered) tool('lights').click();   // night switches the studio off; leaving it switches the studio back on
  s.setNight(on);
});

// ---- share: the address always holds the car and colour on show ----
function syncUrl() {
  if (history.state?.film) return;
  history.replaceState(history.state, '', `?car=${car.id}&paint=${slug(paintOf(car).name)}${location.hash}`);
}
const noteEl = $('.note');
let noteT = 0;
const note = (t) => { noteEl.textContent = t; noteEl.hidden = false; clearTimeout(noteT); noteT = setTimeout(() => (noteEl.hidden = true), 2600); };
tool('share').addEventListener('click', async () => {
  syncUrl();
  const url = location.href, title = `${car.name} in ${paintOf(car).name} | Luxure showroom`;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title, url }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); note('Link copied. It opens this car in this colour.'); }
  catch { note(url); }
});
tool('rev').addEventListener('click', () => sound.play(clips().rev));
tool('spots').addEventListener('click', async () => {
  const on = tool('spots').getAttribute('aria-pressed') !== 'true';
  press('spots', on);
  if (on && hero.classList.contains('is-explore')) tool('explore').click();
  if (!on) spotEls.forEach((o) => setSpot(o, false));
  (await scene).setSpots(on);
});
// ---- 2D view: for devices that can't keep the 3D smooth; asked once, remembered, switchable from the toolbar ----
const still = $('.hero__still'), ask = $('.ask-flat');
let flat = false, shown3D = car;
const stillSrc = () => `/img/cars/${car.id}/${innerHeight > innerWidth ? 'still-m' : 'still'}.webp`;
async function setFlat(on, remember = true) {
  flat = on;
  if (remember) localStorage.setItem('view', on ? '2d' : '3d');
  ask.hidden = true;
  hero.classList.toggle('is-flat', on);
  press('mode', on);
  tool('mode').querySelector('span').textContent = on ? '3D view' : '2D view';
  if (on) {
    if (hero.classList.contains('is-explore')) tool('explore').click();
    if (tool('night').getAttribute('aria-pressed') === 'true') tool('night').click();
    if (tool('spots').getAttribute('aria-pressed') === 'true') tool('spots').click();
    if (tool('lights').getAttribute('aria-pressed') === 'false') tool('lights').click();
    still.src = stillSrc();
    still.hidden = false;
  } else still.hidden = true;
  const s = await scene.catch(() => null);
  if (!s) return;
  s.hold(on);
  if (!on && shown3D !== car) { shown3D = car; s.setPaint(paintOf(car)); s.setCar(car); }
}
function askFlat() {
  if (flat || localStorage.getItem('view')) return;   // asked before: their answer stands
  intro.then(() => { ask.hidden = false; });
}
ask.addEventListener('click', (e) => {
  const b = e.target.closest('[data-flat]');
  if (!b) return;
  if (b.dataset.flat === 'yes') setFlat(true);
  else { localStorage.setItem('view', '3d'); ask.hidden = true; }
});
tool('mode').addEventListener('click', () => setFlat(!flat));
if (localStorage.getItem('view') === '2d') intro.then(() => setFlat(true, false));
addEventListener('resize', () => { if (flat && !still.src.endsWith(stillSrc())) still.src = stillSrc(); });

tool('explore').addEventListener('click', async () => {
  const on = !hero.classList.contains('is-explore');
  hero.classList.toggle('is-explore', on);
  press('explore', on);
  if (on && tool('spots').getAttribute('aria-pressed') === 'true') tool('spots').click();
  (await scene).setMode(on ? 'explore' : 'show');
});
tool('lights').addEventListener('click', async () => {
  const s = await scene, on = !s.powered;
  press('lights', on);
  hero.classList.toggle('is-dark', !on);
  s.setPower(on);   // rolls blink or smooth first, so the sound can match
  if (on) lampSounds(s.blinks);
});
// cinematic: the lamps go down, then the car's film opens; closing it brings the lights back
tool('film').addEventListener('click', async () => {
  const s = await scene;
  hero.classList.add('is-dark');
  if (engine) engineOn(false);
  await s.setPower(false, 900);
  openFilm(() => { hero.classList.remove('is-dark'); press('lights', true); s.setPower(true); });
});
applyMedia();
fetch(MEDIA_URL).then((r) => (r.ok ? r.json() : {})).then((d) => {
  media = (d && d.cars) || {};
  // a car switched off in the admin panel leaves the showroom; if it was on show, the first one left takes its place
  cars();
  fillCar();
  applyMedia();
  if (!live().includes(car) && live().length) pickCar(live()[0]);
}).catch(() => {});

// nav: solid after scrolling, burger menu on small screens
const nav = $('.nav');
const burger = nav.querySelector('.burger');
const onScroll = () => nav.classList.toggle('is-solid', scrollY > 40);
addEventListener('scroll', onScroll, { passive: true });
onScroll();
const setMenu = (open) => { nav.classList.toggle('is-open', open); burger.setAttribute('aria-expanded', open); };
burger.addEventListener('click', () => setMenu(!nav.classList.contains('is-open')));
nav.querySelectorAll('.nav__links a, .nav__links button').forEach((a) => a.addEventListener('click', () => setMenu(false)));

// reveal on scroll
const io = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
}), { rootMargin: '0px 0px -10% 0px' });
document.querySelectorAll('[data-reveal]').forEach((el) => io.observe(el));

// scrollspy: the nav link of the section crossing the middle of the screen is marked current
const links = [...nav.querySelectorAll('.nav__links a')];
const spy = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (e.isIntersecting) links.forEach((a) => (a.hash === '#' + e.target.id ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current')));
}), { rootMargin: '-45% 0px -50% 0px' });
document.querySelectorAll('main > section').forEach((s) => spy.observe(s));

// ---- film player: the site's own controls ----
const player = $('#reel-player');
const seek = player.querySelector('.player__seek');
const fmt = (s) => (isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');
let afterFilm = null, idle = 0;
function openFilm(then) {
  afterFilm = then || null;
  if (engine) engineOn(false);
  sound.mute(true);
  if (film.getAttribute('src') !== filmSrc()) film.src = filmSrc();
  preview.pause();
  scene.then((s) => s.hold(true), () => {});
  film.preload = 'auto';
  player.showModal();
  if (!history.state?.film) history.pushState({ film: true }, '');
  film.play().catch(() => {});
  wake();
}
const toggle = () => (film.paused ? film.play().catch(() => {}) : film.pause());
player.querySelectorAll('[data-pp]').forEach((b) => b.addEventListener('click', toggle));
film.addEventListener('click', toggle);
const state = () => {
  player.classList.toggle('is-playing', !film.paused);
  player.querySelectorAll('[data-pp]').forEach((b) => b.setAttribute('aria-label', film.paused ? 'Play' : 'Pause'));
  wake();
};
film.addEventListener('play', state);
film.addEventListener('pause', state);
film.addEventListener('loadedmetadata', () => ($('[data-dur]').textContent = fmt(film.duration)));
film.addEventListener('timeupdate', () => {
  const p = film.duration ? film.currentTime / film.duration : 0;
  seek.value = Math.round(p * 1000);
  seek.style.setProperty('--p', p);
  $('[data-now]').textContent = fmt(film.currentTime);
});
seek.addEventListener('input', () => { if (film.duration) film.currentTime = (seek.value / 1000) * film.duration; seek.style.setProperty('--p', seek.value / 1000); });
const mute = () => { film.muted = !film.muted; player.classList.toggle('is-muted', film.muted); player.querySelector('[data-mute]').setAttribute('aria-label', film.muted ? 'Unmute' : 'Mute'); };
player.querySelector('[data-mute]').addEventListener('click', mute);
const frame = player.querySelector('.player__frame');
const fullscreen = () => {
  if (document.fullscreenElement) return document.exitFullscreen();
  if (frame.requestFullscreen) frame.requestFullscreen().catch(() => {});
  else film.webkitEnterFullscreen?.();   // iPhone Safari only goes full screen on the video itself
};
player.querySelector('[data-fs]').addEventListener('click', fullscreen);
film.addEventListener('dblclick', fullscreen);
// the controls fade while the film plays and the pointer rests
function wake() {
  player.classList.remove('is-idle');
  clearTimeout(idle);
  idle = setTimeout(() => !film.paused && player.classList.add('is-idle'), 2500);
}
player.addEventListener('pointermove', wake);
player.addEventListener('keydown', (e) => {
  wake();
  if (e.target === seek && e.key.startsWith('Arrow')) return;
  if (e.key === ' ' || e.key === 'k') { e.preventDefault(); toggle(); }
  else if (e.key === 'ArrowRight') film.currentTime = Math.min(film.duration || 0, film.currentTime + 5);
  else if (e.key === 'ArrowLeft') film.currentTime = Math.max(0, film.currentTime - 5);
  else if (e.key === 'm') mute();
  else if (e.key === 'f') fullscreen();
});
$('[data-reel]').addEventListener('click', () => openFilm());
// closing folds the frame back into a line, then the dialog closes
function closeFilm() {
  if (!player.open || player.classList.contains('is-closing')) return;
  player.classList.add('is-closing');
  setTimeout(() => { player.classList.remove('is-closing'); player.close(); }, reduced ? 0 : 800);
  if (history.state?.film) history.back();   // drop the entry the player added
}
// the phone's back button closes the film instead of leaving the page
addEventListener('popstate', () => { if (player.open) closeFilm(); });
player.addEventListener('cancel', (e) => { e.preventDefault(); closeFilm(); });
// only the cross (or Escape / the back button) closes it: a stray tap beside the video does nothing
player.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeFilm(); });
player.addEventListener('close', () => {
  film.pause();
  film.currentTime = 0;
  if (document.fullscreenElement) document.exitFullscreen();
  sound.mute(false);
  if (!flat) scene.then((s) => s.hold(false), () => {});
  if (previewSeen) playPreview();
  afterFilm?.();
  afterFilm = null;
});
const playPreview = () => preview.getAttribute('src') && preview.play().then(() => preview.classList.add('is-on')).catch(() => {});
if (!reduced) new IntersectionObserver(([e]) => {
  previewSeen = e.isIntersecting;
  if (e.isIntersecting) playPreview(); else preview.pause();
}, { threshold: 0.35 }).observe($('[data-reel]'));

// ---- viewing request ----
const dialog = $('#quote');
const status = form.querySelector('.quote__status');
document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => {
  if (form.classList.contains('is-sent')) { form.reset(); form.classList.remove('is-sent'); status.textContent = ''; buildSlots(); }
  form.car.value = car.name;
  dialog.showModal();
}));
dialog.addEventListener('click', (e) => { if (e.target === dialog || e.target.closest('[data-close]')) dialog.close(); });

const fields = [...form.querySelectorAll('input[name]:not([type=hidden]):not([name=company]), select')];
const check = (f) => {
  const ok = f.checkValidity();
  f.setAttribute('aria-invalid', !ok);
  f.nextElementSibling.textContent = ok ? '' : f.validity.valueMissing ? 'Required' : f.validity.rangeUnderflow ? 'Pick a future date' : 'Check this field';
  return ok;
};
fields.forEach((f) => f.addEventListener('blur', () => f.value && check(f)));

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const bad = fields.filter((f) => !check(f));
  if (bad.length) { bad[0].focus(); return; }
  if (!form.elements.date.value || !form.elements.time.value) { slotErr.textContent = 'Pick a day and a time'; (form.elements.date.value ? times : days).querySelector('button').focus(); return; }
  const btn = form.querySelector('[type=submit]');
  btn.disabled = true;
  status.textContent = 'Sending...';
  try {
    // Netlify Forms picks this up on deploy; the dev server has no form endpoint
    if (!import.meta.env.DEV) {
      const res = await fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(new FormData(form)).toString() });
      if (!res.ok) throw new Error(res.status);
    }
    form.classList.add('is-sent');
    status.textContent = `Thanks, ${form.elements['name'].value.split(' ')[0]}. We'll confirm your viewing within 24 hours.`;
  } catch {
    status.textContent = 'Something went wrong. Please email hello@luxure.example.';
  } finally {
    btn.disabled = false;
  }
});

// ---- compare: two cars side by side; the better figure in each row lights up ----
const cmpSel = [...document.querySelectorAll('.cmp select')], cmpImg = [...document.querySelectorAll('.cmp__car img')];
const num = (v) => parseFloat(String(v).replace(/,/g, '').match(/[\d.]+/)?.[0] ?? 'NaN');
// one scale per row so different makers' units compare fairly: PS for power, km/h for top speed
const norm = { Power: (v) => num(v) * (/hp|horsepower/i.test(v) ? 1.014 : 1), Torque: num, 'Top speed': (v) => num(v) * (/mph/i.test(v) ? 1.609 : 1), sprint: num };
const specOf = (c, key) => (c.specs.find(([k]) => (key === 'sprint' ? k.startsWith('0–') : k === key)) || [])[1] || '';
const ROWS = [['Engine', 'Engine', 0], ['Power', 'Power', 1], ['Torque', 'Torque', 1], ['Sprint', 'sprint', -1], ['Top speed', 'Top speed', 1]];
function compare() {
  const pair = cmpSel.map((s) => CARS.find((c) => c.id === s.value));
  pair.forEach((c, i) => { cmpImg[i].src = `/img/cars/${c.id}/thumb.webp`; cmpImg[i].alt = c.name; });
  $('.cmp__rows').replaceChildren(...ROWS.map(([label, key, dir]) => {
    const raw = pair.map((c) => specOf(c, key)), v = dir ? raw.map(norm[key]) : [];
    const ok = dir && v.every(isFinite), best = ok && (dir > 0 ? Math.max(...v) : Math.min(...v));
    const cell = (i) => {
      const d = Object.assign(document.createElement('p'), { className: 'cmp__v', textContent: raw[i] });
      if (ok && v[0] !== v[1] && v[i] === best) d.classList.add('is-win');
      if (ok) d.insertAdjacentHTML('beforeend', `<span class="cmp__bar"><i style="--w:${(dir > 0 ? v[i] / best : best / v[i]).toFixed(3)}"></i></span>`);
      return d;
    };
    const row = Object.assign(document.createElement('div'), { className: 'cmp__row' });
    row.append(cell(0), Object.assign(document.createElement('p'), { className: 'cmp__k', textContent: label }), cell(1));
    return row;
  }));
}
cmpSel.forEach((s, i) => {
  s.replaceChildren(...CARS.map((c) => new Option(c.name, c.id)));
  s.value = (i ? CARS.find((c) => c !== car) : car).id;
  s.addEventListener('change', compare);
});
compare();
console.assert(norm.Power('807 hp') > norm.Power('800 cv') && norm['Top speed']('198 mph') > 318 && num('9,000 rpm') === 9000, 'compare units');

// hear the engines: one, or both back to back (a tap here is enough to allow sound, even after a quiet entry)
document.querySelectorAll('[data-hear]').forEach((b) => b.addEventListener('click', async () => {
  sound.unlock();
  const pair = cmpSel.map((s) => CARS.find((c) => c.id === s.value)), list = b.dataset.hear === 'both' ? pair : [pair[+b.dataset.hear]];
  let at = 0;
  for (const c of list) at += (await sound.play(clips(c).rev, { gain: 0.9, at })) + 0.35;
  b.classList.add('is-playing');
  setTimeout(() => b.classList.remove('is-playing'), at * 1000);
}));

// ---- booking: the next 14 opening days (closed Sundays), then an hour ----
const days = $('.slots__days'), times = $('.slots__times'), slotErr = $('.slots__err');
const HOURS = ['10:00', '11:00', '12:00', '14:00', '15:00', '16:00', '17:00'];
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const choice = (label, value, html) => {
  const b = Object.assign(document.createElement('button'), { type: 'button' });
  b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false'); b.setAttribute('aria-label', label);
  b.dataset.v = value; b.innerHTML = html;
  return b;
};
const pickIn = (box, b, field) => { box.querySelectorAll('button').forEach((o) => o.setAttribute('aria-checked', o === b)); form.elements[field].value = b.dataset.v; slotErr.textContent = ''; };
function buildSlots() {
  const d = new Date(), out = [];
  d.setHours(12, 0, 0, 0);
  while (out.length < 14) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0) out.push(new Date(d)); }
  days.replaceChildren(...out.map((x) => {
    const w = x.toLocaleDateString('en-GB', { weekday: 'short' }), m = x.toLocaleDateString('en-GB', { month: 'short' });
    return choice(x.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }), ymd(x), `<small>${w}</small><b>${x.getDate()}</b><small>${m}</small>`);
  }));
  times.replaceChildren(...HOURS.map((h) => choice(h, h, h)));
  form.elements.date.value = form.elements.time.value = '';
}
days.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) pickIn(days, b, 'date'); });
times.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) pickIn(times, b, 'time'); });
buildSlots();

// credits: every car model on show
$('[data-credits]').replaceChildren(...CARS.flatMap(({ name, credit: [by, url, lic] }, i) => {
  const a = document.createElement('a');
  Object.assign(a, { href: url, target: '_blank', rel: 'noopener', textContent: `${name} by ${by}` });
  return [i ? '; ' : '', a, ` (${lic})`];
}));
document.querySelector('[data-year]').textContent = new Date().getFullYear();

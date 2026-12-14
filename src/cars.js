// The showroom's cars. `file` lives in public/models/; `on: false` hides a car until its model file is in.
// Material names differ per artist: `mats` lists the names of the car's paint, glass, tyre and hidden parts
// (lower case, substring match). Without them the scene guesses from common names.
// The admin panel (soheilsohrabi.com/admin-secret-92x/luxure) keys each car's photos and film by `id`:
// keep the ids in step with CARS in that page.
const p = (name, color, metalness = 0.5, roughness = 0.24, accent) => ({ name, color, metalness, roughness, accent });

export const CARS = [
  {
    id: 'gt3', on: true, name: 'Porsche 911 GT3', short: '911 GT3', file: 'gt3.glb',
    tag: "A race engine with number plates",
    about: "The 992 GT3 keeps a naturally aspirated 4.0-litre flat-six that revs to 9,000 rpm, double-wishbone front suspension taken from the 911 RSR racer and a swan-neck rear wing. Porsche set it up for the Nürburgring first and the road second.",
    specs: [["Engine", "4.0 L flat-six"], ["Power", "510 PS"], ["Torque", "470 Nm"], ["0–100 km/h", "3.4 s"], ["Top speed", "318 km/h"]],
    highlights: [["9,000 rpm flat-six", "Naturally aspirated, with individual throttle bodies. The redline sits where most engines have long given up."], ["Swan-neck rear wing", "The wing hangs from its top surface, so the underside, where most of the downforce is made, stays clean."], ["Motorsport front axle", "Double wishbones at the front, a first for a road 911, sharpen turn-in and keep the tyre flat under load."]],
    // the hotspot cards on the 3D car: wheels, body, cabin
    spots: ["Centre-lock forged wheels in front of 408 mm brake discs.", "Carbon-fibre bonnet and the swan-neck wing, both straight from the race car.", "A real analogue rev counter at the centre of the dash, red from 9,000."],
    credit: ['Outlaw Games', 'https://sketchfab.com/3d-models/porsche-911-gt3-593c83f3662a4a45a016f95dedd9f243', 'CC BY-NC 4.0'],
    mats: { paint: ['paint_material'], glass: ['window_material'], tyre: [], hide: ['manufacturerplate'], tint: ['wheel1a'] },
    paints: [p('GT Silver', '#d2d6db', 0.75, 0.26, '#e4e6ea'), p('Shark Blue', '#1d64c8', 0.35, 0.22, '#60a5fa'), p('Python Green', '#4fb33a', 0.25, 0.22, '#86efac'), p('Guards Red', '#c8141e', 0.2, 0.22, '#f05252'), p('Jet Black', '#0b0b0c', 0.35, 0.2), p('Chalk', '#cfcbc2', 0.05, 0.3, '#e7e5e4')],
  },
  {
    id: 'dodge', on: true, name: 'Dodge Challenger SRT Super Stock', short: 'Challenger', file: 'dodge.glb',
    tag: "Built for the strip, sold for the street",
    about: "The Super Stock takes the Hellcat Redeye's supercharged 6.2-litre HEMI, turns it up to 807 horsepower and puts it down through 315-section drag radials on 18-inch wheels.",
    specs: [["Engine", "6.2 L supercharged V8"], ["Power", "807 hp"], ["Torque", "959 Nm"], ["0–60 mph", "3.25 s"], ["Top speed", "270 km/h"]],
    highlights: [["807 horsepower", "A 2.7-litre twin-screw supercharger sits on top of the 6.2-litre HEMI V8."], ["Drag radials", "Nitto NT05R tyres, 315 mm wide, give the launch its grip."], ["Widebody", "Bolted-on flares add 3.5 inches of width to cover the rubber."]],
    // the hotspot cards on the 3D car: wheels, body, cabin
    spots: ["315/40R18 drag radials on lightweight 18-inch wheels.", "Widebody flares, 3.5 inches wider than a standard Challenger.", "Launch control and line lock, set from the drive modes screen."],
    credit: ['Outlaw Games', 'https://sketchfab.com/3d-models/2020-dodge-challenger-srt-super-stock-aa90fb46c153459bbf50def4040a0a34', 'CC BY-NC 4.0'],
    mats: { paint: ['paint_material'], glass: ['window_material'], tyre: [], hide: ['manufac'] },
    paints: [p('Billet Silver', '#b9bdc2', 0.8, 0.25, '#e4e6ea'), p('Go Mango', '#e8650c', 0.35, 0.22, '#fb923c'), p('B5 Blue', '#1f6fd1', 0.35, 0.22, '#60a5fa'), p('Sinamon Stick', '#7a2a12', 0.6, 0.25, '#f97316'), p('Pitch Black', '#0b0b0c', 0.35, 0.2), p('Octane Red', '#5c0d17', 0.6, 0.24, '#f87171')],
  },
  {
    id: 'camaro', on: true, name: 'Chevrolet Camaro ZL1', short: 'Camaro ZL1', file: 'camaro.glb',
    tag: "Supercharged, and lapped on the Nürburgring",
    about: "The ZL1 pairs the supercharged LT4 V8 from the Corvette Z06 with Magnetic Ride Control and a choice of ten-speed automatic or six-speed manual. Chevrolet developed it on the Nürburgring, where it lapped in 7:29.60.",
    specs: [["Engine", "6.2 L supercharged V8"], ["Power", "650 hp"], ["Torque", "881 Nm"], ["0–60 mph", "3.5 s"], ["Top speed", "198 mph"]],
    highlights: [["LT4 V8", "650 hp from a 6.2-litre small block with a 1.7-litre Eaton supercharger."], ["Magnetic Ride Control", "Dampers filled with magnetic fluid change their stiffness up to 1,000 times a second."], ["Two gearboxes", "A ten-speed automatic with paddles, or a six-speed manual that blips the throttle for you."]],
    // the hotspot cards on the 3D car: wheels, body, cabin
    spots: ["Six-piston Brembo calipers behind 20-inch forged wheels.", "Front splitter, bonnet extractor and rear spoiler, shaped in the wind tunnel.", "Recaro seats and a flat-bottomed steering wheel."],
    credit: ['Outlaw Games', 'https://sketchfab.com/3d-models/chevrolet-camaro-zl1-4b58ae26e90f4d3fad00a40a93dcbbea', 'CC BY-NC 4.0'],
    mats: { paint: ['cmm_paint'], glass: ['polysurface6'], tyre: ['cmm_tire'], hide: [] },
    paints: [p('Silver Ice', '#c4c8cc', 0.8, 0.25, '#e4e6ea'), p('Shock Yellow', '#e8d50f', 0.3, 0.22, '#fde047'), p('Red Hot', '#c3121b', 0.2, 0.22, '#f05252'), p('Riverside Blue', '#1c4f9c', 0.55, 0.24, '#60a5fa'), p('Summit White', '#e9e9e6', 0.05, 0.3, '#f4f4f5'), p('Black', '#0b0b0c', 0.35, 0.2)],
  },
  {
    id: 'f812', on: true, name: 'Ferrari 812 Superfast', short: '812 Superfast', file: 'f812.glb',
    tag: "Twelve cylinders, 800 cv, no turbos",
    about: "The 812 Superfast is named for its numbers: 800 cv from a naturally aspirated 6.5-litre V12. At its launch in 2017 it was the most powerful front-engined Ferrari yet, and the first Ferrari with electric power steering.",
    specs: [["Engine", "6.5 L V12"], ["Power", "800 cv"], ["Torque", "718 Nm"], ["0–100 km/h", "2.9 s"], ["Top speed", "340 km/h"]],
    highlights: [["800 cv V12", "Peak power comes at 8,500 rpm, and the redline is 400 rpm further on."], ["Rear-wheel steering", "The rear wheels turn a few degrees, so the long car turns in like a shorter one."], ["Active aero", "Flaps in the rear diffuser open at speed to cut drag."]],
    // the hotspot cards on the 3D car: wheels, body, cabin
    spots: ["Carbon-ceramic brakes behind 20-inch forged wheels.", "A long bonnet over the V12, mounted behind the front axle for balance.", "A passenger display shows speed and revs to whoever sits alongside."],
    credit: ['Ddiaz Design', 'https://sketchfab.com/3d-models/2018-ferrari-812-superfast-6716d40cad6c4f7db9c42e2db3a94ce3', 'CC BY-NC-SA 4.0'],
    mats: { paint: ['paint_material'], glass: ['window'], tyre: [], hide: ['manufacturerplate'] },
    paints: [p('Argento Nürburgring', '#b8bcc0', 0.8, 0.25, '#e4e6ea'), p('Rosso Corsa', '#c0101a', 0.2, 0.2, '#f05252'), p('Giallo Modena', '#f2c40c', 0.25, 0.22, '#fde047'), p('Blu Pozzi', '#14305e', 0.6, 0.22, '#60a5fa'), p('Bianco Avus', '#efefea', 0.05, 0.28, '#f4f4f5'), p('Nero Daytona', '#0b0b0c', 0.6, 0.2)],
  },
  {
    id: 'amg', on: true, name: 'Mercedes-AMG GT Black Series', short: 'AMG GT Black Series', file: 'amg.glb',
    tag: "A Nürburgring record-holder you could buy",
    about: "The Black Series gives the AMG GT a flat-plane crankshaft V8 of 730 PS, a carbon bonnet and roof, and a two-level rear wing set by hand. In November 2020 it lapped the Nürburgring in 6:43.616, then a record for a production car.",
    specs: [["Engine", "4.0 L twin-turbo V8"], ["Power", "730 PS"], ["Torque", "800 Nm"], ["0–100 km/h", "3.2 s"], ["Top speed", "325 km/h"]],
    highlights: [["Flat-plane crank V8", "The crank fires each bank in turn, so the twin-turbo V8 revs quicker and breathes better."], ["Adjustable aero", "The front splitter and the double rear wing both reset for the track."], ["Carbon body", "Bonnet, roof and tailgate are carbon fibre to save weight."]],
    // the hotspot cards on the 3D car: wheels, body, cabin
    spots: ["Carbon-ceramic brakes and Michelin Pilot Sport Cup 2 R tyres.", "A carbon-fibre bonnet with large outlets over the V8.", "Traction control on a nine-step dial in the centre console."],
    credit: ['Ddiaz Design', 'https://sketchfab.com/3d-models/2021-mercedes-benz-amg-gt-black-series-df992f65277e4865a2531408a6f7c096', 'CC BY-NC-SA 4.0'],
    mats: { paint: ['paint_material'], glass: ['window_material'], tyre: [], hide: ['manufacture'] },
    paints: [p('High Tech Silver', '#bcc0c4', 0.8, 0.25, '#e4e6ea'), p('Magmabeam', '#e0570f', 0.45, 0.22, '#fb923c'), p('Green Hell Magno', '#3f5b2c', 0.1, 0.5, '#a3e635'), p('Jupiter Red', '#b0101a', 0.2, 0.22, '#f05252'), p('Brilliant Blue', '#1c4f9c', 0.55, 0.22, '#60a5fa'), p('Night Black Magno', '#141416', 0.1, 0.55)],
  },
  {
    id: 'f12', on: true, name: 'Ferrari F12 Berlinetta', short: 'F12 Berlinetta', file: 'f12.glb',
    tag: "A V12 grand tourer shaped by the air",
    about: "The F12berlinetta put a 740 cv naturally aspirated V12 in front of the cabin and a seven-speed dual-clutch gearbox at the back. Its Aero Bridge channels air over the bonnet and down the flanks to press the car into the road.",
    specs: [["Engine", "6.3 L V12"], ["Power", "740 cv"], ["Torque", "690 Nm"], ["0–100 km/h", "3.1 s"], ["Top speed", "340 km/h"]],
    highlights: [["740 cv V12", "Peak power arrives at 8,250 rpm from 6.3 litres and no turbos."], ["Aero Bridge", "A channel through the bonnet sends air along the sides for downforce without a wing."], ["Rear transaxle", "The gearbox sits at the back axle, so weight is split close to evenly."]],
    // the hotspot cards on the 3D car: wheels, body, cabin
    spots: ["Carbon-ceramic brakes, standard on every car.", "The Aero Bridge: air runs from the bonnet down the flanks.", "The manettino drive-mode switch, right on the steering wheel."],
    credit: ['Ddiaz Design', 'https://sketchfab.com/3d-models/2013-ferrari-f12-berlinetta-8934abc630964e7a875d833c6d168a10', 'CC BY 4.0'],
    mats: { paint: ['paint_material'], glass: ['window_material'], tyre: [], hide: ['manufacturerplate'], tint: ['wheel1a'] },
    paints: [p('Argento Nürburgring', '#b8bcc0', 0.8, 0.25, '#e4e6ea'), p('Rosso Berlinetta', '#8e0c14', 0.55, 0.2, '#f87171'), p('Giallo Tristrato', '#f0c20f', 0.3, 0.22, '#fde047'), p('Blu Tour de France', '#1b2f63', 0.6, 0.22, '#60a5fa'), p('Bianco Italia', '#ededea', 0.05, 0.28, '#f4f4f5'), p('Nero', '#0b0b0c', 0.4, 0.2)],
  },
  {
    id: 'gt500', on: true, name: 'Ford Mustang Shelby GT500', short: 'Shelby GT500', file: 'gt500.glb',
    tag: "The most powerful road Ford of its day",
    about: "Ford Performance built the 2020 Shelby GT500 around a hand-assembled 5.2-litre V8 with a 2.65-litre supercharger in the vee, and a seven-speed dual-clutch gearbox that shifts in under 100 milliseconds.",
    specs: [["Engine", "5.2 L supercharged V8"], ["Power", "760 hp"], ["Torque", "847 Nm"], ["0–60 mph", "3.5 s"], ["Top speed", "180 mph"]],
    highlights: [["760 hp V8", "A 2.65-litre supercharger sits in the vee of the hand-built 5.2-litre engine."], ["Dual-clutch gearbox", "A seven-speed Tremec unit that changes gear in under 100 milliseconds."], ["Brembo brakes", "16.5-inch front discs, gripped by six-piston calipers."]],
    // the hotspot cards on the 3D car: wheels, body, cabin
    spots: ["16.5-inch Brembo front discs with six-piston calipers.", "A large bonnet vent lets heat out of the engine bay.", "A rotary gear selector and optional Recaro seats."],
    credit: ['Jiaxing', 'https://sketchfab.com/3d-models/ford-mustang-shelby-gt500-0eaa7a16796540f29461ddae05ecdeb3', 'CC BY 4.0'],
    mats: { paint: ['carpaint'], glass: ['tinted_glass'], tyre: ['tire'], hide: ['plate'] },
    paints: [p('Iconic Silver', '#bfc3c7', 0.8, 0.25, '#e4e6ea'), p('Grabber Lime', '#8ccf1e', 0.3, 0.22, '#bef264'), p('Velocity Blue', '#1d4fb0', 0.5, 0.22, '#60a5fa'), p('Race Red', '#c3121b', 0.2, 0.22, '#f05252'), p('Oxford White', '#ecece8', 0.05, 0.3, '#f4f4f5'), p('Shadow Black', '#0b0b0c', 0.35, 0.2)],
  },
  {
    id: 'g63', on: true, name: 'Mercedes-AMG G 63', short: 'G 63', file: 'g63.glb',
    tag: "An off-roader with a hand-built AMG V8",
    about: "The G 63 keeps the ladder frame, three locking differentials and upright shape the G-Class has had since 1979, and adds a 585 PS twin-turbo V8 assembled by one technician in Affalterbach.",
    specs: [["Engine", "4.0 L twin-turbo V8"], ["Power", "585 PS"], ["Torque", "850 Nm"], ["0–100 km/h", "4.5 s"], ["Top speed", "220 km/h"]],
    highlights: [["One man, one engine", "Each V8 is built by a single technician, who signs a plate on top of it."], ["Three locking differentials", "Front, centre and rear lock to keep it climbing on loose ground."], ["Independent front axle", "Added in 2018, it brings road manners without losing the reach off-road."]],
    // the hotspot cards on the 3D car: wheels, body, cabin
    spots: ["Up to 22-inch wheels and 700 mm of wading depth.", "Side-exit exhausts just ahead of the rear wheels.", "Two 12.3-inch screens under one sheet of glass."],
    credit: ['Outlaw Games', 'https://sketchfab.com/3d-models/2020-mercedes-benz-g-class-amg-g63-52296f1a65d54a85a2ed7cb67604e554', 'CC BY-NC 4.0'],
    mats: { paint: ['paint_material'], glass: ['window_material'], tyre: [], hide: ['manufacturerplate'], tint: ['wheel1a'] },
    paints: [p('Iridium Silver', '#b9bdc1', 0.8, 0.25, '#e4e6ea'), p('Obsidian Black', '#0d0e10', 0.6, 0.22), p('Polar White', '#ecece8', 0.05, 0.3, '#f4f4f5'), p('Olive Magno', '#4a4f36', 0.1, 0.5, '#bef264'), p('Brilliant Blue', '#1c4f9c', 0.55, 0.22, '#60a5fa'), p('Sun Yellow', '#e8b90f', 0.3, 0.22, '#fde047')],
  },
].filter((c) => c.on);

for (const c of CARS) c.paints.forEach((t, i) => { t.id = c.id + '-p' + i; t.accent ||= '#a1a1aa'; });

if (import.meta.env.DEV) console.assert(CARS.length && CARS.every((c) => c.paints.length === 6 && c.credit.length === 3 && c.specs.length === 5 && c.highlights.length === 3 && c.spots.length === 3), 'cars config');

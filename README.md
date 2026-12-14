# LuxureDetails

Luxury car detailing showroom: six cars in real-time 3D with paint choices, engine sounds, comparisons and bookings.

**[Open the live site](https://luxure-details-soheil.netlify.app)**

[![LuxureDetails](preview.jpg)](https://luxure-details-soheil.netlify.app)

## About

A showroom for six performance cars, built as a real-time 3D scene in the browser. Visitors turn each car through 360°, change its paint (gloss, satin or matte), open the doors, switch on the lights and hear the engine rev.

The site also compares two cars spec by spec, plays each car's own film, and books a viewing on a day and time the visitor picks. Slow devices are detected and offered a lighter 2D view, so the page never stops working.

## Features

- Six cars in real-time 3D, full 360° turn
- Gloss, satin and matte paints, wheels tinted to match
- Engine start, revs and night drive with glowing lights
- Side-by-side spec comparison with engine sounds
- Cinematic film player for each car
- Booking calendar with day and time slots
- Share links that keep the car and paint
- Automatic 2D view for slow devices

## Built with

Three.js, Vite, Web Audio API, Netlify Forms

## Run it on your computer

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm run dev
```

`npm run build` makes the finished site in `dist`.

## Files

| | |
|---|---|
| `concept/` | concept images |
| `index.html` | the page |
| `package.json` | dependencies and commands |
| `public/` | images, fonts and other files served as they are |
| `src/` | source code |
| `tools/` | pages used to record the films and stills |
| `vite.config.js` | build settings |

## Author

Soheil Sohrabi, web designer and developer in Coventry, UK: [soheilsohrabi.com](https://soheilsohrabi.com)

This is a portfolio project. Shop, booking and account features are demonstrations, and brand names belong to their owners.

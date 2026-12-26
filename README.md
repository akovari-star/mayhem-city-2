# MAYHEM CITY 2 — The insurer calls back

*Traffic laws are merely suggestions.*

**[▶ Play in the browser](https://akovari-star.github.io/mayhem-city-2/)**

A 3D driving game for computers, phones and tablets. To keep a copy, download **MAYHEM-CITY-2.html** from the [latest release](https://github.com/akovari-star/mayhem-city-2/releases/latest) and open it. It works offline, without an account or a server. The game starts in English; the **HU** button at the top right switches to Hungarian, and the browser remembers your choice.

![Night pursuit](docs/screenshots/en-night-pursuit.jpg)

## Driving

- **WASD** or the arrow keys drive the car. **S** brakes, and reverses when held at a standstill.
- To drift, turn in and tap the handbrake with **Space**. Straighten the wheels and press **W** to power out. Release the handbrake for more grip. Forward throttle also catches a backwards slide.
- **R** repairs the car, **F** returns it to the road, **V** opens the garage, **M** opens the map and **H** sounds the horn. **C** changes the camera, **X** looks back and dragging looks around. **L** changes the lighting, **B** toggles sound and **Esc** pauses.
- **T** opens the replay, with **C** for cameras, **1/2/3** for speed and **←/→** to step. **Q** slows time outside pursuits. **F2** shows performance data.
- In Baby mode, acceleration is gentler, pedestrians jump aside and police leave you alone. Vehicles and street furniture still take damage.

## On a phone or tablet

- Pedals and arrows can be held for as long as you like, with several fingers at once. While driving there is no context menu, selection, scrolling or zooming, and the screen stays on. On Android the back gesture pauses.
- **Tilt steering:** Settings → Steering → Tilt, then turn the phone like a steering wheel. The brake and the handbrake move under your left thumb. You can set the sensitivity and which way of holding the phone counts as straight ahead. An iPhone may ask for motion access at every start; the game then waits in the pause menu.
- **Installing:** open the [online version](https://akovari-star.github.io/mayhem-city-2/), then use Share → Add to Home Screen on an iPhone or Install app on Android. It then also starts offline. To host it yourself, serve the `dist` folder from an **https** address; browsers allow neither tilt data nor offline copies on plain http.
- **Trying it on your own Wi-Fi:** `npm run phone` serves the game over https and prints the address to open. The certificate is self-signed, so the phone shows a warning once and does not store the offline copy. Other devices on the network can open the game while it runs.

## Pursuits

One star is a warning. At two stars a patrol sets off, rising to eight units at ten stars. Officers can use an empty oncoming lane to pass queues. Once they see you close by, they leave the lanes: they drive round standing cars and follow you over pavements and through parks. At two stars they stay behind you; from three they push, pull across your path and try to box you in, and from five they aim for your rear corners to turn you round. You have three seconds to break out of a cordon. A single nearby officer can arrest you if you stay put for five seconds. While a patrol can see you there are no repairs, no recovery, no change of car and no fast travel. Your stars don't fade while you wait at the scene or in plain sight. Drive legally to lose stars, or get away from the last sighting and stay out of view.

## Development

Use Node.js 22 and run `npm ci` on a fresh checkout. `npm run dev` starts the development server at http://127.0.0.1:5184/. `npm run build` rebuilds the single file, `MAYHEM CITY 2.html`, and the `dist` folder.

| Command | Checks |
| --- | --- |
| `npm run lint` | Source code |
| `npm test` | Vehicle physics, drifting, damage, routes, traffic, police, tilt geometry |
| `npm run test:touch` | Touch: long presses, several fingers, a two-minute hold, zooming, text fields |
| `npm run test:webkit` | Touch and tilt in the Mac's own WebKit (macOS, Xcode command line tools) |
| `npm run test:pwa` | Installable version, start without a server (macOS, after `npm run build`) |
| `npm run test:boot` | Loading bar, and no shader built during a drive |
| `npm run test:scenery` | Evening lamps, skid marks, camera behind the car, speed streaks |
| `npm run test:weather` | Rain that comes and goes, wet roads, covered places, replay |
| `npm run test:release` | Offline version with WebGPU, WebGL and touch |
| `npm run test:mc2` | Replay during free driving |
| `npm run test:chase` | Patrols off their lanes: driving round obstacles, stopping beside you, going back |
| `node test/pursuit.mjs`, `node test/world.mjs` | Pursuit, arrest, escape and city events |
| `npm run test:baby`, `npm run test:language` | Baby mode and switching languages |

Browser tests need Playwright Chromium. The release test opens the single file; the others need the development server.

# MAYHEM CITY

*Traffic laws are merely suggestions.*

[Magyar útmutató](./README.hu.md) · [English interface](./screenshots/English.jpg) · [Hungarian interface](./screenshots/Belvaros.jpg)

The game starts in Hungarian. Select **EN** at the top right for English or **HU** to switch back. You can also use **Settings → Language** or **Beállítások → Nyelv**. Switching updates the menus, street signs, shops, billboards, live messages and directions without interrupting the drive. The browser remembers the choice when local storage is available. Prices and damage bills remain in pounds.

Open **[MAYHEM CITY.html](./MAYHEM%20CITY.html)** in a modern desktop browser with hardware acceleration enabled. The single file contains the game, physics engine, fonts and third-party notices. It works offline. The first launch takes a few seconds while the city is built and the graphics shaders compile. Sound starts with a key press, tap or click.

You start on Crown Boulevard in a metallic orange Vandal V8. Press **W** to drive. Try **M** → **Riverside Ramp** → **Fast travel**, then accelerate straight ahead. For a longer drive, set a route to **West Causeway** and follow the turquoise line on the minimap. Press **L** for dusk.

![Driving the Vandal V8 on Crown Boulevard](./screenshots/Downtown.jpg)

[Downtown at dusk](./screenshots/Dusk.jpg) · [Jubilee Pier](./screenshots/Pier.jpg) · [West Causeway](./screenshots/Causeway.jpg) · [Police pursuit seen in rear view](./screenshots/Pursuit.jpg) · [Offset impact](./screenshots/Impact.jpg) · [Grind café](./screenshots/Cafe.jpg) · [Fresh Mart](./screenshots/Market.jpg)

## Baby mode · Star hunt

Press **Esc** or tap pause and choose the star button labelled **Baby mode**. You can also [start the star hunt directly](./MAYHEM%20CITY.html#baba). Use **Settings → Baby mode** to switch back. The browser remembers the mode when local storage is available.

Drive through the smiling stars. You can spot them on the minimap or just head straight ahead for the first one. There’s no timer. Your stars stay with you when you change cars or use fast travel and reset when you reload the page.

- Acceleration is gentler, speed is limited to 90 km/h and releasing the accelerator slows you down. Traffic moves more slowly too. If you get stuck or roll over, the game puts you back on the road.
- Pedestrians hop out of the way of cars, even in reverse. Two-wheelers stay in the background simulation.
- Cars take the same damage as in regular play. You can knock over street furniture without any penalty. Switching on Baby mode clears your wanted level, repairs your car, lowers the volume and disables camera shake and flashing effects.
- Press **R**, tap the wrench or choose **Repair** in the pause menu to fix your car on the spot. The handbrake is disabled in this mode. The following controls and rules describe regular play.

![Star hunt on Crown Boulevard](./screenshots/Baba.jpg)

## Controls

| Key | Action |
| --- | --- |
| W / ↑ | Accelerate |
| S / ↓ | Brake, then reverse |
| A D / ← → | Steer |
| Space | Handbrake. Tap while turning to break rear traction |
| H | Horn |
| C | Cycle chase, high, bonnet and low cameras |
| Hold X | Look back while held. Release to return to the selected view |
| Drag the scene | Orbit the camera |
| R | Repair the current car in place |
| F | Return upright to a nearby road and repair |
| V | Open the garage. All four cars are available immediately |
| M / click the minimap | Preview a route, set guidance or fast travel |
| L | Switch between daylight and dusk |
| B | Toggle audio |
| Esc / P | Pause, resume or close a menu |
| Enter / Space | Return to the city after an arrest |

On a touchscreen, use the steering arrows on the left and **Drift**, **Brake** and **Gas** on the right. The middle buttons control the camera, rear view, repair and recovery. The pause menu includes the garage, map, controls and settings. Landscape gives the widest road view.

A browser-recognised standard gamepad supports the left stick for steering, right and left triggers for acceleration and braking, the bottom face button for the handbrake and the top face button for rear view.

## The municipal bill

The pound counter tracks the cost of the current run. Drive through shop glass, send a postbox flying or try parking in a café. A hydrant makes a fountain. A paint drum can change the colour of the car. Roadside debris can carry a collision into other objects. The cafés, pizzerias, sports bars, supermarkets and dealerships have breakable glass, movable furniture and staffed tills. Hit a till and the change goes everywhere.

Pedestrians bounce back, complain and get on with their day. A hedge can catch a tumbling character. A landing on soft grass leaves a cartoon imprint for up to 18 seconds.

The stars show the current alert level. The bill keeps the cumulative cost. A collision adds a fraction of a star, with smaller increments for rapid chain reactions. The yellow bar under the stars tracks the current star. The first is a warning. A second star starts a five-second dispatch delay. If you drop back to one before dispatch, the call is cancelled.

| Stars | Maximum responding units |
| --- | ---: |
| 0–1 | 0 |
| 2–3 | 1 |
| 4–5 | 2 |
| 6–7 | 3 |
| 8 | 4 |
| 9 | 5 |
| 10 | 6 |

Press **M** to [see patrols across the city](./screenshots/Patrols.jpg). Blue dots are cruising officers. A red exclamation mark indicates a responding unit. Reinforcements arrive at intervals, driving from their own locations. Higher levels mean faster acceleration, closer pursuit and attempts to cross your route at a junction. A blocked sight line leaves officers with your last reported position.

After three incident-free seconds, drive on the correct side, stay on the road, stop for red lights and avoid skidding. Keep below 52 km/h in town or 110 km/h on express routes. This clears about one star every nine seconds, even in view of a patrol. Once spotted, you can also escape by staying out of sight for seven seconds after the initial quiet period. A hidden vehicle loses stars more slowly.

If two or more officers box you in below 4 km/h for four seconds, the magistrate takes over. Restarting clears the bill and pursuit. Reloading the game rebuilds the city. Only settings persist between sessions.

## Places worth the detour

| Destination | What to try |
| --- | --- |
| Crown Boulevard | Downtown traffic, café terraces, glass shopfronts and palm trees |
| Sunset Park | Take the paths past the fountain and the benches |
| Riverside Ramp | Line up for the jump. The canal lies beyond the landing |
| The Quays | Cross the canal under the suspension towers |
| West End | Take the narrower shopping streets and cut through alleys |
| Park & Hide | Follow the descending ramp or explore the upper decks |
| Ocean Expressway | A long straight for high-speed runs |
| North Tunnel | Pass under the covered section on the north side |
| Gasworks | Try the construction yard, scaffolds and paint drums |
| West Causeway | Follow the long coastal bends between the two city entrances |
| Jubilee Pier | Drive out over the water towards the Ferris wheel |

## The garage

These are measured runs on a clear, level test surface with an undamaged car. Road traffic, slips, turns and damage affect the results.

| Vehicle | Class | Mass | 0–100 km/h | Peak |
| --- | --- | ---: | ---: | ---: |
| Vandal V8 | Muscle | 1,620 kg | 3.48 s | 290.5 km/h |
| Kestrel R | Rally | 1,120 kg | 3.66 s | 233.8 km/h |
| Brute XL | 4×4 | 2,790 kg | 4.24 s | 195.3 km/h |
| Spectre S | Supercar | 1,370 kg | 2.50 s | 327.7 km/h |

## Graphics and accessibility

Three.js selects WebGPU when available and falls back to WebGL2. Append `?gl` to the URL to force the fallback. In **Settings**, choose High for dynamic wet-road reflections, ambient occlusion and bloom. Balanced reduces effects and the number of nearby cars rendered. Performance reduces rendering resolution and removes the post-processing pass. Adaptive resolution adjusts the render scale separately from the HUD.

Police crashes keep the selected driving view and the full game speed. The speedometer and minimap stay visible. In **Settings** you can reduce flashing effects and disable camera shake. A browser preference for reduced motion starts the game with both disabled. Pursuit music can be muted separately from the main sound switch.

## How it works

The island grid contains 140 city blocks, a canal, bridges, seven jumps, an elevated road, a winding coastal bypass and a pier. Original procedural models and canvas textures cover the architecture, vehicles, characters, foliage, street objects, signs and sky. Web Audio generates engine sounds, passing traffic, sirens, radio static, impacts and the pursuit score.

Rapier simulates rigid bodies in 10 ms steps. The car applies individual wheel suspension, damping and combined tyre forces at each contact point. It uses a torque curve, seven forward ratios, axle torque split, load-sensitive differential bias, aerodynamic drag and limited stability assistance. Impact position, contact normal and impulse per unit mass determine the depth and direction of dents. The player’s body panels loosen and can tear away. Impacts also damage suspension and wheels. Nearby civilian and police vehicles accumulate local creases, paint scrapes and missing glass. Press **R** to repair your car.

Each driver picks a destination and starts another trip on arrival. Route planning accounts for travel time, queues and wrecks. Drivers watch traffic lights, signal turns, yield to conflicting traffic and wait for room beyond a junction. Painted arrows show the permitted exits on multi-lane streets. Drivers who miss a lane change follow a permitted exit and reroute. Once they signal a turn they stick with it, even in a queue. They also watch for pedestrians at nearby crossings. Crashes and blocked lanes can still cause queues. The game models the main rules of the road.

The simulation creates the entire fleet once, including 34 patrols. Nearby traffic uses rigid bodies. Distant drivers advance at 10 Hz on the road network. Wrecks keep their position and dents when you leave and return. The three graphics settings target 78, 116 and 150 vehicles and 162, 254 and 358 pedestrians respectively. Actual counts vary with location and incidents. People switch from animated poses to jointed ragdolls for slapstick impacts. Parts, fruit, pizzas and coins have rigid bodies. Paper, glass fragments, sparks and water use lighter particle simulation. Debris clears with time or distance.

The game is a single-player sandbox. Structural building shells, bridge supports and terrain remain fixed. Selected ground-floor shops have accessible interiors. Traffic and pedestrian behaviour use local rules, so occasional awkward manoeuvres or clipping can happen during pile-ups. Use **F** to recover.

## Build and test

For development use Node.js 22.12 or newer and npm in this directory.

```sh
npm ci
npm run dev -- --port 5183 --strictPort
```

Open [the local game](http://127.0.0.1:5183/). To rebuild both the static site in `dist/` and the single offline HTML file, use a second terminal.

```sh
npm run lint
npm test
npm run test:traffic
npm run build
```

The browser tests use Playwright Chromium. Install its browser once if needed, or set `CHROMIUM_PATH` to a compatible local executable. Leave the development server running on port 5183 for the browser and performance checks. The release test loads the built HTML file in an offline context.

```sh
npx playwright install chromium
npm run test:language
npm run test:baby
npm run test:browser
npm run test:release
npm run test:performance
```

The tests cover language switching, saved preferences, vehicle tuning, localised impacts, patrol identity, dispatch, traffic rules, ramps, tunnels, parking levels, route connectivity, wheel motion and indicators, pursuit and escape, arrest and restart, ragdoll recovery, park landings, shopfront collisions, prop destruction, sound, keyboard input and emulated touch. Browser screenshots go into `test-results/`. Performance measurements depend on the machine, browser and graphics backend.

### Source guide

| Area | Files in `src/` |
| --- | --- |
| Game loop, inputs and event handling | `main.js` |
| Baby mode, pedestrian avoidance and star pickups | `crossing.js`, `stars.js` |
| Hungarian translations and number formats | `i18n.js` |
| Vehicle physics, damage and car modelling | `sim.js`, `crush.js`, `car.js` |
| Rendering, lighting and materials | `stage.js`, `surfaces.js`, `kit.js`, `plants.js` |
| Street layout and navigation | `map.js`, `navigation.js`, `terrain.js`, `coast.js`, `city.js`, `interiors.js` |
| Traffic, police, pedestrians and destruction | `traffic.js`, `flow.js`, `wanted.js`, `streets.js`, `fleet.js`, `crowd.js`, `props.js`, `fx.js` |
| Instruments, menus and sound | `hud.js`, `menu.js`, `ui.css`, `sound.js` |

Third-party notices are embedded in the offline HTML and written to `dist/Third-party notices.txt` by the packager. They cover Three.js, Rapier 3D and the Barlow, Barlow Condensed and Anton fonts.

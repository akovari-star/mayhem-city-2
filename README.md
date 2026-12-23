# MAYHEM CITY 2 — The insurer calls back

*Traffic laws are merely suggestions.* · [Magyarul](#magyar)

A 3D driving game for the browser. Download **MAYHEM-CITY-2.html** from the [latest release](https://github.com/akovari-star/mayhem-city-2/releases/latest) and open it. It works offline, without an account or a server. The game starts in English; the **HU** button at the top right switches to Hungarian, and the browser remembers your choice.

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
- **Installing:** the `dist` folder is the installable version that also starts offline. Serve it from your own **https** address, then use Share → Add to Home Screen on an iPhone or Install app on Android. Browsers allow neither tilt data nor offline copies on plain http.
- **Trying it on your own Wi-Fi:** `npm run phone` serves the game over https and prints the address to open. The certificate is self-signed, so the phone shows a warning once and does not store the offline copy. Other devices on the network can open the game while it runs.

## Pursuits

One star is a warning. At two stars a patrol sets off, rising to six units at ten stars. Officers can use an empty oncoming lane to pass queues. You have four seconds to break out of a cordon. A single nearby officer can arrest you if you stay put for eight seconds. Drive legally to lose stars, or get away from the last sighting and stay out of view.

## Development

Use Node.js 22 and run `npm ci` on a fresh checkout. `npm run dev` starts the development server at http://127.0.0.1:5184/. `npm run build` rebuilds the single file, `MAYHEM CITY 2.html`, and the `dist` folder.

| Command | Checks |
| --- | --- |
| `npm run lint` | Source code |
| `npm test` | Vehicle physics, drifting, damage, routes, traffic, police, tilt geometry |
| `npm run test:touch` | Touch: long presses, several fingers, a two-minute hold, zooming, text fields |
| `npm run test:webkit` | Touch and tilt in the Mac's own WebKit (macOS, Xcode command line tools) |
| `npm run test:pwa` | Installable version, start without a server (macOS, after `npm run build`) |
| `npm run test:release` | Offline version with WebGPU, WebGL and touch |
| `npm run test:mc2` | Replay during free driving |
| `node test/pursuit.mjs`, `node test/world.mjs` | Pursuit, arrest, escape and city events |
| `npm run test:baby`, `npm run test:language` | Baby mode and switching languages |

Browser tests need Playwright Chromium. The release test opens the single file; the others need the development server.

---

<a id="magyar"></a>

## Magyar: A biztosító visszahív

*A KRESZ csak ajánlás.*

Töltsd le a **MAYHEM-CITY-2.html** fájlt a [legfrissebb kiadásból](https://github.com/akovari-star/mayhem-city-2/releases/latest), és nyisd meg. Internetkapcsolat nélkül is működik. A játék angolul indul, magyarra a jobb felső sarokban a **HU** gombbal válthatsz. A böngésző megjegyzi a választásodat.

![Esti üldözés](docs/screenshots/shot-night-pursuit.jpg)

### Vezetés

- A **WASD** és a nyílbillentyűk irányítják az autót. Az **S** fékez, álló helyzetben nyomva tartva tolat.
- Drifthez fordulj be, majd rántsd be a kéziféket a **Szóközzel**. A kigyorsításhoz engedd vissza a kormányt, és adj gázt a **W**-vel. Lenyomott kéziféknél is van hajtás. A kéziféket elengedve több tapadást kapsz. Hátracsúszáskor a gáz előremenetbe kapcsol.
- **R** javítás, **F** vissza az útra, **V** garázs, **M** térkép, **H** duda. **C** kameraváltás, **X** hátranézés, egérhúzással körülnézés. **L** megvilágítás, **B** hang, **Esc** szünet.
- **T** visszajátszás, közben **C** kamera, **1/2/3** sebesség, **←/→** léptetés. **Q** lassítás üldözésen kívül, **F2** teljesítményadatok.
- A baba módban lassabban gyorsulsz, a gyalogosok félreugranak, és a rendőrök nem üldöznek. Az autók sérülhetnek, a tárgyakat fel lehet dönteni.

### Telefonon és táblagépen

- A pedálok és a nyilak bármeddig nyomva tarthatók, több ujjal egyszerre is. Játék közben nincs helyi menü, kijelölés, görgetés vagy nagyítás, a képernyő nem alszik el. Androidon a vissza gesztus szünetet nyit.
- **Döntéses kormányzás:** Beállítások → Kormányzás → Döntés. A telefont kell kormányként forgatni. A fék és a csúszás ilyenkor a bal hüvelykujj alá kerül. Itt állítható az érzékenység és az is, melyik tartás számít egyenesnek. Az iPhone minden indításkor kérhet engedélyt a mozgásérzékelőhöz; ilyenkor a játék a szünet menüben vár.
- **Telepítés:** a `dist` mappa a telepíthető, internet nélkül is induló változat. Saját **https** tárhelyről kell megnyitni, majd iPhone-on a Megosztás → Főképernyőhöz adás, Androidon az Alkalmazás telepítése menüponttal lehet feltenni. A döntés és az offline indulás sima http címen nem működik, ezt a böngészők tiltják.
- **Kipróbálás a saját wifin:** az `npm run phone` https-en szolgálja ki a játékot, és kiírja a telefonon megnyitandó címet. A tanúsítvány saját készítésű, ezért a telefon egyszer figyelmeztet, és az offline indulás itt nem próbálható ki. A futás alatt a hálózat többi gépe is eléri a játékot.

### Üldözés

Az első csillag figyelmeztetés. Két csillagtól a városban járőröző autók indulnak utánad, tíznél akár hatan. A rendőrök a forgalmat a szabad szembesávban is kikerülhetik. Ha beszorítanak, négy másodperced van kitörni. Egy közeli járőr is elfoghat, ha nyolc másodpercig állva maradsz. A szabályos vezetés csökkenti a körözést. A meneküléshez távolodj el attól a helytől, ahol utoljára láttak, és maradj látótávolságon kívül.

### Fejlesztés

A projekt könyvtárában Node.js 22-vel, friss telepítéskor az `npm ci` után az `npm run dev` indítja a fejlesztői szervert a http://127.0.0.1:5184/ címen. Az `npm run build` újraépíti az önálló HTML-fájlt és a `dist` könyvtárat.

| Parancs | Ellenőrzés |
| --- | --- |
| `npm run lint` | Forráskód |
| `npm test` | Járműfizika, drift, hátracsúszás, károk, útvonalak, forgalom, rendőrök |
| `npm run test:touch` | Érintés: hosszú nyomás, több ujj, kétperces gáz, nagyítás, szövegmezők |
| `npm run test:webkit` | Érintés és döntés a Mac saját WebKitjében (macOS, Xcode parancssori eszközök) |
| `npm run test:pwa` | Telepíthető változat, indulás szerver nélkül (macOS, `npm run build` után) |
| `npm run test:release` | Offline változat, WebGPU, WebGL és érintés |
| `npm run test:mc2` | Visszajátszás szabad vezetés közben |
| `node test/pursuit.mjs`, `node test/world.mjs` | Üldözés, elfogás, menekülés és városi események |
| `npm run test:baby`, `npm run test:language` | Baba mód és nyelvváltás |

A böngészős próbákhoz Playwright Chromium szükséges. A kiadási teszt az önálló fájlt nyitja meg, a többi böngészős próbához fusson a fejlesztői szerver.

# MAYHEM CITY 2 — A biztosító visszahív

*A KRESZ csak ajánlás.* · [English below](#english)

A második rész a MAYHEM CITY saját, külön mappában és saját git-tárolóban élő folytatása. Az első rész (`../10-stars/`) változatlan.

![Dominó a piacon](docs/screenshots/smoke-mission.jpg)

## Indítás

Fejlesztői szerver (Node 22, a függőségek a `node_modules` mappában vannak):

```bash
cd "mayhem-city-2"
npm run dev
```

Majd: **http://127.0.0.1:5184/**. A port foglalt állapotban nem vált csendben másikra.

Offline, egyetlen fájlos változat:

```bash
npm run build
```

Ez a `MAYHEM CITY 2.html` fájlt írja a projekt gyökerébe; fiók, szerver és internet nélkül, dupla kattintással indul. Az `npm run play` ugyanezt építi, majd a http://127.0.0.1:5186/ címen kiszolgálja.

Az első rész: `../10-stars/MAYHEM CITY.html` (vagy abban a mappában `npm run dev`, ha a saját szervere épp nem fut).

## Egyperces kipróbálás

1. Az oldal betöltése után nyomd meg a **J** gombot (vagy **Esc → Dominó**), majd **Enter**.
2. A Vandal V8 a piaci utca tetején áll. Nyomd a **W**-t fél másodpercig, aztán egy pillanatra **W+A**-t: a kocsi a gazdátlan kézikocsinak megy, ami legurul a standok közé.
3. A lánc a képernyő tetején számol. A végén eredménylap jön: érem, a lánc sorrendben, ki mit lökött, a számla.
4. **T** – visszajátszás. **C** vált kamerát (autó mögül, rendőrautó, fedélzeti kamera, térfigyelő, szabad), **1/2/3** a sebesség, **←/→** léptet.
5. **Backspace** – újra ugyanabból a forgalmi helyzetből.

## Billentyűk

Az első rész összes gombja ugyanott maradt (WASD/nyilak, Szóköz kézifék, H duda, C kamera, X hátranézés, egérhúzás körülnézés, R javítás, F vissza az útra, V garázs, M térkép, L megvilágítás, B hang, Esc szünet). Új gombok:

| Gomb | Mit csinál |
|---|---|
| J | Feladatok lap (Dominó eligazítás) |
| Enter | Feladat indítása az eligazításon |
| Backspace | Feladat újra, ugyanabból a kiinduló állapotból |
| T | Visszajátszás (szünetből és az eredménylapról is) |
| Q | Lassítás: legfeljebb 5 s, utána 20 s töltődés; üldözés közben nem megy |
| F2 | Fejlesztői nézet: FPS, képidő-medián/p95/p99, fizika és MI ideje, testek, erőesemények, forgalom, rajzolási hívások, visszajátszás memóriája |

A Beállítások lapon: menetstabilizáló (teljes / sport / ki), lassítás be/ki, fejlesztői nézet.

## Dominó szabályai

- Kocsi: Vandal V8, rajt a piaci utca tetején. A rendőrség máshol van dolga; a feladat alatt nem nő a körözés.
- 30 s alatt kell az első érvényes ütközés. Csak az számít, amit az első ütközés elindít; a későbbi saját ütközéseid új történetet kezdenek.
- A lánc véget ér 4 s csend után (ha valami láncbeli még mozog, legfeljebb +2 s), vagy 20 s után.
- Bronz 3, ezüst 5, arany 8 különböző tárgy. Egy láda narancs és a szétguruló narancsai egy tárgynak számítanak.
- A számla és a pontszám külön mérték: a számla csak az újonnan elveszett értéket számolja, a pont szorzója 4 s-os ablakban nő, legfeljebb ×8.
- A rekord verziózott mentésben van (`mayhem-city-2.progress`). Olvashatatlan vagy újabb verziójú mentést a játék nem ír felül; a Feladatok lapon kérhetsz új haladást, ilyenkor a régi biztonsági másolatba kerül.

## Tesztek

```bash
npm test            # fizika, kezelhetőség, főkönyv, útvonalak, járőrök, forgalom (böngésző nélkül)
npm run test:mc2    # Dominó útvonalak, újrapróbálás azonossága, visszajátszás (fejlesztői szerver kell)
npm run bench       # összehasonlítható képidő-mérés: 1920×1080, alapértelmezett minőség
node test/shots.mjs # sérült autó, éjszakai üldözés, fejlesztői nézet képei
```

---

<a id="english"></a>
# MAYHEM CITY 2 — The insurer calls back

*Traffic laws are merely suggestions.* The game starts in Hungarian; press **EN** at the top right for English.

Part 2 lives in its own folder with its own git repository. Part 1 (`../10-stars/`) is unchanged.

## Launch

```bash
cd "mayhem-city-2"
npm run dev
```

Then open **http://127.0.0.1:5184/**. For the offline single file, `npm run build` writes `MAYHEM CITY 2.html`; `npm run play` builds it and serves it on http://127.0.0.1:5186/. Part 1 is `../10-stars/MAYHEM CITY.html`.

## One-minute try-out

1. Press **J** (or **Esc → Domino**), then **Enter**.
2. Hold **W** for half a second, then tap **W+A**: the Vandal V8 sends the market trolley rolling down between the stalls.
3. Watch the chain counter at the top. The result screen lists the medal, the chain in order with each direct cause, and the bill.
4. **T** opens the replay. **C** changes camera (behind the car, police car, dashcam, CCTV, free), **1/2/3** sets 0.25/0.5/1×, **←/→** steps.
5. **Backspace** retries from the same traffic start.

## New keys

J missions · Enter start mission · Backspace retry · T replay · Q slow motion (up to 5 s, 20 s recharge, not in a pursuit) · F2 developer overlay. All part 1 keys are unchanged.

## Domino rules

Vandal V8 from the top of the market lane; police are busy elsewhere. First valid hit within 30 s; only what your first hit sets off counts. The chain ends after 4 s of quiet (up to 2 s more while a linked object is still moving) or at 20 s. Bronze 3, silver 5, gold 8 distinct objects; a crate of oranges and its oranges count once. Bill and score are separate: the bill counts only newly lost value; the combo multiplier grows within a 4 s window, capped at ×8. Records use a versioned save; an unreadable or newer save is never overwritten automatically.

## Tests

`npm test` (headless physics and rules), `npm run test:mc2` (Domino routes, retry determinism, replay; needs the dev server), `npm run bench` (comparable frame times), `node test/shots.mjs` (report screenshots).

Part 1 documentation: [docs/README-part1.md](docs/README-part1.md) · [docs/README-part1.hu.md](docs/README-part1.hu.md).

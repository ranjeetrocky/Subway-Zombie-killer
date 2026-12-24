# LAST STOP

A stylized first-person subway survival shooter built with **Three.js** and **Vite**. Hold the platform, drop the dead, board the last train out, and defend the cabin as the Night Line carries you deeper into the tunnels.

Everything is self-contained: no external art, textures, models or audio files are loaded at runtime. Environments, zombie models, gun viewmodels, UI, textures and sound effects are generated procedurally in code.

## Run it

Requires Node.js 20.19+ (or 22.12+) and a desktop browser with WebGL 2 and Pointer Lock support (Chrome, Edge, Firefox, Safari).

```bash
npm install
npm run dev        # http://localhost:5173
```

Production build:

```bash
npm run build      # outputs static files to dist/
npm run preview    # http://localhost:4173
```

`vite.config.js` uses a relative base, so the contents of `dist/` can also be served from any static host or subfolder.

## Deploy to GitHub Pages

The workflow in `.github/workflows/pages.yml` builds the site with `npm ci && npm run build` on every push and pull request to `main`, then deploys the `dist/` artifact to GitHub Pages on non-pull-request runs (pushes and manual dispatches). Pull requests are built only as a check and are never deployed.

One-time setup after pushing the repository to GitHub:

1. Open **Settings → Pages → Build and deployment** and set **Source** to **GitHub Actions**.
2. Make sure the default branch is `main` (the workflow triggers on `main`). If you host this as a project site, the game is served at `https://<owner>.github.io/<repo>/`; the relative base means no extra config is needed.

After the workflow succeeds, the live URL is shown in the run's deploy job and under **Settings → Pages**.

## How to play

1. **Hold the platform.** Each station has three waves. Shamblers walk out of the stairs and service tunnels, Runners sprint at you, and Brutes soak damage and hit hard.
2. **Read the attacks.** A zombie winding up raises its arms and lights a red/orange ring on the floor. Back off or shoot it before the strike lands. Headshots deal double damage.
3. **Clear the platform.** When the final wave falls, the Night Line is dispatched. Watch the HUD for distance and ETA; the train arrives with horn, brakes and headlights, and its doors slide open.
4. **Board.** Walk through an open door into the car, or stand near a door on the platform and press **E**. Once you are inside (or the 22-second boarding grace expires), the doors close and the train pulls out.
5. **Defend the car.** During transit, zombies breach from the next car and others cling to the outer windows. Shoot the clingers through the glass before they smash in and climb inside.
6. **Arrive at the next station.** Each arrival heals 20 HP, awards 500 points and brings a fresh layout, lighting theme and harder waves. The route loops:
   **Harbor Row → Central Conduit → Flooded Arcade → Generator Vault → …**

Bench pickups restock each station. Zombies also drop ammo crates and medkits. Ammo crates top up every limited weapon's reserve; the P-9 pistol has unlimited reserve ammo. Medkits are only consumed when you are hurt.

### Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` | Move |
| Mouse | Aim (pointer lock) |
| Left click | Fire |
| `Shift` | Sprint |
| `Space` | Jump |
| `R` | Reload |
| `1` – `4` / Mouse wheel | Switch weapon |
| `E` | Board the train when standing at an open door |
| `Esc` / `P` | Pause (releases mouse) |
| `M` | Mute / unmute |
| `Enter` / `Space` | Start from menu, resume, or retry after game over |

### Arsenal

| Slot | Weapon | Behaviour |
| --- | --- | --- |
| 1 | **P-9 Service** — sidearm | Accurate, fast swap, 12-round magazine, unlimited reserve ammo. |
| 2 | **M12 Breacher** — pump shotgun | 9 pellets, close-range damage, heavy knockback, shell-by-shell reload. Fire to interrupt a shell reload. |
| 3 | **V-45 Wasp** — machine pistol | Full-auto, 32-round magazine, fast fire rate, bloom and recoil you can control. |
| 4 | **ARC-7 Rail** — rail carbine | 150 damage per slug, hits up to three targets in a line, bright tracer, slower cycle and small magazine. |

### Enemies

- **Shambler** — standard walker; modest HP, medium wind-up.
- **Runner** — fast, erratic, lower HP; short wind-up.
- **Brute** — 1.44× scale, high HP, slow, long wind-up and a dangerous strike. Shows an "INBOUND" toast when it spawns.

## Architecture

```
index.html            DOM shell: canvas, HUD, banners, menu, pause, game over
src/main.js           Fonts + boot + requestAnimationFrame loop
src/style.css         Full UI/visual design system and responsive rules
src/config.js         Single source of truth: weapons, zombies, stations, world constants
src/game.js           State machine, player controller, ballistics, wave director,
                      train/boarding/transit/arrival flow, scoring, drops, debug hooks
src/station.js        Procedural station generator (4 themed layouts)
src/train.js          Subway car with sliding doors + headlights, plus scrolling transit tunnel
src/weapons.js        Four 3D viewmodels, springs/recoil/sway/bob, reload and flash anims
src/enemies.js        Zombie meshes/materials, swarm steering, separation, telegraphed attacks,
                      hitscan ray tests, clinger-onto-window behaviour
src/effects.js        Pooled tracers, particles and floating damage numbers
src/pickups.js        Bench and drop pickups with collect and expiry rules
src/audio.js          Procedural Web Audio synth (guns, foley, zombies, train, ambience)
src/textures.js       Canvas-generated wall tiles, terrazzo, tactile strip, signs, ads, glows
src/ui.js             HUD/screen controller, banners, prompts, vignette, best-run display
```

### State machine

`MENU → PLAYING → BOARDING → IN_TRANSIT → STATION_ARRIVAL → PLAYING (next station)`

`GAME_OVER` is reachable from any active gameplay state; pause is a separate `paused` flag so the state machine stays clean.

- **MENU**: live slow-pan camera over Harbor Row, menu and route/arsenal cards.
- **PLAYING**: intro countdown → wave combat → wave break → final wave → train call → train approach. Also handles station restart after arrival.
- **BOARDING**: doors open, interaction prompt at doors, walk-in detection, grace timer, auto-board fallback, door close animation, departure.
- **IN_TRANSIT**: station hidden, scrolling tunnel + interior sway, scheduled cabin breachers and window clingers, six rail clacks and wind/rumble audio.
- **STATION_ARRIVAL**: fade, 20 HP heal, +500 score, rebuild next themed station, arrival banner, then back to PLAYING.
- **GAME_OVER**: run stats, accuracy, best-run save to `localStorage`, retry or return to menu.

### Performance and cleanup

- Delta time is clamped to 50 ms; simulation and rendering use variable delta time.
- Renderer pixel ratio is capped at 1.6×; there are no shadow maps and only a small number of dynamic lights.
- Tracers (34), particles (150) and damage numbers (30) are pooled and reused.
- Stations dispose their geometries, materials and textures when rebuilt. Zombie material sets are disposed when removed.
- Station meshes are built from low-poly primitives and instanced sleepers/ballast, keeping draw calls and triangle counts modest.

### Procedural audio

`AudioEngine` lazily initializes a Web Audio context on the first user gesture. It synthesizes weapon shots, dry fire, reload stages, hit/kill ticks, zombie groans/snarls/attacks, footsteps, jumping/landing, hurt thumps, low-health heartbeat, pickups, wave stings, PA chimes, train horn, brake screech, door pneumatics, glass break, window scratches, rail clacks and running rumble/wind loops. Mute is toggled with `M` or the UI buttons.

### Debug hooks

For testing, the game instance is exposed as `window.__LAST_STOP__` and includes harmless helpers:

```js
__LAST_STOP__.debugStartRun()        // start a run without requiring pointer lock
__LAST_STOP__.debugCallTrain()       // finish the current wave and call the train
__LAST_STOP__.debugAutoBoard()       // trigger auto-boarding during BOARDING
__LAST_STOP__.debugFinishTransit()   // jump to the end of the transit phase
__LAST_STOP__.debugSpawn('brute')    // spawn an enemy on the platform
```

The debug object also exposes `godMode` for automated traversal tests. None of these are wired to normal gameplay input.

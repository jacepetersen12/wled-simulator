# WLED simulator

Runs [WLED](https://github.com/wled/WLED)'s own code in a browser: what a controller with WLED 16.1.0 would show on a strip of LEDs, light by light.
It takes the JSON commands a controller takes. It isn't made by the WLED project.

- `simulator.wasm`: WLED's effects, segments, blend modes, transitions, palettes, playlists and JSON commands, for one strip. 264 KB, some 98 KB sent.
- `engine.ts`: one simulated controller. `worker.ts` and `serve.ts`: several of them, running by the clock in a thread of their own. Asked for a
  `record`ing, they make some frames at once instead.
- `standin/`: what stands in for the ESP32 and the rest of WLED: the clock, chance, memory, an output that sends nothing, and no files, network or sound.
- `build.mjs` builds it, `check/` compares it with an ESP32.

```js
import { Simulator } from './engine.ts'
const sim = new Simulator(await WebAssembly.compileStreaming(fetch('simulator.wasm')), { lights: 300 })
sim.command({ seg: [{ id: 0, fx: 28, col: [[255, 0, 0]] }] })
sim.run(1000) // let one second pass
sim.frame() // red, green and blue of every light
```

The colors are those of WLED's live view: before overall brightness and gamma correction. `run` is to be called at least once a second; after a longer
pause the clock jumps ahead.

## License

EUPL 1.2 or later, as WLED: `LICENSE`. Whose work is in it: `NOTICE.md`.

## What was changed (December 2026)

WLED's source is taken as it is at commit 3104d5c (v16.1.0). Nothing of it is in this folder, and nothing is written into it. `build.mjs` compiles
FX.cpp, FX_fcn.cpp, FXparticleSystem.cpp, colors.cpp, wled_math.cpp, led.cpp, playlist.cpp and fastled_slim.cpp whole, and parts of fcn_declare.h,
util.cpp, json.cpp and palettes.cpp. What's different:

- `standin/standin.h` takes the place of wled.h, fcn_declare.h and pin_manager.h. It's a cut and changed copy of what those declare.
- Built without 2D effects, as for a strip. Name the ones a controller has with `solid(id)`: WLED shows them as Solid on a strip.
- The older one-dimensional effects stay besides the particle effects that can replace them (`WLED_PS_DONT_REPLACE_FX`), as in WLED's usual builds.
- One line in FX.cpp, for Fireworks Starburst: see `forBrowsers` in `build.mjs`.
- No sound: effects that listen show what they show without a microphone.
- Ten palettes are left out: below.

## Palettes

The makers of ten of WLED's palettes allow using them, but don't say that they may be passed on, so they aren't in `simulator.wasm`: Red & Blue (16),
Yellowout (17), Departure (24), Sherbet (27), Hult (28), Hult 64 (29), Jul (31), Rewhi (33), Fire (35), Icefire (36). Until `palette(id, stops)` is
called with their colors, there's black to white instead, and for Fire a simple fire of our own. A controller tells the colors at `/json/palx`. Fire is
also what Fire 2012, PS Fire 1D and Sunrise use by default.

## How exact

`check/reference.mjs` compiles the same code for the ESP32, runs it in Espressif's emulator with the same commands, clock and chance, and compares every
frame. `check/reference.json` keeps the result, and `node check/check.ts` compares `simulator.wasm` with that.

Of 879 cases, 847 are the same in every frame, light by light: all 164 effects in five settings each (also with sliders at their ends), every
blend mode and transition, three layers, fades, segments that change, the clock running over, a white LED, and 1,249 lights. With the same chance,
effects with chance in them are the same too.

The other 32 are seven effects that show sound: Freqwave (137), Freqmatrix (138), Noisefire (143), Ripple Peak (148), Freqmap (155), Gravcentric (157)
and Gravfreq (158). They turn numbers that are too big or below zero into a byte, which C++ leaves open and the two compilers do differently. They
only show made-up sound here anyway.

What it can't know: chance falls differently on a real controller, so sparks and twinkles are of the same kind but in other places. How often there's a
frame depends on the controller: say so with `pace`. A controller of version 0.15 or older draws many effects differently.

## Build

Needs Node 24, git, a clone of WLED at 3104d5c and [Zig](https://ziglang.org/download/) 0.17.1.

```
node build.mjs --wled C:/path/to/WLED --zig C:/path/to/zig.exe
node check/check.ts
```

To compare with an ESP32 again, after changing `standin/` or going to another version of WLED (some 7 minutes): PlatformIO and
[Espressif's QEMU](https://github.com/espressif/qemu/releases).

```
node check/reference.mjs --wled C:/path/to/WLED --qemu C:/path/to/qemu-system-xtensa.exe
```

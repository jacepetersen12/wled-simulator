# Whose work this is

`simulator.wasm` is compiled from these, and `build.mjs`, `standin/`, `engine.ts`, `serve.ts`, `worker.ts` and `check/` were written for it.
All of it together is under the European Union Public Licence, version 1.2 or later: `LICENSE`.

| Part | By | License |
|---|---|---|
| [WLED](https://github.com/wled/WLED) 16.1.0, commit 3104d5c: effects, segments, transitions, colors, playlists, JSON commands | Christian Schwinne and the WLED contributors | EUPL 1.2 or later |
| WLED's particle system, `FXparticleSystem.cpp` | Damian Schneider (DedeHai) | EUPL 1.2 or later |
| `fastled_slim`, in WLED, from [FastLED](https://github.com/FastLED/FastLED) 3.6.0 | the FastLED contributors, changed by Damian Schneider | MIT, below |
| [ArduinoJson](https://arduinojson.org) 6.18.1, in WLED | Benoît Blanchon | MIT, below |
| The C and C++ libraries that come with [Zig](https://ziglang.org): wasi-libc, musl, libc++ | their contributors | MIT; Apache 2.0 with LLVM exceptions |

## Palettes

WLED's palettes from [cpt-city](http://seaviewsensing.com/pub/cpt-city/), brought down to a few colors by WLED:

- Nevit Dilmen, GNU GPL as published there: Sunset, Analogous, Pastel, Sunset 2, Beach, Tertiary, Cyane, Light Pink, Magenta, Magred, Yelmag, Yelblu
- ElvenSword, credit required: Rivendell, Breeze, Splash, Vintage, Landscape, Beech, Grintage, Autumn
- GMT (Wessel and Smith), GNU GPL 2: Drywet
- [GRID-Arendal](http://seaviewsensing.com/pub/cpt-city/arendal/temperature.c3g), credit and link: Temperature
- Blackheartedwolf, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/): Retro Clown, Candy, Toxy Reaf, Fairy Reaf, Semi Blue

**Left out**, because their makers allow using them but don't say that they may be passed on: Red & Blue (16), Yellowout (17), Departure (24),
Sherbet (27), Hult (28), Hult 64 (29), Jul (31), Rewhi (33), Fire (35), Icefire (36). See "Palettes" in `README.md`.

## The MIT License

For fastled_slim: Copyright (c) 2013 FastLED, modified by @dedehai. For ArduinoJson: Copyright (c) 2014-2021 Benoit Blanchon.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to
deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or
sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

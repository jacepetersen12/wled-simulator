// What the simulator is compared with an ESP32 in. Each case starts afresh, with its own chance.

export interface Case {
  name: string
  lights: number
  /** How long it takes. */
  ms: number
  /** Commands, and when they come. */
  steps: [ms: number, command: object][]
  white: number
  /** Color gamma times 100. */
  gamma: number
  seed: number
  /** The one it's about, if it's about one. */
  effect?: string
}

const RED = [255, 0, 0]
const BLUE = [0, 0, 255]
const GREEN = [0, 255, 40]
const COLORS = [RED, BLUE, GREEN]

const all = (n: number) => ({ sx: n, ix: n, c1: n, c2: n, c3: n >> 3 })

/** Anything from 0 to 255, always the same for the same effect. */
const some = (fx: number, k: number) => ((fx * 97 + k * 61 + fx * k * 13) * 40503) >> 7 & 255
const mixed = (fx: number, k: number) => ({
  ...{ sx: some(fx, k), ix: some(fx, k + 1), c1: some(fx, k + 2), c2: some(fx, k + 3), c3: some(fx, k + 4) >> 3, pal: 6 + (some(fx, k + 5) % 10) },
  ...{ o1: some(fx, k + 6) > 127, o2: some(fx, k + 7) > 127, o3: some(fx, k + 8) > 127, rev: some(fx, k + 9) > 127, mi: some(fx, k + 10) > 190 },
})

/** What each effect is compared in: as it comes, with everything set differently, with the sliders at their ends and anyhow. */
type Part = Omit<Case, 'white' | 'gamma' | 'seed'> & Partial<Case>
const effect = (fx: number): Part[] => [
  { name: `${fx} as it comes`, lights: 60, ms: 6000, steps: [[0, { tt: 0, seg: [{ id: 0, fx, fxdef: true, col: COLORS }] }]] },
  {
    name: `${fx} changed`,
    lights: 97,
    ms: 4000,
    steps: [
      [0, { tt: 0, seg: [{ id: 0, stop: 91, fx, pal: 11, sx: 200, ix: 60, c1: 40, c2: 220, c3: 27, o1: true, o2: true, o3: true, col: [[255, 120, 7], [3, 60, 20], [90, 0, 200]], grp: 2, spc: 1, of: 3, rev: true, mi: true, bri: 170 }] }],
      [2000, { seg: { sx: 90, ix: 200, pal: 50 } }],
    ],
  },
  { name: `${fx} most`, lights: 73, ms: 3000, steps: [[0, { tt: 0, seg: [{ id: 0, fx, ...all(255), pal: 6, col: COLORS }] }], [1500, { seg: { ...all(255), o1: true, o3: true } }]] },
  { name: `${fx} least`, lights: 50, ms: 3000, steps: [[0, { tt: 0, seg: [{ id: 0, fx, ...all(0), pal: 6, col: COLORS }] }], [1500, { seg: { ...all(0), ix: 255, o1: true, o2: true } }]] },
  { name: `${fx} anyhow`, lights: 131, ms: 5000, steps: [0, 1700, 3300].map((at, i): [number, object] => [at, { tt: 0, seg: [{ id: 0, fx, ...mixed(fx, i * 11), col: COLORS }] }]) },
]

const BASE = { id: 0, start: 0, stop: 60, fx: 9, pal: 0, sx: 120, ix: 90, col: COLORS }
const TOP = { id: 1, start: 10, stop: 50, fx: 28, pal: 0, sx: 160, ix: 60, col: [GREEN, [40, 0, 90], [255, 255, 255]], bri: 150 }

const together: Part[] = [
  ...Array.from({ length: 17 }, (_, bm): Part => ({ name: `blend mode ${bm}`, lights: 60, ms: 1500, steps: [[0, { tt: 0, seg: [BASE, { ...TOP, bm }] }]] })),
  { name: 'three layers', lights: 60, ms: 3000, steps: [[0, { tt: 0, seg: [BASE, TOP, { id: 2, start: 0, stop: 60, grp: 1, spc: 4, fx: 0, col: [[255, 180, 60]], bri: 90, bm: 1 }] }]] },
  ...Array.from({ length: 21 }, (_, bs): Part => ({ name: `transition ${bs}`, lights: 60, ms: 2500, steps: [[0, { tt: 0, seg: [BASE] }], [500, { tt: 12, bs, seg: [{ id: 0, fx: 15, pal: 11, col: [GREEN, RED, BLUE] }] }]] })),
  { name: 'colors fade', lights: 60, ms: 2500, steps: [[0, { tt: 0, seg: [{ ...BASE, fx: 0 }] }], [300, { transition: 15, seg: [{ id: 0, col: [BLUE] }] }], [1000, { seg: [{ id: 0, col: [GREEN], bri: 60 }] }]] },
  { name: 'palette fades', lights: 60, ms: 2500, steps: [[0, { tt: 0, seg: [{ ...BASE, fx: 65, pal: 11 }] }], [300, { transition: 10, seg: [{ id: 0, pal: 50 }] }]] },
  { name: 'off and on', lights: 60, ms: 3500, steps: [[0, { tt: 0, bri: 200, seg: [BASE] }], [500, { on: false }], [2000, { on: true }]] },
  { name: 'segment off, turned round', lights: 60, ms: 2500, steps: [[0, { tt: 0, seg: [BASE, TOP] }], [500, { seg: [{ id: 1, on: false }] }], [1500, { seg: [{ id: 0, rev: true, mi: true }, { id: 1, on: true, of: 7 }] }]] },
  { name: 'segments come and go', lights: 60, ms: 2500, steps: [[0, { tt: 0, seg: [BASE] }], [400, { seg: [{ id: 0, stop: 30 }, { ...TOP, start: 30, stop: 60 }] }], [1200, { seg: [{ id: 1, stop: 0 }] }]] },
  { name: 'clock moved', lights: 60, ms: 2000, steps: [[0, { tt: 0, tb: 123456, seg: [BASE] }], [900, { tb: 5000 }]] },
  { name: 'clock runs over', lights: 60, ms: 3000, steps: [[0, { tt: 0, tb: 2147482000, seg: [BASE, TOP] }]] },
  { name: 'random palette', lights: 60, ms: 14000, steps: [[0, { tt: 0, seg: [{ ...BASE, fx: 65, pal: 1 }] }]] },
  { name: 'white of its own', lights: 60, white: 1, ms: 2000, steps: [[0, { tt: 0, seg: [{ ...BASE, fx: 28, col: [[10, 20, 30, 200], [0, 0, 0, 90], [255, 0, 0, 0]] }, { ...TOP, bri: 90 }] }]] },
  { name: 'no gamma', lights: 60, gamma: 0, ms: 1500, steps: [[0, { tt: 0, seg: [BASE, { ...TOP, bm: 5 }] }]] },
]

const WHOLE = [9, 15, 28, 37, 63, 66, 74, 76, 80, 101]
const many: Part[] = WHOLE.map((fx): Part => ({ name: `${fx} on 1249`, lights: 1249, ms: 1500, steps: [[0, { tt: 0, seg: [{ id: 0, fx, fxdef: true, col: COLORS }] }]] }))

/** `names`: the effects. */
export const cases = (names: string[]): Case[] => [
  ...names.flatMap((name, fx) => (name === 'RSVD' ? [] : effect(fx).map((c) => ({ ...c, effect: name })))),
  ...together,
  ...many,
].map((c, i) => ({ white: 0, gamma: 220, seed: 1000 + i * 7919, ...c }))

/** The frames are this far apart. */
export const FRAME = 23

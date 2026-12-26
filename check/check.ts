// Compares simulator.wasm with what an ESP32 did with the same code: reference.json.
//
//   node check/check.ts

import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Simulator } from '../engine.ts'
import { cases, FRAME, type Case } from './cases.ts'

const FILE = new URL('reference.json', import.meta.url)
export const module = new WebAssembly.Module(readFileSync(new URL('../simulator.wasm', import.meta.url)))

/** What an ESP32 did in a case: a checksum of every frame, and some whole frames. */
export interface Done extends Case {
  sums: string[]
  whole: string[]
}
/** A case that isn't the same: how many frames of how many, and how far off a color is, 0-255. */
export interface Off {
  name: string
  effect?: string
  from: number
  frames: number
  of: number
  most: number
  average: number
}
interface Reference {
  wled: string
  /** By case: the checksums of all frames so far, every EVERY frames and at the end. */
  sums: Record<string, string[]>
  off: Off[]
}
const EVERY = 50

export const everyCase = () => cases(new Simulator(module, { lights: 1, seed: 1 }).names().effects)

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1
  return n
})
function crc(bytes: Uint8Array) {
  let c = 0xffffffff
  for (const b of bytes) c = TABLE[(c ^ b) & 255] ^ (c >>> 8)
  return (~c >>> 0).toString(16).padStart(8, '0')
}
/** One checksum for all frames up to each. */
function chain(sums: string[]) {
  let c = ''
  return sums.map((s) => (c = crc(new TextEncoder().encode(c + s)))).filter((_, i) => (i + 1) % EVERY === 0 || i === sums.length - 1)
}

/** Runs a case, and calls `each` with every frame. */
function play(c: Case, each: (frame: Uint8Array, n: number) => void) {
  const sim = new Simulator(module, { lights: c.lights, white: !!c.white, gamma: c.gamma / 100, seed: c.seed })
  const steps = [...c.steps]
  for (let t = FRAME, n = 0; t <= c.ms; t += FRAME, n++) {
    while (steps.length && steps[0][0] < t) if (!sim.command(steps.shift()![1])) throw new Error(`${c.name}: command refused`)
    sim.run(t)
    each(sim.frame(), n)
  }
}

/** Which cases aren't the same. `full`: how often there's a whole frame. */
export function compare(done: Done[], full: number): Off[] {
  return done.flatMap((c) => {
    const off = { name: c.name, effect: c.effect, from: -1, frames: 0, of: c.sums.length, most: 0, average: 0 }
    let count = 0
    play(c, (frame, n) => {
      if (crc(frame) !== c.sums[n]) {
        off.frames++
        if (off.from < 0) off.from = n
      }
      if (n % full) return
      const theirs = Buffer.from(c.whole[n / full], 'hex')
      for (let i = 0; i < frame.length; i++) {
        const d = Math.abs(frame[i] - theirs[i])
        off.most = Math.max(off.most, d)
        off.average += (d - off.average) / ++count
      }
    })
    return off.frames ? [{ ...off, average: Math.round(off.average * 100) / 100 }] : []
  })
}

export function keep(wled: string, done: Done[], off: Off[]) {
  const sums = Object.fromEntries(done.filter((c) => !off.some((o) => o.name === c.name)).map((c) => [c.name, chain(c.sums)]))
  const one = (x: object, end = '') => Object.entries(x).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + end
  writeFileSync(FILE, `{\n  "wled": "${wled}",\n  "sums": {\n${one(sums)}\n  },\n  "off": [\n${off.map((o) => `    ${JSON.stringify(o)}`).join(',\n')}\n  ]\n}\n`)
}

/** The same as an ESP32, by what's in reference.json: `different` should be empty, `off` are the ones that weren't then either. */
export function check() {
  const { sums, off } = JSON.parse(readFileSync(FILE, 'utf8')) as Reference
  const known = new Set(off.map((o) => o.name))
  const all = everyCase()
  const different = all.filter((c) => {
    if (known.has(c.name)) return false
    const mine: string[] = []
    play(c, (frame) => mine.push(crc(frame)))
    return JSON.stringify(chain(mine)) !== JSON.stringify(sums[c.name])
  })
  return { same: all.length - known.size - different.length, different: different.map((c) => c.name), off }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { same, different, off } = check()
  console.log(`${same} cases are the same as on an ESP32 in every frame, ${off.length} never were (see README.md).`)
  if (different.length) {
    console.log(`Different now: ${different.join(', ')}`)
    process.exit(1)
  }
}

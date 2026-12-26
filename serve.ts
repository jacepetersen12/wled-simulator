/**
 * Simulated controllers that run by the clock, in a thread of their own.
 * Everything goes in and out as messages: ToWorker and FromWorker.
 *
 * A frame is lent: send its buffer back once it's been shown. Each controller
 * has a few buffers, so when nobody shows its frames it stops by itself, and
 * goes on when they come back.
 *
 * A recording doesn't go by the clock: it's made at once, as fast as that goes.
 */
import { Simulator, type Setup } from './engine.ts'

export interface Start extends Setup {
  /** Palettes that aren't in here, by number: where (0-255), red, green, blue for each stop. */
  palettes?: Record<number, number[][]>
  /** Effects this controller only shows as Solid. */
  solids?: number[]
  /** What its presets hold, by number. */
  presets?: Record<number, object>
  /** The first command. */
  command?: object
}

/** Frames of a controller that's only there for them. */
export interface Recording extends Start {
  /** How long it has been on before the first one, and the time between two, in ms. */
  after: number
  every: number
  frames: number
}

export type ToWorker =
  /** simulator.wasm, before anything else. */
  | { module: WebAssembly.Module }
  /** `id`: whichever number they give it. */
  | { id: number; start: Start }
  /** As a controller gets it. Answered with `n`. */
  | { id: number; command: object; n: number }
  /** `null`: it's gone. */
  | { id: number; preset: number; content: object | null }
  | { id: number; palettes: Record<number, number[][]> }
  | { id: number; pace: number }
  /** What effects and palettes there are. */
  | { id: number; lists: true }
  | { id: number; frame: ArrayBuffer }
  | { id: number; stop: true }
  | { id: number; record: Recording }

export type FromWorker =
  /** Three bytes for each light, and when it was made, in ms since it started. */
  | { id: number; frame: ArrayBuffer; at: number }
  /** Its state after command `n`, or without `n` after something changed by itself. `now`: its clock, `kept`: what a preset of it holds. */
  | { id: number; n?: number; state: object; now: number; kept: object }
  /** Their names, by number, and what the palettes look like, as in /json/palx. */
  | { id: number; effects: string[]; palettes: string[]; colors: Record<number, unknown[]> }
  /** A recording: three bytes for each light, one frame after the other. */
  | { id: number; frames: ArrayBuffer }
  | { id: number; failed: string }

/** As many as are on their way or waiting to be shown at most. */
const BUFFERS = 14

/** Where messages go and come from: the worker itself, or a port. */
export interface Post {
  postMessage(message: FromWorker, transfer?: Transferable[]): void
}

/** One that's as it should be from the start on. */
function begin(module: WebAssembly.Module, { palettes = {}, solids = [], presets = {}, command, ...setup }: Start) {
  const sim = new Simulator(module, setup)
  for (const [n, stops] of Object.entries(palettes)) sim.palette(Number(n), stops)
  for (const n of solids) sim.solid(n)
  for (const [n, content] of Object.entries(presets)) sim.preset(Number(n), content)
  if (command) sim.command(command)
  return sim
}

export function record(module: WebAssembly.Module, { after, every, frames, ...start }: Recording): Uint8Array<ArrayBuffer> {
  const sim = begin(module, start)
  const size = start.lights * 3
  const out = new Uint8Array(frames * size)
  let now = 0
  for (let i = 0; i < frames; i++) {
    // In small steps: a long one counts as a pause.
    for (const until = after + i * every; now < until; ) sim.run((now = Math.min(until, now + 500)))
    out.set(sim.frame(), i * size)
  }
  return out
}

class Running {
  private sim: Simulator
  private free: Uint8Array<ArrayBuffer>[]
  private began = performance.now()
  private every: number
  private timer: ReturnType<typeof setTimeout> | undefined

  constructor(
    module: WebAssembly.Module,
    private id: number,
    private post: Post,
    start: Start,
  ) {
    this.sim = begin(module, start)
    this.every = Math.max(start.pace ?? 0, Math.floor(1000 / (start.fps ?? 42)))
    this.free = Array.from({ length: BUFFERS }, () => new Uint8Array(start.lights * 3))
    this.tick()
  }

  private get clock() {
    return Math.floor(performance.now() - this.began) + 1
  }

  /** Lets the time go on until then, and hands out the newest frame. Returns when that was made, 0 if there's no new one. */
  private pass(until: number) {
    const at = this.sim.run(until)
    const out = at ? this.free.pop() : undefined
    if (out) {
      out.set(this.sim.frame())
      this.post.postMessage({ id: this.id, frame: out.buffer, at }, [out.buffer])
    }
    return at
  }

  private tick = () => {
    this.timer = undefined
    if (!this.free.length) return
    const now = this.clock
    const at = this.pass(now)
    if (this.sim.changed()) this.tell()
    this.timer = setTimeout(this.tick, at ? Math.max(1, at + this.every - now) : this.every / 2)
  }

  private tell(n?: number) {
    this.post.postMessage({ id: this.id, n, state: this.sim.state(), now: this.sim.now(), kept: this.sim.kept() })
  }

  command(command: object, n: number) {
    // Its clock may have stood still.
    this.pass(this.clock)
    this.sim.command(command)
    // A preset is only put on in the next round.
    this.pass(this.clock + 1)
    this.tell(n)
  }
  preset(n: number, content: object | null) {
    this.sim.preset(n, content)
  }
  palettes(all: Record<number, number[][]>) {
    for (const [n, stops] of Object.entries(all)) this.sim.palette(Number(n), stops)
  }
  lists() {
    const colors: Record<number, unknown[]> = {}
    for (let page = 0, last = 0; page <= last; page++) {
      const { m, p } = this.sim.palettes(page) as { m: number; p: Record<number, unknown[]> }
      Object.assign(colors, p)
      last = m
    }
    this.post.postMessage({ id: this.id, ...this.sim.names(), colors })
  }
  pace(ms: number) {
    this.every = Math.max(ms, this.every)
    this.sim.pace(ms)
  }
  back(frame: ArrayBuffer) {
    this.free.push(new Uint8Array(frame))
    if (this.timer === undefined) this.tick()
  }
  stop() {
    clearTimeout(this.timer)
    this.free = []
  }
}

/** Answers messages from there. */
export function serve(post: Post) {
  const all = new Map<number, Running>()
  let module: WebAssembly.Module
  return (m: ToWorker) => {
    if ('module' in m) {
      module = m.module
      return
    }
    const { id } = m
    const one = all.get(id)
    try {
      if ('record' in m) {
        const { buffer } = record(module, m.record)
        post.postMessage({ id, frames: buffer }, [buffer])
      } else if ('start' in m) {
        one?.stop()
        all.set(id, new Running(module, id, post, m.start))
      } else if (!one) return
      else if ('command' in m) one.command(m.command, m.n)
      else if ('preset' in m) one.preset(m.preset, m.content)
      else if ('palettes' in m) one.palettes(m.palettes)
      else if ('pace' in m) one.pace(m.pace)
      else if ('lists' in m) one.lists()
      else if ('frame' in m) one.back(m.frame)
      else {
        one.stop()
        all.delete(id)
      }
    } catch (e) {
      one?.stop()
      all.delete(id)
      post.postMessage({ id, failed: String(e) })
    }
  }
}

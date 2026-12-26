/** One simulated controller: simulator.wasm with a memory of its own. See README.md. */

export interface Setup {
  lights: number
  /** The lights have a white of their own. */
  white?: boolean
  /** WLED's "Target refresh rate". */
  fps?: number
  /** WLED's color gamma, 0 when it's off. It decides how layers mix. */
  gamma?: number
  /** WLED's "Palette wrapping", 0 to 3. */
  paletteBlend?: number
  /** How often the palette "Random Cycle" changes, in seconds, and whether its colors match. */
  randomSeconds?: number
  randomHarmonic?: boolean
  /** The least time between two frames in ms, for when the lights can't keep up with `fps`. */
  pace?: number
  /** The same number gives the same chance. */
  seed?: number
}

interface Exports {
  memory: WebAssembly.Memory
  _initialize(): void
  text(): number
  seed(n: number): void
  start(lights: number, white: number, fps: number, gamma: number): void
  pace(ms: number): void
  blending(mode: number, seconds: number, harmonic: number): void
  command(length: number): number
  state(): number
  kept(): number
  changed(): number
  names(): number
  palettes(page: number): number
  palette(id: number, length: number): void
  solid(id: number): void
  preset(id: number, length: number): void
  run(until: number): number
  now(): number
  frame(): number
}

/** Palettes that aren't in here: see README.md. */
export const LEFT_OUT = [16, 17, 24, 27, 28, 29, 31, 33, 35, 36]

const TEXT = 65536
const encoder = new TextEncoder()
const decoder = new TextDecoder()

export class Simulator {
  readonly lights: number
  private sim: Exports
  private bytes = new Uint8Array(0)
  private text: number

  constructor(module: WebAssembly.Module, { lights, white = false, fps = 42, gamma = 2.2, paletteBlend = 0, randomSeconds = 5, randomHarmonic = true, pace = 0, seed }: Setup) {
    // It never writes anything, but its toolkit asks for a place to.
    const nowhere = () => 8
    const { exports } = new WebAssembly.Instance(module, { wasi_snapshot_preview1: { fd_close: nowhere, fd_seek: nowhere, fd_write: nowhere } })
    this.sim = exports as unknown as Exports
    if (seed === undefined) this.sim.seed(crypto.getRandomValues(new Uint32Array(1))[0])
    this.sim._initialize()
    if (seed !== undefined) this.sim.seed(seed)
    this.sim.start(lights, white ? 1 : 0, fps, Math.round(gamma * 100))
    this.sim.blending(paletteBlend, randomSeconds, randomHarmonic ? 1 : 0)
    this.sim.pace(pace)
    this.text = this.sim.text()
    this.lights = lights
  }

  /** Its memory can grow, and is somewhere else then. */
  private memory() {
    if (this.bytes.buffer !== this.sim.memory.buffer) this.bytes = new Uint8Array(this.sim.memory.buffer)
    return this.bytes
  }
  private write(text: string) {
    const bytes = encoder.encode(text)
    if (bytes.length > TEXT) throw new Error('Too long')
    this.memory().set(bytes, this.text)
    return bytes.length
  }
  private read(length: number): unknown {
    return JSON.parse(decoder.decode(this.memory().subarray(this.text, this.text + length)))
  }

  /** What a controller gets over its web socket. */
  command(cmd: object) {
    return this.sim.command(this.write(JSON.stringify(cmd))) === 1
  }
  /** As from /json/state. */
  state() {
    return this.read(this.sim.state()) as object
  }
  /** What WLED would keep in a preset for how it is now. */
  kept() {
    return this.read(this.sim.kept()) as object
  }
  /** Whether something changed since this was last asked: when a controller would tell everyone. */
  changed() {
    return this.sim.changed() === 1
  }
  names() {
    return this.read(this.sim.names()) as { effects: string[]; palettes: string[] }
  }
  /** As from /json/palx. */
  palettes(page: number) {
    return this.read(this.sim.palettes(page))
  }
  /** The colors of one that isn't in here: where (0-255), red, green, blue for each stop. */
  palette(id: number, stops: number[][]) {
    const bytes = stops.flat()
    this.memory().set(bytes, this.text)
    this.sim.palette(id, bytes.length)
  }
  /** An effect that this controller only shows as Solid, such as those for 2D panels. */
  solid(id: number) {
    this.sim.solid(id)
  }
  /** What a preset holds, for {ps} and playlists. Null: it's gone. */
  preset(id: number, content: object | null) {
    this.sim.preset(id, content ? this.write(JSON.stringify(content)) : 0)
  }
  /** How often there's a new frame, in ms between them. */
  pace(ms: number) {
    this.sim.pace(ms)
  }
  /** Lets the time go on until then, in ms. When the newest frame was made, 0 if there's no new one. */
  run(until: number) {
    return this.sim.run(until) >>> 0
  }
  /** The time the effects go by, which a real controller takes over as "tb". */
  now() {
    return this.sim.now() >>> 0
  }
  /** Red, green and blue of every light, until the next call: as in WLED's live view. */
  frame() {
    const at = this.sim.frame()
    return this.memory().subarray(at, at + this.lights * 3)
  }
}

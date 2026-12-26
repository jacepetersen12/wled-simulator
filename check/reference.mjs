// Compares simulator.wasm with the same code running as ESP32 code in Espressif's emulator,
// and keeps what the ESP32 did in reference.json, for check.ts.
//
//   node check/reference.mjs --wled C:/path/to/WLED --qemu C:/path/to/qemu-system-xtensa.exe [--only text]
//
// The emulator: github.com/espressif/qemu, Releases, "qemu-xtensa-softmmu". Needs PlatformIO too.

import { execFile, spawn } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { check, COMMIT, DEFINES, parts, WHOLE } from '../build.mjs'
import { FRAME } from './cases.ts'
import { compare, everyCase, keep } from './check.ts'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const option = (name) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : undefined)
const [wled, qemu, only] = [option('wled'), option('qemu'), option('only')]
if (!wled || !qemu) throw new Error('node check/reference.mjs --wled C:/path/to/WLED --qemu C:/path/to/qemu-system-xtensa.exe')
check(wled)

const WORK = join(tmpdir(), 'wled-simulator-esp32')
const forward = (p) => p.replaceAll('\\', '/')
const AT = 0x150000
/** A whole frame this often, and only its checksum for the others. */
const FULL = 20

async function build() {
  const src = join(WORK, 'src')
  rmSync(src, { recursive: true, force: true })
  mkdirSync(src, { recursive: true })
  const made = parts(wled, join(WORK, 'parts'))
  const sources = [...WHOLE.map((f) => join(wled, 'wled00', f)), ...made.map((f) => join(WORK, 'parts', f)), join(HERE, '../standin/standin.cpp'), join(HERE, 'esp32.cpp')]
  sources.forEach((f, i) => writeFileSync(join(src, `${i}.cpp`), `#include "${forward(f)}"\n`))
  copyFileSync(join(HERE, 'platformio.ini'), join(WORK, 'platformio.ini'))
  // The toolkit has some names of its own that standin.h takes. "Arduino_h": as if its header had been read already.
  const other = ['String', 'IPAddress', 'Print', 'File', 'WiFi', 'millis', 'micros', 'map'].map((n) => `-D${n}=standin_${n}`)
  const flags = [...DEFINES.filter((d) => d !== 'ARDUINO_ARCH_ESP32').map((d) => `-D${d}`), ...other, '-UARDUINO', '-DArduino_h', '-w', ...[join(HERE, '../standin'), join(WORK, 'parts'), join(wled, 'wled00')].map((d) => `-I"${forward(d)}"`), '-include standin.h']
  const own = join(homedir(), '.platformio/penv', process.platform === 'win32' ? 'Scripts/pio.exe' : 'bin/pio')
  await promisify(execFile)(existsSync(own) ? own : 'pio', ['run', '-d', WORK], { env: { ...process.env, PLATFORMIO_BUILD_SRC_FLAGS: flags.join(' ') }, maxBuffer: 1 << 26 }).catch((e) => {
    console.error(`${e.stdout}\n${e.stderr}`.split('\n').slice(-60).join('\n'))
    process.exit(1)
  })
  const flash = Buffer.alloc(4 << 20, 0xff)
  const at = (offset, file) => readFileSync(join(WORK, '.pio/build/esp32', file)).copy(flash, offset)
  at(0x1000, 'bootloader.bin')
  at(0x8000, 'partitions.bin')
  at(0x10000, 'firmware.bin')
  return flash
}

/** The cases as esp32.cpp reads them. */
function pack(list) {
  const whole = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b }
  const blocks = list.map((c) =>
    Buffer.concat([
      ...[c.id, c.lights, c.white, c.gamma, c.seed, c.ms, FRAME, FULL, c.steps.length].map(whole),
      ...c.steps.flatMap(([at, command]) => {
        const text = Buffer.from(JSON.stringify(command))
        return [whole(at), whole(text.length), text, Buffer.alloc((4 - (text.length % 4)) % 4)]
      }),
    ]),
  )
  let at = 4 + 4 * list.length
  const places = blocks.map((b) => { const p = at; at += b.length; return whole(p) })
  return Buffer.concat([whole(list.length), ...places, ...blocks])
}

/** Runs them in one emulated ESP32. Each: its checksums, and some whole frames. */
function emulate(flash, list, name) {
  const file = join(WORK, `${name}.bin`)
  const mine = Buffer.from(flash)
  pack(list).copy(mine, AT)
  writeFileSync(file, mine)
  return new Promise((resolve) => {
    const child = spawn(qemu, ['-machine', 'esp32', '-display', 'none', '-monitor', 'none', '-serial', 'stdio', '-drive', `file=${file},if=mtd,format=raw`, '-global', 'driver=timer.esp32.timg,property=wdt_disable,value=true'])
    let out = ''
    let seen = 0
    const stop = setInterval(() => {
      // Nothing new for a while: it's stuck.
      if (out.length === seen) child.kill()
      seen = out.length
    }, 60000)
    child.stdout.on('data', (d) => {
      out += d.toString('latin1')
      if (out.slice(-20).includes('DONE')) child.kill()
    })
    child.stderr.on('data', (d) => (out += d.toString('latin1')))
    child.on('close', () => {
      clearInterval(stop)
      writeFileSync(file.replace('.bin', '.log'), out)
      const results = new Map()
      for (const part of out.replaceAll('\r', '').split('\nCASE ').slice(1)) {
        const lines = part.split('\n')
        const end = lines.indexOf('END')
        if (end < 0 || part.includes('FAIL')) continue
        const body = lines.slice(1, end)
        results.set(Number(lines[0]), { sums: body.filter((l) => l.length === 8), whole: body.filter((l) => l.length > 8) })
      }
      resolve(results)
    })
  })
}

const list = everyCase().map((c, id) => ({ ...c, id })).filter((c) => !only || c.name.includes(only) || c.effect === only)
const flash = await build()
console.log(`Built. ${list.length} cases on emulated ESP32s...`)
// Four at a time, each with a share of them.
const SHARE = 24
const queue = Array.from({ length: Math.ceil(list.length / SHARE) }, (_, i) => ({ i, mine: list.slice(i * SHARE, (i + 1) * SHARE) }))
const results = new Map()
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let job = queue.shift(); job; job = queue.shift()) for (const [id, r] of await emulate(flash, job.mine, `part${job.i}`)) results.set(id, r)
}))
const reference = list.flatMap((c) => (results.has(c.id) ? [{ ...c, ...results.get(c.id) }] : []))
const missing = list.filter((c) => !results.has(c.id))
if (missing.length) console.log(`Didn't get through: ${missing.map((c) => c.name).join(', ')}`)
const off = compare(reference, FULL)
console.log(`${reference.length - off.length} of ${reference.length} cases are the same in every frame.`)
for (const o of off) console.log(`  ${o.name}${o.effect ? ` (${o.effect})` : ''}: ${o.frames} of ${o.of} frames differ, from frame ${o.from}; by ${o.most} at most, ${o.average} on average`)
if (!only) keep(COMMIT, reference, off)

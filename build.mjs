// Builds simulator.wasm out of WLED's own source and what's in standin/.
//
//   node build.mjs --wled C:/path/to/WLED --zig C:/path/to/zig.exe
//
// WLED: github.com/wled/WLED at COMMIT below. Zig: ziglang.org, version ZIG.
// Nothing is written into WLED's folder. See README.md.

import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const COMMIT = '3104d5c' // v16.1.0
const ZIG = '0.17.1'
const HERE = fileURLToPath(new URL('.', import.meta.url))

/** WLED's files that are compiled as they are. */
export const WHOLE = ['FX.cpp', 'FX_fcn.cpp', 'FXparticleSystem.cpp', 'colors.cpp', 'wled_math.cpp', 'led.cpp', 'playlist.cpp', 'src/dependencies/fastled_slim/fastled_slim.cpp']
/** Those only a part is used of: see parts(). */
const CUT = ['fcn_declare.h', 'util.cpp', 'json.cpp', 'palettes.cpp']
const READ = ['FX.h', 'FXparticleSystem.h', 'colors.h', 'const.h', 'bus_manager.h', 'prng.h', 'src/dependencies/fastled_slim/fastled_slim.h', 'src/dependencies/json/ArduinoJson-v6.h']

/** The settings WLED is built with for the ESP32, and no 2D panels. */
export const DEFINES = ['ARDUINO_ARCH_ESP32', 'LEDC_CHANNEL_MAX=8', 'LEDC_SPEED_MODE_MAX=2', 'WLED_DISABLE_2D', 'WLED_DISABLE_PARTICLESYSTEM2D', 'WLED_DISABLE_ALEXA', 'WLED_DISABLE_MQTT', 'WLED_PS_DONT_REPLACE_FX']

/** Palettes whose makers allow using them, but don't say that they may be passed on. */
export const LEFT_OUT = { rgi_15_gp: 16, retro2_16_gp: 17, departure_gp: 24, rainbowsherbet_gp: 27, gr65_hult_gp: 28, gr64_hult_gp: 29, ib_jul01_gp: 31, ib15_gp: 33, lava_gp: 35, fierce_ice_gp: 36 }

/** What's there instead until the controller's own colors come: from dark to bright, and for the one that fires use, a fire of our own. */
const INSTEAD = { lava_gp: '0, 0, 0, 0, 100, 255, 0, 0, 200, 255, 200, 0, 255, 255, 255, 255' }

/** From `start` up to `end`, which has to be there. */
function between(source, start, end, file) {
  const a = source.indexOf(start)
  const b = source.indexOf(end, a + start.length)
  if (a < 0 || b < 0) throw new Error(`${file} isn't as expected: no "${(a < 0 ? start : end).trim()}"`)
  return source.slice(a, b)
}
/** A whole function: up to the first bracket that closes at the start of a line. */
const whole = (source, start, file) => between(source, `\n${start}`, '\n}', file) + '\n}\n'

/** Writes the parts of WLED's files that are needed into `out`. Returns their names. */
export function parts(wled, out) {
  mkdirSync(out, { recursive: true })
  const read = (f) => readFileSync(join(wled, 'wled00', f), 'utf8').replaceAll('\r\n', '\n')
  const write = (f, ...text) => writeFileSync(join(out, f), text.join('\n'))

  const declare = read('fcn_declare.h')
  write(
    'wled_declarations.h',
    '#pragma once',
    between(declare, 'typedef enum UM_Data_Types', '\nclass Usermod', 'fcn_declare.h').replace(/\/\/[^\n]*$/, ''),
    between(declare, '#define inoise8', '\n/*\n#include <math.h>', 'fcn_declare.h'),
  )

  const util = read('util.cpp')
  write(
    'util_part.cpp',
    ...['void parseNumber(', 'bool getVal(', 'bool getBoolVal(', 'int16_t extractModeDefaults(', 'uint16_t beat88(', 'uint16_t beat16(', 'uint8_t beat8(', 'uint16_t beatsin88_t(', 'uint16_t beatsin16_t(', 'uint8_t beatsin8_t('].map((f) => whole(util, f, 'util.cpp')),
    between(util, 'typedef enum UM_SoundSimulations', '\nstatic const char s_ledmap_tmpl', 'util.cpp'),
    ...['uint8_t get_random_wheel_index(', 'float mapf(', 'uint32_t hashInt(', 'uint32_t hw_random(uint32_t', 'int32_t hw_random('].map((f) => whole(util, f, 'util.cpp')),
    between(util, '#define PERLIN_SHIFT', '\nString computeSHA1', 'util.cpp').replace(/\/\/[^\n]*$/, ''),
  )

  const json = read('json.cpp')
  write(
    'json_part.cpp',
    json.slice(0, json.indexOf('\nvoid serializeState(')) + whole(json, 'void serializeState(', 'json.cpp'),
    between(json, 'static void setPaletteColors(', '\nvoid serializeNetworks(', 'json.cpp'),
    whole(json, 'void serializeModeNames(', 'json.cpp'),
  )

  let palettes = read('palettes.cpp')
  for (const name of Object.keys(LEFT_OUT)) {
    const from = `const uint8_t ${name}[] PROGMEM = {`
    const old = between(palettes, from, '};', 'palettes.cpp') + '};'
    palettes = palettes.replace(old, `uint8_t ${name}[72] = {${INSTEAD[name] ?? '0, 0, 0, 0, 255, 255, 255, 255'}}; // left out: see README.md`)
  }
  const cases = Object.entries(LEFT_OUT).map(([name, id]) => `    case ${id}: return ${name};`)
  write('palettes_part.cpp', palettes, 'uint8_t *leftOutPalette(uint32_t id) {', '  switch (id) {', ...cases, '    default: return nullptr;', '  }', '}\n')

  return ['util_part.cpp', 'json_part.cpp', 'palettes_part.cpp']
}

/**
 * FX.cpp with what a browser would do differently, only for simulator.wasm. In Fireworks Starburst a spark can start before the
 * first light. A number below 0 becomes a huge one on the ESP32, so nothing is drawn there; in a browser it becomes 0.
 */
function forBrowsers(wled, out) {
  const source = readFileSync(join(wled, 'wled00/FX.cpp'), 'utf8')
  const line = 'unsigned start = loc - particleSize;'
  if (source.split(line).length !== 2) throw new Error("FX.cpp isn't as expected")
  writeFileSync(join(out, 'FX.cpp'), source.replace(line, 'const float from = loc - particleSize; unsigned start = from <= -1.0f ? 0x80000000u : from;'))
  return join(out, 'FX.cpp')
}

/** Stops if it's not the WLED this was made for. */
export function check(wled) {
  const git = (...args) => execFileSync('git', ['-C', wled, ...args], { encoding: 'utf8' }).trim()
  if (!git('rev-parse', 'HEAD').startsWith(COMMIT)) throw new Error(`WLED has to be at commit ${COMMIT}: git checkout ${COMMIT}`)
  const changed = git('diff', '--name-only', 'HEAD', '--', ...[...WHOLE, ...CUT, ...READ].map((f) => `wled00/${f}`))
  if (changed) throw new Error(`Changed in WLED's folder:\n${changed}`)
}

const run = (cmd, args) =>
  new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'inherit' })
    child.on('close', (code) => (code ? reject(new Error(`${args.at(-1)}: failed`)) : resolve()))
  })

async function main() {
  const option = (name) => {
    const at = process.argv.indexOf(`--${name}`)
    if (at < 0) throw new Error('node build.mjs --wled C:/path/to/WLED --zig C:/path/to/zig.exe')
    return process.argv[at + 1]
  }
  const [wled, zig] = [option('wled'), option('zig')]
  check(wled)
  const version = execFileSync(zig, ['version'], { encoding: 'utf8' }).trim()
  if (version !== ZIG) throw new Error(`Zig has to be version ${ZIG}, this is ${version}`)

  const work = join(tmpdir(), 'wled-simulator')
  const made = parts(wled, work)
  const target = ['-target', 'wasm32-wasi', '-mexec-model=reactor', '-O2']
  const flags = [
    ...[...target, '-std=gnu++17', '-fno-exceptions', '-fno-rtti', '-w', '-g0'],
    // As on the ESP32: a char has no sign, and a number that doesn't fit is cut off instead of ending the program.
    ...['-funsigned-char', '-mnontrapping-fptoint', '-fwrapv', '-fno-sanitize=all'],
    ...DEFINES.map((d) => `-D${d}`),
    ...[join(HERE, 'standin'), work, join(wled, 'wled00')].flatMap((d) => ['-I', d]),
    ...['-include', 'standin.h'],
  ]
  const sources = [...WHOLE.map((f) => (f === 'FX.cpp' ? forBrowsers(wled, work) : join(wled, 'wled00', f))), ...made.map((f) => join(work, f)), join(HERE, 'standin/standin.cpp')]
  const objects = sources.map((f, i) => join(work, `${i}.o`))
  // Four at a time.
  const queue = sources.map((f, i) => ['c++', ...flags, '-c', '-o', objects[i], f])
  await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) await run(zig, queue.shift()) }))
  const out = join(HERE, 'simulator.wasm')
  await run(zig, ['c++', ...target, '-s', '-Wl,--gc-sections', '-Wl,--strip-all', '-Wl,-z,stack-size=65536', '-o', out, ...objects])
  console.log(`${out}: ${Math.round(statSync(out).size / 1024)} KB`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main()

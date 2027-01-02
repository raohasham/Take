#!/usr/bin/env node
import { subtitles } from './subtitles.js'
import { studio } from './studio.js'
import { readFile, stat, mkdir, writeFile } from 'node:fs/promises'
import { basename, resolve, dirname } from 'node:path'
import { Command, Option } from 'commander'
import {
  settings,
  inCut,
  themes,
  aspectRatios,
  choices,
  presets,
  preset,
  timeline,
  type Settings,
} from './model.js'
import { record } from './record.js'
import { shoot } from './script.js'
import { maxBytes, parseTrace, saveProject } from './trace.js'

type Source = ReturnType<typeof parseTrace>
async function open(file: string) {
  if ((await stat(file)).size > maxBytes) throw new Error('Trace is larger than 128 MiB')
  return parseTrace(await readFile(file))
}
function collect(value: string, previous: string[] = []) {
  return [...previous, value]
}
function editShots(style: Settings, captions: string[], zooms: string[], count: number) {
  const edits = { ...style.edits }
  for (const [key, entries] of [
    ['caption', captions],
    ['zoom', zooms],
  ] as const) {
    for (const item of entries) {
      const match = /^([1-9]\d*)=(.*)$/.exec(item)
      if (!match || Number(match[1]) > count)
        throw new Error('Expected N=value with a valid shot number from take inspect')
      const i = Number(match[1]) - 1
      edits[i] = { ...edits[i], [key]: key === 'zoom' ? Number(match[2]) : match[2] }
    }
  }
  return settings({ ...style, edits })
}
const program = new Command()
  .name('take')
  .description('Make product videos from Playwright tests.')
  .version('0.3.0')

program
  .command('presets')
  .description('List built-in looks and their settings')
  .option('--json', 'print complete settings as JSON')
  .action(({ json }) => {
    const styles = Object.keys(presets).map((name) => [name, preset(name)] as const)
    if (json) console.log(JSON.stringify(Object.fromEntries(styles), null, 2))
    else
      for (const [name, s] of styles)
        console.log(
          name.padEnd(12),
          s.theme.padEnd(10),
          s.aspect.padEnd(6),
          s.camera.padEnd(6),
          s.zoom + '×',
        )
  })
program
  .command('inspect <file>')
  .description('List source frames and numbered interactions in a trace or project')
  .option('--json', 'print machine-readable details')
  .action(async (file, { json }) => {
    const source = await open(file)
    const config = source.config ?? settings({})
    const track = timeline(source, config)
    const shots = track.actions.map((a, i) => ({
      number: i + 1,
      kind: a.kind,
      seconds: +(a.at / 1000).toFixed(3),
      x: a.x,
      y: a.y,
      visible: inCut(a.at, track.duration, config),
      edit: config.edits[i],
    }))
    const details = {
      width: source.width,
      height: source.height,
      frames: source.frames.length,
      seconds: +(track.duration / 1000).toFixed(3),
      shots,
    }
    if (json) console.log(JSON.stringify(details, null, 2))
    else {
      console.log(
        details.width +
          '×' +
          details.height +
          '  ' +
          details.frames +
          ' frames  ' +
          details.seconds +
          's  ' +
          shots.length +
          ' shots',
      )
      for (const s of shots)
        console.log(
          String(s.number).padStart(3),
          s.seconds.toFixed(2).padStart(7) + 's',
          s.kind.padEnd(6),
          Math.round(s.x * 100) + '% / ' + Math.round(s.y * 100) + '%',
          s.visible ? (s.edit?.caption ?? '') : '(trimmed)',
        )
    }
  })
const modes = {
  capture: ['<script.mjs>', 'Capture a trusted Playwright script at full viewport resolution'],
  record: ['<spec>', 'Run a test in the current Playwright project, then export it'],
  render: ['<trace.zip>', 'Render an existing trace or Take project'],
}
for (const [mode, [argument, description]] of Object.entries(modes)) {
  const command = program
    .command(mode)
    .argument(argument)
    .description(description)
    .optionsGroup('Output')
    .option('-o, --output <path>', 'file stem or path (default takes/<name>)')
    .addOption(
      new Option('-f, --format <type>', 'export format').choices([
        'mp4',
        'webm',
        'gif',
        'both',
        'png',
        'vtt',
        'srt',
        'project',
      ]),
    )
    .option('-c, --config <json>', 'apply settings from a JSON file')
    .addOption(
      new Option('--preset <name>', 'start from a built-in look').choices(Object.keys(presets)),
    )
    .addOption(
      new Option('--quality <level>', 'video encoding quality').choices([...choices.quality]),
    )
    .option('--size <pixels>', 'longest edge, 320–3840 (video 1280, GIF 800)', Number)
    .option('--fps <fps>', 'output frames per second, 1–60 (video 30, GIF 12)', Number)
    .option('--at <seconds>', 'PNG timestamp after edits (default 0)', Number)
    .option('--narrate <voice.onnx>', 'speak the captions with a local Piper voice')
    .option('--voiceover <file>', 'mix in a local narration recording from the start')
    .optionsGroup('Frame')
    .option('--theme <name>', Object.keys(themes).join(', ') + ' or #rrggbb')
    .addOption(new Option('--aspect <ratio>', 'output aspect ratio').choices([...aspectRatios]))
    .option('--padding <percent>', 'outer margin, 0–30', Number)
    .option('--radius <pixels>', 'rounded corners, 0–48', Number)
    .option('--shadow <percent>', 'shadow opacity, 0–100', Number)
    .option('--border <pixels>', 'frame stroke, 0–6', Number)
    .option('--chrome', 'show browser bar')
    .option('--no-chrome', 'hide browser bar')
    .addOption(new Option('--bar-style <style>', 'browser bar').choices([...choices.barStyle]))
    .optionsGroup('Camera and captions')
    .addOption(new Option('--camera <mode>', 'camera behavior').choices([...choices.camera]))
    .addOption(new Option('--easing <curve>', 'movement easing').choices([...choices.easing]))
    .option('--zoom <factor>', 'global zoom, 1–2.5 (1 disables)', Number)
    .option('--zoom-in <seconds>', 'push in, 0.1–2.5', Number)
    .option('--hold <seconds>', 'linger on the target, 0–5', Number)
    .option('--zoom-out <seconds>', 'pull back, 0.1–2.5', Number)
    .option('--shot-zoom <N=factor>', 'set shot zoom by number, repeatable', collect)
    .option('--caption <N=text>', 'set shot caption by number, repeatable', collect)
    .optionsGroup('Pointer')
    .option('--cursor', 'show cursor')
    .option('--no-cursor', 'hide cursor')
    .option('--ripple', 'show click rings')
    .option('--no-ripple', 'hide click rings')
    .addOption(
      new Option('--cursor-style <name>', 'pointer shape').choices([...choices.cursorStyle]),
    )
    .option('--cursor-color <hex>', 'pointer fill, #rrggbb')
    .option('--ripple-color <hex>', 'click ring color, #rrggbb')
    .option('--cursor-size <factor>', 'pointer scale, 0.5–2', Number)
    .option('--travel <seconds>', 'pointer travel, 0.1–2.5', Number)
    .option('--hide-idle <seconds>', 'hide idle pointer after 0–10s, 0 keeps it visible', Number)
    .optionsGroup('Timing')
    .addOption(new Option('--pacing <mode>', 'playback timing').choices([...choices.pacing]))
    .option('--speed <factor>', 'playback rate, 0.25–3', Number)
    .option('--max-pause <seconds>', 'cap guided pauses, 0–15 (0 disables)', Number)
    .option('--start <fraction>', 'trim start, 0–1', Number)
    .option('--end <fraction>', 'trim end, 0–1', Number)
    .option('--lead-in <seconds>', 'freeze first frame, 0–10', Number)
    .option('--lead-out <seconds>', 'freeze last frame, 0–10', Number)
  if (mode === 'record')
    command
      .optionsGroup('Playwright')
      .option('--project <project>', 'Playwright project')
      .option('-g, --grep <regex>', 'test name filter')
      .option('--playwright-config <file>', 'Playwright configuration path')
  if (mode === 'capture')
    command
      .optionsGroup('Browser capture')
      .option('--mask-sensitive', 'cover common private fields before recording')
      .option('--mask <selector>', 'cover a CSS selector before capture, repeatable', collect)
      .option('--viewport <WIDTHxHEIGHT>', 'viewport size in CSS pixels')
      .option('--capture-fps <fps>', 'source frame rate, 1–60 (default 30)', Number)
      .option('--jpeg-quality <number>', 'source quality, 30–100 (default 94)', Number)
      .option('--settle <ms>', 'extra time after the script, 0–10000 (default 450)', Number)
  command.action(async (input: string) => {
    const {
      size,
      fps,
      output,
      format,
      config,
      project,
      grep,
      playwrightConfig,
      preset: look,
      at,
      caption = [],
      narrate,
      voiceover,
      shotZoom = [],
      viewport,
      captureFps,
      mask,
      maskSensitive,
      jpegQuality,
      settle,
      ...overrides
    } = command.opts()
    const custom = config ? JSON.parse(await readFile(config, 'utf8')) : {}
    settings(custom)
    const base = look ? preset(look) : undefined
    settings({ ...base, ...custom, ...overrides })
    if (size !== undefined && !(Number.isInteger(size) && size >= 320 && size <= 3840))
      throw new Error('Size must be an integer between 320 and 3840')
    if (fps !== undefined && !(Number.isInteger(fps) && fps >= 1 && fps <= 60))
      throw new Error('FPS must be an integer between 1 and 60')
    const path = output ?? 'takes/' + basename(input).replace(/(\.(spec|test))?\.[^.]+$/, '')
    const ext = path.match(/\.(gif|mp4|webm|png|srt|vtt|zip)$/i)?.[1].toLowerCase()
    const type = format ?? (ext === 'zip' ? 'project' : ext) ?? 'mp4'
    if ((narrate || voiceover) && !['mp4', 'webm', 'both'].includes(type))
      throw new Error('Audio requires MP4 or WebM output')
    if (narrate && voiceover) throw new Error('Choose either --narrate or --voiceover.')
    if (at !== undefined && type !== 'png') throw new Error('--at requires PNG output')
    const root = ext ? path.slice(0, -ext.length - 1) : path
    const seen = new Set<string>()
    async function visit(source: Source, id = '') {
      const style = editShots(
        settings({
          ...source.config,
          ...base,
          edits: source.config?.edits ?? {},
          ...custom,
          ...overrides,
        }),
        caption,
        shotZoom,
        source.actions.length,
      )
      for (const kind of type === 'both' ? ['mp4', 'gif'] : [type]) {
        const out = resolve(root + (id ? '-' + id : '') + '.' + (kind === 'project' ? 'zip' : kind))
        if (seen.has(out))
          throw new Error('Duplicate output name. Narrow your selection with --grep.')
        seen.add(out)
        if (kind === 'srt' || kind === 'vtt') {
          const data = subtitles(timeline(source, style), style, kind)
          await mkdir(dirname(out), { recursive: true })
          await writeFile(out, data)
          console.log('✓ ' + out)
          continue
        }
        if (kind === 'project') {
          const zip = saveProject(source, style)
          await mkdir(dirname(out), { recursive: true })
          await writeFile(out, zip, { flag: 'wx' })
          console.log('✓ ' + out + '  Open this ZIP in Take Studio')
          continue
        }
        const { render, poster } = await import('./render.js')
        if (kind === 'png') {
          await poster(source, style, out, size ?? 1280, at ?? 0)
          console.log('✓ ' + out)
          continue
        }
        const gif = kind === 'gif'
        const info = await render(
          source,
          style,
          out,
          size ?? (gif ? 800 : 1280),
          fps ?? (gif ? 12 : 30),
          (percent) => {
            if (process.stderr.isTTY)
              process.stderr.write('\rRendering ' + kind + '  ' + Math.round(percent * 100) + '% ')
          },
          gif ? {} : { narrate, voiceover },
        )
        if (process.stderr.isTTY) process.stderr.write('\n')
        console.log(
          '✓ ' +
            out +
            '  ' +
            info.width +
            '×' +
            info.height +
            '  ' +
            (info.duration / 1000).toFixed(1) +
            's',
        )
      }
    }
    if (mode === 'record')
      await record(input, { project, grep, playwrightConfig }, async (file, id) =>
        visit(await open(file), id),
      )
    else if (mode === 'capture')
      await visit(
        await shoot(input, { fps: captureFps, jpegQuality, settle, mask, maskSensitive }, viewport),
      )
    else await visit(await open(input))
  })
}
program
  .command('studio')
  .description('Open the local editor server')
  .option('-p, --port <number>', 'HTTP port', Number, 3000)
  .option('--host <address>', 'bind address', '127.0.0.1')
  .action(({ port, host }) => studio(port, host))
program.parseAsync().catch((error) => {
  console.error('Take: ' + error.message)
  process.exitCode = 1
})

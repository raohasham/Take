#!/usr/bin/env node
import { studio } from './studio.js'
import { readFile, stat, mkdir, writeFile } from 'node:fs/promises'
import { basename, resolve, dirname } from 'node:path'
import { Command, Option } from 'commander'
import { settings, themes, aspectRatios } from './model.js'
import { record } from './record.js'
import { maxBytes, parseTrace, saveProject } from './trace.js'

const program = new Command()
  .name('take')
  .description('Make product videos from Playwright tests.')
  .version('0.1.0')
for (const mode of ['record', 'render']) {
  const run = mode === 'record'
  const command = program
    .command(mode)
    .argument(run ? '<spec>' : '<trace.zip>')
    .description(
      run
        ? 'Run a test in the current Playwright project, then export it'
        : 'Render a trace without re-running tests',
    )
    .option('-o, --output <path>', 'output file stem or path (default takes/<name>)')
    .addOption(
      new Option('-f, --format <type>', 'export format').choices(['mp4', 'gif', 'both', 'project']),
    )
    .option('-c, --config <json>', 'settings file saved in Take Studio')
    .option('--theme <name>', 'background: ' + Object.keys(themes).join(', ') + ' or #rrggbb')
    .addOption(new Option('--aspect <ratio>', 'output aspect ratio').choices([...aspectRatios]))
    .option('--size <pixels>', 'longest edge, 320–3840 (MP4 1280, GIF 800)', Number)
    .option('--fps <fps>', 'frames per second, 1–60 (MP4 30, GIF 12)', Number)
    .option('--speed <factor>', 'playback rate, 0.25–3', Number)
    .option('--zoom <factor>', 'auto zoom, 1–2.5 (1 disables)', Number)
    .option('--max-pause <seconds>', 'cap gaps between actions, 0 disables', Number)
    .option('--no-cursor', 'hide the cursor')
    .option('--no-ripple', 'hide the click rings')
    .option('--no-chrome', 'hide the browser bar')
  if (run)
    command
      .option('--project <project>', 'Playwright project')
      .option('-g, --grep <regex>', 'test name filter')
      .option('--playwright-config <file>', 'Playwright configuration path')
  command.action(async (input: string) => {
    const { size, fps, output, format, config, project, grep, playwrightConfig, ...overrides } =
      command.opts()
    for (const key of ['cursor', 'chrome', 'ripple'])
      if (command.getOptionValueSource(key) === 'default') delete overrides[key]
    const preset = settings({
      ...settings(config ? JSON.parse(await readFile(config, 'utf8')) : {}),
      ...overrides,
    })
    if (size !== undefined && !(Number.isInteger(size) && size >= 320 && size <= 3840))
      throw new Error('Size must be an integer between 320 and 3840')
    if (fps !== undefined && !(Number.isInteger(fps) && fps >= 1 && fps <= 60))
      throw new Error('FPS must be an integer between 1 and 60')
    const path = output ?? 'takes/' + basename(input).replace(/(\.(spec|test))?\.[^.]+$/, '')
    const ext = path.match(/\.(gif|mp4|zip)$/i)?.[1].toLowerCase()
    const type = format ?? (ext === 'zip' ? 'project' : ext) ?? 'mp4'
    const root = ext ? path.slice(0, -4) : path
    const seen = new Set<string>()
    async function visit(file: string, id = '') {
      if ((await stat(file)).size > maxBytes) throw new Error('Trace is larger than 128 MiB')
      const source = parseTrace(await readFile(file))
      const style = config ? preset : settings({ ...source.config, ...overrides })
      for (const kind of type === 'both' ? ['mp4', 'gif'] : [type]) {
        const out = resolve(root + (id ? '-' + id : '') + '.' + (kind === 'project' ? 'zip' : kind))
        if (seen.has(out))
          throw new Error('Duplicate output name. Narrow your selection with --grep.')
        seen.add(out)
        if (kind === 'project') {
          const zip = saveProject(source, style)
          await mkdir(dirname(out), { recursive: true })
          await writeFile(out, zip, { flag: 'wx' })
          console.log('✓ ' + out + '  Open this ZIP in Take Studio')
          continue
        }
        const { render } = await import('./render.js')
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
    if (run) await record(input, { project, grep, playwrightConfig }, visit)
    else await visit(input)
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

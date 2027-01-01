import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { join, relative, resolve, sep } from 'node:path'
import { tmpdir } from 'node:os'

export async function record(
  spec: string,
  filters: { project?: string; grep?: string; playwrightConfig?: string },
  visit: (path: string, id: string) => Promise<void>,
) {
  let cli: string
  try {
    cli = createRequire(resolve('package.json')).resolve('@playwright/test/cli')
  } catch {
    throw new Error('Run take record from a project with @playwright/test installed.')
  }
  const root = await mkdtemp(join(tmpdir(), 'take-'))
  try {
    const args = [
      cli,
      'test',
      '--trace',
      'on',
      '--workers',
      '1',
      '--retries',
      '0',
      '--output',
      root,
      '--reporter',
      'list',
    ]
    if (filters.project) args.push('--project', filters.project)
    if (filters.grep) args.push('--grep', filters.grep)
    if (filters.playwrightConfig) args.push('--config', filters.playwrightConfig)
    args.push('--', spec)
    const runner = spawn(process.execPath, args, { stdio: 'inherit' })
    const [code] = await once(runner, 'close')
    if (code !== 0) throw new Error('Playwright did not pass. No exports were made.')
    const found = (await readdir(root, { recursive: true }))
      .filter((f) => f.endsWith(sep + 'trace.zip'))
      .sort()
    if (!found.length)
      throw new Error(
        'No trace.zip was produced. Check your Playwright configuration and test filters.',
      )
    for (const f of found) {
      await visit(
        join(root, f),
        found.length === 1 ? '' : relative(root, join(root, f, '..')).replace(/[^\w.-]/g, '-'),
      )
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}

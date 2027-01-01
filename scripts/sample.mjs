import { readFile, writeFile } from 'node:fs/promises'
import { record } from '../dist/record.js'
import { defaults } from '../dist/model.js'
import { parseTrace, saveProject } from '../dist/trace.js'
await record('trip.spec.ts', {}, async (path) => {
  const source = parseTrace(await readFile(path))
  if (source.actions.length !== 4) throw new Error('Expected four itinerary actions')
  await writeFile('studio/public/roam.zip', saveProject(source, defaults))
})

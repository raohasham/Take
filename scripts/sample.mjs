// Only publish screen frames and normalized actions from the local Roam example.
import { readFile, writeFile } from 'node:fs/promises'
import { zipSync, strToU8 } from 'fflate'
import { record } from '../dist/record.js'
import { parseTrace } from '../dist/trace.js'

await record('trip.spec.ts', {}, async (path) => {
  const source = parseTrace(await readFile(path))
  const { width, height, frames, actions } = source
  if (actions.length !== 4) throw new Error('Expected four itinerary actions')
  const files = {}
  const events = frames.map(({ key, at }, i) => {
    const file = 'screencast/' + i + '.jpeg'
    files[file] = source.images.get(key)
    return { type: 'screencast-frame', pageId: 'roam', timestamp: at, file, width, height }
  })
  for (const [callId, { x, y, at }] of actions.entries()) {
    events.push(
      { type: 'before', method: 'click', callId, startTime: at },
      { type: 'input', callId, point: { x: x * width, y: y * height } },
    )
  }
  files['roam.trace'] = strToU8(events.map((e) => JSON.stringify(e)).join('\n'))
  await writeFile('studio/public/roam.zip', zipSync(files))
})

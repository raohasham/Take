import { readFile, writeFile } from 'node:fs/promises'
const notices = ['Third-party notices for Take Studio']
for (const dep of [
  '@fontsource-variable/inter',
  '@fontsource/ibm-plex-mono',
  'lucide-react',
  'fflate',
  'react',
  'react-dom',
  'scheduler',
  'mediabunny',
  'gifenc',
]) {
  const root = new URL('../node_modules/' + dep + '/', import.meta.url)
  const pkg = JSON.parse(await readFile(new URL('package.json', root), 'utf8'))
  const file = dep === 'gifenc' ? 'LICENSE.md' : 'LICENSE'
  const source =
    'https://registry.npmjs.org/' + dep + '/-/' + dep.split('/').at(-1) + '-' + pkg.version + '.tgz'
  notices.push(
    dep +
      ' ' +
      pkg.version +
      '\nSource: ' +
      source +
      '\n\n' +
      (await readFile(new URL(file, root), 'utf8')),
  )
}
await writeFile(new URL('../dist/studio/notices.txt', import.meta.url), notices.join('\n\n'))

import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.zip': 'application/zip',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.txt': 'text/plain; charset=utf-8',
}
export function studio(port: number, host: string) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid port')
  const server = createServer(async (req, res) => {
    const path = req.url?.split('?')[0]
    const name = path === '/' ? 'index.html' : (path?.slice(1) ?? '')
    const type = types[extname(name)]
    if (
      !type ||
      !/^(assets\/)?[\w.-]+$/.test(name) ||
      !['GET', 'HEAD'].includes(req.method ?? '')
    ) {
      res.writeHead(404).end()
      return
    }
    try {
      const body = await readFile(new URL('./studio/' + name, import.meta.url))
      res.writeHead(200, {
        'Content-Type': type,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-cache',
      })
      res.end(body)
    } catch {
      res.writeHead(404).end()
    }
  })
  server.on('error', (e) => {
    console.error('Take Studio: ' + e.message)
    process.exitCode = 1
  })
  server.listen(port, host, () => console.log('Take Studio  http://' + host + ':' + port))
}

import { parseTrace } from '../src/trace'

// Decompression and event decoding can block input on larger traces. Transfer
// image storage to the editor and release the original ZIP with this worker.
self.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
  try {
    const source = parseTrace(new Uint8Array(data))
    const transfer = [
      ...new Set(Array.from(source.images.values(), (image) => image.buffer as ArrayBuffer)),
    ]
    self.postMessage({ source }, { transfer })
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'Cannot read this trace.' })
  }
}

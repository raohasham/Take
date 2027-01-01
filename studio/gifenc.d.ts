declare module 'gifenc' {
  type Palette = number[][]
  export function quantize(data: Uint8ClampedArray, colors: number): Palette
  export function applyPalette(data: Uint8ClampedArray, p: Palette): Uint8Array
  export function GIFEncoder(): {
    writeFrame(
      frame: Uint8Array,
      w: number,
      h: number,
      config: { palette: Palette; delay: number },
    ): void
    finish(): void
    bytes(): Uint8Array<ArrayBuffer>
  }
}

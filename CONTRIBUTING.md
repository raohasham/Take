# Working on Take

Use Node.js 22.14+ with npm. Install FFmpeg with the H.264 encoder and the palette filters, plus FFprobe. Check `ffmpeg -encoders` for `libx264`.

```sh
npm ci
npx playwright install chromium
npm run check
npm test
npm run e2e
```

`npm ci` runs the prepare script to compile the CLI and bundle Studio. After editing the code, run `npm run build` again before running integration tests. You can point the tests at a compatible local Chromium executable with `CHROMIUM_PATH`.

## Development loop

- `npm run dev` starts the Vite editor with hot reload.
- `npm run studio` serves the built static editor on loopback.
- `npm run sample` records the bundled trip with the full-resolution API. Only run it when intentionally updating the sample. The binary archive includes capture timestamps.
- `npm run format` applies Prettier. Run `git diff --check` before submitting.
- `npm pack` builds an installable package in the current directory.

## Where changes belong

| Area                                          | Files                                          |
| --------------------------------------------- | ---------------------------------------------- |
| Trace decoding and saved projects             | `src/trace.ts`                                 |
| Timing, settings, camera and canvas rendering | `src/model.ts`, `src/paint.ts`                 |
| CLI, Playwright runner and FFmpeg             | `src/cli.ts`, `src/record.ts`, `src/render.ts` |
| Standalone Playwright capture                 | `src/capture.ts`                               |
| React editor and browser encoders             | `studio/`                                      |
| Unit and integration coverage                 | `tests/`, `e2e/`                               |

Keep the playback model shared between the browser and CLI. Add a regression test for changes to pacing, camera motion, trace compatibility or saved settings. Use synthetic inputs and avoid committing your own Playwright traces or test results.

The local example uses an original generated landscape. The editor bundles Inter, IBM Plex Mono, Lucide icons and client-side libraries. Their notices are distributed with the Studio build.

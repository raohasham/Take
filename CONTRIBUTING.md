# Working on Take

Use Node.js 22.14+ with npm. Install FFmpeg with libx264, libvpx-vp9 and the palette filters, plus FFprobe. Check `ffmpeg -encoders` for `libx264`.

```sh
npm ci
npx playwright install chromium
npm run verify
```

`npm ci` runs the prepare script to compile the CLI and bundle Studio. The local verification script rebuilds the CLI and editor, checks formatting and types, runs unit and browser tests, exercises real capture and recording flows, decodes the exports and creates an installable tarball. For faster iteration use `npm test` or rebuild with `npm run build` followed by `npm run e2e`. You can point the tests at a compatible local Chromium executable with `CHROMIUM_PATH`.

## Development loop

- `npm run dev` starts the Vite editor with hot reload.
- `npm run studio` serves the built static editor on loopback.
- `npm run sample` records all three projects with the full-resolution API. To refresh one project, use `npm run sample -- forma`, `metrics` or `roam`. Committed archives include timestamps, so run this only when intentionally refreshing them.
- `npm run showcase` renders the bundled projects at 1080p, records the local editor with Playwright and assembles `takes/Take.mp4`. Use `npm run showcase -- --reuse` to edit the titles or cuts using existing MP4 files. Review the output before copying it to `docs/Take.mp4`.
- `npm run format` applies Prettier. Run `git diff --check` before submitting.
- `npm pack` builds an installable package in the current directory.

## Where changes belong

| Area                                          | Files                                          |
| --------------------------------------------- | ---------------------------------------------- |
| Trace decoding and saved projects             | `src/trace.ts`                                 |
| Timing, settings, camera and canvas rendering | `src/model.ts`, `src/paint.ts`                 |
| CLI, Playwright runner and FFmpeg             | `src/cli.ts`, `src/record.ts`, `src/render.ts` |
| Standalone Playwright capture                 | `src/capture.ts`, `src/script.ts`              |
| React editor and browser encoders             | `studio/`                                      |
| Unit and integration coverage                 | `tests/`, `e2e/`                               |

Keep the playback model shared between the browser and CLI. Add a regression test for changes to pacing, camera motion, trace compatibility or saved settings. Use synthetic inputs and avoid committing your own Playwright traces or test results.

The example projects use generated headphone and landscape artwork and illustrative dashboard data. The editor bundles Inter, IBM Plex Mono, Lucide icons and client-side libraries. Their notices are distributed with the Studio build.

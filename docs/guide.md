# Recording guide

## Command line

Run `npx take` after installing the GitHub package in your project. In a checkout of this repository, use `node dist/cli.js` after `npm ci`. No npm registry release is required.

| Command                     | When to use it                                                                                |
| --------------------------- | --------------------------------------------------------------------------------------------- |
| `take studio`               | Serve the local editor on 127.0.0.1, port 3000. Change the port with `--port`.                |
| `take capture <script.mjs>` | Run a trusted script in Chromium and capture compositor frames at the full viewport size.     |
| `take record <spec>`        | Run the selected tests with the project's own Playwright configuration and export each trace. |
| `take render <zip>`         | Render a saved Take project or Playwright trace without running its application.              |
| `take inspect <zip>`        | Show dimensions, frame count, duration, and numbered shots. Use `--json` for structured data. |
| `take presets`              | List built-in looks. Add `--json` for the complete settings of each preset.                   |

Use `npx take capture --help` to browse the options by section. Studio binds to loopback by default. With `--host 0.0.0.0`, other devices on the network can reach the static editor.

### Select a recording

Run the command from your Playwright project. The runner uses the project's own installation, browsers, web server and fixtures. Use a trusted checkout and test accounts. Like any Playwright run, tests can make real changes in the target application.

```sh
npx take record tests/checkout.spec.ts --project chromium --grep "guest checkout$"
npx take record tests/signup.spec.ts --playwright-config e2e/playwright.config.ts --format project
```

Take sets one worker, no retries, the list reporter, a temporary output directory and tracing on. Playwright applies `--grep` to the full test title, including project and filename. If multiple tests or projects match, Take adds the Playwright result directory name to the output stem. Project dependencies can produce additional traces. The temporary directory is removed after the run. To debug failures separately, use `npx playwright test --trace on` and open a resulting ZIP.

### Export options

`capture`, `record` and `render` accept the same output and style flags. A saved project or capture script supplies the initial settings. A named preset replaces those settings and retains shot edits. A JSON file overrides individual settings, including the full `edits` map if present. Explicit flags apply last.

| Flag              | Purpose                                                                                                                                                   |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `-o, --output`    | File path or stem. Default is `takes/<name>`. An extension selects the format unless overridden.                                                          |
| `-f, --format`    | Choose `mp4` (default), `webm`, `gif`, `both` (MP4 and GIF), `png`, `srt`, `vtt` or `project` (editable ZIP).                                             |
| `--size`, `--fps` | Longest edge in pixels, 320–3840, and frame rate, 1–60. Video defaults to 1280 at 30 fps. GIF defaults to 800 at 12 fps. Dimensions round to even values. |
| `--quality`       | Video quality, `compact`, `balanced` (default) or `high`.                                                                                                 |
| `--at`            | PNG timestamp in seconds after edits. Defaults to the first frame.                                                                                        |
| `-c, --config`    | JSON settings path.                                                                                                                                       |
| `--preset`        | One of the six looks below.                                                                                                                               |

CLI video and GIF export require FFmpeg. MP4 and GIF use libx264. WebM uses libvpx-vp9. Set `FFMPEG_PATH` for a custom executable. Existing videos and GIFs are replaced only after successful encoding. Project exports refuse to overwrite ZIPs. PNG and project export work without FFmpeg.

### Pick a starting look

| Preset     | Result                                                         |
| ---------- | -------------------------------------------------------------- |
| `studio`   | Dusk gradient, light browser bar and smooth automatic zoom     |
| `graphite` | Dark bar on carbon, pale green click rings and gentle movement |
| `linen`    | Warm sand, no browser bar, dark dot cursor                     |
| `focus`    | Deeper zoom, glass bar and a longer hold for tutorials         |
| `clean`    | Source aspect ratio, edge-to-edge footage, no zoom or ripple   |
| `social`   | Portrait 4:5 layout with a ring cursor                         |

### Frame and pointer

| Flag                                              | Values                                                                                                                       |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `--aspect`                                        | `16:9`, `4:3`, `1:1`, `9:16`, `4:5`, `3:2`, `21:9` or `auto` for the source ratio                                            |
| `--theme`                                         | `dusk`, `tide`, `bloom`, `moss`, `iris`, `ember`, `slate`, `sand`, `carbon`, `lagoon`, `clay`, `paper` or a quoted hex color |
| `--padding`, `--shadow`                           | Outer margin per side, 0–30%, and shadow strength, 0–100%                                                                    |
| `--radius`, `--border`                            | Corner radius, 0–48, and border width, 0–6. Both scale from a 720 px short edge.                                             |
| `--bar-style`                                     | Browser bar in `light`, `dark` or `glass`                                                                                    |
| `--cursor-style`, `--cursor-size`                 | `arrow`, `dot` or `ring` at 0.5–2 times the standard size                                                                    |
| `--cursor-color`, `--ripple-color`                | Six-digit hex colors such as `'#afff7a'`                                                                                     |
| `--travel`, `--hide-idle`                         | Pointer travel time, 0.1–2.5 seconds, and idle time before fading, 0–10 seconds. Zero keeps the pointer visible.             |
| `--[no-]cursor`, `--[no-]ripple`, `--[no-]chrome` | Toggle each feature independently. For example, combine `--no-cursor --ripple` to show clicks alone.                         |

### Camera and timing

| Flag                                         | Values                                                                                                                 |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `--camera`                                   | `smart` joins nearby movements. `fit` limits zoom to preserve the whole window. `pulse` treats each action separately. |
| `--easing`                                   | Motion curve, `cinematic`, `smooth` or `linear`                                                                        |
| `--zoom`                                     | 1–2.5 times the fitted size. Default is 1.16. A value of 1 disables all zooms.                                         |
| `--zoom-in`, `--hold`, `--zoom-out`          | Ramp times of 0.1–2.5 seconds each, with a 0–5 second hold                                                             |
| `--shot-zoom N=factor`, `--caption "N=text"` | Repeat for individual shots. Numbers start at 1. Captions accept up to 90 characters.                                  |
| `--pacing`                                   | `guided` expands rapid actions and shortens waits. `original` keeps recorded event timing.                             |
| `--speed`, `--max-pause`                     | Playback rate, 0.25–3, and guided pause cap, 0–15 seconds. Set the cap to zero to preserve long waits.                 |
| `--start`, `--end`                           | Fractions of the paced timeline, from 0 to 1. Start must precede end.                                                  |
| `--lead-in`, `--lead-out`                    | Hold each cut frame for 0–10 seconds in the output.                                                                    |

First inspect the project, then use the displayed shot numbers. Trimming leaves the original numbers intact. In Studio, select a shot block to edit it. Use **Motion → Mode → Smart** for close-ups and **Focus point** to change the framing independently of the pointer. When the entire window fits, it stays centered.

```sh
npx take inspect checkout.zip
npx take render checkout.zip --preset focus --camera smart --quality high \
  --shot-zoom 1=1.12 --shot-zoom 2=1.5 --caption "2=Confirm the order" \
  --cursor-style ring --cursor-color '#bfff80' --lead-out 0.8 -o checkout.webm
```

## Reusable settings

Save a JSON file from the project title menu or write a partial configuration. Pass it to `--config` or choose **Load** at the bottom of any inspector tab.

```json
{
  "theme": "tide",
  "aspect": "16:9",
  "padding": 8,
  "radius": 16,
  "shadow": 55,
  "chrome": true,
  "cursor": true,
  "cursorSize": 1.1,
  "ripple": true,
  "zoom": 1.3,
  "edits": { "1": { "zoom": 1.5, "x": 0.75, "y": 0.33, "caption": "Confirm the order" } },
  "maxPause": 2,
  "speed": 1,
  "start": 0,
  "end": 1
}
```

The JSON `edits` keys are zero-based, so key `"1"` refers to CLI shot 2. Focus coordinates are fractions of the viewport, measured from the top left. The speed control beside the fullscreen button affects preview only. Change **Timing → Speed** to affect export.

## Full-resolution capture

For transitions, charts and fine text, use Chromium with Playwright 1.66 or later. The capture command records compositor frames while Playwright tracks the location and timing of interactions. The script runs as local JavaScript with your permissions. Only execute scripts you trust.

Save a script such as `walkthrough.mjs`. The default export receives a Playwright page. The optional `setup` function runs before recording. Use it to load the page and wait for any images and fonts to settle.

```js
export const viewport = { width: 1440, height: 900 }
export const style = { theme: 'sand', chrome: false, camera: 'fit' }

export async function setup(page) {
  await page.goto('http://localhost:5173/settings')
  await page.getByRole('button', { name: 'Save changes' }).waitFor()
}

export default async function run(page) {
  await page.getByRole('button', { name: 'Save changes' }).click()
  await page.getByText('Saved', { exact: true }).waitFor()
}
```

```sh
npx take capture walkthrough.mjs --viewport 1440x900 --capture-fps 30 \
  --jpeg-quality 94 --settle 600 -o settings.zip
npx take render settings.zip --size 1920 --quality high -o settings.mp4
```

The viewport defaults to 1440×900, with edges from 240 to 4096 px. The script can specify a viewport and the flag overrides it. Source capture defaults to 30 fps (1–60) at JPEG quality 94 (30–100). `--settle` keeps capturing after the final interaction for 450 ms by default (0–10000). Unchanged frames are deduplicated. Output `--fps` controls the final encoder independently.

### Node API

```js
import { writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { capture, parseTrace, render } from '@raohasham/take'

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const zip = await capture(
    page,
    async (page) => {
      await page.setContent('<button onclick="this.textContent=\'Saved\'">Save changes</button>')
      await page.getByRole('button', { name: 'Save changes' }).click()
      await page.getByText('Saved').waitFor()
    },
    { theme: 'iris' },
  )
  await writeFile('save.take.zip', zip)
  const clip = parseTrace(zip)
  await render(clip, clip.config, 'save.mp4', 1920, 30)
} finally {
  await browser.close()
}
```

Use a fresh browser context with video and tracing disabled. Keep the page open until capture completes. Wait for meaningful visible states after clicks, especially near the end. See the [storefront](../examples/forma.mjs), [analytics](../examples/metrics.mjs), [trip](../examples/roam.mjs) and [Studio](../examples/studio.mjs) scripts for complete flows.

## Local verification

From the repository root, run `npm run verify` with Chromium, FFmpeg and FFprobe installed. This builds both targets, checks types and formatting, runs the unit and browser tests, records a test, captures a standalone script, decodes MP4, WebM, GIF and PNG files, then packages the build in `takes/verified/`. To use system Chromium, set `CHROMIUM_PATH`. All steps run on the current computer.

## Limitations and troubleshooting

- **Missing frames.** Enable screenshots with `--trace on`. Take reads JPEG screencast frames from Playwright ZIPs. It chooses the page with the most frames and assumes a stable viewport. Multi-tab editing and capture of page audio are unsupported.
- **Motion.** Take interpolates the cursor between trace events with usable coordinates. Events without positions cannot trigger zooms. Page animation is limited by Playwright's sampling rate. The editor gives rapid actions a minimum duration and shortens the middle of long gaps, which can hide animation. Turn off the pause cap to retain longer sequences.
- **Large files.** The trace limit is 128 MiB, with up to 256 MiB of selected unpacked entries, 48 MiB per trace stream and 12 MiB per JPEG. Record shorter workflows if necessary. Only open traces from trusted sources.
- **Browser export.** Use a secure context such as localhost or HTTPS. MP4 requires H.264 and WebM requires VP9 via WebCodecs. If a codec is missing, try another format or render with the CLI. Studio keeps the output in memory and caps exports at 18,000 video frames or 600 GIF frames. Use the CLI for longer recordings.
- **Sharing.** Studio uses the current tab's memory. Save a project before reloading. Project files include original screenshot pixels beyond the trim boundaries. They omit the original trace's DOM, source files, requests and form values as metadata. Anything visible on screen can still appear in the project and video.

## Mask private fields during capture

```sh
npx take capture walkthrough.mjs --mask-sensitive --mask '.account-number' --mask '#profile-photo' -o private.zip
```

`--mask-sensitive` covers password, email and telephone inputs, common payment and sign-in autocomplete fields, and elements marked `data-private` or `data-take-mask`. Repeat `--mask` with standard CSS selectors for other elements. In the Node API pass `{ maskSensitive: true, mask: ['.account-number'] }` as the fourth argument to `capture`.

Take applies opaque CSS before recording the page, including new matches and navigations. It leaves the underlying values and actions intact. This is a visual aid. It cannot detect arbitrary text, canvas contents, shadow roots, conflicting page styles or unmarked fields. Use test data and inspect every frame before sharing. These options apply to `capture` only. They cannot remove information from an existing trace.

## Narration and subtitles

Edit the captions on the purple shot blocks. Studio's Export dialog offers SRT and WebVTT downloads when at least one caption is visible. The CLI uses the same timestamps for the on-screen captions and the subtitle tracks. Trimming, playback speed and lead-ins all affect cue times.

```sh
npx take render walkthrough.zip --caption "1=Choose a finish." -o walkthrough.srt
npx take render walkthrough.zip --caption "1=Choose a finish." -o walkthrough.vtt
npx take render walkthrough.zip --voiceover ./narration.wav -o walkthrough.webm
```

Use `--voiceover` for an existing local speech recording. It starts at time zero. Take pads short recordings with silence and cuts longer recordings at the video end. MP4 uses AAC and WebM uses Opus. Without a speech option video exports are silent. Audio is available in the CLI for video exports only.

For offline neural narration, install [Piper](https://github.com/OHF-Voice/piper1-gpl) 1.x separately. Use a local ONNX voice with its matching `.onnx.json` file and check the voice's terms. Set `PIPER_PATH` if the executable is outside your PATH. Take never downloads a model or sends captions to a service. This example uses the included storefront and [caption settings](../examples/styles/voice.json) from a repository checkout.

```sh
node dist/cli.js render studio/public/forma.zip -c examples/styles/voice.json \
  --narrate ./voices/en_US-ljspeech-high.onnx --size 1920 -o takes/voice.mp4
```

Speech starts at each captioned action. If a line cannot finish before the next spoken line or the end, Take stops before replacing your video. Shorten that line, reduce `--speed`, or extend the final shot with `--lead-out`. Voice files and recordings stay separate from project ZIPs.

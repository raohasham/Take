# Recording guide

## Command line

Run `npx take` after installing the GitHub package in your project. In a checkout of this repository, use `node dist/cli.js` after `npm ci`. No npm registry release is required.

| Command              | Input                                      | Result                                                                   |
| -------------------- | ------------------------------------------ | ------------------------------------------------------------------------ |
| `take record <spec>` | A Playwright file filter                   | Runs the matching tests and exports each recording                       |
| `take render <zip>`  | One Playwright trace or saved Take project | Exports the recording without launching the test app                     |
| `take studio`        | No input required                          | Serves the editor locally at `127.0.0.1:3000`. Set `--port` to change it |

### Select a recording

Run the command from your Playwright project. The runner uses the project's own installation, browsers, web server and fixtures. Use a trusted checkout and test accounts. Like any Playwright run, tests can make real changes in the target application.

```sh
npx take record tests/checkout.spec.ts --project chromium --grep "guest checkout$"
npx take record tests/signup.spec.ts --playwright-config e2e/playwright.config.ts --format project
```

Take sets one worker, no retries, the list reporter, a temporary output directory and tracing on. Playwright applies `--grep` to the full test title, including project and filename. If multiple tests or projects match, Take adds the Playwright result directory name to the output stem. Project dependencies can produce additional traces. The temporary directory is removed after the run. To debug failures separately, use `npx playwright test --trace on` and open a resulting ZIP.

### Export options

| Flag                                        | Default                            | Purpose                                                                                    |
| ------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------ |
| `-f, --format`                              | `mp4`                              | `mp4`, `gif`, `both` or `project`. The project option saves an editable ZIP without FFmpeg |
| `-o, --output`                              | `takes/<name>`                     | File path or stem. A recognized extension selects the format unless overridden             |
| `-c, --config`                              | Saved project settings or defaults | JSON style saved in Studio. Explicit flags override the file                               |
| `--size`                                    | 1280 for video, 800 for GIF        | Longest edge in pixels, 320–3840. Dimensions round to even values                          |
| `--fps`                                     | 30 for video, 12 for GIF           | 1–60. GIF timing uses hundredths of a second                                               |
| `--aspect`                                  | `16:9`                             | `16:9`, `4:3`, `1:1`, `9:16` or `auto` for the source ratio                                |
| `--theme`                                   | `dusk`                             | `dusk`, `tide`, `bloom`, `moss`, `iris`, `ember`, `slate`, `paper` or a quoted hex color   |
| `--zoom`                                    | 1.35                               | 1–2.5. Set to 1 to disable zoom                                                            |
| `--speed`                                   | 1                                  | Output playback speed, 0.25–3                                                              |
| `--max-pause`                               | 2.5                                | Cap seconds between actions, 0–15. Zero keeps long waits                                   |
| `--no-cursor`, `--no-ripple`, `--no-chrome` | All visible                        | Hide the pointer, click effect or browser bar                                              |

Existing video and GIF paths are replaced only after each file encodes successfully. Project exports refuse to overwrite ZIPs. For a custom FFmpeg executable, set `FFMPEG_PATH`.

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
  "maxPause": 2,
  "speed": 1,
  "start": 0,
  "end": 1
}
```

Padding is a percentage on each side of the fitted window (0–30). The corner radius uses pixels at a 720-pixel short edge (0–48), shadow strength is 0–100 and cursor size is 0.5–2. Trim points are fractions of the paced timeline. Settings travel with the project ZIP. The speed control beside the fullscreen button affects preview only. Change **Timing → Speed** to affect export.

## Full-resolution capture

Playwright often scales trace screenshots to about 800 pixels across. A larger output size alone cannot recover the lost detail. With Playwright 1.66+ and Chromium, use the JavaScript API in a standalone script to start the screencast at the page's viewport size before tracing begins.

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

Use a fresh browser context with video and tracing disabled. Keep the page open until capture completes. Wait for meaningful visible states after clicks, especially near the end. The [bundled trip](../scripts/sample.mjs) shows a longer example.

## GitHub Actions

Install Take as a development dependency and commit your lockfile. In a Playwright project configured to start its own test server, add a workflow like this. Adjust the test path and filter for your project. Only upload rendered media after checking the test uses public sample data.

```yaml
name: Product walkthrough
on:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
jobs:
  render:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          persist-credentials: false
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - run: npx playwright install --with-deps chromium
      - run: sudo apt-get update && sudo apt-get install -y ffmpeg
      - run: npx take record tests/checkout.spec.ts --format both -o takes/checkout
      - uses: actions/upload-artifact@v4
        with:
          name: checkout
          path: |
            takes/*.mp4
            takes/*.gif
          if-no-files-found: error
```

This repository's [verification workflow](../.github/workflows/check.yml) also runs tests and decodes the two exports. Artifacts are attached to the run. Changing the README or publishing a release remains a separate decision.

## Limitations and troubleshooting

- **Missing frames.** Enable screenshots with `--trace on`. Take reads JPEG screencast frames from Playwright ZIPs. It chooses the page with the most frames and assumes a stable viewport. Multi-tab editing and audio are unsupported.
- **Motion.** Take interpolates the cursor between trace events with usable coordinates. Events without positions cannot trigger zooms. Page animation is limited by Playwright's sampling rate. The editor gives rapid actions a minimum duration and shortens the middle of long gaps, which can hide animation. Turn off the pause cap to retain longer sequences.
- **Large files.** The trace limit is 128 MiB, with up to 256 MiB of selected unpacked entries, 48 MiB per trace stream and 12 MiB per JPEG. Record shorter workflows if necessary. Only open traces from trusted sources.
- **Browser export.** Use a secure context such as localhost or HTTPS. MP4 requires an H.264 WebCodecs encoder. If your browser lacks one, choose GIF or render with the CLI. Studio keeps the output in memory and caps exports at 18,000 video frames or 600 GIF frames. Use the CLI for longer recordings.
- **Sharing.** Studio uses the current tab's memory. Save a project before reloading. Project files include original screenshot pixels beyond the trim boundaries. They omit the original trace's DOM, source files, requests and form values as metadata. Anything visible on screen can still appear in the project and video.

# Take

**Turn a Playwright test into a product video.** Record a workflow once, choose a style, then rebuild your MP4 or GIF whenever your UI changes.

![Take Studio editing a Playwright walkthrough with four automatic zooms](docs/studio.png)

[Watch the result](#see-the-output) · [CLI options](docs/guide.md#command-line) · [Full-resolution capture](docs/guide.md#full-resolution-capture) · [GitHub Actions](docs/guide.md#github-actions)

## Record your first video

In a project with `@playwright/test` and a working browser, install Take from GitHub. Use Node.js 22.14+ and FFmpeg with `libx264`. Replace the test path with your own.

```sh
npm install -D github:raohasham/Take
npx take record tests/checkout.spec.ts --format both
```

Take runs your test, follows the pointer, highlights clicks, shortens long waits and writes an MP4 and a looping GIF to `takes/`. Multiple tests get separate files. If the test run fails, Take stops before rendering.

## Try the editor

```sh
npx take studio
```

Open [localhost:3000](http://127.0.0.1:3000) in a current desktop Chrome or Edge. The editor starts with an [example trip](examples/trip.spec.ts). Press **Space** to play, select a purple block to jump to a zoom, or try a different background. Studio processes the trace and encodes the video in your browser. It works without FFmpeg.

To edit your own test, generate a project ZIP and drop it into Studio. You can also open an existing Playwright `trace.zip` with screenshots.

```sh
npx take record tests/checkout.spec.ts --format project
```

- **Save project** in the title menu keeps your footage and edits together.
- **Save settings** gives you a small JSON file to reuse on other recordings.
- **Export** downloads the finished video or GIF.

## See the output

![A Playwright test opens a Dolomites itinerary, inspects the second day and saves the trip](docs/take.gif)

The example uses [full-resolution capture](scripts/sample.mjs). To render it from the repository without a browser, run the following with FFmpeg installed.

```sh
git clone https://github.com/raohasham/Take.git
cd Take
npm ci
node dist/cli.js render studio/public/roam.zip -o takes/trip.mp4
```

## Keep recordings current

Save the style from Studio as `take.json`, then use it locally or in [CI](docs/guide.md#github-actions).

```sh
npx take record tests/checkout.spec.ts -g "guest checkout" --config take.json -o takes/guest.mp4
npx take render test-results/checkout/trace.zip --theme tide --size 640 -o takes/guest.gif
```

### Before sharing

Record with sample data. Playwright traces may contain credentials, network traffic and source files. Take project ZIPs keep the screen frames and pointer positions, including frames outside the trim. Review the final video before sharing it.

Take focuses on a single, fixed-size browser page. Standard traces contain sampled screenshots, so very fast transitions can be missing. For sharper source frames see [the capture API](docs/guide.md#full-resolution-capture). Exports are silent.

[Usage and troubleshooting](docs/guide.md) · [Development](CONTRIBUTING.md) · [Issues](https://github.com/raohasham/Take/issues)

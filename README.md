# Take

**Turn a Playwright flow into a product video.** Record a real browser interaction, edit its camera moves and captions, then run the same script again when your UI changes.

[Watch the showcase](https://raw.githubusercontent.com/raohasham/Take/main/docs/Take.mp4) · [Example scripts](examples) · [CLI reference](docs/guide.md#command-line) · [Contributing](CONTRIBUTING.md)

![Take Studio with a headphone storefront, five editable shots and the frame controls](docs/studio.png)

## Try it in two commands

Use Node.js 22.14 or later and npm. The package installs directly from GitHub.

```sh
npm install -D github:raohasham/Take
npx take studio
```

Open [localhost:3000](http://127.0.0.1:3000) in Chrome or Edge. Press **Space** to play. Click a purple shot on the timeline, type a caption, then choose **Export**. Studio runs locally and includes three editable projects. You can try them without installing a browser driver or FFmpeg.

| [Forma · Storefront](examples/forma.mjs)                                          | [Orbit · Analytics](examples/metrics.mjs)                                           | [Roam · Travel](examples/roam.mjs)                                           |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| [![Orange wireless headphones](studio/public/forma.jpg)](studio/public/forma.zip) | [![Revenue comparison chart](studio/public/metrics.jpg)](studio/public/metrics.zip) | [![The Dolomites at sunset](studio/public/roam.jpg)](studio/public/roam.zip) |
| Change finishes and add to bag                                                    | Compare revenue and inspect a peak                                                  | Choose a day and save an itinerary                                           |

## Make your own walkthrough

### Capture a new flow

For smooth transitions and small text, use full-resolution capture. This records the bundled storefront offline with Playwright 1.66 or later.

```sh
npm install -D @playwright/test
npx playwright install chromium
npx take capture node_modules/@raohasham/take/examples/forma.mjs -o takes/intro.zip
```

Drop `takes/intro.zip` into Studio. To record your app, point the same command at [your own script](docs/guide.md#full-resolution-capture). Use the optional `setup` function to load your page and wait for fonts or data before recording starts.

### Use a test you already have

```sh
npx take record tests/checkout.spec.ts --grep "guest checkout" -o takes/checkout.zip
```

Take runs the selected tests with your Playwright configuration. Each passing run produces one project per matching trace. Standard Playwright traces use sampled screenshots and can miss fast animations. If you already have a `trace.zip` with screenshots, open it directly in Studio or use `take render`.

### Export and repeat

Studio exports MP4, WebM, GIF and PNG in the browser. The CLI uses FFmpeg for video and GIF. Run `inspect` to find shot numbers, then style the result from your terminal.

```sh
npx take inspect takes/intro.zip
npx take render takes/intro.zip --size 1920 --quality high \
  --camera smart --shot-zoom 1=1.32 --caption "1=Choose a finish" -o takes/intro.mp4
npx take render takes/intro.zip --at 1 --size 1280 -o takes/cover.png
```

Save a **project** from the Studio title menu to keep the frames and edits together. Save **settings** as JSON to apply the same edit to a new recording with `--config`.

## See a full export

![A Playwright script selects three headphone finishes, opens the shopping bag and returns to the storefront](docs/take.gif)

Rebuild this GIF from the checked-in recording with Node.js and FFmpeg.

```sh
git clone https://github.com/raohasham/Take.git
cd Take
npm ci
node dist/cli.js render studio/public/forma.zip --size 800 --fps 15 -o takes/forma.gif
```

## Before sharing

Use test data. Playwright traces can contain credentials, source files and network traffic. Take project ZIPs keep every original screen frame, including trimmed material. Review the final export before posting. Take currently handles one fixed-size page and produces silent clips.

[All flags and presets](docs/guide.md) · [Capture API](docs/guide.md#full-resolution-capture) · [Local verification](docs/guide.md#local-verification) · [Issues](https://github.com/raohasham/Take/issues)

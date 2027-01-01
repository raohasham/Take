# Take

Turn Playwright tests into product videos and GIFs. Take runs locally on Node.js 22.14+ with FFmpeg.

## Working on Take

Install dependencies with `npm ci`. The TypeScript CLI and shared playback code live in `src/`, the React editor in `studio/`, and the browser scenarios in `examples/`. Use `npm run build` to compile both targets. Install the sample browser with `npx playwright install chromium` or set `CHROMIUM_PATH` to an existing Chromium executable.

Keep traces out of Git. They can contain private network traffic, source code and session data.

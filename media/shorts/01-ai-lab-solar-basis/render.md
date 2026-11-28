# Render and publish guide: Short 01

Files: `scenes.html` (animation), `subtitles_ko.srt`, `subtitles_en.srt`, `storyboard.md`, `cues.json`. Duration 44 s (`window.DURATION`).

## scenes.html controls
- Plays automatically and loops. Scales to fit the browser window.
- `?scene=N` (1-10): jump to the start of scene N and keep playing.
- `?t=SECONDS`: freeze at that time (one deterministic frame).
- `&en=1`: also show the English line under the Korean one.
- Console: `window.freeze(t)` stops the clock and renders time t (use this for frame capture); `window.setTime(t)` renders without stopping.
- Subtitles are burned in by the page. The .srt files are for caption upload only; do not enable captions on top of a burned-in render.

## Option A: Playwright frames + ffmpeg (recommended, exact timing)
Prereqs on Windows: Node 18+, `npm i playwright`, `npx playwright install chromium`, ffmpeg on PATH (`winget install Gyan.FFmpeg`).

Save as `render_frames.js` in this folder:

```js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const lang = process.argv[2] === 'en' ? '?en=1' : '';
  const out = path.join(__dirname, 'frames' + (lang ? '_en' : ''));
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await page.goto('file:///' + path.join(__dirname, 'scenes.html').replace(/\\/g, '/') + lang);
  const fps = 30, total = 44 * fps;
  for (let i = 0; i < total; i++) {
    await page.evaluate(t => window.freeze(t), i / fps);
    await page.screenshot({ path: path.join(out, 'f' + String(i).padStart(4, '0') + '.png') });
  }
  await browser.close();
})();
```

Run (PowerShell, from this folder):
```
node render_frames.js
node render_frames.js en
ffmpeg -y -framerate 30 -i frames\f%04d.png -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -movflags +faststart short01_ko.mp4
ffmpeg -y -framerate 30 -i frames_en\f%04d.png -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -movflags +faststart short01_ko_en.mp4
```
1,320 PNGs at 1080x1920 take roughly 1-2 GB; delete `frames*` after encoding. No audio by default. To add music you have rights to: add `-i music.mp3 -shortest -c:a aac -b:a 192k`.

Check: `ffprobe -v error -show_entries stream=width,height,r_frame_rate,duration -of default=nw=1 short01_ko.mp4` should show 1080x1920, 30/1, about 44 s.

## Option B: OBS (quick, less exact)
1. Open `scenes.html` in Chrome in a 1080x1920 viewport (DevTools device toolbar, custom size, 100% zoom).
2. OBS: Settings > Video, Base and Output 1080x1920, 30 fps. Add a Window Capture of that tab and crop to the page.
3. Reload the page (starts at t=0), record 45 s, then trim to 44 s (ffmpeg `-t 44`).
Retakes: open `?scene=N` and record just that scene.

## Publish checklist (Harrison approves first; nothing has been uploaded or posted)
- [ ] Numbers re-checked against `data/exports/12m_BUZI_GRYH_vs_HB_WEST/summary.json`: solar-weighted basis BUZI -3.72 and GRYH +1.69 $/MWh; impacts -$998,022 and +$453,086; gap $1,451,109 (hook shows ~$1.45M); 35,036 of 35,040 intervals. If the export is re-run and values change, update `scenes.html`, the SRTs and `storyboard.md`.
- [ ] Counts re-checked against `data/geo/MATCHING_REPORT.md`: 95 nodes, 49 plant points (38 high + 11 medium), 11 county centroids, 35 unmapped. Agent count matches the CLAUDE.md team table (director + 8 agents, GPT backup desk).
- [ ] Scene 9 QA claim checked against `.claude/agents/qa.md` and DEVLOG Episode 2 (35,036/35,036 intervals x 3 points, 0 mismatches).
- [ ] Caveats visible in the video and repeated in the caption: historical window 2025-11-28 to 2026-11-27 (not a forecast, not a curtailment estimate); hypothetical clear-sky-v1 100 MW profile, not a real plant's output; plant location is an EIA-860M proxy and the scene 8 map is schematic, not real coordinates.
- [ ] No employer-confidential information, no client or consultant names or real report content (scene 2 uses the placeholder "$ ??.?/MWh").
- [ ] MIT: the video uses the text "MIT DMD" only, no logo, seal or course material, and the footer says it is not an official MIT product. Check MIT name/logo use guidelines and the course's AI/disclosure rules before publishing; remove the mention if unsure.
- [ ] ERCOT and EIA named as data sources only, no logos.
- [ ] Watched once on a phone muted: subtitles sit above the bottom ~300 px where Shorts/LinkedIn UI overlays.
- [ ] Upload KO and EN .srt as caption tracks (YouTube), or use the `short01_ko_en.mp4` render for LinkedIn.
- [ ] Harrison explicitly approves the final video, title and caption text, then posts manually.

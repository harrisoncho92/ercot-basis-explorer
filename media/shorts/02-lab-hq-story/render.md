# Render and publish guide: Short 02 "The Lab HQ"

Files: `scenes.html` (single canvas animation, no external assets, no network), `storyboard.md`, `cues.json`, `subtitles_ko.srt`, `subtitles_en.srt`, `contact_sheet.png` (10 frames: 1.2, 6.8, 9.5, 13.9, 16.9, 23.6, 30.8, 34.9, 44.5, 49.6 s). Duration 53 s (`window.DURATION`). v1 is untouched in `../01-ai-lab-solar-basis/`.

## scenes.html controls
- Auto-plays and loops, scaled to fit the window.
- `?t=SECONDS` freezes one deterministic frame. `?scene=N` (1-8) starts playing at beat N.
- `&en=1` adds an English caption strip (for a LinkedIn cut). Korean speech bubbles are always burned in.
- Console: `window.freeze(t)` stops the clock and renders time t (use it for frame capture), `window.setTime(t)` renders without stopping, `window.play(from)` resumes.
- All motion is a pure function of t (seeded random), so frame-by-frame capture matches real-time playback.
- Fonts: Malgun Gothic (Korean) and Arial Black (sound effects), both standard on Windows. On macOS/Linux the fallbacks are Apple SD Gothic Neo or Noto Sans KR. Render on Windows for the intended look.

## Option A: Playwright frames + ffmpeg (exact timing)
Prereqs: Node 18+, `npm i playwright`, `npx playwright install chromium`, ffmpeg on PATH (`winget install Gyan.FFmpeg`).

`render_frames.js` (put it in this folder):
```js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const en = process.argv[2] === 'en';
  const out = path.join(__dirname, en ? 'frames_en' : 'frames');
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await page.goto('file:///' + path.join(__dirname, 'scenes.html').replace(/\\/g, '/') + '?t=0' + (en ? '&en=1' : ''));
  const fps = 30, total = 53 * fps;
  for (let i = 0; i < total; i++) {
    await page.evaluate(t => window.freeze(t), i / fps);
    await page.screenshot({ path: path.join(out, 'f' + String(i).padStart(4, '0') + '.png') });
  }
  await browser.close();
})();
```
Run (PowerShell, in this folder):
```
node render_frames.js
node render_frames.js en
ffmpeg -y -framerate 30 -i frames\f%04d.png -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -movflags +faststart short02_ko.mp4
ffmpeg -y -framerate 30 -i frames_en\f%04d.png -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -movflags +faststart short02_ko_en.mp4
```
1,590 PNGs per language. Delete `frames*` after encoding. To add music you have rights to: `-i music.mp3 -shortest -c:a aac -b:a 192k`. A pop or ding SFX track timed to the cues in `cues.json` would help a lot (DING at 0.78 s and 47.25 s, WHOOSH 13.45 s, FULL 23.0 s, stamp 30.0 s, SHIP 38.0 s, $1.45M pop 43.0 s).

Check: `ffprobe -v error -show_entries stream=width,height,r_frame_rate,duration -of default=nw=1 short02_ko.mp4` should print 1080x1920, 30/1, about 53 s.

## Option B: OBS screen capture
Open `scenes.html` in a 1080x1920 Chrome viewport (DevTools device toolbar, 100%), set OBS to 1080x1920 at 30 fps, reload, record 54 s, then trim with `ffmpeg -t 53`.

## Publish checklist (nothing has been uploaded or posted)
- [ ] 12-month QA sign-off confirmed (see storyboard flag 1). Numbers on screen match `data/exports/12m_BUZI_GRYH_vs_HB_WEST/summary.json`: BUZI −$998,022 (−$3.72/MWh), GRYH +$453,086 (+$1.69/MWh), gap $1,451,109 shown as ~$1.45M, 35,036/35,040 intervals, window 2025-11-28 to 2026-11-27. If the export is re-run, update `scenes.html`, the SRTs and `storyboard.md`.
- [ ] Map counts match `data/geo/MATCHING_REPORT.md`: 95 = 49 plant points + 11 county centroids + 35 unmapped. Pins use `data/geo/node_locations.csv` coordinates.
- [ ] QA stamp footer still reads "원본 7일치 672/672 구간 × 3개 지점" unless a newer QA pass replaces it.
- [ ] Caveats visible (badge in every scene, footer in beat 7) and repeated in the caption: hypothetical clear-sky 100 MW profile, historical window, not a forecast or curtailment estimate.
- [ ] "MIT DMD" is text only with no logo. Check MIT name-use and course rules, or remove the chalkboard header.
- [ ] ERCOT and EIA appear as names only, no logos. No employer or client information.
- [ ] Watched muted on a phone: bubbles stay readable, and nothing critical sits in the bottom ~300 px or the right-edge action rail.
- [ ] Upload `subtitles_en.srt` as an English caption track on YouTube. Do not upload the KO .srt on top of the burned-in Korean bubbles unless a clean (no-bubble) cut is made.
- [ ] Harrison explicitly approves the final video, title and caption, then posts it himself.

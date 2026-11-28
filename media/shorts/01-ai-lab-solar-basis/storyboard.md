# Short 01: "I built an AI research lab to answer one solar question"

Format: 9:16, 1080x1920, 30 fps, 44 s. Hook in first 2 s. One number per scene. Korean subtitles burned in; English line optional (`?en=1`). The "HYPOTHETICAL 100 MW" badge stays on screen the whole time.

Source abbreviations (paths relative to the project root):
SUMMARY = `data/exports/12m_BUZI_GRYH_vs_HB_WEST/summary.json`, DEVLOG = `media/DEVLOG.md`, MATCH = `data/geo/MATCHING_REPORT.md`.

| # | Time | On-screen visual | KO subtitle | EN subtitle | Number and source |
|---|---|---|---|---|---|
| 1 | 0-3 s | HOOK. "SAME SUN. SAME 100 MW." then a big counter counts up to **$1.45M**, "per year, between two nodes in West Texas"; red pin BUZI and green pin GRYH joined by a dashed line | 같은 100MW 태양광, 노드만 달라도 연 약 $1.45M 차이 | Same 100 MW solar plant. Two nodes. ~$1.45M a year apart. | $1.45M = $1,451,109 rounded. SUMMARY `window.BUZI_SLR_RN.basis_impact_usd` (-998,022.30) and `window.GRYH_SLR_RN.basis_impact_usd` (+453,086.37); gap = 998,022.30 + 453,086.37 = 1,451,108.67 |
| 2 | 3-7 s | Three consultant-report pages drop in showing "$ ??.?/MWh" (placeholder); pixel figure copies a number into an Excel box ("copy ... paste") | 저는 컨설팅 보고서 숫자를 옮겨 적던 개발자였습니다 | I used to copy numbers from consultant reports. | No number. Story premise from `.claude/agents/youtuber.md`; Harrison confirms the wording is true |
| 3 | 7-11 s | "MIT DMD / Linear Programming": feasible-region chart, binding constraint turns red, optimum dot, then "shadow price = LMP" | MIT DMD에서 LP와 쉐도우 프라이스를 배웠고 | Then MIT DMD taught me LP and shadow prices. | No number. DEVLOG Episode 0 (DMD LP <-> power markets, shadow price = LMP). Footer: concept illustration, not an official MIT product |
| 4 | 11-16 s | Pixel office: 9 desks pop in (Director, Data, Modeller, QA, Engineer, GIS, Designer, PM, YouTuber), gold packets fly between desks; footer "+ GPT backup desk (rate-limit fallback)" | 그래서 AI 연구소를 만들었습니다 소장 + 에이전트 8명 | So I built an AI lab: a director and 8 agents. | "8 agents" = CLAUDE.md team table (modeller, data-scientist, qa, engineer, designer, pm, gis-engineer, youtuber); GPT backup = DEVLOG Episode 4 |
| 5 | 16-20 s | Grid of 15-min price tiles lights up; counter runs to **35,036** "intervals used (of 35,040)" | 진짜 ERCOT 데이터 12개월, 15분 단위 | Real ERCOT data: 12 months, 15-minute prices. | SUMMARY `meta.intervals_common` = 35036, `meta.intervals_expected` = 35040; window 2025-11-28 to 2026-11-27 (`meta.window_operating_days`); source NP6-905-CD (`meta.price`) |
| 6 | 20-26 s | Bars vs HB_WEST: red BUZI **-$998K** (-$3.72/MWh), green GRYH **+$453K** (+$1.69/MWh); "solar-weighted basis" | 서부 텍사스 두 노드 BUZI -$998K / GRYH +$453K | Two West Texas nodes: BUZI -$998K / GRYH +$453K | SUMMARY `window.*.solar_weighted_basis` (-3.7192, +1.6884) and `basis_impact_usd` (-998,022; +453,086). Profile `meta.profile_id` = clear-sky-v1, `profile_ac_mw` = 100 |
| 7 | 26-29 s | Counter to **$1,451,109** "LOCATION GAP per year"; "$998,022 + $453,086" | 차이: $1,451,109 / 년 | The gap: $1,451,109 a year | Same as scene 1 (sum of the two absolute impacts) |
| 8 | 29-34 s | Schematic Texas outline, 95 dots appear: green 49 plant points, yellow 11 county centroids, gray 35 unmapped. Layout is schematic, labelled "NOT real coordinates" | 태양광 노드 95개를 지도에 올렸습니다 | I put 95 solar nodes on a map. | MATCH "Counts": 95 total; 38 high + 11 medium = 49 plant points; 11 county centroids; 35 unmapped. Real map coordinates are EIA-860M plant locations (proxy) |
| 9 | 34-39 s | QA auditor figure; "src/ code" box blocked by red frame and X; "raw ERCOT zips" box open; "own recompute", "35,036/35,036 intervals matched (12 months) -> PASS" | 검수 AI는 자기가 검수하는 코드를 읽을 수 없습니다 | My QA auditor can't read the code it audits. | DEVLOG Episode 2: 35,036/35,036 intervals x 3 points, 0 mismatches (first QA pass, 7-day window). CLAUDE.md team table: qa "never reads src/ before writing its own recompute" |
| 10 | 39-44 s | CTA: "NEXT QUESTION / POI? / or HUB?", "comment which to compare", blinking arrow | 다음엔 어떤 POI / 허브를 비교할까요? | Which POI or hub should I compare next? | No number |

## Notes
- Scene 9 wording: the QA agent is told not to read `src/` before writing its own recompute. Check `.claude/agents/qa.md`; soften "can't read" to "isn't allowed to read it first" if the hook overstates.
- The "~" in scene 1 is deliberate: $1.45M is rounded from $1,451,109, shown exactly in scene 7.
- Scene 5 shows the 12-month window; the 35,036/35,036 QA figure in scene 9 is from the earlier 7-day pull (DEVLOG Episode 2), not the 12-month export.
- Footers in scenes.html carry the caveats: historical, hypothetical clear-sky profile, plant location proxy, not a forecast or curtailment estimate.
- Suggested title: "I built an AI research lab to answer one solar question #shorts". The caption must restate the caveats.

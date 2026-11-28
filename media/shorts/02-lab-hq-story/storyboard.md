# Short 02: "The Lab HQ" (episode 1: the solar order)

v2 of Short 01, rebuilt after Harrison's note: "Too informational. Make it feel like an animation, like HQ in Inside Out." The lab agents are blob characters working in a control room. An order drops from above, the crew talks over each other, and each step has its own scene and transition.

Format: 9:16, 1080x1920, 30 fps, **53 s**. The hook lands in the first 1.2 s (orb drops, DING, question bubble). Korean dialogue is burned in as speech bubbles (dialogue 44-80 px). English is in `subtitles_en.srt`, and `?en=1` adds an English strip. A "가상 100MW 태양광 프로필" (hypothetical 100 MW solar profile) badge stays on screen until the final black card. No audio track, so sound effects are drawn as comic text (DING!, WHOOSH!, 꽉!, 쾅!, SHIP!).

## Cast (colors match lab/monitor.html)
| Character | Color | Trait on screen |
|---|---|---|
| Director (소장) | gold #f2c14e | captain's cap, stands at the big console, battery runs out in beat 6 |
| Data (데이터) | blue #4e8ff2 | hoodie, sprints through the ERCOT door |
| Modeller (모델러) | purple #9b6cf2 | glasses, chalk, LP on a chalkboard |
| QA | red #e8505b | blindfold, magnifier, calculator; never looks at code |
| Engineer (엔지니어) | green #3ddc84 | hard hat, hammer, laptop |
| GIS | teal #2ec4c4 | carries a globe, pins the map |
| Designer (디자이너) | pink #f27bb5 | beret, paint palette, giant brush |
| PM | grey #b9bcc8 | clipboard and tie, asks "누구를 위한 거죠?" |
| YouTuber (유튜버) | orange #f28c38 | backwards cap, camera with a blinking REC light |
| GPT Backup (GPT 백업) | green #10a37f | nightcap, asleep on a beanbag, wakes when the Director's battery dies |

## Beats
Sources (paths relative to project root): SUMMARY = `data/exports/12m_BUZI_GRYH_vs_HB_WEST/summary.json`, MATCH = `data/geo/MATCHING_REPORT.md`, LOC = `data/geo/node_locations.csv`, DEVLOG = `media/DEVLOG.md`.

| # | Time | Scene and camera | Dialogue (KO bubble / EN srt) | Numbers and source |
|---|---|---|---|---|
| 1 | 0.0-5.6 | HQ, tight on the orb tube. A gold memory orb drops down the glass tube into the console (0.3-0.8 s), **DING!**, the crew jumps with "!" marks, then the orb floats up showing a solar panel. Camera pulls back to the full HQ (window looking out on a solar farm, memory-orb shelves, ERCOT door, console). | Harrison (from the orb): 같은 태양광인데 어디가 돈이 더 돼? / Same solar... so where does it earn more? | none |
| 2 | 5.6-12.4 | Push in on the Director. Then pull back with camera shake: everyone talks at once in overlapping bubbles, plus "웅성웅성". Director raises a hand and decides. | Director: 그래서 우리가 뭘 해야 하죠? · PM: 누구를 위한 거죠? · Modeller: DMD에서 배운 LP잖아? 그게 바로 LMP야! · Data: 데이터부터! · Designer: 예쁘게! · Engineer: 배포는 나! · YouTuber: 이거 찍어야 돼 · Director: 태양광 개발자를 위해. 원본 가격부터! | "MIT DMD" not shown here, only "DMD" in dialogue |
| 3 | 12.4-19.6 | Data sprints to the red ERCOT door, the camera chases, the door swings open, **WHOOSH!**, white flash. Inside the vault, a storm of price tiles swirls while Data runs around, and the tiles settle into a 12-month grid with 4 dashed empty slots. A counter runs to **35,036 / 35,040 구간**. Flash back to HQ: Data comes out carrying three "RT SPP" boxes. | Data: ERCOT 다녀올게요! … 35,036구간 확보! 빈 4칸은 0으로 안 채워요 | 35,036 = SUMMARY `meta.intervals_common`; 35,040 = `meta.intervals_expected`; 4 missing HB_WEST intervals = DEVLOG Ep. 3 / docs/STATUS.md. Footer: tiles are an illustration, the count is real coverage. |
| T | 19.2-20.05 | **Transition card** (purple diagonal wipe): the Director pops in. | Director: 가격은 왜 갈라지지? / Why do prices split? | none |
| 4 | 19.6-27.4 | Chalkboard. Header "MIT DMD에서 배운 LP" (text only, no logo). LP lines chalk in: min 발전 비용 / s.t. 공급 = 수요 / 선로 흐름 ≤ 한계. Two-bus sketch: West node (sun) to hub side (city), with flow dots and a capacity meter that fills to 100%. Line glows red, **FULL** stamp, **꽉!**, the constraint is circled "묶임! (binding)". West price ↓ (blue), hub side ↑ (orange). Then the chalk reads "basis = 노드 가격 − 허브 가격 → 선로 제약의 그림자 가격". | Modeller: 송전선이 꽉 차면... … 서쪽 가격이 떨어져. 이게 basis야! | No numbers. Footer: concept illustration (2-bus example), not official MIT material. |
| T | 27.0-27.85 | **Transition card** (red wipe). | Director: 근데 이거 맞아? / But is it right? | none |
| 5 | 27.4-32.6 | QA desk under a spotlight. Left: "src/ 코드" folder with a red no-entry sign. Right: "ERCOT 원본 zip" boxes streaming data into QA's calculator. QA is blindfolded. Rubber stamp slams: **불일치 0 / 0 MISMATCHES**, **쾅!** | QA: 코드는 안 봐요. 원본으로 다시 계산! | DEVLOG Ep. 2: QA recompute from raw zips, 672/672 intervals × 3 points, 0 mismatches (7-day sample). The footer states this scope. `.claude/agents/qa.md`: writes its recompute without reading src/ first. |
| T | 32.2-33.05 | **Transition card** (teal wipe). | Director: 이제 보여주자! / Now let's show it! | none |
| 6a | 32.6-35.4 | GIS map: simplified Texas outline. 60 pins drop in at their real lon/lat (teal = EIA-860M plant point, yellow = county centroid). A tray holds 35 grey "위치 근거 없음" dots that are not drawn on the map. Counter climbs to **95 태양광 노드**. | GIS: 태양광 노드 95개, 근거 있는 곳만 핀! | MATCH: 95 total = 49 plant points (38 high + 11 medium) + 11 county centroids + 35 unmapped. Pin coordinates come from LOC (rounded to 0.01°). Footer: the Texas outline is simplified. |
| 6b | 35.4-37.0 | Pink slide wipe. The Designer paints a browser mockup row by row with a giant brush: "같은 허브, 다른 노드 / ERCOT 태양광 basis 탐색기" with blue/orange bars. **슥슥** | Designer: 화면은 내가 칠할게! | Bars are decorative (no values) |
| 6c | 37.0-38.4 | Green slide wipe. The Engineer hammers the laptop (**쾅쾅!**), "git push → Pages" progress hits 100%, **SHIP!** | Engineer: 배포 완료! | DEVLOG Ep. 5 (Pages live) |
| 6d | 38.4-40.6 | Back in HQ. The battery over the Director's head drains to empty with a "rate limit" label, and the Director greys out and dozes. Camera swings to the corner: GPT Backup wakes up and jumps. | Director: 배터리가... zZ · GPT: ...어? 제 차례예요? | DEVLOG Ep. 4-5 (rate-limit fallback to Codex) |
| 7 | 40.6-46.6 | **줌!** The camera zooms into the HQ window and cuts to the result screen. Diverging bars from the hub line: BUZI (blue) **−$998K/년, −$3.72/MWh** and GRYH (orange) **+$453K/년, +$1.69/MWh**. Then **~$1.45M** pops with "연간 차이 ($998,022 + $453,086)". Confetti falls and the whole crew cheers along the bottom. The caveat footer is on screen. | (on-screen) 같은 100MW 태양광. 연 ~$1.45M 차이. / Same 100 MW solar. ~$1.45M/yr apart. | SUMMARY `window.BUZI_SLR_RN.basis_impact_usd` = −998,022.30, `solar_weighted_basis` = −3.7192; `window.GRYH_SLR_RN.basis_impact_usd` = +453,086.37, `solar_weighted_basis` = +1.6884. Calculation: gap = 998,022.30 + 453,086.37 = 1,451,108.67 ≈ $1.45M. Profile `meta.profile_id` clear-sky-v1, `profile_ac_mw` 100 (hypothetical). Window `meta.window_operating_days` 2025-11-28 to 2026-11-27. |
| 8 | 46.6-53.0 | HQ at dusk. A second, purple orb drops (**DING!**) and floats up showing a power plant with a "$" tag. Slow push in on the Director while "?!" pops over the crew. Smash cut to black at 50.8 s, then a yellow arrow sign "To be continued" with "다음 화에 계속 / 다음 화: 발전소 인수?" | Director: 다음은... 발전소를 인수한다고요? | none. This teases a future episode (PRODUCT_BACKLOG "virtual power plant" idea); nothing has been built yet. |

## Caveats on screen
- Badge in every scene: 가상 100MW 태양광 프로필.
- Beat 7 footer: hypothetical profile (clear-sky-v1, not a real plant); ERCOT RT 15-min prices, 2025-11-28 to 2026-11-27, 35,036/35,040 intervals; historical, not a forecast or a curtailment estimate.
- Beat 3: tiles are an illustration, the count is real coverage. Beat 4: concept sketch, not official MIT material. Beat 5: QA scope (7-day raw recompute). Beat 6a: Texas outline is simplified.

## Flags for Harrison / Director before publishing
1. **12-month QA status.** The brief calls `summary.json` QA-verified. `docs/STATUS.md` (as read today) still says "QA PASS on 7-day; 12-month QA running." Beat 7 numbers match `summary.json` exactly. Confirm that QA has signed off on the 12-month export before posting.
2. The "0 mismatches" stamp is the 7-day raw recompute (DEVLOG Ep. 2), and the footer says so. If a 12-month QA pass lands, update the footer text to its numbers.
3. "MIT DMD" appears as text only (chalkboard header, plus "DMD" in dialogue). Check MIT name-use and course rules, or remove it.
4. The Engineer scene shows "git push → Pages" only, no URL. Add the site URL to the caption if wanted.
5. Beat 8 teases an acquisition episode. It is a fictional hook, not a claim about a real deal.

Suggested title: "내 AI 연구소에 주문이 떨어졌다 (1화) #shorts" / "An order dropped into my AI lab's HQ (ep. 1)". The caption must repeat the caveats in the Beat 7 footer.

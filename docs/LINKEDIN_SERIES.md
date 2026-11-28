# LinkedIn series plan (PM)

Owner: pm · Written 2026-11-28 (Sat) · Status: **Plan + 2 drafts. Nothing posted.** Every post needs Harrison's explicit OK on the final text (CLAUDE.md hard rule 7).
Labels: **[S]** sourced · **[C]** calculated · **[A]** assumed. Backlog cards: H11 (series), H12 (gas plant) in docs/PRODUCT_BACKLOG.md.

---

## 1. Series concept

**One flow of thought, told in public, one shipped milestone per post:**
classroom LP (DMD) -> "that's how nodal prices are made" -> "in solar development I only saw basis as a number in someone else's study" -> "with AI, could I get to the source myself?" -> built ERCOT Basis Explorer -> "if it gives revenue per site, can it give a financial model per site?" (PF engine) -> "can I run a plant?" (simulated plant, later a company game, maybe gas).

Why this works for Harrison: each post is a small, checkable proof of a skill a PF/LevFin desk hires for (market mechanics, revenue risk, debt sizing), told by someone who learned it the honest way. The arc also gives people a reason to follow the next post.

The rule that keeps it credible: **a post goes out only when the thing it shows is live and QA-closed.** No post describes work in progress as done.

### Title options (series name, used as a tag line at the end of each post)
| # | Title | Pro | Con |
|---|---|---|---|
| 1 | **"Shadow Prices"** (e.g. "Shadow Prices #2: same sun, different grid") | Ties every post to the DMD idea (dual = price); memorable; not ERCOT-branded | Slightly nerdy for recruiters until Post 1 explains it |
| 2 | "From DMD to the Grid" | Instantly tells MBA peers and recruiters the story | Less durable once the series moves to PF and plants |
| 3 | "Same Sun, Different Grid" | Strongest hook for developers | Only fits Posts 1-2; breaks at PF engine / plant |

**PM recommendation: "Shadow Prices"**, with each post's own hook carrying the plain-English message. Decide together with the product name (backlog PM-11) so screenshots and links are stable before Post 1.

### Audience and what each needs to see
| Audience | Why they read | What earns their trust | Post(s) that serve them most |
|---|---|---|---|
| Solar / storage developers (ex-peers) | Site screening, basis and curtailment intuition | Honest method, node IDs, window, "historical not forecast", no overclaim | 2, 3 |
| Infra / PF investors, lenders, tax equity | Independent check on basis and curtailment assumptions; debt consequence | Revenue stack that sums, DSCR math that hand-checks, xlsx with formulas | 2, 4 |
| IB / PF / LevFin recruiters (Summer 2027) | Is this candidate technical, curious, careful? | A live link that works on a phone; stage-accurate claims; consistency with resume | 1, 2, 4 |
| MBA peers / students | "I took DMD too, I didn't know it did this" | Clear explanation, a toy they can play with | 1, 3, 5 |

### Positioning (credible, not overclaiming)
Based on PM web research of vendor pages on 2026-11-28 (see backlog section 1):
- **Barrio Energy** (solar siting map, node capture price, curtailment proxy) is the closest to Site check. **Grid Status** sells nodal price maps and basis heatmaps in paid tiers. **Modo Energy** (and Aurora) sell ERCOT nodal and site-level revenue forecasts. These are professional tools; ours is not a replacement.
- **Our line:** "An open, education-grade way to *see and check* historical ERCOT nodal revenue risk from public data, with every number's source and window shown, plus the 'why' (LMP) and the 'so what' (project finance)." Built by one MBA student with an AI agent lab.
- **Never say:** "first", "only", "free alternative to X", "forecast", "bankable", "replaces consultants", "used by developers" (until true and measured).
- **Competitor names in posts:** do not name them in post bodies. Keep a prepared, generous comment reply for "how is this different from Barrio / Grid Status / Modo?": *"They're the pro tools (forecasts, full nodal coverage, storage revenue). This is a learning-and-checking tool: historical public data, solar-weighted with the method open, and it carries through to the project's debt. If you need a forecast, use them."*
- **Forecast honesty (say it in Post 2 and wherever asked):** forward-looking nodal basis needs power-flow models built on ERCOT's planning cases (SSWG), which are CEII-restricted. We cover historical prices plus, later, *public* planned-transmission context (backlog H7) labeled "may change future basis; not modeled".

---

## 2. Post-by-post plan

Timing targets [A] assume: M1 closes ~Sun Dec 6; PF engine (M2) ~early-mid Jan; simulated plant slice (M3) late Jan or later; MBA IB/PF recruiting concentrated Dec 2026 - Jan 2027 [A, backlog PM-13]; finals in December [A]; LinkedIn engagement best Tue-Thu 8-10 am ET and weak Dec 21 - Jan 1 [A]. Dates slip with milestones, never the other way round.

### Post 1: "The LP behind every Texas power price" (Harrison's steps 1-2)
- **Hook (first 2 lines):** "This semester at MIT Sloan, DMD taught me linear optimization. / Then it clicked: that's how Texas prices electricity, at every node, every few minutes."
- **Core message:** LMP = shadow price of an optimization; congestion splits prices; that split is what developers call basis. Personal bridge: I knew basis as a number in a study, now I know where it comes from.
- **Visual/asset:** 15-20 s screen recording (or one screenshot) of the *deployed* "What is LMP?" tab, preset "West Texas solar at noon" showing the price split and the binding line, "Assumed: teaching model" banner visible. Existing local captures (media/captures/20261128-lmp_west_noon_desktop.jpg) are reference only; retake from the live site.
- **CTA:** "Power-market people: what's the one LMP concept you wish every new analyst understood first?"
- **Must be built/verified first:** H6 LMP tab QA PASS + deployed (needs Harrison's OK to push); PM-10 disclaimer footer + PM-1 sources/terms page live; PM-11 name/URL decided (links live forever); PM-7 analytics + UTM link if Harrison OKs (otherwise we learn nothing from the traffic).
- **Risk/claim checks:** SCED cadence ("every few minutes") verified against an ERCOT page before posting [A now]; say "an optimization like the ones in DMD", not "ERCOT literally runs our model"; the toy is fictional (3-6 buses) and labeled; no course materials or slides from DMD; "worked in solar development" stays generic (no employer, project, counterparty or consultant names).
- **Timing:** **Tue Dec 8, 2026**, or the first Tue/Wed after the LMP tab is live. Lowest-risk post (no real-plant numbers), so it can lead even before M1.

### Post 2: "Same sun, different grid" (steps 3-4: the product)
- **Hook:** "Two West Texas solar nodes. Same hub, same (hypothetical) 100 MW plant. / Over 12 months, one location would have earned about $1.45M more than the other."
- **Core message:** basis used to reach me as a few numbers from paid studies I couldn't check; with an AI agent lab I built a tool that shows the historical answer from raw public data, with its method open; it is not a forecast.
- **Visual/asset:** one chart: the Case study headline (GRYH vs BUZI solar-weighted basis vs HB_WEST, window and "hypothetical profile" label in the image). Companion: Short 01 (media/shorts/01-ai-lab-solar-basis) on YouTube the same week.
- **CTA:** "Developers and PF folks: which node or hub should I check next?"
- **Must be built/verified first:** **M1 QA-closed** (H3 curtailment + realized price, or at minimum the current basis numbers re-verified after the daily refresh is live); H1/PM-2 refresh live with "data as of" badge (a frozen site contradicts "live"); H2 Site check deployed with copy fixes ("nearest *existing* solar plant node", "historical comparison, not an available interconnection"); PM-10 neutral wording for named plants; PM-3 steps 1-2 (profile/energy validation) so we can answer "is your profile realistic?"; nav label: rename "Insights" -> "Case study" or change the post copy to "Insights".
- **Risk/claim checks:** $1.45M [C] = GRYH +$453k minus BUZI -$998k vs HB_WEST on a hypothetical clear-sky 100 MW profile, RT prices, Nov 28 2025 - Nov 27 2026, **excludes curtailment** (say so in post and image). If M1 real-profile numbers differ, swap in the M1 numbers and keep the same labels. Do not call a named plant "bad"; node IDs first. "Paid consultant studies" stays generic: no firm names, no fees, no project. No "forecast". Do not imply the tool is used by anyone yet. QA-agent claim matches CLAUDE.md (QA writes its own recompute before reading src/).
- **Timing:** **Tue Dec 15, 2026** (after M1 ~Dec 6 + one week of green refreshes). Before the holiday lull and inside the recruiting window.

### Post 3: "I run a research lab of 8 AI agents. The auditor can't read the code it audits." (step 4: how it was built)
- **Hook:** "I built a power-market tool with a lab of 8 AI agents. / The most important one is the auditor, and it isn't allowed to read the code it audits."
- **Core message:** how the lab works (director, modeller, data, QA, engineer, designer, GIS, PM), why independence and labels (sourced/calculated/assumed) matter more than speed, one real catch (QA found a rounding issue that broke reproducibility; fixed).
- **Visual/asset:** 20 s recording of lab/monitor.html (pixel office, handoffs) or the org chart; Short "My AI lab has a live office cam".
- **CTA:** "If you use AI agents at work: what's your rule for trusting their numbers?"
- **Must be built/verified first:** H10a redaction check on monitor events and handoff files (no secrets, emails, credentials, personal data in frame); Harrison comfortable disclosing AI use broadly (also consistent with MIT/class AI rules: this is a personal project, not coursework).
- **Risk/claim checks:** no claim the AI "did it all": Harrison owns scope, decisions and review; no model-vendor endorsements implied; nothing from MIT courses' graded work.
- **Timing:** **Thu Dec 17, 2026** or Tue Jan 5, 2027. Optional, low dependency; good filler if M2 slips.

### Post 4: "What $5/MWh of basis does to a loan" (step 5: PF engine)
- **Hook (shape, numbers come from the engine):** "A $5/MWh price difference sounds small. / For the same 100 MW solar project, it changed how much debt the project could carry by $[X]M."
- **Core message:** revenue per site -> pro forma per site: sculpted term loan at a target DSCR, hub-settled hedge leaves basis with the project, merchant tail; location risk is a debt-sizing question.
- **Visual/asset:** PF engine screenshot: two nodes side by side, debt size and min DSCR; offer the xlsx (live formulas) in comments.
- **CTA:** "PF bankers: which downside case would you run on this first?"
- **Must be built/verified first:** H5 PF engine v1 QA-closed (hand-checked toy case to the cent, independent recompute of debt size and IRR); PM-15 assumptions register (tax-credit vintage under the 2025 federal law, Texas property tax, capex) with sources and check dates; xlsx export works; PM-13 case study page/PDF ready (recruiters will click).
- **Risk/claim checks:** every input labeled S/C/A; "illustrative project", not any real project or past employer deal; no implied term sheet, lender, or bank; no "bankable".
- **Timing:** **Tue Jan 12, 2027** [A] (M2). If recruiting deadlines turn out earlier, this is the post to pull forward, not Post 5.

### Post 5: "I just acquired a 100 MW solar plant in West Texas. (It's simulated. The prices are real.)" (step 6)
- **Hook:** exactly the line above; disclosure in line 1 **and** burned into the image.
- **Core message:** a fictional plant runs every day on real node prices and weather; simulated O&M life; you can watch what basis, curtailment and outages do to cash and DSCR.
- **Visual/asset:** simulated-plant diorama/dashboard with a visible "SIMULATED" badge; Short of the site tour.
- **CTA:** "What's the first thing that goes wrong at a new solar plant? I'll make it happen to mine."
- **Must be built/verified first:** H8 slice (dashboard + events + small 3D diorama) passes UX review at desktop and 390 px and the 5-tester ">= 4/5 felt like being there" check; numbers from the PF engine; seeded so everyone sees the same state.
- **Risk/claim checks:** **naming:** avoid "virtual power plant" / "VPP" in copy: in the industry it means an aggregation of distributed resources (ERCOT has run an aggregated-DER pilot [A: verify]), so the exact audience would misread it. Use "simulated plant" / "Harrison Solar 1 (fictional)". Never list it on the LinkedIn Experience section or in the resume as an acquisition. Fictional site must not suggest it is the real plant behind the node (e.g. not "Greyhound").
- **Timing:** **late Jan 2027 or later** (M3). Do not rush this one; a mediocre 3D world hurts more than no post.

### Post 6: "Month 1 of running my (simulated) plant: the decision I got wrong" (company game)
- **Hook:** "My simulated solar plant hit a DSCR lock-up this month. / Here's the hedge decision that caused it."
- **Core message:** one decision card (hedge renewal / refinancing / hail deductible) and its 20-year consequence; what it taught about PF.
- **Visual/asset:** decision-card screenshot with consequences (equity IRR, min DSCR).
- **CTA:** "What would you have done?" (poll with 2-3 options).
- **Must be built/verified first:** H9 first 5 cards, each card's math QA-checked once; real rates sourced (FRED) with terms checked.
- **Risk/claim checks:** "simulated" in line 1; no implied real investment decision or advice.
- **Timing:** Feb 2027+ (M4), only if Post 5 shows repeat visits (analytics).

### Post 7 (optional): "What 200 comments taught me / next: a gas plant?"
- Feedback roundup (what developers and bankers asked for, what we changed) + teaser for the gas-plant extension (H12). Only if there is real feedback to report; otherwise skip. Timing: after Post 6 or whenever the feedback log (PM-8) has 10+ substantive items.

### Cross-cutting rules for every post
1. Harrison approves the final text, image and link; agents never post.
2. Numbers in text and image carry window, units and S/C/A where they matter; "historical, not a forecast" wherever real prices appear.
3. One visual, one link (UTM-tagged per post), one question. Link in the first comment if reach matters more than clicks [A: common LinkedIn practice, untested here].
4. Stage-accurate: "built and published", never "used by", "deal", "client", "acquired" (except the disclosed simulated-plant joke).
5. No employer-confidential information, no consultant or counterparty names, nothing that conflicts with the latest resume.
6. Reply plan: Harrison (or a drafted reply he approves) answers substantive comments in the first ~2 hours; "number looks wrong" comments get a GitHub issue link and a 72-hour answer (PM-10).
7. Success measure per post: qualified conversations (comments/DMs with a specific node, hub, method or role question) and completed site checks from the UTM link, not likes.

---

## 3. Draft copy (for Harrison's review; not posted)

### Post 1 draft (EN)

This semester at MIT Sloan, DMD taught me linear optimization.
Then it clicked: that's how Texas prices electricity, at every node, every few minutes.

ERCOT's real-time market solves an optimization: meet demand with the cheapest generation without overloading any transmission line. The price at each location, the LMP, is a shadow price from that problem: what one more MWh delivered at that spot would cost the system.

When no line is congested, prices are about the same everywhere. When a line hits its limit, they split: cheap on the side with too much power, expensive on the side that needs it.

Before business school I worked in solar development. That split had a name, basis, and it could decide whether a site made money. But to me it was mostly a number in a study someone else ran.

So I built a small "What is LMP?" page where you play the grid operator: a toy grid (fictional numbers) solved right in your browser. Tighten a line and watch the prices separate.

Link in the comments. Next post: what this looks like in real ERCOT data.

Power-market people: what's the one LMP concept you wish every new analyst understood first?

#ShadowPrices #ERCOT #PowerMarkets #MITSloan

*Claim checks before posting: SCED cadence verified on an ERCOT page; LMP tab live; "worked in solar development" wording confirmed by Harrison; link + UTM final.*

**Korean gloss (Harrison용 요지):**
이번 학기 Sloan DMD에서 선형최적화를 배웠고, 텍사스 전력가격이 바로 그 방식으로 노드마다 몇 분 단위로 정해진다는 걸 깨달았다는 도입. ERCOT 실시간 시장은 "송전선 한도를 넘지 않으면서 가장 싼 발전으로 수요를 맞추는" 최적화를 풀고, 각 지점 가격(LMP)은 그 문제의 shadow price(그 지점에 1 MWh를 더 공급할 때 시스템이 치르는 비용)라는 설명. 혼잡이 없으면 가격이 거의 같고, 선로가 한도에 걸리면 남는 쪽은 싸고 부족한 쪽은 비싸게 갈라진다. 태양광 개발 시절 그 차이를 basis라 불렀고 사업성을 좌우했지만, 나에겐 남이 돌린 스터디 속 숫자였다는 개인 연결. 그래서 브라우저에서 직접 풀리는 가상의 작은 전력망(숫자는 가상) "What is LMP?" 페이지를 만들었다, 선로를 조이면 가격이 갈라지는 걸 볼 수 있다. 다음 글은 실제 ERCOT 데이터. 질문: "신입 애널리스트가 가장 먼저 이해했으면 하는 LMP 개념은?" (약 200단어)

### Post 2 draft (EN)

Two West Texas solar nodes. Same hub, same (hypothetical) 100 MW plant.
Over 12 months, one location would have earned about $1.45M more than the other.

In my solar development days, numbers like this came from paid consultant studies. They reached my model as a handful of figures I couldn't check myself.

After learning in DMD how nodal prices are computed, I wanted to get closer to the source. So I built ERCOT Basis Explorer with a small lab of AI agents. One is a QA agent that must rebuild every number from raw ERCOT files with its own code before it's allowed to read ours.

What's in it:
• Site check: drop a pin, see how the nearest existing solar node priced vs its hub
• Map explorer: 95 Texas solar nodes
• Case study: GRYH vs BUZI, solar-weighted basis +$1.69 vs -$3.72/MWh vs HB_WEST
• What is LMP?: why prices split in the first place

What it isn't: a forecast. Forward-looking basis needs power-flow models built on ERCOT planning cases that aren't public. This is historical public data (Nov 28, 2025 - Nov 27, 2026, real-time prices). The $1.45M uses a hypothetical clear-sky profile and excludes curtailment. Every number shows its source and window.

Developers and PF folks: which node or hub should I check next? 🔎

#ShadowPrices #ERCOT #SolarEnergy #ProjectFinance

*Claim checks before posting: M1 QA-closed; if real-profile/curtailment numbers changed, replace $1.45M, +$1.69, -$3.72 and the window line with M1 numbers; nav says "Case study" (or change copy to "Insights"); refresh badge live; consultant wording confirmed by Harrison (generic, no firms, no fees).*

**Korean gloss (Harrison용 요지):**
서부 텍사스의 태양광 노드 두 곳, 같은 허브, 같은 (가정된) 100 MW 발전소를 놓으면 12개월 동안 한 곳이 다른 곳보다 약 145만 달러 더 벌었을 것이라는 훅. 개발 시절 이런 숫자는 유료 컨설턴트 스터디에서 왔고, 내가 직접 검증할 수 없는 몇 개 숫자로 모델에 들어왔다. DMD에서 노드 가격이 어떻게 계산되는지 배운 뒤 원천에 더 가까이 가고 싶어 AI 에이전트 연구소와 함께 ERCOT Basis Explorer를 만들었고, 그중 QA 에이전트는 우리 코드를 읽기 전에 ERCOT 원자료로 모든 숫자를 자기 코드로 다시 계산해야 한다. 구성: Site check(핀을 찍으면 가장 가까운 기존 태양광 노드가 허브 대비 어땠는지), Map explorer(95개 노드), Case study(GRYH +$1.69 vs BUZI -$3.72/MWh, HB_WEST 대비 태양광 가중 basis), What is LMP?(가격이 갈라지는 이유). 예측이 아님을 명시: 미래 basis는 비공개(CEII) ERCOT 계획 케이스 기반 조류해석이 필요하고, 이 툴은 과거 공개 데이터(2025.11.28-2026.11.27, 실시간 가격)이며 145만 달러는 가정된 맑은 날 프로파일 기준, curtailment 제외. 질문: "다음에 어떤 노드나 허브를 확인해볼까요?" (약 215단어)

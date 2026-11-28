# Product backlog (PM)

Owner: pm · First written 2026-11-28 (Sat) · Status keys: Done / Built (awaiting QA or deploy) / In progress / Ready / Idea / Blocked
Priority: **P0** = ship before the next public post · **P1** = next milestone · **P2** = later, valuable · **P3** = optional
Labels used in numbers: **[S]** sourced · **[C]** calculated · **[A]** assumed

PM does not build or change numbers. Every card ends with a recommendation and an owner the director can hand it to.

---

## 1. Product vision

Developers and investors in ERCOT usually see nodal revenue risk through a consultant's PDF that lands in a financial model as three numbers. This product makes that risk visible and checkable from public data: drop a pin, see what the grid at that spot actually paid a solar (later wind or storage) plant against its hub, how much of the plant's output the grid refused, and what that means per MW-year and for a project's debt. Every number shows its source, its window and its caveat, and the "why" (congestion, shadow prices) can be played with in the browser. Over time the same revenue engine drives a virtual 100 MW plant that runs for 20 years on real prices, so people who have never operated an asset can feel what basis, curtailment, outages and a DSCR covenant do to a real company. Positioning: **transparent, open-method, education-grade screening**, not a bankable forecast (that is Aurora, Modo, consultant reports).

### Where we sit vs the market (web research 2026-11-28, [S] from vendor pages)
| Player | What they offer for this job | Implication for us |
|---|---|---|
| Aurora Nodal Explorer | Bankable nodal basis and curtailment forecasts to 2050 from SCED power-flow modelling, all generator nodes, paid | Do not compete on forecasts. Say "historical, not bankable" proudly. |
| Modo Energy | ERCOT nodal simulation and site-specific BESS revenue forecasts, paid terminal, heavy on transparency of assumptions | Storage is where the money is; our solar focus is a niche. Copy their "show the mechanics" tone. |
| Grid Status | Free tier with dashboards; Nodal Price Map and nodal basis heatmaps in paid Professional; nodal coordinates, shift factors, CEII data in Enterprise | Raw nodal basis browsing is already a paid feature elsewhere; our edge is solar-weighting, cited locations, and explanation. |
| Barrio Energy (map.barrioenergy.com/solar) | ERCOT solar siting map: capture price by node (day-ahead, HE9-18), curtailment proxy, flat land; free 7 days, Pro for history | **Closest direct competitor to Site check.** Their capture price is a simple solar-hours average and their curtailment is a regional proxy. Our differentiators must be: 15-min RT solar-weighted math with a hand-check, plant-level curtailment from SCED, cited node locations, open code. |
| ReSurety ERCOT Curtailment Lens | Plant-level curtailment for ~291 wind/solar projects inferred from SCED base point vs HDL | Same method we are building. Validates the approach; gives us a benchmark to compare against (card PM-3). |
| Interconnection.fyi | Free queue tracker (44k requests), paid GridTracker for developer detail | A queue layer is commodity; link out rather than rebuild. |
| Tyba / Enverus | Project simulation, price forecasts, bidding/ops for storage and IPPs, paid | Pro forma and ops tools exist; ours is for learning and screening. |

**PM conclusion:** "pin -> nearest node -> basis" alone is already commoditizing (Barrio, Grid Status). What nobody combines for free is (a) solar-weighted RT basis + plant-level curtailment + realized price in one honest revenue stack, (b) an interactive "why" (LMP tab), and (c) a project-finance consequence ("what this basis does to DSCR"). Build toward that combination; the Virtual Plant is the distribution engine, not the core value.

---

## 2. Users and jobs-to-be-done

| User | Job to be done ("When I..., I want to..., so I can...") | What they need from us | Who they are to Harrison |
|---|---|---|---|
| **Early-stage solar/BESS developer** (origination, site selection) | When I screen land or a POI, I want a 2-minute read on whether that part of the grid pays less than the hub and curtails a lot, so I can kill bad sites before spending on studies | Pin-drop, solar-weighted basis, curtailment, realized $/MW-yr, nearby better nodes, export | Former peers; feedback source |
| **Investor / PF lender / tax-equity analyst** | When I review a deal, I want an independent historical check on the sponsor's basis and curtailment assumptions, so I can size the downside case | Realized price vs hub, monthly and hour-of-day distribution, worst months, method + data version, CSV | **Recruiting audience (PF / LevFin Summer 2027)** |
| **Student / career switcher / journalist** | When I hear "negative prices" or "congestion", I want to see why it happens, so I can understand power markets | LMP tab, basis-in-60-seconds, Virtual Plant | MIT Sloan / LinkedIn audience |
| **Asset manager / O&M curious** | When I have never run an operating asset, I want to feel what availability, curtailment and outages do to cash, so I can make better development decisions | Virtual Plant dashboard, events, decision cards | LinkedIn hook audience |
| **Harrison himself** | When I recruit for PF/LevFin, I want a live, correct, explainable artifact, so I can prove I can model project revenue and debt | Case study, PF engine, clean numbers, demo link | Owner |

Primary user for the next 2 milestones: **developer + investor/lender** (they make the tool credible). Student/LinkedIn audience is the distribution channel, served by LMP tab and Virtual Plant.

---

## 3. Metrics

**North-star: Weekly completed site checks** = sessions where a user drops a pin (or picks a node) and the result panel stays on screen for at least 10 s, per week. It captures the core value moment (a question about a real place answered) and grows with both credibility and distribution. Baseline: unknown (no analytics yet, see PM-7).

Supporting metrics:
1. **Activation rate** = completed site checks / landing sessions. Target first read after analytics ship; diagnose with funnel (land -> search or click map -> result -> scroll to revenue stack).
2. **Depth / share rate** = share of completed checks that also export CSV, copy a share link, open "nearby alternatives" or the LMP tab. Proxy for "used it for a decision" rather than a glance.
3. **Qualified conversations per month** = GitHub issues + LinkedIn comments/DMs from developers, investors, bankers or recruiters that ask a specific question (node, hub, method). This is the metric that matters for Harrison's recruiting and for what to build next.

Guardrails (must not get worse): data freshness (days since last good snapshot; target <= 2), QA status of every published number (independent recompute PASS), validation gap vs real outcomes (PM-3).

---

## 4. Cards: Harrison's ideas

### H1. Basis explorer core (node vs hub, solar-weighted, 95 solar nodes, live site)
- **Status:** Done v0.1 (live on GitHub Pages). Daily refresh **Blocked** on ERCOT secrets.
- **Problem / user / value:** Developers and investors cannot see nodal basis weighted by when solar actually produces. Value: the GRYH vs BUZI story [C] (+$1.69 vs -$3.72/MWh solar-weighted, ~$1.45M/yr gap on a hypothetical 100 MW clear-sky profile, Nov 28 2025 - Nov 27 2026).
- **What's missing / risky:** (1) Snapshot is frozen until the Actions secret exists, so "live" is not true yet. (2) Clear-sky profile is hypothetical; SCED telemetry now gives real per-plant profiles (see H3). (3) The window straddles ERCOT's RTC+B go-live on 2025-12-05 [S: ERCOT developer release notes], so the first 7 days are a different market design; tiny effect but should be footnoted. (4) RT only; many hedges and PPAs settle day-ahead or at the hub (see PM-14).
- **Options:** a) keep as is; b) wire refresh + freshness badge now; c) also recompute with real profiles where SCED exists.
- **Recommendation:** b now, c as part of H3. Footnote RTC+B.
- **Acceptance:** Actions refresh runs daily for 7 consecutive days; failed run keeps the last good snapshot and the page shows "data as of <date>"; QA recompute PASS on 3 random nodes after a refresh.
- **Priority:** P0 · **Owner:** engineer (refresh), qa · **Depends on:** Harrison adds ERCOT_USERNAME / PASSWORD / SUBSCRIPTION_KEY secrets; PM-2.

### H2. Pin-drop "Site check" (pin -> nearest node -> historically favorable/unfavorable)
- **Status:** Built (designer), awaiting QA + deploy.
- **Problem / user / value:** A developer thinks in land and counties, not node IDs. Value: 2-minute screening in their own mental model. This is the landing page and the north-star moment.
- **What's missing / risky:**
  1. **Geographic nearest is not electrical nearest.** Snap is straight-line to the nearest plant-located node within 60 km [S: sitecheck.js]. Two plants 20 km apart can sit on different 345 kV paths with opposite basis. The user's real question is "which substation could I connect to", which we do not know.
  2. **Verdict threshold is arbitrary.** "Favorable" if solar-weighted basis > +$1/MWh, "unfavorable" if < -$1 [S: sitecheck.js]. No justification, no uncertainty band, and it ignores curtailment. A node with +$1.5 basis and 15% curtailment would read "favorable".
  3. "Moving to X would have earned $Y more" implies X is available. It is a historical comparison of existing plants, not a buildable alternative.
  4. Names real operating plants with an "unfavorable" label (see PM-10).
- **Options:** a) ship as is with stronger caveats; b) ship with verdict tied to the full revenue stack (basis + curtailment) and a "+/- range" across nearby nodes; c) add substation/kV and "electrically different" warnings when the nearest 3 nodes disagree in sign.
- **Recommendation:** Ship a) now (the redesign is a big step up) with two copy changes: "nearest *existing* solar plant node" and "historical comparison of existing plants, not an available interconnection". Then b) + c) in the H3 release.
- **Acceptance:** QA verifies 5 pins (Odessa, Hill County, Milam, a Panhandle pin, a coastal pin) snap to the expected node and show identical numbers to map_data.js; verdict copy reviewed by PM; when the 3 nearest nodes disagree in sign, the panel shows a "location-sensitive area" warning; works at 390 px.
- **Priority:** P0 (ship), P1 (b, c) · **Owner:** designer (copy/UI), qa, modeller (verdict rule) · **Depends on:** H3 for b.

### H3. Curtailment + basis + realized price at the same location -> regional profitability by season/time
- **Status:** In progress (SCED extraction 151/295 days at 19:00 UTC; method in tools/sced_process_day.py).
- **Problem / user / value:** Harrison's real question is profitability by location, not basis. Basis is price ($/MWh on every MWh sold); curtailment is volume (MWh never sold). Same binding constraint often drives both, but they can diverge (LMP tab already teaches this). Investors want one number: **realized $/MWh and $/MW-yr vs hub**, decomposed into hub price, basis effect, curtailment effect. Regional view: "the Panhandle loses value in spring middays through curtailment; Far West loses it through basis all year".
- **What's missing / risky:**
  1. **Window mismatch.** SCED 60-day disclosure lags 60 days; files on disk run 2025-12-06 to 2026-09-29 [C: file list], about 298 days, vs prices to 2026-11-27. Common window is about 10 months and **misses Oct-Nov**, so it cannot be shown as "12 months" or annualized without saying so. Curtailment is seasonal (spring heavy), so a partial year biases $/MW-yr.
  2. **Curtailment definition.** HSL - base point (status ON) counts both ERCOT-directed (congestion) and economic self-curtailment (plant's own offer above a negative LMP). That is fine and matches ReSurety's approach, but must be labeled "estimated from SCED: HSL minus base point", and HSL quality varies by QSE (stale or conservative HSL understates).
  3. **Resource -> settlement point mapping.** SCED is by resource (unit), prices are by settlement point. Mapping must come from NP4-160-SG, never names (hard rule 4).
  4. **Profile mixing.** The current revenue-stack design multiplies a plant's *actual* curtailment share by the *hypothetical* clear-sky profile. Better: for nodes with SCED data, use telemetered output + HSL as the real profile, and drop clear-sky there. This also retires hard rule 5's caveat for those nodes (a credibility win).
  5. Plant-level curtailment of named real plants is sensitive (PM-10).
  6. "Insight not raw data" needs a defined set of statements generated from numbers, otherwise it drifts into hand-written claims.
- **Options:** a) per-node curtailment share only; b) full revenue stack per node on the common window with real profiles; c) b + regional archetypes (cluster nodes by season x hour pattern of basis and curtailment; one sentence per cluster generated from data).
- **Recommendation:** b this week, c as the first "insight" view. Window label everywhere: "Dec 6, 2025 - Sep 29, 2026 (common window, ~10 months, excludes Oct-Nov)". Never annualize a partial window; show $/MW for the window and a separate, clearly labeled "annualized [A]" only if Harrison wants it.
- **Acceptance:** method doc data/exports/CURTAILMENT_METHOD.md exists; QA independently recomputes curtailment for 3 resources on 3 days from raw SCED zips (0 mismatches beyond 1e-6 MWh); resource->RN mapping cites NP4-160-SG for every node shown; revenue stack sums exactly (hub + basis effect + curtailment effect = realized, [C]); every chart states window and "estimated, historical, not a forecast"; at least 3 regional sentences generated from data with numbers.
- **Priority:** P0 · **Owner:** data-scientist (extract, mapping), modeller (stack math, clustering), designer (view), qa · **Depends on:** SCED extraction done; PM-3 validation.

### H4. Solar vs wind generation profiles compared dynamically (real profiles from SCED telemetry)
- **Status:** Idea (data arrives with H3: SCED rows include WIND).
- **Problem / user / value:** Same node, different technology: wind produces at night when West basis is often less negative, solar at noon when it is most negative. Showing wind-weighted vs solar-weighted basis at the same node explains why hybrid and wind assets value locations differently. Low marginal cost once H3 exists.
- **What's missing / risky:** Wind and solar resources rarely share the same node, so "same node" comparisons need a pooled profile (e.g. median normalized wind profile of the region) applied to the node; label as pooled. Wind siting audience is smaller than solar+storage.
- **Options:** a) toggle Solar | Wind on Site check using a regional pooled normalized profile; b) per-plant real profiles only where they exist; c) skip.
- **Recommendation:** a, after H3 ships; the "Solar | Wind (soon)" toggle is already in the UI.
- **Acceptance:** wind-weighted basis for the same window/node uses the same metrics module; profile source labeled (pooled from N wind resources in <region>, normalized to MW/MW); hour-of-day chart overlays both profiles.
- **Priority:** P2 · **Owner:** modeller, data-scientist, designer · **Depends on:** H3.

### H5. Pro forma / PF engine as a separate module
- **Status:** Idea (queued; build order step 1 after current work).
- **Problem / user / value:** The tool produces revenue inputs; lenders and investors decide on cash flow, DSCR and equity IRR. The PF engine is the shared core for the Virtual Plant and the company game, and it is **the single best recruiting artifact for PF/LevFin** (debt sizing, sculpting, tax equity).
- **Challenge to Harrison's assumption "capex similar everywhere":** mostly true for modules/inverters/BOS, but **not** for (1) interconnection and network upgrade costs, which vary by POI even under ERCOT's connect-and-manage, (2) land and access, (3) Texas property tax treatment (abatements vary by county; the old Chapter 313 program expired, replacement programs differ) [A: verify current Texas program before modeling]. These are location-specific and belong next to basis in a site screen.
- **What's missing / risky:**
  1. Federal credits: the 2025 federal tax law (OBBBA) sharply curtailed wind/solar 45Y/48E eligibility based on construction start / placed-in-service dates [A: verify exact dates and safe-harbor rules before modeling; this decides whether a "new" virtual plant has an ITC/PTC at all]. The game needs a clear "vintage" assumption (e.g. plant placed in service 2025 with credits grandfathered).
  2. Hedge structure determines who carries basis: a hub-settled fixed-for-floating or proxy-revenue hedge leaves basis and shape risk with the project; a busbar PPA does not. The engine must make this explicit, otherwise basis looks like it always hurts.
  3. Merchant tail after the hedge, degradation, availability, curtailment haircut, and lender cases (P50 base vs P99 / downside) are where sizing happens.
  4. Credibility: one wrong DSCR formula in a public recruiting artifact is worse than no artifact. Needs hand-checked tests like the basis -$4/MWh example.
- **Options:** a) Excel-style spreadsheet export only; b) JS/Python module with a minimal UI (inputs left, waterfall + DSCR chart right) + downloadable xlsx; c) full scenario manager.
- **Recommendation:** b, scoped to: annual (then monthly) cash waterfall, term loan sculpted to a target DSCR on P50 with a P99 check, hub-settled hedge + merchant tail, basis and curtailment from H3 for a chosen node, optional ITC with explicit vintage, equity IRR. Tax-equity flip in v2. Export to xlsx with live formulas so bankers can audit it.
- **Acceptance:** hand-checked test case (e.g. 3-year toy project) reproduced to the cent; debt sized by sculpting meets target DSCR every period [C]; switching the node changes only revenue lines; every input labeled S/C/A with source; xlsx export opens with formulas, not values; QA independent recompute of debt size and IRR.
- **Priority:** P1 · **Owner:** modeller (engine), qa, designer (UI), engineer (xlsx export) · **Depends on:** H3 (revenue inputs), PM-15 (policy assumptions).

### H6. "What is LMP?" interactive teaching tab
- **Status:** Built (modeller; 22/22 solver tests), awaiting QA + deploy.
- **Problem / user / value:** Basis is meaningless without the why. In-browser DC-OPF with shadow prices makes the DMD connection (primal = dispatch, dual = prices) tangible. Strong for LinkedIn/Shorts and for the student audience; also a credibility signal for technical interviewers.
- **What's missing / risky:** Teaching model must never be confused with ERCOT data (already labeled "Assumed, fictional"). VOLL $5,000/MWh is a teaching constant, not ERCOT's cap; say so (done in DATA_CONTRACT). Missing: a bridge from the toy to the real map ("this is what happened at GRYH on <date>": a real binding constraint from ERCOT's public shadow-price report).
- **Options:** a) ship as is; b) add one "real-world echo" card linking a real constraint day to Site check.
- **Recommendation:** a now; b in Next (needs ERCOT SCED shadow price / binding constraint public report, which is non-CEII).
- **Acceptance:** QA: tests pass in browser, 3 presets reproduce documented numbers, 390 px usable; nav consistent across pages.
- **Priority:** P0 (ship), P2 (b) · **Owner:** modeller, qa · **Depends on:** none.

### H7. Are ERCOT planning study scenarios public? Planned-transmission layer
- **Status:** Idea. Answer recorded: reports are public or redacted; SSWG cases and stability studies are CEII / secure.
- **Problem / user / value:** Historical basis can flip when big transmission lands. West Texas is exactly where this matters: the Permian Basin reliability plan (including 765 kV backbone lines approved by the PUCT in 2025) [A: verify status, routes and in-service years from ERCOT RTP / PUCT dockets] could shrink West basis late this decade. A developer reading "historically unfavorable" needs to know "and a big line is planned nearby".
- **What's missing / risky:** CEII data must never be used or implied. Public sources (ERCOT Regional Transmission Plan project list, Constraints and Needs report, PUCT CCN dockets) give project names, endpoints, cost, in-service year, rarely geometry. Drawing a line implies a route; drawing endpoints only is honest. Risk of looking like a forecast.
- **Options:** a) text panel per region: "Planned/approved projects within N km (source, in-service year)"; b) map layer of substation endpoints with straight dashed connectors labeled "schematic, not route"; c) skip.
- **Recommendation:** a in Later, b only if endpoint substations can be cited. Never call it a forecast; label "may change future basis; not modeled".
- **Acceptance:** every project row cites the public document and date; no CEII; map uses "schematic" labeling; caveat present.
- **Priority:** P2 · **Owner:** gis-engineer, data-scientist · **Depends on:** PM-4 (substation layer).

### H8. Virtual Plant ("Harrison Solar 1", 100 MW, 20 years, walkable voxel 3D, UX #1)
- **Status:** Idea, queued after current work (DECISIONS 2026-11-28).
- **Problem / user / value:** Most developers and students never see an operating asset. A plant that runs on real node prices and real weather, with simulated O&M life, turns abstract basis/curtailment into a story people return to and share. It is the distribution engine and the "I acquired a power plant" hook.
- **What's missing / risky:**
  1. **Scope.** "Minecraft-like walkable 3D + SCADA + 20-year event engine + live refresh" is several months of work. The risk is shipping a mediocre 3D world, which breaks Harrison's own #1 criterion (UX).
  2. **Live refresh every 15 min via GitHub Actions** = ~96 commits/day to a public repo and continuous use of Harrison's ERCOT credentials; Actions cron is best-effort and can lag. Alternative: refresh hourly into a data branch or Pages artifact; or compute "now" in the browser from the last daily snapshot (honest "prices as of" label).
  3. **Weather licensing:** Open-Meteo's free API is for non-commercial use [A: confirm current terms]; fine now, blocks monetization later (PM-12).
  4. Placing a fictional plant "near GRYH" must not imply it is the real Greyhound Solar plant; use a node price only and a clearly fictional site.
  5. Determinism matters socially: everyone should see the same plant state on the same date (seeded sim), so a LinkedIn post "my inverter 7 failed today" matches what visitors see.
- **Options:** a) dashboard + event log first (2D, SCADA-style), 3D later; b) a small static 3D diorama (one block, one inverter skid, sun/cloud shadows) + dashboard as the vertical slice; c) full walkable world first.
- **Recommendation:** b as the first public slice ("Day 1" of the plant), then expand. Do not post the hook until the slice is polished on desktop and 390 px.
- **Acceptance:** "SIMULATED" label visible in every view; real vs simulated legend; same seed -> same state for everyone on a date; daily-energy and revenue numbers come from the PF engine and real prices with the window stated; loads under 3 s on a mid-range phone [A: target]; 5 outside testers rate "felt like being there" >= 4/5 (Harrison's criterion, measured).
- **Priority:** P1 (dashboard + events), P2 (walkable 3D) · **Owner:** designer (experience), engineer (sim/refresh), modeller (energy + PF), youtuber (capture) · **Depends on:** H5, H3, PM-2.

### H9. Company-operations game (debt service, DSCR, refinancing with the "finance team", tax equity, PPAs/hedges)
- **Status:** Idea, build order step 4.
- **Problem / user / value:** Turns the PF engine into decisions: refinance or not when SOFR moves, renew a hedge at what price, repower, add a battery. This is where PF/LevFin intuition is trained and where Harrison's interview stories come from.
- **What's missing / risky:** Decision cards need realistic payoffs or they teach wrong lessons; every card needs a source or a labeled assumption. Real rates (SOFR/Treasury) from FRED are fine [A: confirm FRED terms for redistribution of series]. Game balance and fun are a separate skill from finance accuracy. The Director's proactive list (interconnection costs, property tax, insurance, merchant tail, battery retrofit, warranty, soiling, hail, market rule changes, ARO, lender reporting, transferability, staffing, cyber) is good; it needs to be prioritized, not all built.
- **Options:** a) 5 hand-designed decision cards tied to real historical moments (e.g. a spring curtailment month, a rate move); b) procedural event engine; c) multiplayer/leaderboard.
- **Recommendation:** a first, choosing the 5 with the largest cash impact on the PF engine: hedge renewal, refinancing, hail + insurance deductible, battery retrofit, curtailment-driven DSCR lock-up. Leaderboard only after analytics show repeat visits.
- **Acceptance:** each card shows options, the PF-engine consequence over 20 years (equity IRR, min DSCR), and sources; QA checks each card's math once.
- **Priority:** P2 · **Owner:** modeller, designer · **Depends on:** H5, H8.

### H10a. Lab infrastructure: GPT backup for Claude limits, live lab monitor
- **Status:** Done (Codex fallback verified; monitor live locally).
- **Value:** Keeps the lab moving; the monitor is good Shorts material ("my AI lab has a live office cam").
- **Risky:** Codex must never receive ERCOT credentials or push rights; rules parity via AGENTS.md. Monitor events must not contain secrets or personal data if ever shown publicly.
- **Recommendation:** Maintenance only. Add a redaction check before any monitor recording is published.
- **Acceptance:** fallback handoff contains no secrets (grep for password/key patterns in lab/HANDOFF.md and events.jsonl before any capture).
- **Priority:** P3 · **Owner:** engineer · **Depends on:** none.

### H10b. YouTube Shorts of the build, LinkedIn later
- **Status:** Short 01 packaged, not rendered or posted. LinkedIn not posted.
- **Problem / user / value:** Distribution and recruiting signal. Content works best when each post has one surprising number and a link that answers it.
- **Risky:** Posting before the data refresh and caveats are solid invites "your numbers are wrong" comments from exactly the people Harrison wants to impress. "I acquired a power plant" is a strong hook but can read as misleading; disclosure must be in the first line and image (already planned).
- **Recommendation:** tie every post to a QA-closed milestone (see roadmap): Post 1 at M1 (basis + curtailment, real profiles), Post 2 at M2 (PF engine: "what $3/MWh of basis does to a loan"), Post 3 at M3 (Virtual Plant hook). Shorts follow the same cadence, plus the lab-monitor Short anytime (no market numbers in it).
- **Acceptance:** each post: one chart, numbers labeled S/C/A with window, link with UTM tags (PM-8), approved text by Harrison before posting (hard rule 7).
- **Priority:** P1 · **Owner:** youtuber (drafts), pm (timing), Harrison (publish) · **Depends on:** M1-M3.
- **Update 2026-11-28:** superseded for LinkedIn by H11 (full series plan in docs/LINKEDIN_SERIES.md). Shorts cadence stays here.

### H11. LinkedIn series "Shadow Prices" (DMD LP -> LMP -> basis tool -> PF engine -> simulated plant)
- **Status:** Ready (plan + Post 1/2 drafts in docs/LINKEDIN_SERIES.md). Nothing posted.
- **Problem / user / value:** Harrison's flow of thought (DMD LP -> nodal prices are LP shadow prices -> basis used to be a number in a paid study -> built the tool with an AI lab -> per-site pro forma -> run a plant) is one story; told as a gated series it reaches developers (credibility, feedback), PF/infra investors and IB/PF/LevFin recruiters for Summer 2027 (proof of skill), and MBA peers (distribution). Each post is a small, checkable proof tied to a shipped milestone.
- **What's missing / risky (PM-added):**
  1. Posting before the shown feature is live and QA-closed invites "your numbers are wrong" from exactly the target audience. Gate every post on its milestone.
  2. Overclaiming vs Barrio Energy / Grid Status / Modo: never "first/only/forecast/bankable/used by"; don't name competitors in post bodies; keep a generous prepared reply.
  3. Stage accuracy and confidentiality: "past solar development work" and "paid consultant studies" stay generic (no employer, project, consultant, fee); nothing that conflicts with the latest resume.
  4. **"Virtual power plant" is an industry term for aggregated distributed resources (VPP)**; using it for a simulated single plant will confuse developers and bankers. Use "simulated plant" in copy; disclose in line 1 and in the image.
  5. Without analytics + UTM links (PM-7, PM-8) the series produces likes, not learning.
  6. Recruiting timing [A]: PF engine post (Post 4) is the one recruiters most need; pull it forward if deadlines are earlier than early Jan.
- **Options:** a) one launch post with everything; b) gated series of 5-7 posts, one milestone each; c) post only at the end (simulated plant).
- **Recommendation:** b. Order: Post 1 LMP/DMD (lowest risk, can lead before M1) -> Post 2 product + GRYH vs BUZI (after M1) -> Post 3 AI lab (optional filler) -> Post 4 PF engine (M2) -> Post 5 simulated plant (M3) -> Post 6 decision card (M4) -> Post 7 feedback/gas teaser (optional). Series tag "Shadow Prices" (decide with PM-11 name).
- **Acceptance:** each post has one visual, one UTM link, one question; every number in text/image has window, units and S/C/A where relevant; Harrison approves final text, image and link; the shown feature is live and QA-closed on posting day; per-post log of qualified conversations in docs/FEEDBACK.md within 7 days.
- **Priority:** P1 · **Owner:** pm (plan, claim checks), youtuber (visuals/Shorts), Harrison (approve + publish) · **Depends on:** H6 deploy + PM-1 + PM-10 + PM-11 (Post 1); M1 / H1 / H2 / H3 / PM-3 (Post 2); H10a redaction (Post 3); H5 + PM-15 + PM-13 (Post 4); H8 (Post 5); H9 (Post 6).

### H12. Gas plant expansion of the simulated plant / company game
- **Status:** Idea.
- **Problem / user / value:** A dispatchable gas plant teaches what solar cannot: spark spread (power price minus fuel cost x heat rate), start/stop decisions, scarcity pricing in an energy-only market, fuel hedging, forced outages in summer peaks. Gas IPPs are classic LevFin credits (term loan B), so it maps directly onto Harrison's LevFin interest. Fun "second asset" for the game.
- **What's missing / risky (PM-added):** (1) Fuel data: Henry Hub daily spot is public from EIA [A: verify redistribution terms]; West Texas hub gas (Waha) prices are typically licensed from ICE/Platts [A: verify], and Waha is what matters for a West Texas plant. (2) Needs heat-rate curves, start costs, min up/down times, ancillary services (co-optimized under RTC+B since 2025-12-05 [S]); a credible dispatch model is a real build, not a skin. (3) Emissions/permits and gas-plant economics are outside the current team's verified sources. (4) Scope: competes with the solar plant and PF engine, which are not built yet (WIP limit, PM-16).
- **Options:** a) full gas plant in the 3D game; b) a 2D "peaker spark-spread calculator" at a hub on the PF engine (hourly real prices x Henry Hub + labeled basis adder [A]), no 3D; c) skip.
- **Recommendation:** P3. Do nothing until H5, H8 and H9 ship and analytics show repeat visits to the simulated plant. Then build b first (small, reuses PF engine, LevFin-relevant); a only if b gets real engagement. Can be teased in Post 7.
- **Acceptance (for option b):** fuel price source and terms cited; heat rate and costs labeled [A] with sources; dispatch rule hand-checked on 24 hours; "SIMULATED" labels; QA recompute of one month's gross margin.
- **Priority:** P3 · **Owner:** pm (scope), modeller, data-scientist (fuel data terms) · **Depends on:** H5, H8, H9, PM-7 (evidence of repeat visits), PM-1 (data terms).

---

## 5. Cards: PM-added (things not yet on the list)

### PM-1. Data licensing and redistribution terms (PM-added)
- **Problem:** We publish ERCOT, EIA, Census, OSM/Esri tiles, Open-Meteo (planned), a CC BY photo. Each has terms.
- **What we know [S]:** ERCOT website terms allow raw public data to be "used, reproduced, and redistributed in compilations, charts, and analyses" and ERCOT disclaims accuracy of such analyses. The ERCOT API terms say data is "as is", accounts must not be shared, ERCOT may set limits, and the Data Access Portal limits downloading **the same report more than three times in 12 months**; API rate limit is 30 requests/min and access from outside the US is blocked. EIA and Census data are U.S. government works. OSM tiles need ODbL attribution and a valid Referer; Esri basemaps have their own terms [A: check Esri terms for public non-commercial use]. Open-Meteo free tier is non-commercial [A: verify].
- **Recommendation:** add a "Data sources and terms" page (one row per source: what we use, license/terms link, attribution); state "Not affiliated with or endorsed by ERCOT"; keep raw ERCOT files out of the public repo if not needed (publish derived metrics); design backfills to never re-download the same historical report more than the allowed times (cache raw files, which we already do).
- **Acceptance:** page live and linked in every footer; repo audit shows no shared credentials; refresh code reads from cache before calling ERCOT.
- **Priority:** P0 (before LinkedIn) · **Owner:** pm (text), engineer (page, repo audit) · **Depends on:** none.

### PM-2. Refresh operations within ERCOT limits (PM-added)
- **Problem:** "Live site" is frozen; the refresh design must respect the download and rate limits above and survive failures.
- **Recommendation:** daily incremental pull (only new operating days), 2-day lookback for revisions, rate-limited client (<= 1 request / 2 s), last-good-snapshot rollback, freshness badge on every page ("ERCOT prices through <date>, curtailment through <date - 60 days>"), alert on 2 consecutive failures. Note geo-restriction: confirm GitHub-hosted runners reach ercot.com (US-only access).
- **Acceptance:** 7 days of green runs; a forced failure keeps the old snapshot and shows a stale badge; no single historical report downloaded more than once by the pipeline.
- **Priority:** P0 · **Owner:** engineer · **Depends on:** Harrison adding secrets.

### PM-3. Credibility: validate against real plant outcomes (PM-added)
- **Problem:** Today QA proves we computed correctly from ERCOT data. Nobody has checked that our *revenue* picture matches reality. One public mismatch would hurt more than any missing feature.
- **Validation ladder:**
  1. Profile: clear-sky vs SCED telemetered output per plant (capacity factor, monthly shape). Report the error.
  2. Energy: SCED-derived monthly MWh vs EIA-923 monthly net generation for the same plants (public).
  3. Curtailment: our system- and region-level totals vs ERCOT's published curtailment figures and, where public, ReSurety's Curtailment Lens takeaways.
  4. Basis: spot-check against Grid Status free views for 2 nodes.
- **Recommendation:** publish a short "How we checked" page with the results, including where we are off. That page is itself a credibility and recruiting asset.
- **Acceptance:** at least steps 1-3 done for 10 plants; differences reported with numbers; caveats updated.
- **Priority:** P0 for step 1-2 before LinkedIn Post 2 (first real-data post, see H11), P1 for the rest · **Owner:** qa (independent), data-scientist · **Depends on:** H3.

### PM-4. Electrical reality: substations, kV, and "can I actually connect here?" (PM-added)
- **Problem:** Developers site at substations and lines with capacity, not at the nearest plant. Site check currently answers "what did the nearest existing plant's node do".
- **Options:** a) show substation name and kV of the matched node (already in NP4-160-SG) and a warning when nearby nodes disagree; b) add a public transmission-line layer (e.g. OSM power lines, ODbL) [A: check availability and accuracy]; c) link out to Interconnection.fyi for queue context.
- **Recommendation:** a + c in Next, b in Later.
- **Acceptance:** result panel shows substation, kV, load zone with NP4-160-SG citation; "location-sensitive" warning rule tested.
- **Priority:** P1 · **Owner:** gis-engineer, designer · **Depends on:** H2.

### PM-5. Onboarding and first-run UX by persona (PM-added)
- **Problem:** A first-time visitor gets a map, a search box and four tabs. A developer, a banker and a student need different first steps, and none knows what "solar-weighted basis vs HB_WEST" means for their decision.
- **Recommendation:** three entry chips on the landing ("I'm screening a site" -> Site check; "I'm checking a deal" -> node + revenue stack + export; "I want to understand prices" -> LMP tab); every result ends with "What this means for you" in one sentence (developer vs investor wording); a 3-step first-run hint, dismissible, remembered locally.
- **Acceptance:** 5 hallway tests (2 developers/investors, 3 non-energy MBAs): each completes a site check and explains the result in their own words within 2 minutes.
- **Priority:** P1 · **Owner:** designer, pm (test script) · **Depends on:** PM-7 to measure.

### PM-6. Performance and mobile budget (PM-added)
- **Problem:** The landing loads about 2.17 MB of HTML/JS/CSS/data/photo before tiles [C: sum of file sizes: map_data.js 1.20 MB, tx_counties.js 0.39 MB, hero 0.24 MB, Leaflet 0.15 MB, rest ~0.19 MB]. Curtailment, realized price and wind will grow map_data.js further. GitHub Pages gzips JS, but parse time on phones still matters, and LinkedIn traffic is mostly mobile.
- **Options:** split data by hub and lazy-load (keep file:// support via per-hub script files); round display fields; load counties as simplified topology; serve a smaller hero (WebP, ~80 KB).
- **Recommendation:** set a budget: landing interactive under 3 s on a mid-range phone over 4G, data per hub under 300 KB gzipped [A: targets]. Measure with Lighthouse before each release.
- **Acceptance:** Lighthouse mobile performance >= 80 on index.html; no layout shift on result; 390 px pass by designer.
- **Priority:** P1 · **Owner:** engineer, designer · **Depends on:** H3 data shape.

### PM-7. Product analytics to learn what users do (PM-added)
- **Problem:** We will post on LinkedIn and learn nothing except likes. No analytics exist today.
- **Recommendation:** privacy-friendly, cookie-less analytics (e.g. GoatCounter, Plausible or Cloudflare Web Analytics) with 6 custom events: pin_dropped, result_viewed_10s, csv_exported, share_link_copied, alt_node_opened, lmp_scenario_changed. No personal data, no cookie banner needed [A: confirm per tool]. Adding a third-party script is an external side effect, so it needs Harrison's OK.
- **Acceptance:** dashboard shows north-star and the 3 supporting metrics weekly; privacy note on the sources page.
- **Priority:** P1 (before Post 1 ideally) · **Owner:** engineer · **Depends on:** Harrison OK.

### PM-8. Feedback loop from LinkedIn and experts (PM-added)
- **Problem:** PLAN.md asks "which POI or hub would help your investment review?" but there is no structured way to collect and act on answers.
- **Recommendation:** UTM-tagged links per post; GitHub issue templates ("Request a node/hub", "Number looks wrong", "Feature idea"); a "Was this useful? / Tell us what you'd decide" link under every result; 5 structured 20-minute conversations with developers / PF bankers within 2 weeks of Post 1 (Harrison's network; doubles as recruiting outreach; any message needs Harrison's approval of the final text). PM keeps a feedback log and turns it into backlog changes.
- **Acceptance:** templates live; feedback log in docs/FEEDBACK.md; each piece of feedback has a backlog decision within a week.
- **Priority:** P1 · **Owner:** pm, engineer (templates), Harrison (conversations) · **Depends on:** PM-7.

### PM-9. SEO and shareable result links (PM-added)
- **Problem:** Site check already writes state to the URL hash, but crawlers and LinkedIn previews ignore hashes, so every shared link previews the same generic page.
- **Recommendation:** generate one static page per node (95 pages, e.g. /node/GRYH_SLR_RN.html) from Python at build time with title "GRYH_SLR_RN solar basis vs HB_WEST, <window>", key numbers, an Open Graph image (chart PNG) and a link into Site check; "Download chart PNG" button for people who post screenshots anyway. Developers already search node names.
- **Acceptance:** sharing a node page on LinkedIn shows that node's chart and number in the preview; pages pass the same QA number check.
- **Priority:** P2 · **Owner:** engineer, designer · **Depends on:** H3 numbers stable.

### PM-10. Legal disclaimers and real-asset naming sensitivity (PM-added)
- **Problem:** We label real, identifiable operating plants "unfavorable" and will publish their curtailment, on a hypothetical profile. Owners, lenders and Harrison's future employers will read it. Also not investment advice, not affiliated with ERCOT, "as is".
- **Recommendation:** neutral language ("below hub in this window" instead of "unfavorable"), node IDs first, plant names only as location evidence; a standard disclaimer block ("Historical public data, estimates, not investment advice, not a forecast, not affiliated with ERCOT or any plant owner") on every page and export; a correction path ("think a number is wrong? open an issue") with a 72-hour response promise.
- **Acceptance:** PM copy review of all pages; disclaimer in CSV headers and page footers.
- **Priority:** P0 (copy) · **Owner:** pm, designer · **Depends on:** none.

### PM-11. Naming and brand (PM-added)
- **Problem:** "ERCOT Basis Explorer" now covers site check, curtailment, LMP school and soon a virtual plant and a game. It also leads with a trademark of an organization we are not affiliated with.
- **Options:** a) keep the name, add "not affiliated"; b) umbrella brand with descriptive sub-products (e.g. "<Brand> Site Check", "<Brand> LMP Lab", "<Brand> Plant"); c) personal brand ("by Harrison Cho") as the umbrella.
- **Recommendation:** decide before Post 1, because links and screenshots live forever. PM suggests b with a short, ownable name; keep "ERCOT" as a descriptor, not the brand. Candidate names need availability checks (domain, GitHub, LinkedIn page) [A].
- **Acceptance:** Harrison picks one; repo, page titles, OG images and the Short use it consistently.
- **Priority:** P1 · **Owner:** Harrison (decision), pm (options), designer (wordmark) · **Depends on:** none.

### PM-12. Monetization optionality (PM-added)
- **Problem:** Not a goal now, but some choices close doors: non-commercial-only data (Open-Meteo free tier [A]), tile terms, MIT-licensed everything, user data practices.
- **Recommendation:** keep options open at zero cost: prefer data sources that allow commercial use (EIA, NREL, NOAA, ERCOT public), keep derived-data pipeline separable from the UI, log which features would be "pro" candidates (alerts on a node, bulk export, custom profile upload, PF engine xlsx). Do not charge anything while Harrison is recruiting; credibility is the asset.
- **Acceptance:** sources page notes commercial-use status per source.
- **Priority:** P3 · **Owner:** pm · **Depends on:** PM-1.

### PM-13. Recruiting portfolio angle for PF / LevFin Summer 2027 (PM-added)
- **Problem:** The product is Harrison's strongest proof of skill for PF/LevFin, but a recruiter will spend 90 seconds on it.
- **Timing:** MBA investment-banking summer recruiting for Summer 2027 is likely concentrated in Dec 2026 - Jan 2027 [A: verify each target bank's timeline]. So the **PF engine + one clean case study should be public by early January**, earlier than the Virtual Plant.
- **Recommendation:** a one-page case study (problem, data, method, result, what I'd tell a lender; with the GRYH vs BUZI number and a DSCR consequence from the PF engine), a 60-second demo video, and a one-line resume bullet that is stage-accurate ("built and published", not "used by"). Interview talking points: why solar-weighting matters, how basis flows into debt sizing under a hub hedge, how curtailment differs from basis, how we validated. Keep claims consistent with the latest resume; no confidential data from prior employers in any example.
- **Acceptance:** case study PDF + demo link ready; Harrison approves wording; numbers match the live site.
- **Priority:** P1 · **Owner:** pm (outline), youtuber (demo video), Harrison · **Depends on:** H3, H5.

### PM-14. Storage/hybrid lens and day-ahead vs real-time (PM-added)
- **Problem:** New ERCOT solar is increasingly paired with batteries, and the paid tools (Modo, Tyba, Barrio) focus on storage. Also many hedges settle day-ahead or at the hub; we use 15-min RT only.
- **Options:** a) show a simple "midday-to-evening spread" at each node (e.g. average evening price minus solar-hour price) as a storage hint; b) DA basis alongside RT; c) full BESS dispatch model (out of scope).
- **Recommendation:** b first (one more ERCOT report, small), then a. Not c.
- **Acceptance:** DA and RT solar-weighted basis shown side by side for the same window with labels.
- **Priority:** P2 · **Owner:** data-scientist, modeller · **Depends on:** PM-2.

### PM-15. Policy and market-rule realism for the PF engine and game (PM-added)
- **Problem:** The plant and game will be judged by finance people on whether assumptions are current. Items that change results materially: 2025 federal tax law changes to solar/wind credits and transferability; Texas property tax abatement regime; RTC+B (live 2025-12-05 [S]); large West Texas transmission (Permian plan) that could change basis; ERCOT firming/reliability proposals.
- **Recommendation:** an "Assumptions register" (docs/ASSUMPTIONS.md) with each item, source, date checked, and how it enters the model; refresh quarterly.
- **Acceptance:** every PF input traces to a row; each row has a source URL and check date.
- **Priority:** P1 · **Owner:** pm (register), modeller · **Depends on:** H5.

### PM-16. Harrison's time budget and lab scope control (PM-added)
- **Problem:** Today alone added curtailment, LMP tab, redesign, Virtual Plant, company game and a 15-item proactive list. Harrison is a full-time MBA student with finals and recruiting in December/January [A]. The lab can generate scope faster than he can review and approve it, and every public step needs his OK.
- **Recommendation:** WIP limit of 2 user-facing streams at a time; each milestone ends with a 10-minute review packet for Harrison (what changed, screenshots, decisions needed). Anything not on Now/Next stays in this backlog, not in STATUS "queued".
- **Acceptance:** STATUS shows at most 2 active streams; decisions-needed list is short and dated.
- **Priority:** P1 · **Owner:** director, pm · **Depends on:** none.

---

## 6. Roadmap (Now / Next / Later)

Dates are targets [A], set from today (Sat 2026-11-28). Each milestone closes only after QA re-verification and a STATUS update (CLAUDE.md).

### NOW: through ~Sun 2026-12-06 -> Milestone M1 "Revenue truth v0.2"
1. **Ship what is built:** QA + deploy the Site check redesign (H2 with copy fixes) and the LMP tab (H6). Needs Harrison's OK to push.
2. **Finish curtailment + realized price (H3):** complete SCED extraction (151/295 days at 19:00 UTC), resource -> RN mapping from NP4-160-SG, common-window revenue stack with real profiles, CURTAILMENT_METHOD.md, QA recompute.
3. **P0 hygiene:** refresh live with freshness badge (H1, PM-2), sources/terms page + disclaimers + neutral wording (PM-1, PM-10), validation steps 1-2 (PM-3).
4. **First regional insight view** (H3 option c): season x hour archetypes with generated sentences.
- **Content (timing changed 2026-11-28, see H11 / docs/LINKEDIN_SERIES.md):** **LinkedIn Post 1 = DMD LP -> LMP** ("What is LMP?" tab), target **Tue Dec 8**, as soon as the LMP tab is deployed + disclaimers/sources page live + name decided (PM-11); no real-plant numbers, so it can lead before M1. **Post 2 = "same sun, different grid"** (product + GRYH vs BUZI, curtailment if ready), target **Tue Dec 15**, only after M1 QA PASS and a week of green refreshes. Short 01 the same week as Post 2. Optional Post 3 (AI lab, monitor recording after redaction check) Thu Dec 17 or Tue Jan 5.

### NEXT: ~Dec 7 2026 - mid Jan 2027 -> Milestones M2 "Lender view" and M2.5 "Plant Day 1"
1. Analytics + feedback loop (PM-7, PM-8) live before or with Post 1 traffic.
2. **PF engine v1 (H5)** with hand-checked tests and xlsx export; assumptions register (PM-15).
3. Recruiting case study + demo video (PM-13), targeted for early January.
4. Electrical context in results (PM-4 a+c), onboarding chips (PM-5), performance budget (PM-6).
5. Wind toggle (H4) using pooled profiles; DA vs RT basis (PM-14 b).
6. **Virtual Plant dashboard + event engine** (H8 option a/b): SCADA-style dashboard on PF engine + real prices, seeded events, "SIMULATED" everywhere; small static 3D diorama as the vertical slice.
- **Content:** **LinkedIn Post 4 at M2** (was "Post 2") for the PF/LevFin audience ("what $X/MWh of basis does to a project's debt", PF engine screenshot + xlsx), target **Tue Jan 12, 2027** [A]; pull forward if recruiting deadlines are earlier. Short on the LMP tab ("I taught an LP to set electricity prices"). Lab-monitor Short anytime after redaction check.

### LATER: from ~mid Jan 2027 -> Milestones M3 "I acquired a power plant" and M4 "Run the company"
1. **Voxel 3D walkable site (H8)**, after the diorama tests well (>= 4/5 "felt like being there" from 5 testers).
2. **LinkedIn Post 5 "I just acquired a 100 MW solar plant in West Texas. (It's simulated. The prices are real.)"** only when 3D + dashboard pass UX review on desktop and 390 px. Avoid "virtual power plant/VPP" wording (industry term for aggregated DERs). Post 6 (first decision card) at M4; Post 7 (feedback roundup + gas teaser, H12) optional.
3. **Finance-team decision cards (H9):** 5 highest-impact cards first.
4. Planned-transmission panel (H7), static node pages + OG images (PM-9), storage spread hint (PM-14 a), LMP "real-world echo" (H6 b).
5. Monetization review (PM-12) only after recruiting season.

### Decisions needed from Harrison (short list)
1. OK to push the redesign + LMP tab to the public site (Now 1).
2. Add ERCOT secrets to GitHub Actions (Now 3).
3. Pick the product name/umbrella before Post 1 (PM-11).
4. OK to add a cookie-less analytics script (PM-7).
5. Confirm recruiting timeline assumption (PF engine + case study by early January) (PM-13).
6. Approve the LinkedIn series plan and series tag "Shadow Prices"; review Post 1/2 drafts (H11, docs/LINKEDIN_SERIES.md). Confirm the "solar development" and "consultant studies" wording matches your own experience.

---

## 7. Card index

| ID | Card | Priority | Status | Owner |
|---|---|---|---|---|
| H1 | Basis explorer core + refresh | P0 | Done v0.1 / refresh blocked | engineer, qa |
| H2 | Site check | P0 / P1 | Built | designer, qa, modeller |
| H3 | Curtailment + realized price + regional insight | P0 | In progress | data-scientist, modeller, designer, qa |
| H4 | Solar vs wind profiles | P2 | Idea | modeller |
| H5 | PF engine | P1 | Idea | modeller |
| H6 | What is LMP? | P0 / P2 | Built | modeller, qa |
| H7 | Planned transmission layer | P2 | Idea | gis-engineer |
| H8 | Virtual Plant | P1 / P2 | Idea (queued) | designer, engineer |
| H9 | Company-operations game | P2 | Idea | modeller, designer |
| H10a | GPT backup, lab monitor | P3 | Done | engineer |
| H10b | Shorts + LinkedIn timing | P1 | Packaged, not posted (LinkedIn -> H11) | youtuber, pm |
| H11 | LinkedIn series "Shadow Prices" | P1 | Ready (plan + 2 drafts, not posted) | pm, youtuber, Harrison |
| H12 | Gas plant expansion of simulated plant | P3 | Idea | pm, modeller |
| PM-1 | Data licensing/terms | P0 | Ready | pm, engineer |
| PM-2 | Refresh ops within ERCOT limits | P0 | Blocked (secrets) | engineer |
| PM-3 | Validation vs real outcomes | P0 / P1 | Ready | qa, data-scientist |
| PM-4 | Electrical reality (substation/kV) | P1 | Ready | gis-engineer |
| PM-5 | Onboarding by persona | P1 | Idea | designer |
| PM-6 | Performance + mobile budget | P1 | Ready | engineer |
| PM-7 | Product analytics | P1 | Needs OK | engineer |
| PM-8 | Feedback loop | P1 | Idea | pm |
| PM-9 | SEO + shareable node pages | P2 | Idea | engineer |
| PM-10 | Disclaimers + naming sensitivity | P0 | Ready | pm, designer |
| PM-11 | Naming / brand | P1 | Needs decision | Harrison |
| PM-12 | Monetization optionality | P3 | Idea | pm |
| PM-13 | Recruiting portfolio angle | P1 | Idea | pm, Harrison |
| PM-14 | Storage lens + DA vs RT | P2 | Idea | data-scientist |
| PM-15 | Policy/assumptions register | P1 | Idea | pm, modeller |
| PM-16 | Time budget + WIP limit | P1 | Ready | director, pm |

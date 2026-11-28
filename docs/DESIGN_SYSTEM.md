# Design system: ERCOT Basis Explorer

Owner: designer · v2 · 2026-11-28 · implemented in `web/styles.css` (one stylesheet for every page, including the modeller's `lmp.html`; `map.css` and the v1 styles were folded in)

## Product flow (one task per screen)
| Page | Job | 5-second answer |
|---|---|---|
| `index.html` **Site check** (landing) | "I want to build solar here: does the grid pay more or less than the hub?" | Verdict chip + solar-weighted basis $/MWh + $ for your MW |
| `map.html` **Map explorer** | Browse all nodes, sort, compare two | Color of the dots + sortable table |
| `insights.html` **Case study** (nav label; URL unchanged) | The BUZI vs GRYH story (12 months), told as headline -> 3 findings -> evidence charts -> so-what | One data-computed lead sentence + number line |

| `lmp.html` **What is LMP?** (modeller) | DC-OPF teaching dashboard | owned by modeller; inherits tokens, nav, cards, buttons, tables from `styles.css`; its own classes are `.lmp-*` |

Nav order everywhere: Site check · Map explorer · Case study · What is LMP?. At <= 440 px "Map explorer" collapses to "Map" (`<span class="nl-x">&nbsp;explorer</span>`; nbsp because nav links are flex containers and would drop a plain leading space). Markup: `<nav class="topnav"><div class="wrap"><a class="brand">…</a><a class="nl" aria-current="page">…</a>…</div></nav>`. The v1 markup (`<span class="brand">` + plain `<a>`) is still styled via a compat rule, so `lmp.html` works with either.

## References (what we borrowed)
1. **Electricity Maps** app (https://app.electricitymaps.com/map): floating search over a full-bleed map, plain-language layer names with one-line descriptions, quiet chrome. Borrowed: big search field as the primary control, sentence-style labels ("Electricity price: day-ahead wholesale prices") for our metrics.
2. **Grid Status Nodal Price Map** (https://docs.gridstatus.io/monitor/map-application, https://blog.gridstatus.io/analyzing-lmps-with-a-nodal-price-map): search a node by name to zoom, click a node to open a detail panel with a chart, fixed vs dynamic color scale. Borrowed: click-node-to-detail, name search, a fixed diverging scale so colors mean the same thing across views.
3. **Interconnection.fyi** (https://www.interconnection.fyi/): one big sentence with the key number colored ("Tracking **44,722** requests"), a freshness chip, pill filters. Borrowed: answer-as-a-sentence with the number emphasized, data-window chip, pill controls.
4. **Modo Energy** (https://modoenergy.com/): dark photographic hero, serif display headline, two clear CTAs, lots of whitespace. Borrowed: photo hero with dark gradient for legibility, serif display type for the headline only.
5. **Network Map / Smart Spatial Search** (https://networkmap.energy/docs/getting-started): one search box that accepts places, assets and raw coordinates ("-37.81, 144.96"). Borrowed: single search for county / city / plant / node name / `lat, lon`.
6. **SaaSFrame map UI patterns** (https://www.saasframe.io/patterns/maps-c7253): markers must lead to a detail view tied to the selection, keep a list/search route for exact retrieval, distinguish scope changes from presentation changes, show units and freshness. Borrowed: result card always names the object, distance, units and window; Nearby alternatives is the list route.

## Tokens
**Color** (CSS custom properties in `site.css`)
| Token | Value | Use | Contrast on white |
|---|---|---|---|
| `--ink` | #121722 | text, primary buttons | 17.9:1 |
| `--ink-2` | #3c4554 | secondary text | 9.6:1 |
| `--muted` | #5b6472 | captions, axes | 6.1:1 |
| `--line` / `--line-2` | #e4e6ea / #cdd2d9 | borders, gridlines | decorative |
| `--bg` / `--surface` / `--soft` | #f7f6f2 / #fff / #f0efe9 | page (warm paper), cards, wells | |
| `--below` | **#1f5fa8** | node earned less than hub | 6.4:1 |
| `--above` | **#b8470a** | node earned more than hub | 5.3:1 |
| `--below-tint` / `--above-tint` / `--neutral-tint` | #e7eef8 / #fbede3 / #eef0f2 | verdict chip and alternative-row backgrounds | text on tints stays ≥ 4.5:1 |
| `--sun` | #f2b33d | solar profile silhouette, focus halo, pin | decorative only, never text |
| `--night` | #0d1620 | hero overlay | |

Diverging pair kept at #1f5fa8 / #b8470a: it is CVD-safe (blue vs orange separates for protan/deutan/tritan), both pass 4.5:1 as text, and it is already used by the Insights heatmap and Map legend, so color means one thing across the product. Green/red is never used for basis. Every colored number also carries an explicit sign (+ / −) and an arrow in verdict chips, so color is never the only cue.

**Type**: UI = system sans (`system-ui, -apple-system, "Segoe UI", Roboto, ...`). Display (hero H1 and page H1 only) = system serif (`"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif`), no web fonts (no CDN rule). Numbers use `font-variant-numeric: tabular-nums`.
Scale (px): 12 · 13 · 14 · 16 (body) · 18 · 22 · 28 · 36 · 54 (hero desktop; 34 at ≤ 600 px). Line-height 1.5 body, 1.1 display.

**Space**: 4-pt grid: 4, 8, 12, 16, 24, 32, 48, 64. Content max-width 1200 px (Site check / Map), 1100 px (Insights reading width).
**Radius**: 8 (inputs, small cards), 14 (cards), 999 (chips/pills). **Shadow**: `--shadow-1` resting cards, `--shadow-2` floating panels/search.
**Motion**: 150 ms ease-out for hover/focus; 250 ms fade + 6 px rise for result reveal; 300 ms pin drop; all disabled under `prefers-reduced-motion`.
**Touch**: every control ≥ 44 × 44 px. **Focus**: 2 px ink ring + 4 px sun halo (`:focus-visible`), visible on light and dark.

## Components
- **Top nav** (sticky, translucent): sun-on-horizon mark + "Basis Explorer", three links, current page underlined (`aria-current="page"`).
- **Hero** (Site check): CC-BY photo of Big Star Solar (Bastrop County, TX) with its substation (fitting: basis depends on the POI substation) under a left-to-right night gradient. Serif H1, one-line sub with live counts from the data, the search combobox, example chips.
- **Search combobox**: ARIA 1.2 combobox + listbox, arrow keys / Enter / Esc. Accepts `lat, lon` (either order is detected), Texas county (Census names, area-weighted centroids), a short list of approximate city centers (search convenience only; never used in any number), EIA plant names, and node IDs.
- **Map workspace**: Leaflet (vendored), OSM tiles (Esri Light Gray when there is no Referer), county outlines always drawn as a fallback. Click/tap drops a pin; the pin is draggable; a "Drop pin at map center" button covers keyboard users. A dashed line joins pin → snapped node with a distance label.
- **Result card**: node + plant + distance (km and mi), verdict chip, big solar-weighted basis, the dollar sentence with an editable MW field, hub segmented control (zone default marked), percentile strip (all eligible nodes as ticks, this node highlighted), stat tiles (negative-price share, capture price node vs hub, coverage/history), honest-approximation note.
- **Revenue stack (per MW)**, inside the result card: Hub price (solar-weighted hub capture) → ± Basis effect → Curtailment effect → = Realized, each in $/MWh and $/MW-yr with a mini waterfall bar. $/MW-yr = $/MWh × (window `generation_mwh` / `profile_ac_mw`); basis $/MW-yr = `basis_impact_usd` / `profile_ac_mw`. The curtailment row reads `metrics[hub].window.curtailment_share` and `realized_price_usd_mwh` when present (assumed: realized price is per *delivered* MWh, delivered = potential × (1 − curtailment_share); confirm with modeller); otherwise it renders a hatched "coming soon" slot and the total is labelled "Node price, before curtailment". The footnote states MWh per MW and capacity factor of the hypothetical profile.
- **Technology toggle**: segmented `Solar | Wind (soon)`; Wind is `aria-disabled` and explains it needs a wind profile.
- **Verdict chip** (neutral wording, PM-10, v=20261128d): ▲ "Above HUB historically" (above tint, text #8a3507) · ▼ "Below HUB historically" (below tint, text #174a85) · ● "Near HUB historically" (|basis| <= $1.00/MWh). Next to the chip: "Band: ±$1.00/MWh [Assumed]". Under the result card a quiet `.disclaim` block: straight-line nearest node may not be the electrically correct node; results describe the node's historical prices, not the named plant's performance, and are not a recommendation.
- **Charts** (inline SVG, no library): monthly diverging bars (partial months dashed + faded, withheld months hatched with "n/a"); hour-of-day bars (Central time) with the hypothetical solar profile as a sun-colored silhouette behind; hover/focus tooltips; every chart carries its unit and the quiet caveat line.
- **Nearby alternatives**: up to 5 nearest located nodes with data for the same hub; distance from the pin, basis, and $ difference for the chosen MW; each row re-centers the check on that node.
- **Disclosure** (`<details>`): "What is basis?" with the PLAN.md hand example (10 / 30 MWh, +$5 / −$7 → −$1 simple, −$4 weighted, −$160 impact) and "Method & caveats" with Sourced / Calculated / Assumed tags.
- **Tags**: Sourced (blue), Calculated (green), Assumed (amber) pills, unchanged meaning from v1.

## States
- **Empty** (no pin): result column shows three numbered steps and example chips.
- **Snapped to county centroid** (no plant-located node within 60 km): amber "Approximate node location" notice.
- **Far** (nearest node > 60 km): warning that the result says little about this site.
- **Outside Texas**: no snap; message explains ERCOT covers most, not all, of Texas.
- **Withheld** (coverage < 95%): numbers replaced by the reason from the data file (e.g. "coverage 41.1% < 95%"), hatched bars; alternatives still shown.
- **Missing hour arrays** (older `map_data.js`): hour chart shows "Hour-of-day data not in this data build" instead of zeros.
- **Missing `map_data.js`**: banner; search and map still work for locations.

## Data rules the UI follows
- Every number comes from `map_data.js` / `node_locations.js`. The browser only does display arithmetic: MW scaling (impact per MW = window `basis_impact_usd` / `meta.profile_ac_mw`), differences between two nodes, ranks, and haversine distances. These are labelled Calculated.
- Default hub = `meta.hub_for_zone[zone]`; if that field is absent the UI falls back to the hub with the zone's name (LZ_WEST → HB_WEST, ...), flagged in code.
- Unmapped nodes (no cited coordinates) are never used for pin snapping; they stay in the Map explorer table.

## Case study page (v=20261128d)
- **Lead**: serif H1 written by `app.js` from `data.js` only (gap = GRYH − BUZI solar-weighted basis; $ = basis-impact difference; $/MW-yr = $ / `profile_ac_mw`). Static fallback H1 has no numbers. Deck sentence + a number-line figure (hub at 0, both nodes as dots, bracket with the gap).
- **Findings**: three columns (one on <= 900 px), ink top rule, serif big number, bold one-line claim, 2-sentence support, "See the chart" link to its evidence panel. Not numbered: they are parallel, not a sequence.
- **Evidence panels**: small grey label says what the chart is (metric, unit, direction); the H2 is the one-line takeaway computed from data (e.g. "BUZI's worst month was Dec 2025 at −$13.27/MWh"). Each new chart has a "Show the numbers" `<details>` table as the accessible alternative.
- **Winter** = Nov, Dec, Jan (story grouping, labelled Assumed). Winter bars ink, other months #8a929e (3.2:1 on white, non-text).
- **So-what**: sun-tint panel, serif H2, 4 developer implications computed from the same numbers, a quiet closing caveat, CTAs to Site check and Map.
- Signs use U+2212 + word joiner (U+2060) so "−$3.72" never wraps between sign and number.

## Guidelines pass (v=20261128d)
`html{scroll-padding-top:76px}` (sticky nav never covers anchors/focus), `text-wrap:balance` on headings, `touch-action:manipulation`, 44 px targets for segmented buttons, MW stepper, table sort/row buttons, details summaries, Leaflet zoom on coarse pointers and LMP controls; disabled/"soon" text raised to #5f6773; hero photo credit on a dark pill; icon-only mobile search button has `aria-label`; result-card node name is an H2 (was a `<p>` above an H3); Map compare heading H4 -> H3; SVG bar focus uses a stroke instead of `outline:none`.

## Inner-page hero + insight-first Case study (v=20261128e)
- **Photo credit**: no overlay text on the Site check hero. Every page footer carries one line: "Photo credit: Big Star Solar Project ... Nv8200p, CC BY 4.0 (Site check hero). All image credits" -> `assets/CREDITS.md`.
- **`.phero` page hero** (Map explorer, Case study, What is LMP?): same night palette as the Site check photo hero so the product reads as one; faint 48 px engineering-grid texture; a sun-tinted glow top-right; sentence-case kicker pill (sun dot), serif H1, one-line lead, meta line, optional stats row, quiet note with a sun rule. The right side is a texture drawn by `web/pagehero.js` from each page's own subject, masked to fade behind the text:
  - Map: Texas county mesh (Census) + every located solar node colored by solar-weighted basis vs its zone hub (hidden <= 600 px, the real map follows).
  - Case study: "gap fingerprint", one rounded square per month x hour, brightness = GRYH minus BUZI price gap, with a caption saying so.
  - LMP: fictional schematic one-line with one full (orange) export line and $12 / $45 prices, the idea the page teaches.
- **`.lift`**: the first body module (Map control bar, Case study headline figure, LMP scenario picker) overlaps the hero's bottom edge by 56 px (40 px on phones), like the Site check workspace.
- **Case study structure**: hook question H1 ("Same sun. Same Texas. Different price?") + data-computed answer line; headline figure (4 stats + number line); then four insight sections, each = ink rule, big serif number, one-line claim (H2), 1-2 sentence explanation, then its chart: 13 of 13 months -> monthly basis; 37% on 16% of MWh -> monthly gap $; 3.1x after sunset -> hour-of-day gap (+ heatmap detail); -$10.0K vs +$4.5K per MW-yr -> basis per MW-yr bars. Then takeaways, numbers table, method.
- Map control labels are sentence case (no tracked all-caps).
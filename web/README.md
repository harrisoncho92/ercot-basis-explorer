# ERCOT Basis Explorer: web

Static page, plain HTML/CSS/vanilla JS. No build step, no npm, no CDNs.

## View
- Open `index.html` directly in a browser. It works on `file://` because data is loaded with `<script src="data.js">`, not `fetch`.
- Or serve the folder: `python -m http.server -d web 8000` from the project root, then open http://localhost:8000.
- GitHub Pages: publish the `web/` folder (or copy it to `docs/`). All paths are relative.

## Regenerate `data.js`
```
python web/build_data.py [path/to/export_dir]
```
Default export dir: `data/exports/12m_BUZI_GRYH_vs_HB_WEST` (needs `summary.json` and `heatmap_month_hour.csv`).
The script only repackages those files as `window.BASIS_DATA = {summary, heatmap}`. The browser does formatting and plotting only.
`data.js` is committed so the page works without running Python.

## Files
- `index.html` + `sitecheck.js`: Site check landing (pin -> nearest node -> verdict, revenue stack, monthly/hourly charts, alternatives). Reads `map_data.js`, `geo/node_locations.js`, `geo/tx_counties.js`.
- `insights.html` + `app.js` + `data.js`: Insights (BUZI vs GRYH story; was `index.html`)
- `map.html` + `map.js`: Map explorer (deep link `map.html#node=ID&hub=HB_X`)
- `styles.css`: the one shared design system for every page (see `docs/DESIGN_SYSTEM.md`)
- `assets/`: hero photo + `CREDITS.md`
- `data.js`: generated data
- `build_data.py`: generator (Python stdlib only)

## Notes
- Missing or withheld metrics render as "n/a" or "Withheld" with the reason, never as zero.
- Map is not included until node coordinates have a cited source.
- Nodes are fixed to BUZI_SLR_RN and GRYH_SLR_RN. To add nodes, edit `NODES` and `COLOR` in `app.js`.

## What is LMP? (lmp.html)
- `lmp.html`, `lmp.css` (scoped `.lmp-*`), `lmp.js` (page), `lmp_model.js` (LP solver + DC-OPF, no DOM).
- Fictional teaching network solved live in the browser; no data files. Definitions: docs/DATA_CONTRACT.md, section "LMP teaching model".
- Solver tests: open `tests/lmp_test.html` in a browser (expects `../web/lmp_model.js`).

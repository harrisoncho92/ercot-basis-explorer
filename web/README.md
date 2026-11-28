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
- `index.html`, `styles.css`, `app.js`: the page
- `data.js`: generated data
- `build_data.py`: generator (Python stdlib only)

## Notes
- Missing or withheld metrics render as "n/a" or "Withheld" with the reason, never as zero.
- Map is not included until node coordinates have a cited source.
- Nodes are fixed to BUZI_SLR_RN and GRYH_SLR_RN. To add nodes, edit `NODES` and `COLOR` in `app.js`.

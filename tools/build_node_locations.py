"""Build data/geo/node_locations.csv: ERCOT solar Resource Node -> EIA-860M plant, with evidence.

Chain: NP4-160-SG (RN -> unit substation/unit, kV, load zone)
       -> ERCOT CDR 'Unit Details' (unit code -> unit name, county, fuel, MW)
       -> EIA-860M Operating/Planned (plant id, name, county, MW, lat/lon)
Never places from a name alone: a plant point needs >= 2 of {county, MW +/-10%, name} to agree
(high = all three). Otherwise county centroid (approximate) or unmapped.
"""
import sys, os, csv, io, json, glob, re, zipfile, difflib, datetime
from collections import Counter
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
from xlsx_read import read_sheet

ML = sys.argv[1] if len(sys.argv) > 1 else 'ML2'
CDR = os.path.join(ROOT, 'data/raw/geo/CapacityDemandandReservesReport_December2025.xlsx')
EIA = os.path.join(ROOT, 'data/raw/geo/eia860m_october_generator2026.xlsx')
NAME_OK = 0.75
MAPZIP = glob.glob(os.path.join(ROOT, 'data/raw/np4-160-sg/*%s*.zip' % ML))[0]
TODAY = datetime.date.today().isoformat()
SRC_MAP = os.path.basename(MAPZIP)


def norm_county(c):
    return re.sub(r'[^A-Z]', '', (c or '').upper().replace('COUNTY', ''))


STOP = {'SOLAR', 'ENERGY', 'PROJECT', 'LLC', 'FARM', 'FARMS', 'PV', 'POWER', 'CENTER', 'THE', 'RANCH', 'PARK', 'SLR',
        'UNIT', 'I', 'II', 'III', 'IV', 'PHASE', 'FACILITY', 'GENERATING', 'STORAGE', 'BESS', 'HOLDINGS', 'LP', 'AND', 'OF'}


def toks(name):
    t = re.sub(r'[^A-Z0-9 ]', ' ', (name or '').upper()).split()
    return [x for x in t if x not in STOP and not re.fullmatch(r'(U|PH|PHASE)?\d+[A-Z]?', x)]


def name_sim(a, b):
    ta, tb = toks(a), toks(b)
    if not ta or not tb:
        return 0.0
    ja, jb = ''.join(ta), ''.join(tb)
    sa, sb = set(ta), set(tb)
    overlap = len(sa & sb) / min(len(sa), len(sb))
    ratio = difflib.SequenceMatcher(None, ja, jb).ratio()
    contain = 0.9 if (ja in jb or jb in ja) else 0.0
    return round(max(overlap, ratio, contain), 2)


# ---------- ERCOT NP4-160-SG ----------
z = zipfile.ZipFile(MAPZIP)


def rd(pat):
    n = [x for x in z.namelist() if pat in x][0]
    return list(csv.DictReader(io.StringIO(z.read(n).decode('utf-8-sig'))))


ru = rd('Resource_Node_to_Unit_')
sp = rd('Settlement_Points_')
rn_units = {}
for r in ru:
    rn_units.setdefault(r['RESOURCE_NODE'], []).append((r['UNIT_SUBSTATION'], r['UNIT_NAME']))
rn_info = {}
for r in sp:
    rn = (r.get('RESOURCE_NODE') or '').strip()
    if rn and rn not in rn_info:
        rn_info[rn] = r

# ---------- CDR ----------
cdr = {}
for x in read_sheet(CDR, 'Unit Details')[3:]:
    x = list(x) + [None] * 12
    if x[2]:
        cdr[x[2]] = dict(name=x[0], inr=x[1], tech=x[3], fuel=x[4], status=x[5], county=x[7], zone=x[8], mw=float(x[10] or 0))

# ---------- EIA-860M ----------
plants = {}
for sheet in ('Operating', 'Planned'):
    rows = read_sheet(EIA, sheet)
    h = [i for i, x in enumerate(rows) if x and x[0] == 'Entity ID'][0]
    H = {n: i for i, n in enumerate(rows[h])}
    for x in rows[h + 1:]:
        x = list(x) + [None] * (len(H) - len(x))
        if x[H['Plant State']] != 'TX' or x[H['Technology']] != 'Solar Photovoltaic':
            continue
        if (x[H['Balancing Authority Code']] or '').strip() != 'ERCO':
            continue
        try:
            mw = float(x[H['Nameplate Capacity (MW)']]); lat = float(x[H['Latitude']]); lon = float(x[H['Longitude']])
        except Exception:
            continue
        pid = x[H['Plant ID']]
        p = plants.setdefault(pid, dict(plant_id=pid, name=x[H['Plant Name']], county=x[H['County']], mw=0.0, lat=lat, lon=lon, sheets=set()))
        p['mw'] += mw
        p['sheets'].add(sheet)
for p in plants.values():
    p['sheets'] = '+'.join(sorted(p['sheets']))
by_county = {}
for p in plants.values():
    by_county.setdefault(norm_county(p['county']), []).append(p)

GISF = os.path.join(ROOT, 'data/raw/geo/GIS_Report_October2026.xlsx')
_g = read_sheet(GISF, 'Project Details - Large Gen')
_h = [i for i, x in enumerate(_g) if x and x[0] == 'INR'][0]
gis_sol = [x + [None] * 31 for x in _g[_h + 1:] if x and x[0] and str(x[0])[0].isdigit() and (x + [None] * 31)[8] == 'SOL']
cent = {}
for r in csv.DictReader(open(os.path.join(ROOT, 'data/geo/tx_county_centroids.csv'), encoding='utf8')):
    cent[norm_county(r['name'])] = (float(r['lat']), float(r['lon']), r['name'])

S_NP4 = 'ERCOT NP4-160-SG %s (%s)' % (ML, SRC_MAP)
S_CDR = 'ERCOT CDR Dec 2025 Unit Details (CapacityDemandandReservesReport_December2025.xlsx, posted 2025-12-19)'
S_EIA = 'EIA-860M Oct 2026 (october_generator2026.xlsx, modified 2026-11-24)'
S_GIS = 'ERCOT GIS Report Oct 2026 (GIS_Report_October2026.xlsx, posted 2026-11-02)'
S_CEN = 'U.S. Census cb_2023_us_county_500k (county centroid, approximate)'

cands = json.load(open(os.path.join(ROOT, 'data/geo/solar_rn_candidates.json')))
out = []
for rn in cands:
    info = rn_info.get(rn)
    units = rn_units.get(rn, [])
    row = dict(settlement_point=rn, lat='', lon='', location_type='unmapped', confidence='low', eia_plant_id='', plant_name='', county='',
               capacity_mw='', load_zone=(info or {}).get('SETTLEMENT_LOAD_ZONE', ''), substation=(info or {}).get('SUBSTATION', ''),
               kv=(info or {}).get('VOLTAGE_LEVEL', ''), evidence='', sources='', mapped_on=TODAY)
    if not info:
        row['evidence'] = 'not found in NP4-160-SG %s Settlement_Points' % ML
        out.append(row); continue
    ev = ['NP4-160-SG: %d unit(s) %s' % (len(units), ','.join('%s_%s' % u for u in units[:6]))]
    linked = [('%s_%s' % u, cdr['%s_%s' % u]) for u in units if '%s_%s' % u in cdr]
    solar = [(k, c) for k, c in linked if (c['fuel'] or '').upper().startswith('SOLAR')]
    nonsolar = [(k, c) for k, c in linked if not (c['fuel'] or '').upper().startswith('SOLAR')]
    if not solar:
        ev.append('no solar unit found in CDR Dec 2025 Unit Details (' + ('non-solar: ' + ','.join('%s=%s' % (k, c['fuel']) for k, c in nonsolar) if nonsolar else 'unit codes not listed; likely commissioned after Dec 2025 or not CDR-eligible') + ')')
        row['evidence'] = '; '.join(ev); row['sources'] = S_NP4 + ' | ' + S_CDR
        out.append(row); continue
    mw = sum(c['mw'] for _, c in solar)
    cmw = {}
    for _, c in solar:
        cmw[c['county']] = cmw.get(c['county'], 0) + c['mw']
    county = max(cmw, key=cmw.get)
    ref_names = sorted({c['name'] for _, c in solar})
    ev.append('CDR: %s => "%s", county %s, %.1f MW solar, status %s' % (','.join(k for k, _ in solar), ' / '.join(ref_names)[:80], '/'.join(cmw), mw, '/'.join(sorted({c['status'] for _, c in solar}))))
    row['county'] = county.title(); row['capacity_mw'] = round(mw, 2)
    cn = norm_county(county)
    pool = by_county.get(cn, [])

    def best_sim(p):
        return max(name_sim(c['name'], p['name']) for _, c in solar)

    scored = []
    for p in pool:
        sm = abs(p['mw'] - mw) <= 0.10 * mw
        sn = best_sim(p)
        scored.append((int(sm) + int(sn >= NAME_OK), sn, -abs(p['mw'] - mw), p, sm, sn))
    scored.sort(key=lambda t: (t[0], t[1], t[2]), reverse=True)
    conf = 'low'; plant = None; how = ''
    if scored:
        rank, _, _, p, sm, sn = scored[0]
        nm = sn >= NAME_OK
        plant = p
        conf = 'high' if (sm and nm) else ('medium' if (sm or nm) else 'low')
        how = 'county=Y mw=%s (EIA %.1f vs ERCOT %.1f MW) name=%s (sim %.2f "%s" vs "%s")' % ('Y' if sm else 'N', p['mw'], mw, 'Y' if nm else 'N', sn, ref_names[0], p['name'])
        ties = [t for t in scored if t[0] == rank and t[4] == sm and (t[5] >= NAME_OK) == nm]
        if len(ties) > 1 and conf != 'high':
            conf = 'low'; how += '; ambiguous: %d equally ranked plants in county (%s)' % (len(ties), ', '.join(t[3]['name'] for t in ties[:4]))
        elif conf == 'medium' and sm and not nm and any(t[4] for t in scored[1:]):
            conf = 'low'; how += '; other plant(s) in county also MW-match'
    else:
        how = 'no EIA-860M TX/ERCO solar PV plant in county %s' % county
    if conf == 'low':
        alt = [(best_sim(p), p) for p in plants.values() if abs(p['mw'] - mw) <= 0.10 * mw and best_sim(p) >= 0.8]
        if len(alt) == 1:
            sn, p = alt[0]; plant = p; conf = 'medium'
            how = 'county=N (CDR %s vs EIA %s) mw=Y (EIA %.1f vs %.1f MW) name=Y (sim %.2f "%s" vs "%s")' % (county, p['county'], p['mw'], mw, sn, ref_names[0], p['name'])
    ev.append('EIA-860M: ' + how + ((' [EIA sheet: %s]' % plant['sheets']) if plant else ''))
    if conf in ('high', 'medium') and plant:
        row.update(lat=round(plant['lat'], 6), lon=round(plant['lon'], 6), location_type='plant_eia860m', confidence=conf,
                   eia_plant_id=plant['plant_id'], plant_name=plant['name'], county=plant['county'])
        row['sources'] = ' | '.join([S_NP4, S_CDR, S_EIA])
    elif cn in cent:
        la, lo, nm_ = cent[cn]
        row.update(lat=la, lon=lo, location_type='county_centroid', confidence='low', plant_name=ref_names[0], county=nm_)
        row['sources'] = ' | '.join([S_NP4, S_CDR, S_CEN])
        ev.append('no confident EIA plant match -> approximate county centroid (%s County)' % nm_)
    else:
        row['sources'] = S_NP4 + ' | ' + S_CDR
        ev.append('county not in Census list')
    row['evidence'] = '; '.join(ev)
    out.append(row)

# ---- GIS fallback for RNs whose units are not in the CDR (substation + kV equal to a unique GIS solar project POI) ----
for row in out:
    if row['location_type'] != 'unmapped' or not row['substation'] or row['evidence'].startswith('not found'):
        continue
    s = row['substation']
    hits = [g for g in gis_sol if re.search(r'(?<![A-Za-z0-9])' + re.escape(s) + r'(?![A-Za-z0-9])', g[4] or '', re.I)
            and re.search(r'(?<![0-9.])' + re.escape(str(row['kv']).replace('.0', '')) + r'\s*kV', g[4] or '', re.I)]
    if len(hits) != 1:
        continue
    g = hits[0]
    gmw = float(g[10] or 0); gcounty = g[5]
    cn = norm_county(gcounty)
    cands_ = [p for p in by_county.get(cn, []) if abs(p['mw'] - gmw) <= 0.10 * gmw and name_sim(g[1], p['name']) >= NAME_OK]
    ev = 'GIS Oct 2026: unique solar project POI "%s" equals NP4-160-SG substation %s @ %s kV => INR %s "%s", county %s, %.1f MW' % (g[4], s, row['kv'], g[0], g[1], gcounty, gmw)
    if len(cands_) == 1:
        p = cands_[0]
        row.update(lat=round(p['lat'], 6), lon=round(p['lon'], 6), location_type='plant_eia860m', confidence='medium', eia_plant_id=p['plant_id'],
                   plant_name=p['name'], county=p['county'], capacity_mw=round(gmw, 2))
        row['sources'] = ' | '.join([S_NP4, S_GIS, S_EIA])
        ev += '; EIA-860M: county=Y mw=Y (EIA %.1f vs GIS %.1f) name=Y ("%s" vs "%s") [EIA sheet: %s]; chain via POI substation only (no unit code) -> medium' % (p['mw'], gmw, g[1], p['name'], p['sheets'])
    elif cn in cent:
        la, lo, nm_ = cent[cn]
        row.update(lat=la, lon=lo, location_type='county_centroid', confidence='low', plant_name=g[1], county=nm_, capacity_mw=round(gmw, 2))
        row['sources'] = ' | '.join([S_NP4, S_GIS, S_CEN])
        ev += '; no EIA-860M plant matches county+MW+name -> approximate county centroid (%s County). GIS project is a queue entry (planned MW)' % nm_
    row['evidence'] = row['evidence'] + '; ' + ev

# ---- duplicate guard: one EIA plant may not be the point of two RNs unless both are high ----
use = {}
for row in out:
    if row['location_type'] == 'plant_eia860m':
        use.setdefault(row['eia_plant_id'], []).append(row)
for pid, rs in use.items():
    if len(rs) > 1:
        rs.sort(key=lambda r: (r['confidence'] == 'high',), reverse=True)
        for r_ in rs[1:] if rs[0]['confidence'] == 'high' and rs[1]['confidence'] != 'high' else []:
            cn = norm_county(r_['county'])
            la, lo, nm_ = cent[cn]
            r_.update(lat=la, lon=lo, location_type='county_centroid', confidence='low', eia_plant_id='')
            r_['evidence'] += '; EIA plant %s already used by %s -> downgraded to county centroid' % (pid, rs[0]['settlement_point'])

cols = ['settlement_point', 'lat', 'lon', 'location_type', 'confidence', 'eia_plant_id', 'plant_name', 'county', 'capacity_mw',
        'load_zone', 'substation', 'kv', 'evidence', 'sources', 'mapped_on']
with open(os.path.join(ROOT, 'data/geo/node_locations.csv'), 'w', newline='', encoding='utf8') as f:
    w = csv.DictWriter(f, cols); w.writeheader(); w.writerows(out)
print(Counter((r['location_type'], r['confidence']) for r in out), len(out), 'EIA plants', len(plants))


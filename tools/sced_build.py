"""Merge daily SCED irregular-resource hourly files -> monthly files + curtailment exports + checks."""
import csv, glob, gzip, io, json, os, zipfile, collections, datetime as dt
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
daily = sorted(glob.glob(os.path.join(root, 'data', 'processed', 'sced', 'daily', 'irr_hourly_*.csv.gz')))
exp = os.path.join(root, 'data', 'exports')
os.makedirs(exp, exist_ok=True)

rows = {}   # (resource, hour_utc) -> row list
for f in daily:   # sorted by date; later files overwrite (only matters for supplements)
    with gzip.open(f, 'rt', newline='') as g:
        rd = csv.reader(g); head = next(rd)
        for r in rd: rows[(r[0], r[2])] = r
print('daily files', len(daily), 'resource-hours', len(rows))

# monthly files
bymonth = collections.defaultdict(list)
for k, r in rows.items(): bymonth[r[3][:7]].append(r)
for m, rs in sorted(bymonth.items()):
    rs.sort(key=lambda r: (r[2], r[0]))
    with gzip.open(os.path.join(exp, '..', 'processed', 'sced', 'irr_hourly_%s.csv.gz' % m), 'wt', newline='') as g:
        w = csv.writer(g); w.writerow(head); w.writerows(rs)

# per-resource aggregates
R = {}
HOD = {}
for r in rows.values():
    name, typ = r[0], r[1]
    m = r[3][:7]; hod = int(r[3][11:13])
    pot, dlv, cur = float(r[9]), float(r[10]), float(r[11])
    a = R.setdefault((name, typ), {'hours': 0, 'pot': 0.0, 'dlv': 0.0, 'cur': 0.0, 'm': {}})
    a['hours'] += 1; a['pot'] += pot; a['dlv'] += dlv; a['cur'] += cur
    mm = a['m'].setdefault(m, [0.0, 0.0]); mm[0] += cur; mm[1] += pot
    h = HOD.setdefault((name, typ), [[0.0, 0.0] for _ in range(24)])
    h[hod][0] += cur; h[hod][1] += pot
months = sorted(bymonth)
share = lambda c, p: (c / p) if p > 0 else None
with open(os.path.join(exp, 'curtailment_by_resource.csv'), 'w', newline='') as g:
    w = csv.writer(g)
    w.writerow(['resource', 'type', 'hours_covered', 'potential_mwh', 'delivered_mwh', 'curtailed_mwh', 'curtailment_share'] +
               ['share_' + m for m in months])
    for (name, typ), a in sorted(R.items()):
        row = [name, typ, a['hours'], round(a['pot'], 2), round(a['dlv'], 2), round(a['cur'], 2),
               '' if share(a['cur'], a['pot']) is None else round(share(a['cur'], a['pot']), 6)]
        for m in months:
            c, p = a['m'].get(m, [0, 0]); s = share(c, p)
            row.append('' if s is None else round(s, 6))
        w.writerow(row)

# mapping
zp = sorted(glob.glob(os.path.join(root, 'data', 'raw', 'np4-160-sg', '*ML2*.zip')))[-1]
z = zipfile.ZipFile(zp)
n = [i for i in z.namelist() if 'Resource_Node_to_Unit' in i][0]
mp = list(csv.DictReader(io.TextIOWrapper(z.open(n), encoding='utf-8')))
cands = json.load(open(os.path.join(root, 'data', 'geo', 'solar_rn_candidates.json')))
units = collections.defaultdict(list)
for r in mp: units[r['RESOURCE_NODE']].append(r['UNIT_SUBSTATION'] + '_' + r['UNIT_NAME'])
solar = {k: a for k, a in R.items() if k[1] == 'PVGR'}
names = {k[0] for k in R}
nodes = {}; unmatched_nodes = []; unmatched_units = []; used = set()
for rn in cands:
    us = units.get(rn, [])
    found = [u for u in us if (u, 'PVGR') in R]
    for u in us:
        if u not in found: unmatched_units.append({'node': rn, 'unit': u, 'in_sced_other_type': u in names})
    if not found: unmatched_nodes.append(rn)
    used.update(found)
    pot = sum(R[(u, 'PVGR')]['pot'] for u in found); dlv = sum(R[(u, 'PVGR')]['dlv'] for u in found)
    cur = sum(R[(u, 'PVGR')]['cur'] for u in found)
    ms = {}
    for m in months:
        c = sum(R[(u, 'PVGR')]['m'].get(m, [0, 0])[0] for u in found)
        p = sum(R[(u, 'PVGR')]['m'].get(m, [0, 0])[1] for u in found)
        ms[m] = None if p <= 0 else round(c / p, 6)
    hod = []
    for h in range(24):
        c = sum(HOD[(u, 'PVGR')][h][0] for u in found); p = sum(HOD[(u, 'PVGR')][h][1] for u in found)
        hod.append(None if p <= 0 else round(c / p, 6))
    nodes[rn] = {'units_in_mapping': us, 'units_found_in_sced': found, 'potential_mwh': round(pot, 2),
                 'delivered_mwh': round(dlv, 2), 'curtailed_mwh': round(cur, 2),
                 'curtailment_share': None if pot <= 0 else round(cur / pot, 6),
                 'monthly_share': ms, 'hour_of_day_central_share': hod}
def tot(t):
    a = [v for k, v in R.items() if k[1] == t]
    p = sum(x['pot'] for x in a); d = sum(x['dlv'] for x in a); c = sum(x['cur'] for x in a)
    return {'resources': len(a), 'potential_mwh': round(p, 1), 'delivered_mwh': round(d, 1), 'curtailed_mwh': round(c, 1),
            'curtailment_share': round(c / p, 6) if p else None}
meta = {'window_central_hours': [min(r[3] for r in rows.values()), max(r[3] for r in rows.values())],
        'days_files': len(daily), 'mapping_file': os.path.basename(zp) + '::' + n,
        'rule': 'curtailed = sum max(0,HSL-BasePoint)*dt_h where status ON and BasePoint < HSL-max(0.5MW,1%HSL); share = curtailed/potential(sum HSL*dt_h)',
        'caveat': 'Base Point < HSL is not all economic curtailment: includes congestion, ramping, and price-based dispatch-down. HSL for solar is the telemetered available-output limit.',
        'unmatched_nodes': unmatched_nodes, 'unmatched_units': unmatched_units,
        'solar_resources_not_in_95_nodes': sorted(k[0] for k in solar if k[0] not in used)}
json.dump({'meta': meta, 'system': {'solar': tot('PVGR'), 'wind': tot('WIND')}, 'nodes': nodes},
          open(os.path.join(exp, 'curtailment_by_node.json'), 'w'), indent=1)
print(json.dumps({'months': months, 'nodes_with_units': len([1 for v in nodes.values() if v['units_found_in_sced']]),
                  'unmatched_nodes': unmatched_nodes, 'unmatched_units': unmatched_units,
                  'system': {'solar': tot('PVGR'), 'wind': tot('WIND')},
                  'solar_unmapped_count': len(meta['solar_resources_not_in_95_nodes'])}, indent=1))

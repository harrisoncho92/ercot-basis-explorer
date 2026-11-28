"""All solar+wind RNs: irr_node_tech.json, curtailment_by_node_all.json, node_hourly_<RN>.csv.gz"""
import csv, glob, gzip, io, json, os, zipfile, collections
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
exp = os.path.join(root, 'data', 'exports'); sced = os.path.join(root, 'data', 'processed', 'sced')
IR = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(root)))), 'tmp', 'irr_rns.json'))) \
    if False else json.load(open(r'C:\Users\harri\.aside\u\0\sessions\2026-11-28_nh9UkcRBM7ez5ubu\tmp\irr_rns.json'))
rns = sorted(set(IR['solar']) | set(IR['wind']))
zp = sorted(glob.glob(os.path.join(root, 'data', 'raw', 'np4-160-sg', '*ML2*.zip')))[-1]
z = zipfile.ZipFile(zp)
def rd(key):
    n = [i for i in z.namelist() if key in i][0]
    return list(csv.DictReader(io.TextIOWrapper(z.open(n), encoding='utf-8')))
mp = rd('Resource_Node_to_Unit'); sp = rd('Settlement_Points')
units = collections.defaultdict(list)
for r in mp: units[r['RESOURCE_NODE']].append(r['UNIT_SUBSTATION'] + '_' + r['UNIT_NAME'])
spi = collections.defaultdict(list)
for r in sp:
    if r['RESOURCE_NODE']: spi[r['RESOURCE_NODE']].append(r)
rtype = {}
for r in csv.DictReader(open(os.path.join(exp, 'curtailment_by_resource.csv'))): rtype[r['resource']] = r['type']

tech = {}; miss_units = {}; sp_issues = []
for rn in rns:
    us = units.get(rn, [])
    found = [u for u in us if u in rtype]
    ts = {rtype[u] for u in found}
    if not found: t = 'solar' if rn in IR['solar'] else 'wind'   # unknown from SCED; fall back on list
    else: t = 'both' if len(ts) > 1 else ('solar' if 'PVGR' in ts else 'wind')
    s = spi.get(rn, [])
    zones = {x['SETTLEMENT_LOAD_ZONE'] for x in s}; subs = {x['SUBSTATION'] for x in s}; kvs = sorted({x['VOLTAGE_LEVEL'] for x in s})
    if len(zones) != 1 or len(subs) != 1: sp_issues.append({'rn': rn, 'zones': sorted(zones), 'subs': sorted(subs), 'kv': kvs})
    tech[rn] = {'tech': t, 'units': found, 'units_in_mapping': us, 'load_zone': sorted(zones)[0] if zones else None,
                'substation': sorted(subs)[0] if subs else None, 'kv': kvs[0] if len(kvs) == 1 else kvs or None}
    if len(found) != len(us): miss_units[rn] = [u for u in us if u not in rtype]
json.dump(tech, open(os.path.join(exp, 'irr_node_tech.json'), 'w'), indent=1)

# hourly per node
u2rn = {}
for rn in rns:
    for u in tech[rn]['units']: u2rn[u] = rn
H = collections.defaultdict(lambda: [0.0, 0.0, 0.0, 0])   # (rn,hour_utc) -> pot, dlv, cur, nunits
HOD = {}; MON = {}; central = {}
for f in sorted(glob.glob(os.path.join(sced, 'irr_hourly_*.csv.gz'))):
    with gzip.open(f, 'rt', newline='') as g:
        rdr = csv.reader(g); next(rdr)
        for r in rdr:
            rn = u2rn.get(r[0])
            if not rn: continue
            pot, dlv, cur = float(r[9]), float(r[10]), float(r[11])
            a = H[(rn, r[2])]; a[0] += pot; a[1] += dlv; a[2] += cur; a[3] += 1
            h = HOD.setdefault(rn, [[0.0, 0.0] for _ in range(24)]); k = int(r[3][11:13]); h[k][0] += cur; h[k][1] += pot
            m = MON.setdefault(rn, {}).setdefault(r[3][:7], [0.0, 0.0]); m[0] += cur; m[1] += pot
per = collections.defaultdict(list)
for (rn, hu), a in H.items(): per[rn].append((hu, a))
for rn, lst in per.items():
    lst.sort()
    with gzip.open(os.path.join(sced, 'node_hourly_%s.csv.gz' % rn), 'wt', newline='') as g:
        w = csv.writer(g); w.writerow(['hour_utc', 'potential_mwh', 'delivered_mwh', 'curtailed_mwh', 'n_units'])
        for hu, a in lst: w.writerow([hu, round(a[0], 4), round(a[1], 4), round(a[2], 4), a[3]])
months = sorted({m for v in MON.values() for m in v})
nodes = {}
for rn in rns:
    if rn not in per: nodes[rn] = {'tech': tech[rn]['tech'], 'units_found_in_sced': [], 'potential_mwh': 0}; continue
    pot = sum(a[0] for _, a in per[rn]); dlv = sum(a[1] for _, a in per[rn]); cur = sum(a[2] for _, a in per[rn])
    nodes[rn] = {'tech': tech[rn]['tech'], 'units_found_in_sced': tech[rn]['units'], 'hours': len(per[rn]),
                 'potential_mwh': round(pot, 2), 'delivered_mwh': round(dlv, 2), 'curtailed_mwh': round(cur, 2),
                 'curtailment_share': round(cur / pot, 6) if pot > 0 else None,
                 'monthly_share': {m: (round(MON[rn][m][0] / MON[rn][m][1], 6) if m in MON[rn] and MON[rn][m][1] > 0 else None) for m in months},
                 'hour_of_day_central_share': [round(c / p, 6) if p > 0 else None for c, p in HOD[rn]]}
def tot(t):
    ks = [rn for rn in rns if tech[rn]['tech'] == t and rn in per]
    p = sum(nodes[k]['potential_mwh'] for k in ks); d = sum(nodes[k]['delivered_mwh'] for k in ks); c = sum(nodes[k]['curtailed_mwh'] for k in ks)
    return {'nodes': len(ks), 'potential_mwh': round(p, 1), 'delivered_mwh': round(d, 1), 'curtailed_mwh': round(c, 1), 'curtailment_share': round(c / p, 6) if p else None}
meta = {'rule': 'see CURTAILMENT_METHOD.md', 'node_hourly_dir': 'data/processed/sced/node_hourly_<RN>.csv.gz (UTC hour, summed over units)',
        'rns_without_sced_units': [rn for rn in rns if rn not in per], 'rns_with_partial_unit_match': miss_units,
        'settlement_point_ambiguities': sp_issues}
json.dump({'meta': meta, 'system_by_node_tech': {t: tot(t) for t in ('solar', 'wind', 'both')}, 'nodes': nodes},
          open(os.path.join(exp, 'curtailment_by_node_all.json'), 'w'), indent=1)
print(json.dumps({'rns': len(rns), 'tech_counts': collections.Counter(v['tech'] for v in tech.values()),
                  'nodes_with_hourly': len(per), 'without_units': meta['rns_without_sced_units'],
                  'partial': {k: v for k, v in list(miss_units.items())[:15]}, 'n_partial': len(miss_units),
                  'sp_issues': sp_issues[:10], 'n_sp_issues': len(sp_issues),
                  'totals': {t: tot(t) for t in ('solar', 'wind', 'both')}}, indent=1))

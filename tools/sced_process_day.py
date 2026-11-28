"""Process one ERCOT 60-Day SCED Disclosure zip -> per-resource-hour solar/wind file.

usage: python sced_process_day.py <zip> <outdir> [--keep]
Writes <outdir>/daily/irr_hourly_<YYYYMMDD of first stamp>.csv.gz and prints a JSON stats line.

Rules (documented in data/exports/CURTAILMENT_METHOD.md):
- keep Resource Type in PVGR, WIND
- SCED Time Stamp is Central local; Repeated Hour Flag=Y marks the second (CST) 01:00-02:00 hour on fall-back day.
- interval length dt = gap to the next distinct SCED timestamp in the file (UTC), capped at 600 s;
  last interval of the file = 300 s. (SCED runs about every 5 min, stamps irregular.)
- curtail_mwh = sum max(0, HSL - BasePoint) * dt_h  where status == ON and BasePoint < HSL - max(0.5, 0.01*HSL)
- potential_mwh = sum HSL*dt_h ; delivered_mwh = sum max(Telemetered,0)*dt_h  (ON or not, all kept rows)
"""
import csv, gzip, io, json, os, sys, zipfile, datetime as dt

def dst_range(year):
    # second Sunday of March 02:00 local standard -> first Sunday of Nov 02:00 local daylight
    d = dt.date(year, 3, 8)
    while d.weekday() != 6: d += dt.timedelta(1)
    start = dt.datetime(d.year, d.month, d.day, 2)  # naive local wall; 02:00 CST jumps to 03:00 CDT
    e = dt.date(year, 11, 1)
    while e.weekday() != 6: e += dt.timedelta(1)
    end = dt.datetime(e.year, e.month, e.day, 2)    # wall 02:00 CDT -> 01:00 CST
    return start, end

_cache = {}
def to_utc(local, repeated):
    """local naive datetime (Central wall) -> aware-less UTC naive datetime."""
    y = local.year
    if y not in _cache: _cache[y] = dst_range(y)
    s, e = _cache[y]
    if repeated:
        off = 6  # CST (repeated hour is standard time)
    elif s <= local < e:
        off = 5  # CDT incl. first 01:xx on fall-back day (wall 02:00 on fall day = CST)
    else:
        off = 6
    return local + dt.timedelta(hours=off)

def fnum(x):
    try: return float(x)
    except: return None

def main(zpath, outdir, member=None, sub='daily'):
    z = zipfile.ZipFile(zpath)
    name = member or [n for n in z.namelist() if 'Gen_Resource_Data' in n][0]
    f = io.TextIOWrapper(z.open(name), encoding='utf-8', newline='')
    header = [h.strip() for h in f.readline().rstrip('\r\n').split(',')]
    ix = {h: i for i, h in enumerate(header)}
    need = ['SCED Time Stamp', 'Repeated Hour Flag', 'Resource Name', 'Resource Type', 'HSL', 'Base Point',
            'Telemetered Net Output', 'Telemetered Resource Status']
    for h in need:
        if h not in ix: raise SystemExit('missing column %s in %s' % (h, name))
    it, irf, irn, irt, ihsl, ibp, itel, ist = [ix[h] for h in need]
    rows = []
    total = 0
    stamps = set()
    for line in f:
        total += 1
        if ',PVGR,' not in line and ',WIND,' not in line: continue
        p = next(csv.reader([line]))
        if p[irt] not in ('PVGR', 'WIND'): continue
        rows.append((p[it], p[irf], p[irn], p[irt], p[ihsl], p[ibp], p[itel], p[ist]))
    # intervals
    ut = {}
    for r in rows:
        k = (r[0], r[1])
        if k not in ut:
            local = dt.datetime.strptime(r[0], '%m/%d/%Y %H:%M:%S')
            ut[k] = (to_utc(local, r[1] == 'Y'), local)
    order = sorted(ut.values())
    dts = {}
    for i, (u, l) in enumerate(order):
        sec = (order[i + 1][0] - u).total_seconds() if i + 1 < len(order) else 300
        if sec <= 0 or sec > 600: sec = min(max(sec, 0), 600) if sec > 0 else 300
        dts[u] = sec
    agg = {}
    skipped_blank = 0
    for r in rows:
        u, local = ut[(r[0], r[1])]
        hsl, bp, tel = fnum(r[4]), fnum(r[5]), fnum(r[6])
        if hsl is None: skipped_blank += 1; continue
        h = dts[u] / 3600.0
        ukey = u.replace(minute=0, second=0)
        key = (r[2], r[3], ukey, local.replace(minute=0, second=0))
        a = agg.get(key)
        if a is None: a = agg[key] = [0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0, 0.0, 0]
        # n, hsl_sum, bp_sum, tel_sum, hsl_mwh, tel_mwh, curt_mwh, hours, nbp, nbp_dummy, ntel
        a[0] += 1; a[1] += hsl; a[4] += hsl * h; a[7] += h
        if bp is not None:
            a[2] += bp; a[8] += 1
            if r[7] == 'ON' and bp < hsl - max(0.5, 0.01 * hsl):
                a[6] += (hsl - bp) * h
        if tel is not None:
            a[3] += tel; a[10] += 1; a[5] += max(tel, 0.0) * h
    os.makedirs(os.path.join(outdir, sub), exist_ok=True)
    days = {}
    for k in agg: days[k[3].date()] = days.get(k[3].date(), 0) + 1
    main_day = max(days, key=days.get)
    out = os.path.join(outdir, sub, 'irr_hourly_%s.csv.gz' % main_day.strftime('%Y%m%d'))
    with gzip.open(out, 'wt', newline='') as g:
        w = csv.writer(g)
        w.writerow(['resource', 'type', 'hour_utc', 'hour_central', 'n_intervals', 'interval_hours', 'hsl_mean_mw',
                    'basepoint_mean_mw', 'tel_mean_mw', 'potential_mwh', 'delivered_mwh', 'curtailed_mwh'])
        for k in sorted(agg, key=lambda k: (k[2], k[0])):
            a = agg[k]
            w.writerow([k[0], k[1], k[2].strftime('%Y-%m-%dT%H:00:00Z'), k[3].strftime('%Y-%m-%d %H:00'),
                        a[0], round(a[7], 5), round(a[1] / a[0], 4),
                        round(a[2] / a[8], 4) if a[8] else '', round(a[3] / a[10], 4) if a[10] else '',
                        round(a[4], 4), round(a[5], 4), round(a[6], 4)])
    res = {'zip': os.path.basename(zpath), 'csv': name, 'op_day': str(main_day), 'csv_rows': total,
           'rows_kept': len(rows), 'blank_hsl': skipped_blank, 'agg_rows': len(agg),
           'distinct_stamps': len(order), 'out': out,
           'day_span': sorted(str(d) for d in days)}
    print(json.dumps(res))

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv)>3 else None, sys.argv[4] if len(sys.argv)>4 else 'daily')

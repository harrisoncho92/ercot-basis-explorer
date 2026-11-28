"""Watches data/raw/np3-965-er for dl_<post>_<docId>.zip, processes each with sced_process_day, deletes the zip,
updates _manifest.json. Stops when file _done exists and no zips remain."""
import glob, json, os, subprocess, sys, time, re, datetime as dt, traceback
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rawd = os.path.join(root, 'data', 'raw', 'np3-965-er')
outd = os.path.join(root, 'data', 'processed', 'sced')
mpath = os.path.join(rawd, '_manifest.json')
man = json.load(open(mpath)) if os.path.exists(mpath) else {}
event = os.path.join(root, 'tools', 'lab_event.py')

def save():
    tmp = mpath + '.tmp'
    json.dump(man, open(tmp, 'w'), indent=1, sort_keys=True)
    os.replace(tmp, mpath)

last_evt = len([1 for v in man.values() if v.get('status') == 'ok'])
while True:
    zips = sorted(glob.glob(os.path.join(rawd, 'dl_*.zip')))
    if not zips:
        if os.path.exists(os.path.join(rawd, '_done')): break
        time.sleep(3); continue
    for z in zips:
        m = re.match(r'dl_(\d{4}-\d{2}-\d{2})_(\d+)\.zip', os.path.basename(z))
        post, doc = m.group(1), m.group(2)
        entry = {'docId': int(doc), 'post_date': post, 'status': 'error'}
        try:
            p = subprocess.run([sys.executable, os.path.join(root, 'tools', 'sced_process_day.py'), z, outd],
                               capture_output=True, text=True, timeout=900)
            if p.returncode != 0: raise RuntimeError(p.stderr[-500:])
            r = json.loads(p.stdout.strip().splitlines()[-1])
            exp = (dt.date.fromisoformat(post) - dt.timedelta(days=60)).isoformat()
            entry.update(op_day=r['op_day'], expected_op_day=exp, csv_rows=r['csv_rows'], rows_kept=r['rows_kept'],
                         agg_rows=r['agg_rows'], day_span=r['day_span'],
                         status='ok' if r['op_day'] == exp else 'ok_opday_mismatch',
                         zip_bytes=os.path.getsize(z))
            os.remove(z)
        except Exception as e:
            entry['error'] = str(e)[-500:]
            os.replace(z, z + '.failed')
        man[post] = entry; save()
        n = len([1 for v in man.values() if v.get('status', '').startswith('ok')])
        if n - last_evt >= 25:
            last_evt = n
            subprocess.run([sys.executable, event, '--agent', 'data-scientist', '--status', 'working',
                            '--msg', 'SCED %d/295 days' % n])

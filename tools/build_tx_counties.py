"""Texas counties from Census cartographic boundary KML (cb_2023_us_county_500k) -> web/geo/tx_counties.js + data/geo/tx_county_centroids.csv"""
import re, zipfile, json, math, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
z = zipfile.ZipFile(os.path.join(ROOT, 'data/raw/geo/cb_2023_us_county_500k_kml.zip'))
txt = z.read('cb_2023_us_county_500k.kml').decode('utf8')
TOL = float(sys.argv[1]) if len(sys.argv) > 1 else 0.004

def dp(pts, tol):
    if len(pts) < 3: return pts
    keep = [False]*len(pts); keep[0] = keep[-1] = True
    st = [(0, len(pts)-1)]
    while st:
        a, b = st.pop()
        (x1, y1), (x2, y2) = pts[a], pts[b]
        dx, dy = x2-x1, y2-y1; L = math.hypot(dx, dy)
        md, mi = -1, -1
        for i in range(a+1, b):
            x, y = pts[i]
            d = math.hypot(x-x1, y-y1) if L == 0 else abs(dy*(x-x1)-dx*(y-y1))/L
            if d > md: md, mi = d, i
        if md > tol:
            keep[mi] = True; st += [(a, mi), (mi, b)]
    return [p for p, k in zip(pts, keep) if k]

def ring_area_centroid(r):
    a = cx = cy = 0.0
    for i in range(len(r)-1):
        x0, y0 = r[i]; x1, y1 = r[i+1]
        c = x0*y1 - x1*y0
        a += c; cx += (x0+x1)*c; cy += (y0+y1)*c
    a /= 2
    if a == 0: return 0, r[0][0], r[0][1]
    return a, cx/(6*a), cy/(6*a)

feats = []; cents = []
for pm in re.findall(r'<Placemark.*?</Placemark>', txt, re.S):
    g = re.search(r'name="GEOID">(\d+)<', pm).group(1)
    if not g.startswith('48'): continue
    name = re.search(r'name="NAME">([^<]+)<', pm).group(1)
    polys = []
    for poly in re.findall(r'<Polygon>.*?</Polygon>', pm, re.S):
        rings = []
        for ring in re.findall(r'<coordinates>(.*?)</coordinates>', poly, re.S):
            pts = [tuple(map(float, p.split(',')[:2])) for p in ring.split()]
            rings.append(pts)
        polys.append(rings)
    # centroid from full-res (equirectangular-weighted), outer rings of largest polygon set
    A = X = Y = 0.0
    for rings in polys:
        for k, r in enumerate(rings):
            lat0 = math.radians(sum(p[1] for p in r)/len(r))
            rr = [(p[0]*math.cos(lat0), p[1]) for p in r]
            a, cx, cy = ring_area_centroid(rr)
            sgn = 1 if k == 0 else -1
            a = abs(a)*sgn
            A += a; X += a*cx/math.cos(lat0); Y += a*cy
    cents.append((g, name, round(Y/A, 5), round(X/A, 5)))
    gp = []
    for rings in polys:
        out = []
        for r in rings:
            s = dp(r, TOL)
            s = [[round(x, 3), round(y, 3)] for x, y in s]
            ded = [s[0]]
            for p in s[1:]:
                if p != ded[-1]: ded.append(p)
            if len(ded) >= 4: out.append(ded)
        if out: gp.append(out)
    geom = {'type': 'MultiPolygon', 'coordinates': gp} if len(gp) > 1 else {'type': 'Polygon', 'coordinates': gp[0]}
    feats.append({'type': 'Feature', 'properties': {'name': name, 'geoid': g}, 'geometry': geom})
feats.sort(key=lambda f: f['properties']['geoid'])
js = 'window.TX_COUNTIES = ' + json.dumps({'type': 'FeatureCollection', 'features': feats}, separators=(',', ':')) + ';\n'
js = '/* Texas counties: U.S. Census Bureau cartographic boundary file cb_2023_us_county_500k (public domain), simplified (DP tol %s deg), coords rounded to 3 dp. */\n' % TOL + js
open(os.path.join(ROOT, 'web/geo/tx_counties.js'), 'w', encoding='utf8').write(js)
with open(os.path.join(ROOT, 'data/geo/tx_county_centroids.csv'), 'w', encoding='utf8') as f:
    f.write('geoid,name,lat,lon\n')
    for g, n, la, lo in sorted(cents): f.write('%s,%s,%s,%s\n' % (g, n, la, lo))
print(len(feats), 'counties', len(js)/1e6, 'MB')

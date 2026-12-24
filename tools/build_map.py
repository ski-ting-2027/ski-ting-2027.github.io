"""Turns ./raw (see fetch_map.py) into the app's own map: map/base-*.webp and map/ski.json."""
import json, math, re, sys, random
import numpy as np, cv2
RAW = sys.argv[1] if len(sys.argv) > 1 else 'raw'
W, S, E, N = 12.475, 47.335, 12.745, 47.480
Z = 14; k = 256 * 2 ** Z
X = lambda lon: (lon + 180) / 360 * k
Y = lambda lat: (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * k
x0, y0, w, h = X(W), Y(N), round(X(E) - X(W)), round(Y(S) - Y(N))
load = lambda n: json.load(open(f'{RAW}/{n}.json'))['elements']
tg = lambda e: e.get('tags', {})
P = lambda g: np.array([(X(p['lon']) - x0, Y(p['lat']) - y0) for p in g if p])

# ---- heights
rows = [np.hstack([cv2.imread(f'{RAW}/dem_12_{x}_{y}.png')[:, :, ::-1].astype(np.float32) for x in range(2189, 2194)]) for y in range(1431, 1436)]
d = np.vstack(rows); dem = d[:, :, 0] * 256 + d[:, :, 1] + d[:, :, 2] / 256 - 32768
cx, cy = (x0 / 4 - 2189 * 256), (y0 / 4 - 1431 * 256)
M = np.float32([[4, 0, -cx * 4], [0, 4, -cy * 4]])
el = cv2.warpAffine(cv2.GaussianBlur(dem, (0, 0), 1.1), M, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
el = cv2.GaussianBlur(el, (0, 0), 3)
mpp = 156543.03 * math.cos(math.radians(47.4)) / 2 ** Z
gx, gy = cv2.Sobel(el, cv2.CV_32F, 1, 0, ksize=3) / (8 * mpp), cv2.Sobel(el, cv2.CV_32F, 0, 1, ksize=3) / (8 * mpp)
nz = 1 / np.sqrt(1 + (gx * 1.5) ** 2 + (gy * 1.5) ** 2)
sh = (gx * 1.5 * .55 + gy * 1.5 * .55 + .63) * nz          # light from the north-west, as on printed maps
sh = np.clip((sh - .12) / .62, 0, 1)[..., None]
snow, shade = np.float32([255, 255, 255]), np.float32([194, 217, 238])
img = shade + (snow - shade) * sh
low = np.clip((1180 - el) / 260, 0, 1)[..., None] * .75     # valley floor
img = img * (1 - low) + (np.float32([222, 236, 226]) * (.88 + .12 * sh)) * low
# ---- forest
mask = np.zeros((h, w), np.uint8)
def rings(e):
    if e['type'] == 'way': return [e['geometry']], []
    out = {'outer': [], 'inner': []}
    for role in out:
        segs = [m['geometry'] for m in e.get('members', []) if m.get('geometry') and (m.get('role') or 'outer') == role]
        while segs:
            r = list(segs.pop())
            moved = True
            while moved and r[0] != r[-1]:
                moved = False
                for i, q in enumerate(segs):
                    if q[0] == r[-1]: r += q[1:]
                    elif q[-1] == r[-1]: r += q[::-1][1:]
                    else: continue
                    segs.pop(i); moved = True; break
            out[role].append(r)
    return out['outer'], out['inner']
for e in load('land'):
    if tg(e).get('natural') == 'wood' or tg(e).get('landuse') == 'forest':
        o, i = rings(e); m = np.zeros_like(mask) if i else mask
        for r in o:
            if len(r) > 2: cv2.fillPoly(m, [P(r).round().astype(np.int32)], 255)
        for r in i:
            if len(r) > 2: cv2.fillPoly(m, [P(r).round().astype(np.int32)], 0)
        if i: mask = cv2.bitwise_or(mask, m)
ski = load('ski')
for e in ski:      # runs are cut through the trees
    if tg(e).get('piste:type') == 'downhill' and e['type'] == 'way':
        if tg(e).get('area') == 'yes': cv2.fillPoly(mask, [P(e['geometry']).round().astype(np.int32)], 0)
        else: cv2.polylines(mask, [P(e['geometry']).round().astype(np.int32)], False, 0, 7)
f = (cv2.GaussianBlur(mask, (0, 0), 1.6).astype(np.float32) / 255)[..., None]
img = img * (1 - f * .72) + (np.float32([176, 210, 196]) * (.80 + .20 * sh)) * f * .72
img = img.astype(np.uint8).copy()
rnd = random.Random(7); inner = cv2.erode(mask, np.ones((9, 9), np.uint8))
for ty in range(6, h - 6, 15):
    for tx in range(6, w - 6, 17):
        a, b = tx + rnd.randint(-6, 6), ty + rnd.randint(-5, 5)
        if 0 <= a < w and 0 <= b < h and inner[b, a]:
            s = rnd.randint(4, 6); c = (112, 164, 146) if rnd.random() < .5 else (128, 176, 158)
            cv2.fillPoly(img, [np.array([[a, b - s - 2], [a - s + 1, b + s - 2], [a + s - 1, b + s - 2]]) * 16], c, cv2.LINE_AA, 4)
for e in load('land'):
    t = tg(e)
    if t.get('landuse') == 'residential' and e['type'] == 'way': 
        ov = img.copy(); cv2.fillPoly(ov, [P(e['geometry']).round().astype(np.int32)], (240, 232, 218)); img = cv2.addWeighted(ov, .8, img, .2, 0)
for e in load('land'):
    t = tg(e)
    if t.get('natural') == 'water': cv2.fillPoly(img, [P(e['geometry']).round().astype(np.int32)], (127, 180, 222), cv2.LINE_AA)
    elif t.get('waterway'): cv2.polylines(img, [(P(e['geometry']) * 16).round().astype(np.int32)], False, (127, 180, 222) if t['waterway'] == 'river' else (170, 207, 235), 4 if t['waterway'] == 'river' else 1, cv2.LINE_AA, 4)
cols, rws = 4, 3; tiles = []
lon = lambda px: px / k * 360 - 180
lat = lambda py: math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * py / k))))
for r in range(rws):
    for c in range(cols):
        a, b, a2, b2 = w * c // cols, h * r // rws, w * (c + 1) // cols, h * (r + 1) // rws
        cv2.imwrite(f'map/base-{r}{c}.webp', img[b:b2, a:a2, ::-1], [cv2.IMWRITE_WEBP_QUALITY, 70])
        tiles.append([round(lat(y0 + b2), 6), round(lon(x0 + a), 6), round(lat(y0 + b), 6), round(lon(x0 + a2), 6)])

# ---- lines and points
def simp(pts, tol):
    a = np.array([((p['lon']) * 75300, p['lat'] * 111200) for p in pts]); keep = np.zeros(len(a), bool); keep[[0, -1]] = True; st = [(0, len(a) - 1)]
    while st:
        i, j = st.pop()
        if j - i < 2: continue
        v = a[j] - a[i]; L = np.hypot(*v); q = a[i + 1:j] - a[i]
        D = np.hypot(q[:, 0], q[:, 1]) if L < 1e-6 else np.abs(v[0] * q[:, 1] - v[1] * q[:, 0]) / L
        m = int(D.argmax())
        if D[m] > tol: keep[i + 1 + m] = True; st += [(i, i + 1 + m), (i + 1 + m, j)]
    return [pts[i] for i in np.where(keep)[0]]
def enc(pts, tol=3):
    out = []; py = px = 0
    for p in simp(pts, tol):
        la, lo = round(p['lat'] * 1e5), round(p['lon'] * 1e5)
        for v in (la - py, lo - px):
            v = ~(v << 1) if v < 0 else v << 1
            while v >= 32: out.append(chr((32 | (v & 31)) + 63)); v >>= 5
            out.append(chr(v + 63))
        py, px = la, lo
    return ''.join(out)
def alt(la, lo):
    a, b = int(X(lo) - x0), int(Y(la) - y0); return float(el[b, a]) if 0 <= a < w and 0 <= b < h else None
def ours(g):       # leave out the neighbouring Zell am See and Hochfilzen areas
    m = g[len(g) // 2]; return S < m['lat'] < N - .005 and W < m['lon'] < E and not (m['lat'] < 47.368 and m['lon'] > 12.69)
DIFF = {'novice': 0, 'easy': 0, 'intermediate': 1, 'advanced': 2, 'expert': 2, 'freeride': 3}
num = lambda s: re.sub(r'^(Piste|Skiroute)\s+', '', s or '').strip()
runs, areas, lifts, circ = [], [], [], {}
for e in ski:
    t = tg(e)
    if e['type'] == 'relation':
        nm = t.get('name') or t.get('piste:name') or t.get('ref') or t.get('piste:ref')
        circ[nm] = [m['geometry'] for m in e.get('members', []) if m.get('geometry') and len(m['geometry']) > 1]; continue
    g = [p for p in e['geometry'] if p]
    if len(g) < 2 or not ours(g): continue
    if t.get('piste:type') == 'downhill':
        c = DIFF.get(t.get('piste:difficulty'), 1); name = t.get('piste:name') or t.get('name') or ''
        ref = num(t.get('piste:ref') or t.get('ref') or (name if re.fullmatch(r'((Piste|Skiroute)\s+)?[A-Z]?\d+[a-z]?', name) else ''))
        if 'Skiroute' in name: c = 3
        if t.get('area') == 'yes': areas.append([c, enc(g, 5)])
        else: runs.append([ref if re.fullmatch(r'[A-Z]?\d+[a-z]?(, ?\d+[a-z]?)?', ref) else '', c, enc(g, 4), '' if num(name) == ref else name])
    elif t.get('aerialway') in ('gondola', 'chair_lift', 'cable_car', 'mixed_lift', 'drag_lift', 't-bar', 'platter'):
        a, b = alt(g[0]['lat'], g[0]['lon']), alt(g[-1]['lat'], g[-1]['lon'])
        if a and b and a > b: g = g[::-1]                    # always bottom to top
        kind = 0 if t['aerialway'] in ('gondola', 'cable_car', 'mixed_lift') else 1 if t['aerialway'] == 'chair_lift' else 2
        if kind == 2 and not t.get('name'): continue
        lifts.append([t.get('ref', ''), t.get('name', ''), kind, enc(g, 8)])
roads = []
for e in load('roads'):
    g = e['geometry']; hw = tg(e)['highway']
    if S < g[0]['lat'] < N and W < g[0]['lon'] < E: roads.append([0 if hw in ('primary', 'primary_link', 'secondary') else 1 if hw in ('tertiary',) else 2, enc(g, 4)])
stops = []
for e in load('stops'):
    n = tg(e).get('name')
    if not n or not (S < e['lat'] < N and W < e['lon'] < E): continue
    for s in stops:
        if s[0] == n and math.hypot((s[1] - e['lat']) * 111200, (s[2] - e['lon']) * 75300) < 220: s[3].append((e['lat'], e['lon'])); break
    else: stops.append([n, e['lat'], e['lon'], [(e['lat'], e['lon'])]])
stops = [[s[0], round(sum(p[0] for p in s[3]) / len(s[3]), 5), round(sum(p[1] for p in s[3]) / len(s[3]), 5)] for s in stops]
pts, peaks, towns = [], [], []
for e in load('places'):
    t = tg(e); c = e.get('center', e); la, lo = c['lat'], c['lon']
    if not (S < la < N and W < lo < E) or (la < 47.368 and lo > 12.69): continue
    at = [round(la, 5), round(lo, 5)]; high = alt(la, lo) or 0
    if t.get('natural') == 'peak':
        if t.get('ele'): peaks.append([t['name'], *at, round(float(re.sub(r'[^\d.]', '', t['ele']) or 0))])
    elif t.get('place'): towns.append([t['name'], *at, {'town': 0, 'village': 0, 'hamlet': 1}[t['place']]])
    elif t.get('amenity') in ('bar', 'pub', 'nightclub'): pts.append([t['name'], *at, 'a'])
    elif t.get('tourism') == 'alpine_hut' or (t.get('amenity') in ('restaurant', 'cafe') and high > 1120): pts.append([t['name'], *at, 'h'])
    elif t.get('shop') == 'supermarket': pts.append([t['name'], *at, 's'])
    elif t.get('amenity') in ('pharmacy', 'doctors'): pts.append([t['name'], *at, 'm'])
print({n: len(g) for n, g in circ.items()})
ch = [enc(g, 6) for g in circ.get('The Challenge', [])]
json.dump({'box': [S, W, N, E], 'tiles': tiles, 'runs': runs, 'areas': areas, 'lifts': lifts, 'roads': roads, 'stops': stops, 'pts': pts, 'peaks': peaks, 'towns': towns, 'challenge': ch}, open('map/ski.json', 'w'), ensure_ascii=False, separators=(',', ':'))
cv2.imwrite('/tmp/base.jpg', img[..., ::-1])
print(w, h, 'runs', len(runs), 'numbered', len({r[0] for r in runs if r[0]}), 'lifts', len(lifts), 'stops', len(stops), 'pts', len(pts), 'towns', [t[0] for t in towns if t[3] == 0], len(peaks))

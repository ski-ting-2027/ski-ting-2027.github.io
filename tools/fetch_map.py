"""Downloads public map data for the Saalbach ski area into ./raw. Run by hand from the Actions tab.

OpenStreetMap data (c) OpenStreetMap contributors, ODbL. Heights: Terrain Tiles on AWS open data."""
import json, math, pathlib, time, urllib.parse, urllib.request

OUT = pathlib.Path('raw'); OUT.mkdir(exist_ok=True)
UA = {'User-Agent': 'ski-ting-2027 one-off map build (github.com/ski-ting-2027)'}
HOSTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']
BIG = '47.33,12.46,47.50,12.80'      # the whole ski area
VAL = '47.35,12.52,47.45,12.72'      # the Glemm valley
Q = {
  'ski': f'(way["piste:type"="downhill"]({BIG});relation["piste:type"="downhill"]({BIG});way["piste:type"="connection"]({BIG});way["aerialway"]({BIG}););out body geom;',
  'roads': f'way["highway"~"^(primary|secondary|tertiary|unclassified|residential|living_street|pedestrian|primary_link)$"]({BIG});out tags geom;',
  'stops': f'(node["highway"="bus_stop"]({BIG});node["public_transport"="platform"]({BIG}););out body;',
  'places': f'(node["natural"="peak"]["name"]({BIG});node["place"~"town|village|hamlet"]["name"]({BIG});nwr["amenity"~"^(bar|pub|restaurant|cafe|nightclub|fast_food|pharmacy|doctors|taxi)$"]["name"]({BIG});nwr["tourism"~"alpine_hut|information"]["name"]({VAL});nwr["shop"~"supermarket|ski|sports|bakery"]["name"]({VAL}););out tags center;',
  'land': f'(way["natural"="wood"]({BIG});way["landuse"="forest"]({BIG});relation["natural"="wood"]({BIG});relation["landuse"="forest"]({BIG});way["waterway"~"^(river|stream)$"]({VAL});way["landuse"="residential"]({BIG});way["natural"="water"]({BIG}););out body geom;',
}
for name, q in Q.items():
    body = urllib.parse.urlencode({'data': '[out:json][timeout:120];' + q}).encode()
    for attempt in range(9):
        host = HOSTS[attempt % 3]
        try:
            with urllib.request.urlopen(urllib.request.Request(host, body, UA), timeout=150) as r: d = json.load(r)
            if not d['elements']: raise ValueError('empty answer')
            (OUT / f'{name}.json').write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
            print(name, len(d['elements']), 'from', host, flush=True); break
        except Exception as e: print(name, host, repr(e)[:120], flush=True); time.sleep(12 + attempt * 8)
    else: raise SystemExit(f'could not download {name}')
    time.sleep(6)
Z = 12; n = 2 ** Z
tx = lambda lon: int((lon + 180) / 360 * n)
ty = lambda lat: int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
for x in range(tx(12.44), tx(12.82) + 1):
    for y in range(ty(47.52), ty(47.31) + 1):
        with urllib.request.urlopen(urllib.request.Request(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png', headers=UA), timeout=60) as r:
            (OUT / f'dem_{Z}_{x}_{y}.png').write_bytes(r.read())
print('heights done')

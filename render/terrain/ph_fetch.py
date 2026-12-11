"""Fetch CC0 Poly Haven assets (textures 1k/2k, HDRIs 2k, glTF models 1k) by keyword into OUT."""
import json, os, sys, urllib.request
OUT = sys.argv[1]; want = json.load(open(sys.argv[2]))
UA = {'User-Agent': 'reel-assets/1.0'}
def raw(u): return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=120).read()
def get(u): return json.loads(raw(u))
def dl(u, p): os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'wb').write(raw(u))
log = []
for kind in ('textures', 'hdris', 'models'):
    assets = get(f'https://api.polyhaven.com/assets?t={kind}')
    open(f'{OUT}/_list_{kind}.json', 'w').write(json.dumps({k: {'tags': v.get('tags'), 'cat': v.get('categories'), 'dl': v.get('download_count')} for k, v in assets.items()}))
    ids = list(want.get(kind + '_ids', []))
    for kw in want.get(kind, []):
        hits = sorted([k for k, v in assets.items() if kw in k or kw in ' '.join(v.get('tags', [])) or kw in ' '.join(v.get('categories', []))], key=lambda k: -assets[k].get('download_count', 0))[:want.get('per', 3)]
        print(kind, kw, '->', hits); ids += [h for h in hits if h not in ids]
    for aid in ids:
        try:
            f = get(f'https://api.polyhaven.com/files/{aid}')
            if kind == 'hdris': dl(f['hdri']['2k']['hdr']['url'], f'{OUT}/hdri/{aid}.hdr')
            elif kind == 'textures':
                r = want.get('tex_res', '2k')
                for m in ('Diffuse', 'nor_gl', 'Rough', 'arm', 'Displacement'):
                    if m in f and r in f[m]: dl(f[m][r]['jpg']['url'], f'{OUT}/tex/{aid}/{m}.jpg')
            else:
                g = f['gltf']['1k']['gltf']; dl(g['url'], f'{OUT}/models/{aid}/{aid}.gltf')
                for rel, inc in g.get('include', {}).items(): dl(inc['url'], f'{OUT}/models/{aid}/{rel}')
            log.append([kind, aid]); print('got', kind, aid)
        except Exception as e: print('fail', aid, e)
json.dump(log, open(f'{OUT}/_got.json', 'w'))

"""Downloads the Unsplash photos used on the home page as local WebP in three widths (needs Pillow).
Run: python3 scripts/fetch-photos.py   (skips files that already exist)"""
import io, pathlib, urllib.request
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
WIDTHS = [480, 960, 1600]
IDS = {
    'truck-road': '1601584115197-04ecc0da31d7',
    'handoff': '1566576721346-d4a3b4eaeb55',
    'warehouse-yellow': '1586528116311-ad8dd3c8310d',
    'port-aerial': '1494412574643-ff11b0a5c1c3',
    'container-ship': '1578575437130-527eed3abbec',
    'warehouse-aisle': '1553413077-190dd305871c',
    'van-parcels': '1580674285054-bed31e145f59',
    'truck-mountain': '1519003722824-194d4455a60c',
}
out = ROOT / 'public' / 'photos'
out.mkdir(exist_ok=True)
for name, i in IDS.items():
    if all((out / f'{name}-{w}.webp').exists() for w in WIDTHS):
        continue
    req = urllib.request.Request(f'https://images.unsplash.com/photo-{i}?fm=jpg&w=1600&q=85', headers={'User-Agent': 'Mozilla/5.0'})
    try:
        im = Image.open(io.BytesIO(urllib.request.urlopen(req, timeout=40).read())).convert('RGB')
    except Exception as e:
        print('FAILED', name, e)
        continue
    for w in WIDTHS:
        r = im if im.width <= w else im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
        r.save(out / f'{name}-{w}.webp', 'WEBP', quality=70 if w < 1600 else 60, method=6)
    print('ok', name, im.size)

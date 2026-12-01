import sys
from pathlib import Path
import math, mmap, struct, urllib.request, urllib.parse, json, time
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
import numpy as np
from PIL import Image
from pyproj import Transformer

p = Path(sys.argv[1])
f = p / "Zapopan_Catastro_2017_Shape/cat_construcc.shp"
tr = Transformer.from_crs(32613, 4326, always_xy=True)
scale = 111320 * math.cos(math.radians(20.6768))
coords = []
with open(f, "rb") as f:
    m = mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ)
    k = 100
    while k < len(m):
        n = struct.unpack_from(">I", m, k + 4)[0] * 2
        typ = struct.unpack_from("<I", m, k + 8)[0]
        if typ in (5, 15, 25):
            x, y, r, t = struct.unpack_from("<4d", m, k + 12)
            coords.append(((x + r) / 2, (y + t) / 2))
        k += n + 8
lon, lat = tr.transform(*np.asarray(coords).T)
X = (lon + 103.3429) * scale
Y = (lat - 20.6768) * 110700
tiles = set(zip((X // 2048).astype(int), (Y // 2048).astype(int)))
tiles = sorted(
    (int(i), int(j))
    for i, j in tiles
    if math.hypot(i * 2048 + 1024 + 425, j * 2048 + 1024 - 32) < 25900
)
print("grupos aéreos", len(tiles), flush=True)


def fetch(q):
    i, j = q
    f = p / "zapopan" / f"{i}_{j}.png"
    if f.exists():
        return
    x = i * 2048
    y = j * 2048
    bb = (
        -103.3429 + x / scale,
        20.6768 + y / 110700,
        -103.3429 + (x + 2048) / scale,
        20.6768 + (y + 2048) / 110700,
    )
    params = {
        "service": "WMS",
        "version": "1.1.1",
        "request": "GetMap",
        "layers": "imagenes:ImagenDron2023",
        "styles": "",
        "srs": "EPSG:4326",
        "bbox": ",".join(map(str, bb)),
        "width": 1792,
        "height": 1792,
        "format": "image/png",
        "transparent": "true",
    }
    url = (
        "https://mapa.zapopan.gob.mx:8000/geoserver/imagenes/wms?"
        + urllib.parse.urlencode(params)
    )
    for a in range(3):
        try:
            raw = urllib.request.urlopen(url, timeout=30).read()
            im = Image.open(BytesIO(raw))
            assert im.size == (1792, 1792)
            f.write_bytes(raw)
            return
        except Exception as e:
            if a == 2:
                print(i, j, repr(e), flush=True)
            time.sleep(2 + a)


with ThreadPoolExecutor(4) as ex:
    list(ex.map(fetch, tiles))
print("terminado", len(list((p / "zapopan").glob("*.png"))), flush=True)

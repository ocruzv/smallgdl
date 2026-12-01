import sys
import json, math
from pathlib import Path
import rasterio as rio, numpy as np
from rasterio.enums import Resampling
from rasterio.warp import transform_bounds, reproject
from rasterio.transform import from_bounds

p = Path(sys.argv[1])
m = json.loads(Path(sys.argv[2]).read_text())
s = 111320 * math.cos(math.radians(20.6768))
geo = [
    -103.3429 - 24576 / s,
    20.6768 - 24576 / 110700,
    -103.3429 + 24576 / s,
    20.6768 + 24576 / 110700,
]
bounds = transform_bounds("EPSG:4326", "EPSG:32613", *geo)
width = 8192
grid = np.zeros((width, width), "uint8")
import concurrent.futures

sources = []
for ts in m["tilesets"]:
    for src in ts["sources"]:
        af = src["affineTransform"]
        d = src["dimensions"]
        l, t = af["translateX"], af["translateY"]
        r, b = l + af["scaleX"] * d["width"], t + af["scaleY"] * d["height"]
        if l < bounds[2] and r > bounds[0] and t > bounds[1] and b < bounds[3]:
            sources.append(src)


def read(src):
    url = "https://storage.googleapis.com/" + m["uriPrefix"][5:] + src["uris"][0]
    with rio.Env(
        GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
        GDAL_HTTP_MULTIRANGE="SERIAL",
        GDAL_HTTP_TIMEOUT="25",
        GDAL_HTTP_MAX_RETRY="1",
    ):
        with rio.open("/vsicurl/" + url) as ds:
            # Work on the intersecting 6 m grid only; store only confident height pixels.
            reg = ds.bounds
            lo = max(bounds[0], reg.left)
            hi = min(bounds[2], reg.right)
            bt = max(bounds[1], reg.bottom)
            tp = min(bounds[3], reg.top)
            win = (
                rio.windows.from_bounds(lo, bt, hi, tp, ds.transform)
                .round_offsets()
                .round_lengths()
            )
            ww = max(1, round((hi - lo) / 6))
            hh = max(1, round((tp - bt) / 6))
            buf = ds.read(
                [2, 3], window=win, out_shape=(2, hh, ww), resampling=Resampling.nearest
            )
            val = np.where(
                (buf[1] >= 0.5) & (buf[0] >= 2) & (buf[0] < 190), np.rint(buf[0]), 0
            ).astype("uint8")
            return val, ds.window_transform(win) * rio.Affine.scale(
                win.width / ww, win.height / hh
            )


print("height sources", len(sources), flush=True)
with concurrent.futures.ThreadPoolExecutor(3) as ex:
    for i, (val, trans) in enumerate(ex.map(read, sources)):
        reproject(
            val,
            grid,
            src_transform=trans,
            src_crs="EPSG:32613",
            dst_transform=from_bounds(*geo, width, width),
            dst_crs="EPSG:4326",
            src_nodata=0,
            dst_nodata=0,
            init_dest_nodata=False,
        )
        print(i, flush=True)
np.save(p / "alturas.npy", grid)

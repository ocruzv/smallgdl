import sys
import json, urllib.request, urllib.parse, concurrent.futures
from pathlib import Path
import rasterio as rio, numpy as np, math
from rasterio.warp import reproject, transform_bounds
from rasterio.transform import from_bounds
from rasterio.enums import Resampling
from rasterio.windows import from_bounds as window, Window

p = Path(sys.argv[1])
scale = 111320 * math.cos(math.radians(20.6768))


def geo(l, b, r, t):
    return [
        -103.3429 + l / scale,
        20.6768 + b / 110700,
        -103.3429 + r / scale,
        20.6768 + t / 110700,
    ]


box = geo(-26624, -34816, 25600, 25600)
wh = [5222, 6042]
params = {
    "collections": "sentinel-2-c1-l2a",
    "bbox": ",".join(map(str, box)),
    "datetime": "2026-02-01T00:00:00Z/2026-03-31T23:59:59Z",
    "limit": "100",
}
u = "https://earth-search.aws.element84.com/v1/search?" + urllib.parse.urlencode(params)
items = json.load(urllib.request.urlopen(u, timeout=25))["features"]
dates = {}
for f in items:
    k = f["properties"]
    tile = k.get("grid:code", "").split("-")[-1]
    date = k["datetime"][:10]
    cloud = k["eo:cloud_cover"]
    if tile in ("13QFC", "13QFD"):
        dates.setdefault(date, {})[tile] = (cloud, f)
days = [
    (max(c for c, _ in row.values()), d, row)
    for d, row in dates.items()
    if len(row) == 2
]
_, date, selected = min(days, key=lambda x: x[0])
print(date, [(k, v[0]) for k, v in selected.items()], flush=True)
scenes = [x[1] for x in selected.values()]
(p / "sentinel.json").write_text(
    json.dumps(
        [
            {
                "id": f["id"],
                "url": f["assets"]["visual"]["href"],
                "cloud": f["properties"]["eo:cloud_cover"],
            }
            for f in scenes
        ]
    )
)
W, H = wh
dst = np.zeros((3, H, W), "uint8")
dst_tr = from_bounds(*box, W, H)
for f in scenes:
    url = f["assets"]["visual"]["href"].replace(
        "s3://e84-earth-search-sentinel-data/",
        "https://e84-earth-search-sentinel-data.s3.us-west-2.amazonaws.com/",
    )
    with (
        rio.Env(
            GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
            GDAL_HTTP_TIMEOUT="25",
            GDAL_HTTP_MAX_RETRY="2",
        ),
        rio.open("/vsicurl/" + url) as ds,
    ):
        win = (
            window(*transform_bounds("EPSG:4326", ds.crs, *box), ds.transform)
            .round_offsets()
            .round_lengths()
            .intersection(Window(0, 0, ds.width, ds.height))
        )
        src = ds.read([1, 2, 3], window=win)
        reproject(
            src,
            dst,
            src_transform=ds.window_transform(win),
            src_crs=ds.crs,
            dst_transform=dst_tr,
            dst_crs="EPSG:4326",
            src_nodata=0,
            dst_nodata=0,
            init_dest_nodata=False,
            resampling=Resampling.bilinear,
        )
print("negros", np.mean(dst.max(axis=0) < 5), flush=True)
with rio.open(
    p / "satelite.tif",
    "w",
    driver="GTiff",
    width=W,
    height=H,
    count=3,
    dtype="uint8",
    transform=dst_tr,
    crs="EPSG:4326",
    tiled=True,
    compress="deflate",
) as ds:
    ds.write(dst)

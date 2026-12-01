import sys
import json, numpy as np, rasterio as rio
from pathlib import Path
from rasterio.warp import reproject, transform_bounds
from rasterio.windows import from_bounds, Window
from rasterio.enums import Resampling

p = Path(sys.argv[1])
with rio.open(p / "satelite.tif") as ref:
    dst_shape = (ref.height, ref.width)
    prof = ref.profile.copy()
    dst_crs = ref.crs
    tr = ref.transform
    bb = ref.bounds
dst = np.zeros(dst_shape, "uint8")
for source in json.loads((p / "sentinel.json").read_bytes()):
    url = source["url"]
    bands = []
    with rio.Env(
        GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
        GDAL_HTTP_TIMEOUT="25",
        GDAL_HTTP_MAX_RETRY="2",
    ):
        for band in ["B04", "B08"]:
            with rio.open("/vsicurl/" + url.replace("TCI.tif", band + ".tif")) as ds:
                win = (
                    from_bounds(*transform_bounds(dst_crs, ds.crs, *bb), ds.transform)
                    .round_offsets()
                    .round_lengths()
                    .intersection(Window(0, 0, ds.width, ds.height))
                )
                raw = ds.read(1, window=win).astype("float32")
                bands.append(raw)
                trans = ds.window_transform(win)
                crs = ds.crs
        r, n = bands
        vals = np.uint8(
            np.round(np.clip((n - r) / np.maximum(n + r, 1), 0, 1) * 254) + 1
        )
        vals[(r <= 0) | (n <= 0)] = 0
        reproject(
            vals,
            dst,
            src_transform=trans,
            src_crs=crs,
            dst_transform=tr,
            dst_crs=dst_crs,
            src_nodata=0,
            dst_nodata=0,
            init_dest_nodata=False,
            resampling=Resampling.nearest,
        )
prof.update(count=1)
with rio.open(p / "ndvi.tif", "w", **prof) as ds:
    ds.write(dst, 1)

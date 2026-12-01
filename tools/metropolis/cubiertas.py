"""Localiza muestras interiores de azoteas del vuelo municipal para el detalle sin ortofoto."""

from pathlib import Path
import sys, json
import numpy as np
import rasterio as rio
from rasterio.windows import Window
from pyproj import Transformer
from PIL import Image, ImageOps
import shapely
from shapely.geometry import Point
import pyarrow.parquet as pq
from comun import OUT

src = Path(sys.argv[1])
targets = np.array(
    [
        [165, 104, 87],
        [165, 156, 144],
        [190, 183, 171],
        [135, 137, 137],
        [157, 129, 109],
        [194, 172, 142],
    ]
)
best = [None] * len(targets)
with rio.open(src / "ortofoto-gdl-080.tif") as flight:
    tr = Transformer.from_crs(4326, flight.crs, always_xy=True)
    for batch in pq.ParquetFile(src / "building.parquet").iter_batches(
        columns=["geometry"]
    ):
        shapes = shapely.from_wkb(batch[0].to_numpy(zero_copy_only=False))[::22]
        for g in shapes:
            if g.area < 0.000000035 or g.area > 0.000003:
                continue
            pt = g.representative_point()
            if not (-103.375 < pt.x < -103.295 and 20.63 < pt.y < 20.72):
                continue
            if pt.distance(g.boundary) < 0.000089:
                continue
            x, y = tr.transform(pt.x, pt.y)
            r, col = flight.index(x, y)
            if col < 8 or r < 8 or col >= flight.width - 8 or r >= flight.height - 8:
                continue
            sample = flight.read(
                (1, 2, 3), window=Window(col - 7, r - 7, 14, 14)
            ).transpose(1, 2, 0)
            mean = sample.mean((0, 1))
            std = sample.std((0, 1)).mean()
            if not 5 < std < 28 or sample.min() < 30:
                continue
            for i, score in enumerate(
                np.linalg.norm(targets - mean, axis=1) + abs(std - 13) * 0.55
            ):
                if best[i] is None or score < best[i][0]:
                    best[i] = (score, sample.copy(), [pt.x, pt.y])
canvas = Image.new("RGB", (28 * len(targets), 28))
for i, (_, a, pt) in enumerate(best):
    im = Image.fromarray(a)
    half = Image.new("RGB", (28, 14))
    half.paste(im)
    half.paste(ImageOps.mirror(im), (14, 0))
    canvas.paste(half, (i * 28, 0))
    canvas.paste(ImageOps.flip(half), (i * 28, 14))
canvas.save(OUT / "cubiertas.webp", lossless=True)
(OUT / "muestras-cubiertas.json").write_text(
    json.dumps([[round(x, 7) for x in row[2]] for row in best], indent=2) + "\n"
)

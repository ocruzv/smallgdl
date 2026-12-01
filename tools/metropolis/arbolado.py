"""Árboles del catastro/OSM y arbolado ilustrativo en bosques con vegetación satelital."""

from collections import defaultdict, Counter
import sys, gzip, json, math
import numpy as np, shapely, shapefile, osmium, rasterio as rio, pyarrow.parquet as pq
from shapely import STRtree
from scipy.spatial import cKDTree
from pyproj import Transformer
from comun import ROOT, OUT, OUTER, INNER, C, ORIGIN, SCALE, Path, cell, packs, project

src, atlas = map(Path, sys.argv[1:3])
lock = json.loads((ROOT / "data/assets.lock.json").read_text())
art = json.load(gzip.open(atlas / lock["art"]))["metro"]
scene = json.load(gzip.open(atlas / lock["scene"]))
old = np.array(
    [a[:2] for v in art["cells"].values() for a in (v[3] if len(v) > 3 else [])]
)
old_tree = cKDTree(old)
coords = []
kinds = []
core = shapely.box(*scene["bounds"][0], *scene["bounds"][1])
tr = Transformer.from_crs(32613, 4326, always_xy=True)
f = next(src.glob("Guadalajara*/arboles.shp"))
with shapefile.Reader(f) as rd:
    xy = np.array([s.points[0] for s in rd.iterShapes()])
city = project(np.array(tr.transform(*xy.T)).T)
coords.extend(city)
kinds.extend([0] * len(city))
for n in (
    osmium.FileProcessor(
        src / "jalisco.pbf" if (src / "jalisco.pbf").exists() else sys.argv[3]
    )
    .with_filter(osmium.filter.EntityFilter(osmium.osm.NODE))
    .with_filter(osmium.filter.TagFilter(("natural", "tree")))
):
    xy = project(np.array([n.location.lon, n.location.lat]))
    if np.linalg.norm(xy - C) < OUTER:
        coords.append(xy)
        kinds.append(1)
# Sparse illustrated canopy restricted to mapped woodland. Preserve clearings seen by Sentinel-2.
f = pq.read_table(src / "land.parquet", columns=["geometry", "class"])
woods = [
    shapely.transform(shapely.from_wkb(wkb), project)
    for wkb, typ in zip(f[0].to_pylist(), f[1].to_pylist())
    if typ in ("wood", "forest", "scrub", "forest_broadleaved", "forest_mixed")
]
rng = np.random.default_rng(74927)
for area in woods:
    l, b, r, t = area.bounds
    l = max(l, C[0] - OUTER)
    r = min(r, C[0] + OUTER)
    b = max(b, C[1] - OUTER)
    t = min(t, C[1] + OUTER)
    if l >= r or b >= t:
        continue
    xs, ys = np.meshgrid(np.arange(l, r, 29), np.arange(b, t, 29))
    xs += rng.uniform(-9, 9, xs.shape)
    ys += rng.uniform(-9, 9, ys.shape)
    use = shapely.contains_xy(area, xs, ys)
    points = np.column_stack((xs[use], ys[use]))
    coords.extend(points)
    kinds.extend([2] * len(points))
pts = np.array(coords)
kind = np.array(kinds)
dist = np.linalg.norm(pts - C, axis=1)
ok = (
    (dist < OUTER)
    & (old_tree.query(pts)[0] > 4.1)
    & ~shapely.contains_xy(core, pts[:, 0], pts[:, 1])
)
with rio.open(src / "ndvi.tif") as ds:
    lonlat = pts / SCALE + ORIGIN
    rows, cols = rio.transform.rowcol(ds.transform, lonlat[:, 0], lonlat[:, 1])
    v = ds.read(1)[np.clip(rows, 0, ds.height - 1), np.clip(cols, 0, ds.width - 1)]
    ok &= (kind == 1) | ((kind == 0) & (v >= 44)) | ((kind == 2) & (v >= 89))
ix = np.where(ok)[0]
points = shapely.points(pts[ix])
tree = STRtree(points)
for batch in pq.ParquetFile(src / "building.parquet").iter_batches(
    columns=["geometry"], batch_size=16000
):
    gs = shapely.transform(
        shapely.from_wkb(batch[0].to_numpy(zero_copy_only=False)), project
    )
    collisions = tree.query(gs, predicate="intersects")
    ok[ix[collisions[1]]] = False
counts = Counter()
bins = defaultdict(list)
nearby = defaultdict(list)
for ix in np.where(ok)[0]:
    x, y = pts[ix]
    gx, gy = int(x // 4), int(y // 4)
    if any(
        (x - a) ** 2 + (y - b) ** 2 < 13
        for i in range(gx - 1, gx + 2)
        for j in range(gy - 1, gy + 2)
        for a, b in nearby[(i, j)]
    ):
        continue
    nearby[(gx, gy)].append((x, y))
    size = round(
        (4.6 if kind[ix] != 2 else 8.3) + (int(abs(x * 11 + y * 7)) % 25) / 10, 1
    )
    bins[cell(x, y)].append([round(x, 1), round(y, 1), size])
    counts[int(kind[ix])] += 1
packs(
    "arbolado",
    {k: json.dumps(v, separators=(",", ":")).encode() for k, v in bins.items()},
)
print("Catastro, OSM y bosques", dict(counts), "celdas", len(bins), flush=True)

"""Reconcile surface footprints with Microsoft, OSM and the atlas' 6 m Google 2023 height grid.

python edificios.py ATLAS MICROSOFT_NDJSON_GZ JALISCO_OSM_PBF ALTURAS_NPY OVERTURE_BUILDINGS_PARQUET
"""

import gzip
import hashlib
import json
import math
import re
import struct
import sys
import zlib
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import osmium
import pyarrow.compute as pc
import pyarrow.parquet as pq
import shapely
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.strtree import STRtree

root = Path(__file__).resolve().parents[3]
pack, microsoft, osm, gridpath, overture = map(Path, sys.argv[1:])
lock = json.loads((root / "data/assets.lock.json").read_text())
scene, art = (json.load(gzip.open(pack / lock[k])) for k in ("scene", "art"))
centre = Point(scene["landmarks"]["cathedral"])
core = box(*scene["bounds"][0], *scene["bounds"][1])
radius = json.loads((root / "data/coverage.json").read_text())["radiusMetres"]
scale = np.array([111320 * math.cos(math.radians(20.6768)), 110700])
origin = np.array([-103.3429, 20.6768])
grid = np.load(gridpath)
assert grid.shape == (3584, 3584)


def project(a):
    return (a - origin) * scale


polys, meta, roads = [], [], []
for key, cell in art["metro"]["cells"].items():
    i, j = map(int, key.split("_"))
    if (
        not cell[0]
        or box(i * 512, j * 512, (i + 1) * 512, (j + 1) * 512).distance(centre)
        > radius + 160
    ):
        continue
    data = (pack / Path(cell[0]).name).read_bytes()
    n = struct.unpack_from("<I", data)[0]
    buf = np.frombuffer(zlib.decompress(data[12 : 12 + n]), dtype="<i2")
    k = 0
    idx = 0
    while k < len(buf):
        h, n = map(int, buf[k : k + 2])
        k += 2
        rings = []
        for _ in range(n):
            length = int(buf[k])
            k += 1
            rings.append(buf[k : k + 2 * length].reshape(-1, 2) / 2)
            k += 2 * length
        if h < 0:
            if -h - 1 <= 8 and len(rings[0]) > 1:
                roads.append(LineString(rings[0]))
            continue
        if len(rings[0]) < 3:
            continue
        poly = Polygon(rings[0], [r for r in rings[1:] if len(r) >= 3])
        if not poly.is_valid:
            poly = poly.buffer(0)
        if not poly.is_empty:
            polys.append(poly)
            meta.append((key, idx, h))
        idx += 1
tree = STRtree(polys)
roadtree = STRtree(roads)
protected = set()
surveyed = {}


def match(g):
    cand = tree.query(g, predicate="intersects")
    for n in cand:
        b = polys[n]
        if min(b.area, g.area) < 0.82 * max(b.area, g.area):
            continue
        overlap = b.intersection(g).area
        if overlap >= 0.85 * (b.area + g.area - overlap):
            return int(n)
    return None


# Keep explicit height or floor counts ahead of raster estimates, even when they match the base exactly.
for batch in pq.ParquetFile(overture).iter_batches(
    columns=["height", "num_floors", "geometry"]
):
    valid = pc.or_(pc.is_valid(batch["height"]), pc.is_valid(batch["num_floors"]))
    for raw in batch["geometry"].filter(valid).to_pylist():
        g = shapely.transform(shapely.from_wkb(raw), project)
        if not g.is_valid:
            g = g.buffer(0)
        if g.is_empty or g.distance(centre) > radius:
            continue
        n = match(g)
        if n is not None:
            protected.add(n)
wkb = osmium.geom.WKBFactory()
for obj in (
    osmium.FileProcessor(osm)
    .with_areas()
    .with_filter(osmium.filter.EntityFilter(osmium.osm.AREA))
):
    tags = obj.tags
    if not tags.get("building") or tags.get("location") == "underground":
        continue
    h = tags.get("height") or ""
    levels = tags.get("building:levels") or ""
    if re.fullmatch(r"\d+(?:\.\d+)?\s*m?", h):
        value = float(h.rstrip("m "))
    elif re.fullmatch(r"\d+(?:\.\d+)?", levels):
        value = float(levels) * 3.2
    else:
        continue
    if not 2 <= value <= 200:
        continue
    try:
        g = shapely.transform(
            shapely.from_wkb(bytes.fromhex(wkb.create_multipolygon(obj))), project
        )
    except (RuntimeError, ValueError):
        continue
    if g.is_empty or g.distance(centre) > radius:
        continue
    if not g.is_valid:
        g = g.buffer(0)
    n = match(g)
    if n is not None:
        surveyed[n] = round(value)
        protected.add(n)


def samples(poly):
    l, b, r, t = poly.bounds
    xs = np.arange(
        math.ceil((l + 10752) / 6 - 0.5), math.floor((r + 10752) / 6 - 0.5) + 1
    )
    ys = np.arange(
        math.ceil((10752 - t) / 6 - 0.5), math.floor((10752 - b) / 6 - 0.5) + 1
    )
    if not len(xs) or not len(ys):
        return np.array([])
    xx, yy = np.meshgrid(xs, ys)
    inside = shapely.contains_xy(poly, (xx + 0.5) * 6 - 10752, 10752 - (yy + 0.5) * 6)
    return grid[yy[inside], xx[inside]]


output = defaultdict(lambda: {"heights": [], "add": []})
stats = Counter()
for n, b in enumerate(polys):
    key, idx, old = meta[n]
    if not b.disjoint(core) or b.centroid.distance(centre) > radius:
        continue
    value = surveyed.get(n)
    source = "osm"
    if value is None:
        if n in protected or not 180 <= b.area <= 18000:
            continue
        v = samples(b)
        valid = v[v >= 2]
        if len(valid) < 5 or len(valid) < 0.85 * len(v):
            continue
        if np.percentile(valid, 75) - np.percentile(valid, 25) > 2:
            continue
        value = round(float(np.median(valid)))
        source = "google2023"
        if abs(value - old) < 3:
            continue
    if value != old:
        output[key]["heights"].append([idx, old, value, source])
        stats[source] += 1

candidates = []
for line in gzip.open(microsoft, "rb"):
    rec = json.loads(line)
    raw = rec["geometry"]
    if raw["type"] != "Polygon":
        continue
    x, y = project(np.array(raw["coordinates"][0][0]))
    if math.hypot(x - centre.x, y - centre.y) > radius + 150:
        continue
    poly = shapely.transform(shape(raw), project)
    if not poly.is_valid:
        poly = poly.buffer(0)
    if poly.is_empty or poly.geom_type != "Polygon" or not 24 <= poly.area <= 12000:
        continue
    if not poly.disjoint(core) or any(
        math.dist(p, centre.coords[0]) > radius for p in poly.exterior.coords
    ):
        continue
    if len(roadtree.query(poly, predicate="dwithin", distance=1.7)):
        continue
    if (
        sum(
            poly.intersection(polys[n]).area
            for n in tree.query(poly, predicate="intersects")
        )
        > poly.area * 0.035
    ):
        continue
    v = samples(poly)
    vpos = v[v >= 2]
    if not len(vpos) or len(vpos) < 0.60 * len(v):
        continue
    height = round(float(np.median(vpos)))
    footprint = poly.simplify(0.40, preserve_topology=True)
    rings = []
    for ring in [footprint.exterior, *footprint.interiors]:
        rr = np.rint(np.array(ring.coords)[:-1] * 2).astype(int).tolist()
        rr = [pt for i, pt in enumerate(rr) if pt != rr[i - 1]]
        if len(rr) >= 3:
            rings.append(rr)
    if not rings:
        continue
    b = Polygon(np.array(rings[0]) / 2, [np.array(r) / 2 for r in rings[1:]])
    if not b.is_valid or b.is_empty or not b.disjoint(core):
        continue
    unique = hashlib.sha256(poly.normalize().wkb).hexdigest()[:16]
    candidates.append((unique, b, height, rings))
extras = STRtree([r[1] for r in candidates])
accepted = set()
for n, (uid, b, h, rr) in sorted(
    enumerate(candidates), key=lambda kv: (-kv[1][1].area, kv[1][0])
):
    if any(
        i in accepted and b.intersection(candidates[i][1]).area > 0.015 * b.area
        for i in extras.query(b, predicate="intersects")
    ):
        continue
    accepted.add(n)
    l, s, r, t = b.bounds
    i, j = math.floor((l + r) / 1024), math.floor((s + t) / 1024)
    edges = rr[0]
    scores = []
    for e, pt in enumerate(edges):
        end = edges[(e + 1) % len(edges)]
        a = np.array(pt) / 2
        f = np.array(end) / 2
        mid = Point((a + f) / 2)
        dist = mid.distance(roads[roadtree.nearest(mid)])
        if np.linalg.norm(f - a) >= 2 and dist < 30:
            scores.append((dist, e))
    scores.sort()
    front = scores[0][1] if scores else 255
    second = (
        scores[1][1] if len(scores) > 1 and scores[1][0] < scores[0][0] + 4 else 255
    )
    use = 1 if b.area < 600 and h < 14 else 3 if b.area > 1400 and h < 13 else 0
    output[f"{i}_{j}"]["add"].append(
        {"id": uid, "height": h, "rings": rr, "front": [front, second, use]}
    )
    stats["microsoft"] += 1
for cell in output.values():
    cell["heights"].sort()
    cell["add"].sort(key=lambda r: r["id"])
out = root / "zones/centro-historico/edificios-metro.json"
out.write_text(json.dumps(dict(sorted(output.items())), separators=(",", ":")) + "\n")
print(dict(stats), "celdas", len(output), flush=True)

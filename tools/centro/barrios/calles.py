"""Index storefront types and generate short illustrative walks along mapped streets.

Usage: python calles.py /path/to/overture-parquet /path/to/atlas
Dependencies: numpy, shapely >= 2, pyarrow.
"""

import gzip
import json
import math
import struct
import sys
import zlib
from collections import defaultdict
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq
import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import substring
from shapely.strtree import STRtree

source, pack = map(Path, sys.argv[1:])
root = Path(__file__).resolve().parents[3]
lock = json.loads((root / "data/assets.lock.json").read_text())
load = lambda path: json.loads(gzip.decompress(path.read_bytes()))
scene, art = (load(pack / lock[key]) for key in ("scene", "art"))
core = load(root / "tools/centro/geometria.json.gz")
centre = scene["landmarks"]["cathedral"]
radius = json.loads((root / "data/coverage.json").read_text())["radiusMetres"]
disk = Point(centre).buffer(radius, quad_segs=96)
walk_disk = disk
walk_margin = walk_disk.buffer(18)
parcel_margin = disk.buffer(200)
projection = np.array([111320 * math.cos(math.radians(20.6768)), 110700])


def project(geometry):
    return shapely.transform(
        geometry, lambda a: (a - [-103.3429, 20.6768]) * projection
    )


def parts(g):
    if g.is_empty:
        return []
    return list(g.geoms) if hasattr(g, "geoms") else [g]


parcels, centres = [], []


def footprint(ring, holes):
    poly = Polygon(ring, holes)
    if not poly.is_valid:
        poly = poly.buffer(0)
    if poly.is_empty:
        return
    l, b, r, t = poly.bounds
    mid = ((l + r) / 2, (t + b) / 2)
    if math.dist(centre, mid) <= radius + 100:
        parcels.append(poly)
        centres.append(mid)


for rings, holes, *_ in core["buildings"]:
    for ring in rings:
        footprint(ring, holes if len(rings) == 1 else [])
for key, cell in art["metro"]["cells"].items():
    i, j = map(int, key.split("_"))
    if not cell[0] or not parcel_margin.intersects(
        shapely.box(i * 512, j * 512, (i + 1) * 512, (j + 1) * 512)
    ):
        continue
    data = (pack / Path(cell[0]).name).read_bytes()
    n = struct.unpack_from("<I", data)[0]
    coords = np.frombuffer(zlib.decompress(data[12 : 12 + n]), dtype="<i2")
    k = 0
    while k < len(coords):
        h, n = map(int, coords[k : k + 2])
        k += 2
        rings = []
        for _ in range(n):
            count = int(coords[k])
            k += 1
            rings.append(coords[k : k + 2 * count].reshape(-1, 2) / 2)
            k += 2 * count
        if h >= 0 and len(rings[0]) >= 3:
            footprint(rings[0], [r for r in rings[1:] if len(r) >= 3])
index = STRtree(parcels)
categories = {
    "restaurant": 8,
    "casual_eatery": 8,
    "cafe": 8,
    "bakery": 8,
    "food_and_beverage_store": 9,
    "supermarket": 9,
    "grocery_store": 9,
    "greengrocer": 9,
    "manufacturer": 10,
    "automotive_service": 10,
    "printing_service": 10,
    "hardware_home_and_garden_store": 10,
    "fashion_and_apparel_store": 11,
    "arts_crafts_and_hobby_store": 11,
    "flowers_and_gifts_store": 11,
    "books_music_and_video_store": 11,
}
storefronts = {}
places = []
for batch in pq.ParquetFile(source / "places.parquet").iter_batches(
    columns=["basic_category", "operating_status", "confidence", "geometry"]
):
    for row in batch.to_pylist():
        style = categories.get(row["basic_category"])
        if (
            style is None
            or row["operating_status"] not in (None, "open")
            or (row["confidence"] or 0) < 0.6
        ):
            continue
        pt = project(shapely.from_wkb(row["geometry"]))
        if not disk.covers(pt):
            continue
        places.append(pt)
        for idx in index.query(pt, predicate="dwithin", distance=4):
            poly = parcels[idx]
            if poly.area > 4800:
                continue
            mid = centres[idx]
            if math.dist(centre, mid) > radius:
                continue
            key = (math.floor(mid[0] * 2 + 0.5), math.floor(mid[1] * 2 + 0.5))
            score = (poly.distance(pt), math.dist(mid, pt.coords[0]), style)
            if key not in storefronts or score < storefronts[key]:
                storefronts[key] = score
place_index = STRtree(places)
existing = [
    LineString(points)
    for rows in scene["streetLife"]["cells"].values()
    for _, points in rows
    if walk_disk.intersects(LineString(points))
]
walk_index = STRtree(existing)

ways = []
candidates = []
# Geometry offsets follow the widths the atlas paints, with extra clearance from moving cars.
widths = {
    "residential": 7,
    "unclassified": 7,
    "tertiary": 10,
    "secondary": 12,
    "primary": 16,
    "trunk": 19,
    "motorway": 22,
    "service": 6,
    "living_street": 5,
}
for batch in pq.ParquetFile(source / "roads.parquet").iter_batches(
    columns=[
        "id",
        "class",
        "subtype",
        "geometry",
        "road_flags",
        "access_restrictions",
        "subclass",
    ]
):
    for row in batch.to_pylist():
        typ = row["class"]
        if typ not in widths or row["subtype"] != "road":
            continue
        line = project(shapely.from_wkb(row["geometry"]))
        if not walk_margin.intersects(line):
            continue
        if any(
            set(f["values"] or []) & {"is_bridge", "is_tunnel", "is_covered"}
            for f in row["road_flags"] or []
        ):
            continue
        ways.append(line.buffer(widths[typ] / 2 + 0.35, cap_style="flat"))
        if (
            typ
            not in (
                "residential",
                "tertiary",
                "secondary",
                "unclassified",
                "living_street",
            )
            or line.length < 36
        ):
            continue
        if any(
            "private" in str(a) or "no_access" in str(a)
            for a in row["access_restrictions"] or []
        ):
            continue
        candidates.append((row["id"], line, widths[typ]))
ways_index = STRtree(ways)
by_block = {}
for uid, line, width in candidates:
    base = substring(line, 6, line.length - 6)
    for side in (-1, 1):
        curb = base.offset_curve(
            side * (width / 2 + 1.65), join_style="bevel"
        ).intersection(walk_disk)
        if curb.is_empty:
            continue
        blocked = [
            parcels[n].buffer(0.8)
            for n in index.query(curb, predicate="dwithin", distance=1)
        ]
        blocked.extend(ways[n] for n in ways_index.query(curb, predicate="intersects"))
        blocked.extend(
            existing[n].buffer(4)
            for n in walk_index.query(curb, predicate="dwithin", distance=4)
        )
        if blocked:
            curb = curb.difference(shapely.union_all(blocked))
        for run in parts(curb):
            if run.geom_type != "LineString" or run.length < 23:
                continue
            for start in range(0, math.ceil(run.length), 90):
                road = substring(run, start, min(run.length, start + 90))
                if road.length < 23:
                    continue
                mid = road.interpolate(0.5, normalized=True)
                hits = len(place_index.query(mid, predicate="dwithin", distance=34))
                # At most one additional group per 95 m square. Existing pedestrian paths keep their activity.
                bucket = (math.floor(mid.x / 95), math.floor(mid.y / 95))
                score = (min(hits, 8), round(road.length), uid, side)
                if bucket not in by_block or score > by_block[bucket][0]:
                    by_block[bucket] = (score, road, hits)
walks = defaultdict(list)
for _, road, hits in by_block.values():
    mid = road.interpolate(0.5, normalized=True)
    coords = [[round(x, 1), round(y, 1)] for x, y in road.coords]
    cell = f"{math.floor(mid.x / 512)}_{math.floor(mid.y / 512)}"
    walks[cell].append([0, coords, 2 if hits >= 2 else 1])
fronts = [[x, y, row[2]] for (x, y), row in sorted(storefronts.items())]
out = root / "zones/centro-historico/vida-barrios.json"
out.write_text(
    json.dumps(
        {"fronts": fronts, "walks": dict(sorted(walks.items()))}, separators=(",", ":")
    )
    + "\n"
)
print(
    len(fronts),
    "frentes con actividad próxima,",
    len(by_block),
    "recorridos en",
    len(walks),
    "celdas",
)

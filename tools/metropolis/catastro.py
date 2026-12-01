"""Contrasta polígonos municipales de construcción con el atlas y Open Buildings 2.5D 2023."""

import sys, mmap, struct, math
from collections import Counter, defaultdict
import shapely
from shapely import STRtree
from shapely.geometry import Polygon
import pyarrow.parquet as pq
from pyproj import Transformer, CRS
from comun import (
    ROOT,
    C,
    INNER,
    OUTER,
    SCALE,
    ORIGIN,
    np,
    json,
    Path,
    cell,
    project,
    packs,
    bin_cell,
    geometry_bytes,
)

src = Path(sys.argv[1])
grid = np.load(src / "alturas.npy", mmap_mode="r")
existing = []
for batch in pq.ParquetFile(src / "building.parquet").iter_batches(
    columns=["geometry", "is_underground"], batch_size=30000
):
    g = shapely.transform(
        shapely.from_wkb(batch[0].to_numpy(zero_copy_only=False)), project
    )
    existing.extend(g[np.array([v is not True for v in batch[1].to_pylist()])])
changes = json.loads((ROOT / "zones/centro-historico/edificios-metro.json").read_text())
for c in changes.values():
    for b in c["add"]:
        existing.append(
            Polygon(
                np.array(b["rings"][0]) / 2, [np.array(r) / 2 for r in b["rings"][1:]]
            )
        )
tree = STRtree(existing)
roads = []
for batch in pq.ParquetFile(src / "segment.parquet").iter_batches(
    columns=["geometry", "class", "subtype", "road_flags"]
):
    keep = [
        i
        for i, (c, s, f) in enumerate(zip(*[v.to_pylist() for v in batch.columns[1:]]))
        if s == "road"
        and c
        in (
            "primary",
            "secondary",
            "tertiary",
            "motorway",
            "trunk",
            "residential",
            "unclassified",
            "living_street",
            "service",
        )
        and not any("is_tunnel" in (v["values"] or []) for v in f or [])
    ]
    roads.extend(
        shapely.transform(
            shapely.from_wkb(batch[0].take(keep).to_numpy(zero_copy_only=False)),
            project,
        )
    )
roads = np.asarray(roads, dtype=object)
street = STRtree(roads)
out = defaultdict(bytearray)
mat = defaultdict(bytearray)
stats = Counter()
accepted = defaultdict(list)
# The historical plate has its own complete ground geometry.
lock = json.loads((ROOT / "data/assets.lock.json").read_text())
sq = json.load(__import__("gzip").open(Path(sys.argv[2]) / lock["scene"]))["bounds"]
core = shapely.box(*sq[0], *sq[1])
files = [
    *src.glob("Guadalajara*/construcciones.shp"),
    *src.glob("Zapopan*/cat_construcc.shp"),
    *src.glob("SanPedro*/const_tlaq_edif.shp"),
    *sorted(src.glob("Tonala*/construcciones_*.shp")),
]
for file in files:
    tr = Transformer.from_crs(
        CRS.from_wkt(file.with_suffix(".prj").read_text()), 4326, always_xy=True
    )
    mun = file.parent.name.split("_")[0]
    with file.open("rb") as handle:
        data = mmap.mmap(handle.fileno(), 0, access=mmap.ACCESS_READ)
        k = 100
        offset = []
        bbs = []

        def handle_batch():
            if not bbs:
                return
            bb = np.array(bbs)
            xx = (bb[:, 0] + bb[:, 2]) / 2
            yy = (bb[:, 1] + bb[:, 3]) / 2
            centres = project(np.array(tr.transform(xx, yy)).T)
            dist = np.hypot(*(centres - C).T)
            rx = np.clip(((centres[:, 0] + 24576) / 6).astype(int), 0, 8191)
            ry = np.clip(((24576 - centres[:, 1]) / 6).astype(int), 0, 8191)
            ok = (
                (dist < OUTER)
                & ((bb[:, 2] - bb[:, 0]) * (bb[:, 3] - bb[:, 1]) > 38)
                & (grid[ry, rx] >= 2)
            )
            pairs = tree.query(shapely.points(centres), predicate="within")
            ok[pairs[0]] = False
            for ix in np.where(ok)[0]:
                start = offset[ix]
                nr, n = struct.unpack_from("<2I", data, start + 36)
                if n > 2000:
                    continue
                split = np.frombuffer(data, "<i4", nr, offset=start + 44)
                xy = np.frombuffer(
                    data, "<f8", 2 * n, offset=start + 44 + nr * 4
                ).reshape(-1, 2)
                pts = project(np.array(tr.transform(xy[:, 0], xy[:, 1])).T)
                rings = np.split(pts, split[1:])
                poly = Polygon(rings[0], rings[1:])
                if (
                    not poly.is_valid
                    or not 38 <= poly.area <= 16000
                    or poly.intersects(core)
                ):
                    continue
                if len(street.query(poly, predicate="dwithin", distance=1.9)):
                    continue
                cand = tree.query(poly, predicate="intersects")
                if any(
                    poly.intersection(
                        existing[i] if existing[i].is_valid else existing[i].buffer(0)
                    ).area
                    > poly.area * 0.02
                    for i in cand
                ):
                    continue
                l, b, r, t = poly.bounds
                xs = np.arange(
                    math.ceil((l + 24576) / 6 - 0.5),
                    math.floor((r + 24576) / 6 - 0.5) + 1,
                )
                ys = np.arange(
                    math.ceil((24576 - t) / 6 - 0.5),
                    math.floor((24576 - b) / 6 - 0.5) + 1,
                )
                if (
                    not len(xs)
                    or not len(ys)
                    or min(xs) < 0
                    or max(xs) >= 8192
                    or min(ys) < 0
                    or max(ys) >= 8192
                ):
                    continue
                X, Y = np.meshgrid(xs, ys)
                inside = shapely.contains_xy(
                    poly, (X + 0.5) * 6 - 24576, 24576 - (Y + 0.5) * 6
                )
                sample = grid[Y[inside], X[inside]]
                valid = sample[sample >= 2]
                if not len(valid) or len(valid) < 0.70 * len(sample):
                    continue
                key = cell((l + r) * 0.5, (b + t) * 0.5)
                buckets = [
                    (i, j)
                    for i in range(math.floor(l / 64), math.floor(r / 64) + 1)
                    for j in range(math.floor(b / 64), math.floor(t / 64) + 1)
                ]
                if any(
                    poly.intersects(g)
                    and poly.intersection(g).area > min(g.area, poly.area) * 0.04
                    for k2 in buckets
                    for g in accepted[k2]
                ):
                    continue
                poly = poly.simplify(0.4)
                rr = [
                    np.rint(np.array(ring.coords)[:-1] * 2) * 0.5
                    for ring in (poly.exterior, *poly.interiors)
                ]
                if (
                    any(len(set(map(tuple, r))) < 3 for r in rr)
                    or not Polygon(rr[0], rr[1:]).is_valid
                ):
                    continue
                h = int(np.median(valid))
                use = (
                    1
                    if poly.area < 750 and h < 16
                    else 3
                    if poly.area > 1400 and h < 15
                    else 0
                )
                ends = np.roll(rr[0], -1, axis=0)
                mids = (rr[0] + ends) / 2
                mid = shapely.points(mids)
                near = street.nearest(mid)
                ds = shapely.distance(mid, np.take(roads, near))
                ds[np.hypot(*(ends - rr[0]).T) < 2] = 1e6
                order = np.argsort(ds)
                front = order[0] if ds[order[0]] < 40 and order[0] < 255 else 255
                second = (
                    order[1]
                    if order[1] < 255 and ds[order[1]] < min(ds[order[0]] + 3, 40)
                    else 255
                )
                out[key].extend(geometry_bytes(h, rr, np.asarray(key) * 512))
                mat[key].extend([front, second, use])
                for k2 in buckets:
                    accepted[k2].append(poly)
                stats[mun] += 1
            offset.clear()
            bbs.clear()

        while k < len(data):
            n = struct.unpack_from(">I", data, k + 4)[0] * 2
            start = k + 8
            typ = struct.unpack_from("<I", data, start)[0]
            k = start + n
            if typ not in (5, 15, 25):
                continue
            offset.append(start)
            bbs.append(struct.unpack_from("<4d", data, start + 4))
            if len(offset) >= 4000:
                handle_batch()
        handle_batch()
    print(mun, dict(stats), flush=True)
packs("catastro", {key: bin_cell(g, mat[key]) for key, g in out.items()})
print("Edificios municipales", sum(stats.values()), len(out), "celdas", flush=True)

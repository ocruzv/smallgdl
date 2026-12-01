"""Incorpora edificios y calles del entorno navegable. Entrada: Parquet de Overture y alturas.npy."""

import sys
from collections import Counter, defaultdict
import shapely
import pyarrow.parquet as pq
from shapely import STRtree
from shapely.ops import substring
from comun import (
    C,
    INNER,
    OUTER,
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
geom, fabric = defaultdict(bytearray), defaultdict(bytearray)
types = [
    "motorway",
    "trunk",
    "primary",
    "secondary",
    "tertiary",
    "residential",
    "unclassified",
    "living_street",
    "service",
    "pedestrian",
    "footway",
    "cycleway",
    "path",
    "track",
]
road_shapes = []
for batch in pq.ParquetFile(src / "segment.parquet").iter_batches(
    columns=["geometry", "class", "subtype", "road_flags"]
):
    gs = shapely.transform(
        shapely.from_wkb(batch[0].to_numpy(zero_copy_only=False)), project
    )
    for g, typ, sub, flags in zip(gs, *[v.to_pylist() for v in batch.columns[1:]]):
        if (
            sub != "road"
            or typ not in types
            or g.geom_type != "LineString"
            or any("is_tunnel" in (f["values"] or []) for f in flags or [])
        ):
            continue
        if typ in types[:9]:
            road_shapes.append(g)
        g = g.simplify(0.9)
        for part in (
            [g]
            if g.length < 450
            else [
                substring(g, j, min(j + 400, g.length))
                for j in range(0, int(g.length), 400)
            ]
        ):
            if part.geom_type != "LineString":
                continue
            pt = part.interpolate(0.5, normalized=True)
            xy = np.asarray(pt.coords[0])
            d = np.linalg.norm(xy - C)
            if INNER < d <= OUTER:
                key = cell(*xy)
                geom[key].extend(
                    geometry_bytes(
                        -types.index(typ) - 1, [part.coords], np.asarray(key) * 512
                    )
                )
road_tree = STRtree(road_shapes)
print("Calles", len(road_shapes), flush=True)
land = pq.read_table(src / "land_use.parquet", columns=["class", "geometry"])
classes = land["class"].to_pylist()
style_map = {
    "industrial": 8,
    "works": 8,
    "retail": 10,
    "school": 4,
    "university": 4,
    "college": 4,
    "kindergarten": 4,
    "hospital": 3,
    "clinic": 3,
}
selected = [i for i, v in enumerate(classes) if v in style_map]
lands = shapely.transform(
    shapely.from_wkb(land["geometry"].take(selected).to_numpy()), project
)
styles = np.array([style_map[classes[i]] for i in selected])
land_tree = STRtree(lands)
stats = Counter()
changes = defaultdict(list)


def tagged(typ, h, area):
    if typ in ("hospital", "clinic"):
        return 3
    if typ in ("college", "university", "school", "kindergarten"):
        return 4
    if typ in ("office", "hotel") and h >= 16:
        return 0
    if typ == "apartments" and h >= 7:
        return 1 if h >= 25 else 2
    if typ in ("warehouse", "hangar", "factory", "manufacture", "industrial"):
        return 8
    if typ in ("retail", "supermarket", "commercial") and area > 400:
        return 10
    return -1


for batch in pq.ParquetFile(src / "building.parquet").iter_batches(
    columns=["geometry", "height", "num_floors", "is_underground", "class", "subtype"],
    batch_size=14000,
):
    gs = shapely.transform(
        shapely.from_wkb(batch[0].to_numpy(zero_copy_only=False)), project
    )
    reps = shapely.point_on_surface(gs)
    coords = shapely.get_coordinates(reps)
    ds = np.hypot(*(coords - C).T)
    areas = shapely.area(gs)
    hs = batch[1].to_numpy(zero_copy_only=False)
    fs = batch[2].to_numpy(zero_copy_only=False)
    xx = np.clip(((coords[:, 0] + 24576) / 6).astype(int), 0, 8191)
    yy = np.clip(((24576 - coords[:, 1]) / 6).astype(int), 0, 8191)
    raster = grid[yy, xx]
    heights = np.where(
        (hs >= 2) & (hs < 240), hs, np.where((fs >= 1) & (fs < 75), fs * 3.2, raster)
    )
    usage = batch[4].to_pylist()
    sub = batch[5].to_pylist()
    valid = (
        (ds <= OUTER)
        & (areas > 10)
        & np.array([v != True for v in batch[3].to_pylist()])
    )
    categories = np.full(len(gs), -1, "int8")
    for bi, li in land_tree.query(reps, predicate="within").T:
        if areas[bi] > 60:
            categories[bi] = styles[li]
    for ix in np.where(valid)[0]:
        specific = tagged(usage[ix] or sub[ix], heights[ix], areas[ix])
        if specific != -1:
            categories[ix] = specific
    inside = np.where(valid & (ds <= INNER) & (categories >= 0))[0]
    for n, g in zip(inside, shapely.simplify(gs[inside], 0.53)):
        for part in g.geoms if g.geom_type == "MultiPolygon" else [g]:
            l, b, r, t = part.bounds
            # Same half-metre footprint quantization and bounding midpoint as the runtime.
            x, y = (round(l * 2) + round(r * 2)) / 4, (round(b * 2) + round(t * 2)) / 4
            changes[cell(*coords[n])].append(
                [round(x * 4), round(y * 4), int(categories[n])]
            )
    idx = np.where(valid & (ds > INNER))[0]
    near = np.full(len(gs), -1, int)
    pairs = road_tree.query_nearest(reps[idx], max_distance=80, all_matches=False)
    near[idx[pairs[0]]] = pairs[1]
    for n, g in zip(idx, shapely.simplify(gs[idx], 0.60)):
        xy = coords[n]
        key = cell(*xy)
        height = round(heights[n])
        if height <= 1:
            height = 5 + int(abs(xy[0] * 17 + xy[1] * 13)) % 4
            stats["estimated"] += 1
        else:
            stats["sourced"] += 1
        for poly in g.geoms if g.geom_type == "MultiPolygon" else [g]:
            if poly.geom_type != "Polygon":
                continue
            ring = np.asarray(poly.exterior.coords)[:-1]
            if len(ring) < 3:
                continue
            rings = [
                ring,
                *[
                    np.asarray(r.coords)[:-1]
                    for r in poly.interiors
                    if len(r.coords) >= 4
                ],
            ]
            geom[key].extend(geometry_bytes(height, rings, np.asarray(key) * 512))
            style = int(categories[n])
            span = max(np.ptp(ring[:, 0]), np.ptp(ring[:, 1]))
            use = (
                8 + style
                if style >= 0
                else 1
                if height < 15 and span < 50
                else 3
                if areas[n] > 1500 and height < 13
                else 0
            )
            front = second = 255
            if near[n] >= 0:
                ends = np.roll(ring, -1, axis=0)
                mid = (ring + ends) * 0.5
                distances = shapely.distance(shapely.points(mid), road_shapes[near[n]])
                distances[np.hypot(*(ends - ring).T) < 2] = 1e6
                order = np.argsort(distances)
                if distances[order[0]] < 50 and order[0] < 255:
                    front = order[0]
                    if (
                        len(order) > 1
                        and distances[order[1]] < distances[front] + 4
                        and order[1] < 255
                    ):
                        second = order[1]
            fabric[key].extend([front, second, use])
            stats["buildings"] += 1
packs("exterior", {key: bin_cell(g, fabric[key]) for key, g in geom.items()})
packs(
    "usos",
    {key: json.dumps(v, separators=(",", ":")).encode() for key, v in changes.items()},
)
print(
    dict(stats),
    len(geom),
    "celdas, usos interiores",
    sum(map(len, changes.values())),
    flush=True,
)

"""Recover missing historic-centre footprints from the IIEG Guadalajara 2017 archive."""

import gzip
import itertools
import json
import math
import struct
import sys
from pathlib import Path
from zipfile import ZipFile

import shapefile
from pyproj import CRS, Transformer
from shapely import STRtree, box, union_all
from shapely.affinity import rotate
from shapely.geometry import LineString, Point, Polygon

HERE = Path(__file__).resolve().parent
ORIGIN = -103.3429, 20.6768
MX = 111320 * math.cos(math.radians(ORIGIN[1]))
MY = 110700
WIDTH = {
    "primary": 17,
    "secondary": 13,
    "tertiary": 10,
    "primary_link": 8,
    "service": 4.8,
    "living_street": 6,
    "pedestrian": 5.6,
    "footway": 2.9,
    "path": 2.2,
    "busway": 8,
}


def footprints(archive, extent):
    # Read the records in file order. Only geometry and construction attributes are used.
    with ZipFile(archive) as src:
        crs = CRS.from_wkt(src.read("construcciones.prj").decode())
        convert = Transformer.from_crs(crs, 4326, always_xy=True)
        w, s, e, n = extent.bounds
        bounds = convert.transform_bounds(
            ORIGIN[0] + w / MX,
            ORIGIN[1] + s / MY,
            ORIGIN[0] + e / MX,
            ORIGIN[1] + n / MY,
            direction="INVERSE",
        )
        with (
            shapefile.Reader(
                shp=src.open("construcciones.shp"),
                shx=src.open("construcciones.shx"),
            ) as reader,
            src.open("construcciones.dbf") as dbf,
        ):
            # The published DBF ends at 2 GiB, before the last shapes. pyshp rejects
            # its header. Read only the 2017 fields needed, in a single forward pass.
            _, start, size = struct.unpack_from("<IHH", dbf.read(32), 4)
            if (start, size) != (833, 2327):
                raise ValueError("Se requiere el Catastro Guadalajara 2017")
            for shape in reader.iterShapes(bbox=bounds):
                if not shape.parts or len(shape.points) < 4:
                    continue
                lon, lat = convert.transform(*zip(*shape.points))
                points = [
                    ((x - ORIGIN[0]) * MX, (y - ORIGIN[1]) * MY)
                    for x, y in zip(lon, lat)
                ]
                ends = [*shape.parts, len(points)]
                rings = [points[a:b] for a, b in itertools.pairwise(ends)]
                polygon = Polygon(rings[0], rings[1:])
                if (
                    not polygon.is_valid
                    or not 32 <= polygon.area <= 8000
                    or not extent.contains(polygon)
                ):
                    continue
                offset = start + shape.oid * size
                if offset + size > src.getinfo("construcciones.dbf").file_size:
                    yield shape.oid, polygon, None
                    continue
                dbf.seek(offset)
                row = dbf.read(size)
                if row[:1] == b"*" or row[2244:2249].strip() not in (b"", b"0"):
                    continue
                if row[538:792].strip() in (b"", b"CONSTRUCCION"):
                    yield shape.oid, polygon, float(row[265:284].strip() or 0)


def protected(scene, civic):
    # Some plazas and access stairs are only in the live atlas, outside the plate.
    for site in civic["sites"]:
        if site["k"] in ("square", "park"):
            for outer, *holes in site["r"]:
                yield Polygon(outer, holes).buffer(0)
    for station in civic["stations"]["models"]:
        x, y = station["p"]
        l, w = station["l"] / 2, station["w"] / 2
        yield rotate(box(x - l, y - w, x + l, y + w), station["a"], use_radians=True)
    yield Polygon(scene["life"]["paving"])
    # Fill exterior rings before subtraction so a missing building never fills a courtyard.
    for outer, *_ in scene["buildings"]:
        for ring in outer:
            yield Polygon(ring).buffer(0)
    for _, ring in scene["areas"]:
        yield Polygon(ring).buffer(0)
    for basin in scene["basins"]:
        yield Polygon(basin["ring"]).buffer(0)
    for item in scene["life"]["props"].values():
        yield Point(item["point"]).buffer(item["width"] / 2 + 1)
    for p in scene["trees"]:
        yield Point(p[:2]).buffer(1.5)
    for kind, points, *_ in scene["streets"]:
        if len(points) > 1:
            yield LineString(points).buffer(WIDTH.get(kind, 8.2) / 2 + 0.4)
    # Deck over Calzada Independencia, as in src/places/plaza-tapatia.js.
    yield Polygon([(169.6, -25.8), (200.2, -34.1), (246.3, 57.7), (209, 56.5)])


def complete(scene, civic, candidates):
    occupied = STRtree(list(protected(scene, civic)))
    additions = []
    # Resolve coincident records in favour of a documented level, then the larger roof.
    for oid, footprint, level in sorted(
        candidates, key=lambda f: (not f[2], -f[1].area, f[0])
    ):
        hits = occupied.query(footprint, predicate="intersects")
        if len(hits):
            footprint_clear = footprint.difference(union_all(occupied.geometries[hits]))
        else:
            footprint_clear = footprint
        if footprint_clear.area < 0.55 * footprint.area:
            continue
        # Allow small offsets between surveys. Reject narrow strips along shared walls.
        roof = footprint_clear.buffer(-0.22, join_style="mitre").simplify(0.12)
        if roof.geom_type != "Polygon" or roof.is_empty or roof.area < 30:
            continue
        if roof.area / roof.length < 1.06:
            continue
        ring, *patios = [
            [[round(x, 2), round(y, 2)] for x, y in boundary.coords]
            for boundary in (roof.exterior, *roof.interiors)
        ]
        roof = Polygon(ring, patios)
        if not roof.is_valid or len(occupied.query(roof, predicate="intersects")):
            continue
        floors = min(12, max(1, level or 1))
        additions.append(
            (
                Polygon(ring),
                [[ring], patios, round(3.25 * floors + 0.85, 2), oid % 97, None],
            )
        )
    accepted = []
    tree = STRtree([p for p, _ in additions])
    used = set()
    for i, (roof, model) in enumerate(additions):
        if used.isdisjoint(tree.query(roof, predicate="intersects")):
            accepted.append(model)
            used.add(i)
    return accepted


if __name__ == "__main__":
    with gzip.open(HERE / "geometria.json.gz") as source:
        scene = json.load(source)
    extent = box(*scene["bounds"][0], *scene["bounds"][1])
    root = HERE.parents[1]
    atlas = Path(sys.argv[2]) if len(sys.argv) > 2 else root / ".atlas"
    lock = json.loads((root / "data/assets.lock.json").read_text())
    with gzip.open(atlas / lock["scene"]) as source:
        civic = json.load(source)["civic"]
    extra = complete(scene, civic, footprints(sys.argv[1], extent))
    data = json.dumps(extra, separators=(",", ":")).encode()
    (HERE / "complemento.json.gz").write_bytes(gzip.compress(data, mtime=0))
    print(f"{len(extra)} huellas adicionales en el Centro Histórico")

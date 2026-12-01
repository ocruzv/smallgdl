"""Coordenadas del atlas y paquetes de celdas para el taller metropolitano."""

import gzip
import json
import math
import struct
import zlib
from collections import defaultdict
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/metropolis"
OUT.mkdir(exist_ok=True)
C = np.array([-425.61, 31.84])
ORIGIN = np.array([-103.3429, 20.6768])
SCALE = np.array([111320 * math.cos(math.radians(ORIGIN[1])), 110700])
COVERAGE = json.loads((ROOT / "data/coverage.json").read_text())
INNER, OUTER = COVERAGE["radiusMetres"], COVERAGE["surroundingsMetres"]


def project(xy):
    return (xy - ORIGIN) * SCALE


def cell(x, y):
    return math.floor(x / 512), math.floor(y / 512)


def packs(layer, cells):
    groups = defaultdict(list)
    out = OUT / layer
    out.mkdir(exist_ok=True)
    for key, data in sorted(cells.items()):
        i, j = key
        groups[(i // 8, j // 8)].append(struct.pack("<hhI", i, j, len(data)) + data)
    for (i, j), rows in groups.items():
        (out / f"{i}_{j}.pack").write_bytes(b"".join(rows))
    (out / "indice.json").write_text(
        json.dumps([f"{i}_{j}.pack" for i, j in sorted(groups)], separators=(",", ":"))
        + "\n"
    )


def bin_cell(geometry, materials):
    a = zlib.compress(geometry, 7)
    b = zlib.compress(materials, 7) if materials else b""
    return struct.pack("<III", len(a), len(b), 0) + a + b


def geometry_bytes(tag, rings, origin):
    out = bytearray(struct.pack("<hH", tag, len(rings)))
    for ring in rings:
        coords = np.rint((np.asarray(ring) - origin) * 2)
        if coords.size and abs(coords).max() > 32767:
            raise ValueError("Vértice fuera de la celda")
        out.extend(struct.pack("<H", len(coords)))
        out.extend(coords.astype("<i2").tobytes())
    return out

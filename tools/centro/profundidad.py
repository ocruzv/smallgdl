"""Rebuild the historic-centre vehicle occlusion field in half projected metres."""

import gzip
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

here = Path(__file__).resolve().parent
output = here.parents[1] / "zones/centro-historico/mosaicos/profundidad.bin"
with gzip.open(here / "geometria.json.gz", "rt") as source:
    scene = json.load(source)
with gzip.open(here / "complemento.json.gz", "rt") as source:
    scene["buildings"].extend(json.load(source))
scale, left, top = 1.5, -1620, -980
field = np.zeros((2940, 5040), "uint8")
cosine, sine = math.cos(math.radians(-43)), math.sin(math.radians(-43))


def project(points):
    x, y = np.asarray(points).T[:2]
    return np.stack(
        (
            (x * cosine + y * sine - left) * scale,
            ((x * sine - y * cosine) * 0.65 - top) * scale,
        ),
        axis=1,
    )


def composite(x, y, mask, base):
    h, w = mask.shape
    x0, y0 = max(x, 0), max(y, 0)
    x1, y1 = min(x + w, field.shape[1]), min(y + h, field.shape[0])
    if x1 <= x0 or y1 <= y0:
        return
    depth = (
        ((base[None, :] - np.arange(h)[:, None]) / scale * 2)
        .clip(1, 255)
        .astype("uint8")
    )
    depth = np.where(mask, depth, 0)[y0 - y : y1 - y, x0 - x : x1 - x]
    field[y0:y1, x0:x1] = np.maximum(field[y0:y1, x0:x1], depth)


def building(outer, holes, height):
    rings = [project(ring) for ring in outer + holes]
    points, lift = np.vstack(rings), height * 0.79 * scale
    l, t = np.floor(points.min(0) - [1, lift + 1]).astype(int)
    r, b = np.ceil(points.max(0) + 1).astype(int)
    img = Image.new("L", (r - l + 1, b - t + 1))
    draw = ImageDraw.Draw(img)
    local = [ring - [l, t] for ring in rings]
    for i, ring in enumerate(local):
        draw.polygon(list(map(tuple, ring)), fill=255 if i < len(outer) else 0)
    for ring in local:
        for a, b in zip(ring, ring[1:]):
            draw.polygon(
                list(map(tuple, [a, b, b - [0, lift], a - [0, lift]])), fill=255
            )
    for i, ring in enumerate(local):
        draw.polygon(
            list(map(tuple, ring - [0, lift])), fill=255 if i < len(outer) else 0
        )
    mask = np.asarray(img) > 0
    composite(l, t, mask, img.height - 1 - np.argmax(mask[::-1], axis=0))


def sprite(name, x, y, w, h, tree=False):
    with Image.open(here / "materiales" / (name + ".webp")) as img:
        alpha = img.getchannel("A").resize(
            (max(1, round(w * scale)), max(1, round(h * scale))),
            Image.Resampling.LANCZOS,
        )
    mask = np.asarray(alpha) > 102
    bottom = (
        np.full(mask.shape[1], mask.shape[0] - 2)
        if tree
        else mask.shape[0] - 1 - np.argmax(mask[::-1], axis=0)
    )
    composite(round((x - left) * scale), round((y - top) * scale), mask, bottom)


for outer, holes, height, seed, kind, *station in scene["buildings"]:
    if station:
        for platform in outer[:2]:
            building([platform], [], 3.6)
    elif not kind:
        building(outer, holes, height)
for name, plate in scene["plates"].items():
    sprite(name, plate["left"], plate["top"], plate["width"], plate["height"])

for i, point in enumerate(scene["trees"]):
    x, y = point[:2]
    radius, seed = (point[2] if len(point) > 2 else None), (i * 29 + 13) % 97
    if radius:
        name = "jacaranda" if seed % 17 == 4 else "laurel"
        width = radius * 2.04
    else:
        name = (
            "jacaranda"
            if seed % 13 == 4
            else "palm"
            if seed % 17 == 8
            else "citrus"
            if seed % 3 == 1
            else "laurel"
        )
        width = 6.4 if name == "palm" else 8.3 + seed % 6 * 0.85
    with Image.open(here / "materiales" / (name + ".webp")) as img:
        height = width * img.height / img.width * (1.23 if name == "palm" else 1.09)
    u, v = x * cosine + y * sine, (x * sine - y * cosine) * 0.65
    sprite(name, u - width / 2, v - height, width, height, True)
output.write_bytes(gzip.compress(field.tobytes(), compresslevel=7, mtime=0))

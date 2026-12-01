"""Compone el vuelo 2017 de Guadalajara, el WMS 2023 de Zapopan y Sentinel-2 en la cuadrícula del atlas."""

from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from io import BytesIO
import json, math, sys, gzip
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
import rasterio as rio
from rasterio.vrt import WarpedVRT
from rasterio.warp import transform_bounds
from rasterio.enums import Resampling
from rasterio.transform import from_bounds
from rasterio.windows import Window
from comun import C, ORIGIN, SCALE, OUTER, OUT, ROOT, packs

src, pack = map(Path, sys.argv[1:])
lock = json.loads((ROOT / "data/assets.lock.json").read_text())
art = json.load(gzip.open(pack / lock["art"]))["metro"]
box = (-26624, -34816, 25600, 25600)


def geo(l, b, r, t):
    return [
        ORIGIN[0] + l / SCALE[0],
        ORIGIN[1] + b / SCALE[1],
        ORIGIN[0] + r / SCALE[0],
        ORIGIN[1] + t / SCALE[1],
    ]


def tone(image):
    a = image.astype("float32")
    lum = a @ np.array([0.28, 0.56, 0.16], dtype="float32")
    toned = np.interp(
        lum, [0, 37, 92, 150, 205, 255], [36, 64, 111, 159, 208, 244]
    ).astype("float32")
    return np.uint8(
        np.clip(toned[:, :, None] + (a - lum[:, :, None]) * 0.78 + [3, 1, -4], 0, 255)
    )


@lru_cache(4)
def zap(i, j):
    f = src / "zapopan" / f"{i}_{j}.png"
    if not f.exists():
        return None
    a = np.array(Image.open(f).convert("RGBA"))
    white = ndimage.binary_closing(
        a[:, :, :3].min(2) > 242, iterations=2, border_value=1
    )
    zones, n = ndimage.label(white)
    sizes = np.bincount(zones.ravel())
    collar = (zones > 0) & (sizes[zones] > 1400)
    a[:, :, 3][
        ndimage.binary_dilation(collar, iterations=3) | (a[:, :, :3].max(2) < 12)
    ] = 0
    return Image.fromarray(a)


n = 640
side = 512 / n
west, south, east, north = box
W = round((east - west) / side)
H = round((north - south) / side)
tr = from_bounds(*geo(*box), W, H)
files = {}
counts = {"gdl": 0, "zap": 0}
measure = 0


def encode(args):
    key, rgb, cov = args
    buf = BytesIO()
    Image.fromarray(rgb).save(buf, format="WEBP", quality=77, method=3)
    return key, bytes([cov]) + buf.getvalue()


pending = []
with (
    ThreadPoolExecutor(4) as pool,
    rio.open(src / "satelite.tif") as sat,
    rio.open(src / "ortofoto-gdl-080.tif") as ort,
    WarpedVRT(
        ort,
        crs="EPSG:4326",
        transform=tr,
        width=W,
        height=H,
        resampling=Resampling.bilinear,
    ) as orto,
    WarpedVRT(
        sat,
        crs="EPSG:4326",
        transform=tr,
        width=W,
        height=H,
        resampling=Resampling.bilinear,
    ) as satg,
):
    # Independent coarse underlay covers the whole navigation and transport view.
    w = 3072
    h = round(w * (north - south) / (east - west))
    small = satg.read(out_shape=(3, h, w), resampling=Resampling.bilinear).transpose(
        1, 2, 0
    )
    Image.fromarray(tone(small)).save(OUT / "valle.webp", quality=80, method=5)
    bbox = transform_bounds(ort.crs, "EPSG:4326", *ort.bounds)
    for gy in range(-12, 13):
        for gx in range(-13, 13):
            flight = zap(gx, gy)
            for dj in range(4):
                for di in range(4):
                    i, j = gx * 4 + di, gy * 4 + dj
                    x, y = i * 512, j * 512
                    if (
                        math.hypot(
                            max(abs(x + 256 - C[0]) - 256, 0),
                            max(abs(y + 256 - C[1]) - 256, 0),
                        )
                        > OUTER
                    ):
                        continue
                    gb = geo(x, y, x + 512, y + 512)
                    ingdl = (
                        gb[0] < bbox[2]
                        and gb[2] > bbox[0]
                        and gb[3] > bbox[1]
                        and gb[1] < bbox[3]
                    )
                    if not ingdl and not flight:
                        continue
                    original = art["cells"].get(f"{i}_{j}")
                    old = original and original[1] and pack / Path(original[1]).name
                    if old and original[2] > 0.95:
                        with Image.open(old) as im:
                            if im.width >= n:
                                continue
                    win = Window(
                        round((x - west) / side), round((north - y - 512) / side), n, n
                    )
                    if win.row_off < 0 or win.col_off < 0:
                        continue
                    photo = (
                        orto.read(window=win).transpose(1, 2, 0)
                        if ingdl
                        else np.zeros((n, n, 3), "uint8")
                    )
                    mask = (photo.max(2) > 16).astype("float32")
                    municipal = mask.mean()
                    if flight:
                        size = flight.width // 4
                        crop = flight.crop(
                            (
                                di * size,
                                (3 - dj) * size,
                                (di + 1) * size,
                                (4 - dj) * size,
                            )
                        ).resize((n, n), Image.Resampling.BILINEAR)
                        a = np.array(crop)
                        fm = a[:, :, 3:4] / 255
                        photo = np.uint8(photo * (1 - fm) + a[:, :, :3] * fm)
                        mask = np.maximum(mask, fm[:, :, 0])
                        if fm.mean() > 0.04:
                            counts["zap"] += 1
                    frac = mask.mean()
                    if frac < 0.05:
                        continue
                    if municipal > 0.04:
                        counts["gdl"] += 1
                    # Feather survey boundaries into the existing flight or the contemporary regional scene.
                    if frac < 0.999:
                        if old:
                            back = np.array(
                                Image.open(old)
                                .convert("RGB")
                                .resize((n, n), Image.Resampling.BILINEAR)
                            )
                        else:
                            back = tone(satg.read(window=win).transpose(1, 2, 0))
                        alpha = np.minimum(mask, ndimage.gaussian_filter(mask, 2))[
                            :, :, None
                        ]
                        rgb = np.uint8(tone(photo) * alpha + back * (1 - alpha))
                    else:
                        rgb = tone(photo)
                    pending.append(
                        pool.submit(encode, ((i, j), rgb, round(255 * frac)))
                    )
                    if len(pending) >= 12:
                        k, v = pending.pop(0).result()
                        files[k] = v
    for f in pending:
        k, v = f.result()
        files[k] = v
packs("ortofotos", files)
print(len(files), counts, "bytes", sum(map(len, files.values())), flush=True)

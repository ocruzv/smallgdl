"""Compone las escalas lejanas del atlas a partir de las teselas oblicuas del visor."""

import json
import gzip
import sys
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[2]
base = Path(sys.argv[1])
lock = json.loads((root / "data/assets.lock.json").read_text())
metro = json.loads(gzip.decompress((base / lock["art"]).read_bytes()))["metro"]
centre = root / "zones/centro-historico/panorama-barrios"
out = root / "data/metropolis"
exterior = out / "panorama"
overview = Image.open(base / Path(metro["overview"]).name).convert("RGBA")
resample = Image.Resampling.LANCZOS


def mosaic(target, folder, step, scale, dx=0, dy=0):
    for key, name in json.loads((folder / "indice.json").read_text()).items():
        i, j = map(int, key.split("_"))
        l, t = round((dx + i * step) * scale), round((dy + j * step) * scale)
        r, b = (
            round((dx + (i + 1) * step) * scale),
            round((dy + (j + 1) * step) * scale),
        )
        with Image.open(folder / name) as tile:
            target.alpha_composite(
                tile.convert("RGBA").resize((r - l, b - t), resample), (l, t)
            )


mosaic(overview, centre, 800, 0.256)
overview.save(out / "ciudad.webp", quality=81, method=5)
overview.thumbnail((896, 896), resample)
overview.save(out / "llegada.webp", quality=61, method=6)
# This scale is divided into tiles as well: a stop in Tonalá shouldn't download the entire valley.
scale = 0.125
valley = Image.new("RGBA", (6400, 4200))
mosaic(valley, exterior, 1600, scale)
with Image.open(out / "ciudad.webp") as core:
    im = core.convert("RGBA").resize(
        (round(core.width * scale / 0.256), round(core.height * scale / 0.256)),
        resample,
    )
    # Original overview includes paper in its corners. Limit the core to the surveyed ellipse.
    import math
    from PIL import ImageDraw, ImageChops

    mask = Image.new("L", im.size)
    u, v = -332.9863, 173.5364
    ImageDraw.Draw(mask).ellipse(
        [
            (u - 10000 + 10680) * scale,
            (v - 6500 + 6730) * scale,
            (u + 10000 + 10680) * scale,
            (v + 6500 + 6730) * scale,
        ],
        fill=255,
    )
    im.putalpha(ImageChops.multiply(im.getchannel("A"), mask))
    valley.alpha_composite(im, (round(14400 * scale), round(9600 * scale)))
folder = out / "panorama-lejano"
folder.mkdir(exist_ok=True)
index = {}
for j in range((valley.height + 399) // 400):
    for i in range((valley.width + 399) // 400):
        tile = valley.crop((i * 400, j * 400, (i + 1) * 400, (j + 1) * 400))
        if tile.getbbox():
            file = f"{i}_{j}.webp"
            tile.save(folder / file, quality=77, method=4)
            index[f"{i}_{j}"] = file
(folder / "indice.json").write_text(json.dumps(index, indent=2) + "\n")
valley.thumbnail((1800, 1800), resample)
valley.save(out / "valle-oblicuo.webp", quality=70, method=5)

overview.thumbnail((480, 480), resample)
overview.save(out / "primer-vistazo.webp", quality=45, method=6)
with Image.open(out / "valle.webp") as ground:
    ground.thumbnail((1420, 1420), resample)
    ground.save(out / "valle-mini.webp", quality=67, method=6)

"""Corta el suelo satelital a su resolución nativa para descargar solo lo visible."""

from pathlib import Path
import sys, json
import rasterio as rio
from PIL import Image
from comun import OUT
from rasterio.windows import Window
import numpy as np

folder = OUT / "suelo"
folder.mkdir(exist_ok=True)
with rio.open(Path(sys.argv[1]) / "satelite.tif") as source:
    width, height = source.width, source.height
    files = {}
    for y in range(0, height, 512):
        for x in range(0, width, 512):
            w, h = min(512, width - x), min(512, height - y)
            rgb = source.read((1, 2, 3), window=Window(x, y, w, h)).transpose(1, 2, 0)
            grey = rgb.mean(axis=2, keepdims=True)
            rgb = np.uint8(
                np.clip(
                    (rgb * 0.91 + grey * 0.09) * 0.94 + np.array([12, 10, 7]), 0, 255
                )
            )
            name = f"{x // 512}_{y // 512}"
            Image.fromarray(rgb).save(folder / (name + ".webp"), quality=74, method=4)
            files[name] = name + ".webp"
(folder / "indice.json").write_text(
    json.dumps(dict(w=width, h=height, size=512, files=files), indent=2) + "\n"
)

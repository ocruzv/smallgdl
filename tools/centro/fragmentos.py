"""Recorta las láminas originales a escala nativa. Cada recorte comparte el sangrado de sus vecinos."""
from hashlib import sha256
import json
from pathlib import Path
from PIL import Image
from io import BytesIO

centro = Path(__file__).resolve().parents[2] / "zones/centro-historico"
out = centro / "fragmentos"
out.mkdir(exist_ok=True)
index = {}
for tile in json.loads((centro / "mosaicos/indice.json").read_text())["tiles"]:
    with Image.open(centro / "mosaicos" / tile["file"]) as im:
        scale = im.width // 320
        pad = (im.width - 320 * scale) // 2
        size = 80 * scale
        assert im.width == im.height == (320 + 2) * scale and pad == scale
        names = []
        for y in range(4):
            for x in range(4):
                left, top = x * size, y * size
                part = im.crop((left, top, left + size + pad * 2, top + size + pad * 2))
                buf = BytesIO()
                part.save(buf, "WEBP", method=4, quality=84)
                data = buf.getvalue()
                name = sha256(data).hexdigest()[:12] + ".webp"
                (out / name).write_bytes(data)
                names.append(name)
        index[tile["file"]] = names
(out / "indice.json").write_text(json.dumps(index, indent=2) + "\n")

# The two common arrival frames also form reusable, full-resolution patches.
# Their rectangles are registered to the same projected metre grid as every tile.
arrivals = []
for left, top, width, height in [(-434, -88, 204, 456), (-558, -2, 452, 284)]:
    landing = Image.new("RGBA", (width * 4, height * 4))
    for tile in json.loads((centro / "mosaicos/indice.json").read_text())["tiles"]:
        x, y = tile["x"], tile["y"]
        if x >= left + width or y >= top + height or x + 320 <= left or y + 320 <= top:
            continue
        with Image.open(centro / "mosaicos" / tile["file"]) as im:
            landing.paste(im.crop((4, 4, 1284, 1284)), ((x-left)*4,(y-top)*4))
    buf = BytesIO()
    landing.save(buf,"AVIF",quality=64,speed=6,max_threads=4)
    data = buf.getvalue()
    name = sha256(data).hexdigest()[:12]+".avif"
    (out/name).write_bytes(data)
    arrivals.append({"x":left,"y":top,"w":width,"h":height,"file":name})
(out/"llegadas.json").write_text(json.dumps(arrivals,indent=2)+"\n")

"""Prepara las variantes AVIF de detalle a partir de los WebP del taller."""

from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path

from PIL import Image

plates = Path(__file__).resolve().parents[2] / "zones/centro-historico/mosaicos"
out = plates.parent / "detalle-avif"
out.mkdir(exist_ok=True)
variants = {}
for tile in json.loads((plates / "indice.json").read_text())["tiles"]:
    source = plates / tile["file"]
    encoded = BytesIO()
    with Image.open(source) as image:
        image.save(
            encoded, "AVIF", quality=68, speed=5, subsampling="4:2:0", max_threads=4
        )
    data = encoded.getvalue()
    if len(data) < source.stat().st_size * 0.85:
        name = sha256(data).hexdigest()[:12] + ".avif"
        (out / name).write_bytes(data)
        variants[source.name] = name
(out / "indice.json").write_text(json.dumps(variants, indent=2) + "\n")

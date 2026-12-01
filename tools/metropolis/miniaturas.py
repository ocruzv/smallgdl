"""Muestras para relieve y monumentos cuando caben en pocos píxeles."""

from pathlib import Path
import gzip, json, sys
from PIL import Image
from comun import ROOT, OUT

atlas = Path(sys.argv[1])
lock = json.loads((ROOT / "data/assets.lock.json").read_text())
art = json.loads(gzip.decompress((atlas / lock["art"]).read_bytes()))["metro"]
scene = json.loads(gzip.decompress((atlas / lock["scene"]).read_bytes()))
out = OUT / "miniaturas"
out.mkdir(exist_ok=True)
names = {}
for key in {
    *art["plates"],
    "entorno-parque",
    *[t["art"] for t in scene["topography"]["tiles"]],
}:
    name = (
        "mini-" + key
        if (key.startswith("ladera-") or key == "entorno-parque")
        else "udg-mini-" + key
    )
    if key not in art["art"] or name in art["art"]:
        continue
    with Image.open(atlas / Path(art["art"][key]).name) as im:
        im.thumbnail(
            (480, 480) if name.startswith("mini-") else (150, 150),
            Image.Resampling.LANCZOS,
        )
        im.save(out / (name + ".webp"), quality=69, method=4)
        names[name] = name + ".webp"
(out / "indice.json").write_text(json.dumps(names, indent=2) + "\n")

import { loadPicture, metPictures, metro, visibleBox } from "./metropolis.js";
import { viewport } from "../core/viewport.js";

const photos = new Map();
export function paintValley(ctx) {
  const [l, b, r, t] = metro.valleyBounds;
  const base = metPictures["entorno-mini"];
  if (base?.naturalWidth) ctx.drawImage(base, l, -t, r - l, t - b);
  if (viewport.camera.z < 0.72 || viewport.fastTransit) return;
  const { w, h, size, files } = metro.valleyTiles;
  const [west, south, east, north] = visibleBox(10),
    sx = (r - l) / w,
    sy = (t - b) / h;
  const col0 = Math.max(0, Math.floor((west - l) / (size * sx))),
    row0 = Math.max(0, Math.floor((t - north) / (size * sy)));
  const col1 = Math.min(Math.ceil(w / size) - 1, Math.floor((east - l) / (size * sx))),
    row1 = Math.min(Math.ceil(h / size) - 1, Math.floor((t - south) / (size * sy)));
  for (let j = row0; j <= row1; j++)
    for (let i = col0; i <= col1; i++) {
      const key = i + "_" + j,
        src = files[key];
      if (!src) continue;
      const image = photos.get(key) || loadPicture(src);
      photos.delete(key);
      photos.set(key, image);
      if (image.naturalWidth)
        ctx.drawImage(
          image,
          l + i * size * sx,
          -t + j * size * sy,
          image.naturalWidth * sx,
          image.naturalHeight * sy,
        );
    }
  while (photos.size > 24) photos.delete(photos.keys().next().value);
}

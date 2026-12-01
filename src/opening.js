import { drawOpeningRegion, openingCamera } from "./core/arrival-view.js";
function previewArrival([u, v]) {
  if (location.hash || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const canvas = document.getElementById("city"),
    image = new Image();
  image.src = document.getElementById("arrival-image").href;
  image
    .decode()
    .then(() => {
      // The interactive renderer takes ownership as soon as its manifests arrive.
      if (canvas.dataset.interactive || location.hash) return;
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.round(rect.width);
      canvas.height = Math.round(rect.height);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#e8e0ce";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      drawOpeningRegion(
        ctx,
        image,
        openingCamera(u, v, canvas.width, canvas.height),
        u,
        v,
        canvas.width,
        canvas.height,
      );
    })
    .catch(() => {});
  return image;
}
const config = JSON.parse(document.getElementById("atlas-config").textContent);
window.atlasArrival = previewArrival(config.arrivalCentre);

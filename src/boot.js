import { readManifest } from "./data/resources.js";
import { startAtlas } from "./main.js";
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
async function boot() {
  const config = JSON.parse(document.getElementById("atlas-config").textContent);
  const preview = previewArrival(config.arrivalCentre);
  const [scene, illustration] = await Promise.all([readManifest(config.scene), readManifest(config.art)]);
  document.getElementById("city").dataset.interactive = "true";
  startAtlas(scene, illustration, config.liveFlights, preview);
}
boot().catch((error) => {
  console.error("Atlas", error);
  const tip = document.getElementById("map-tip");
  tip.textContent = "No se pudo cargar el mapa. Vuelve a cargar la página.";
  tip.hidden = false;
});

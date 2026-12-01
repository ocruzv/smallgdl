import { drawOpeningRegion, openingCamera } from "./core/arrival-view.js";

function previewArrival([u, v], poster) {
  if (location.hash || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const canvas = document.getElementById("city"),
    image = new Image();
  function paint(source) {
    if (canvas.dataset.interactive || location.hash) return;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.round(rect.width);
    canvas.height = Math.round(rect.height);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#e8e0ce";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawOpeningRegion(
      ctx,
      source,
      openingCamera(u, v, canvas.width, canvas.height),
      u,
      v,
      canvas.width,
      canvas.height,
    );
  }
  image.src = document.getElementById("arrival-image").href;
  let refined = false;
  image
    .decode()
    .then(() => {
      refined = true;
      paint(image);
    })
    .catch(() => {});
  if (poster) {
    const thumbnail = new Image();
    thumbnail.src = poster;
    thumbnail
      .decode()
      .then(() => {
        if (!refined) paint(thumbnail);
      })
      .catch(() => {});
  }
  return image;
}
const config = JSON.parse(document.getElementById("atlas-config").textContent);
window.atlasArrival = previewArrival(config.arrivalCentre, config.poster);

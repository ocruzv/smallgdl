import { readManifest } from "./data/resources.js";
import { startAtlas } from "./main.js";
async function boot() {
  const config = JSON.parse(document.getElementById("atlas-config").textContent);
  const preview = window.atlasArrival;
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

import { readManifest } from "./data/resources.js";
import { startAtlas } from "./main.js";
async function boot() {
  const config = JSON.parse(document.getElementById("atlas-config").textContent);
  const [scene, illustration] = await Promise.all([readManifest(config.scene), readManifest(config.art)]);
  startAtlas(scene, illustration, config.liveFlights);
}
boot().catch((error) => {
  console.error("Atlas", error);
  const tip = document.getElementById("map-tip");
  tip.textContent = "No se pudo cargar el mapa. Vuelve a cargar la página.";
  tip.hidden = false;
});

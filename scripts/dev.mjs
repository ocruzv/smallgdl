import { access } from "node:fs/promises";
import { join } from "node:path";
import { assetsDir } from "./paths.mjs";
import { lock } from "./assets.mjs";
const hasPack = await access(join(assetsDir, lock.scene)).then(
  () => true,
  () => false,
);
if (hasPack) {
  const { buildAtlas } = await import("./build.mjs");
  await buildAtlas({ liveFlights: true });
  await import("../server/start.mjs");
} else {
  console.log("Taller sin paquete cartográfico. Para correr la ciudad completa usa npm run assets:import.");
  await import("./preview-zones.mjs");
}

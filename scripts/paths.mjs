import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";
export const root = fileURLToPath(new URL("../", import.meta.url));
export const zonesDir = join(root, "zones");
export const assetsDir = process.env.ATLAS_ASSETS_DIR
  ? resolve(process.env.ATLAS_ASSETS_DIR)
  : join(root, ".atlas");
export const outputDir = join(root, "dist");

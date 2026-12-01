import { cityRadius, tilt } from "./projection.js";
// Projected metres shared by the first frame and the animated camera.
export function openingCamera(u, v, width, height) {
  return { x: u + 245, y: v - 520, z: Math.max(0.03, Math.min(0.15, width / 14000, height / 9800)) };
}
export function drawOpeningRegion(ctx, image, camera, u, v, width, height) {
  if (!image?.naturalWidth) return;
  ctx.save();
  ctx.translate(width / 2 - camera.x * camera.z, height / 2 - camera.y * camera.z);
  ctx.scale(camera.z, camera.z);
  ctx.beginPath();
  ctx.ellipse(u, v, cityRadius, cityRadius * tilt, 0, 0, 2 * Math.PI);
  ctx.clip();
  ctx.drawImage(image, -10680, -6730, 5368 / 0.256, 3540 / 0.256);
  ctx.restore();
}

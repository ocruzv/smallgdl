import { join } from "node:path";
import { atomicFile, digest } from "../../scripts/assets.mjs";

export async function writeScaledPlate(page, original, directory, prefix, width, quality) {
  const encoded = await page.evaluate(
    async ([src, width, quality]) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = Math.min(width, image.width);
      canvas.height = Math.round((image.height * canvas.width) / image.width);
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/webp", quality).split(",")[1];
    },
    ["data:image/webp;base64," + original.toString("base64"), width, quality],
  );
  const bytes = Buffer.from(encoded, "base64");
  const file = prefix + "-" + digest(bytes).slice(0, 12) + ".webp";
  await atomicFile(join(directory, file), bytes);
  return file;
}

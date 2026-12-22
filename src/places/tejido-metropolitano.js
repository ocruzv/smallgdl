// Module sizes follow the number of floors depicted in each elevation. Repeat in metres.
const bayWidth = [13, 13, 11, 12, 12, 9, 7.6, 9, 16, 16, 13, 9];
const bayHeight = [11, 10, 9, 6, 6.5, 6, 4.3, 5, 8, 8, 6, 5.5];
const wallPatterns = [];
export function drawMetropolitanWall(ctx, m, front, width, h, seed, art) {
  let style = m.wallStyle;
  if (front) {
    if (style === undefined) {
      if (h > 27) style = m.use === 1 || m.use === 6 ? 1 + (seed % 2) : 0;
      else if (m.use === 3 && width > 10 && seed % 2 === 0) style = 8 + ((seed >>> 2) % 2);
      else if (m.use === 4 && width > 24) style = 10;
      else if ((m.use === 1 || m.use === 6) && h < 9 && seed % 4 === 0) {
        // Artisan corridors around the historic centres of Tlaquepaque and Tonalá.
        const [x, y] = m.mid;
        if (Math.hypot(x - 3200, y + 4150) < 800) style = 6;
        else if (Math.hypot(x - 10620, y + 5870) < 850) style = 7;
        else if (h > 5.5) style = 5;
      }
    }
  } else if ((m.use === 1 || m.use === 3) && width > 3.5 && seed % 3 === 0) style = 11;
  else if (style !== 0 && style !== 1 && style !== 2) return false;
  if (style === undefined) return false;
  const sheet = art["fachadas-metropolitanas"];
  if (!sheet?.naturalWidth) return !!sheet && !sheet.complete;
  const cols = Math.min(24, Math.max(1, Math.round(width / bayWidth[style]))),
    rows = Math.min(24, Math.max(1, Math.round(h / bayHeight[style])));
  const sw = sheet.width / 4,
    sh = sheet.height / 3;
  if (!wallPatterns[style]) {
    const patch = document.createElement("canvas");
    patch.width = sw - 2;
    patch.height = sh - 2;
    patch
      .getContext("2d")
      .drawImage(
        sheet,
        (style % 4) * sw + 1,
        Math.floor(style / 4) * sh + 1,
        sw - 2,
        sh - 2,
        0,
        0,
        patch.width,
        patch.height,
      );
    wallPatterns[style] = ctx.createPattern(patch, "repeat");
  }
  const pattern = wallPatterns[style];
  pattern.setTransform(new DOMMatrix([width / (cols * (sw - 2)), 0, 0, h / (rows * (sh - 2)), 0, 0]));
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, width, h);
  return true;
}

const roofPatterns = [];
export function roofPattern(ctx, sheet, m) {
  if (!sheet?.naturalWidth) return null;
  const kind = m.use === 3 ? 2 + (m.seed % 2) : [0, 1, 4, 5][m.seed % 4];
  if (!roofPatterns[kind]) {
    const patch = document.createElement("canvas");
    patch.width = patch.height = sheet.height;
    patch
      .getContext("2d")
      .drawImage(sheet, kind * patch.width, 0, patch.width, patch.height, 0, 0, patch.width, patch.height);
    roofPatterns[kind] = ctx.createPattern(patch, "repeat");
  }
  return roofPatterns[kind];
}

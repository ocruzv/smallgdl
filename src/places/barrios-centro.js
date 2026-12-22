import coverage from "../../data/coverage.json" with { type: "json" };
import { cityRadius } from "../core/projection.js";
// East and north in the atlas metre grid, using the surveyed Catedral footprint as the origin of the radius.
export const cathedralCentre = [-425.61, 31.84];
export const neighbourhoodRadius = cityRadius;
export function withinCentre(x, y) {
  return (x - cathedralCentre[0]) ** 2 + (y - cathedralCentre[1]) ** 2 <= neighbourhoodRadius ** 2;
}

export function frontageIndex(rows) {
  return new Map(rows.map(([x, y, material]) => [x + "," + y, material]));
}

export function neighbourhoodFront(index, point, seed, height, use) {
  const [x, y] = point;
  if (Math.hypot(x - cathedralCentre[0], y - cathedralCentre[1]) > coverage.surroundingsMetres || use === 5)
    return null;
  const shop = index.get(Math.round(x * 2) + "," + Math.round(y * 2));
  // Housing stocks on the west side include the larger turn-of-the-century and Art Deco houses.
  // Farther east and south, use narrower, simpler fronts mixed with masonry workshops.
  const housing =
    height > 12
      ? [2, 7, 6, 7]
      : x < -1120
        ? [4, 5, 3, 6, 4, 7]
        : y > 640
          ? [0, 2, 4, 3, 1]
          : y < -480
            ? [3, 6, 0, 2, 7]
            : [1, 3, 0, 6, 2];
  return {
    outer: (x - cathedralCentre[0]) ** 2 + (y - cathedralCentre[1]) ** 2 > 2000 ** 2,
    home: housing[seed % housing.length],
    shop: shop ?? (use === 3 ? 10 : null),
  };
}

// The wall coordinate system uses true metres. Only the ground storey receives a storefront.
export function paintNeighbourhoodFront(ctx, sheet, style, metres, height, seed) {
  if (!sheet?.naturalWidth) return !!sheet && !sheet.complete;
  if (metres < 2 || height < 2) return false;
  const w = sheet.width / 4,
    h = sheet.height / 3;
  const bays = Math.min(12, Math.max(1, Math.round(metres / (height < 6 ? 8.5 : 11))));
  const width = metres / bays,
    shopBay = seed % bays;
  const draw = (cell, x, y, dy, from = 0, amount = 1) => {
    const frac = Math.max(0.24, Math.min(1, width / 7.8));
    ctx.drawImage(
      sheet,
      (cell % 4) * w + 1,
      (Math.floor(cell / 4) + from) * h + 1,
      w * frac - 2,
      h * amount - 2,
      x,
      y,
      width + 0.013,
      dy,
    );
  };
  for (let i = 0; i < bays; i++) {
    const x = i * width;
    const shop = i === shopBay ? style.shop : null;
    const front = style.home;
    if (shop !== null && height < 6.8) {
      draw(shop, x, 0, height);
      continue;
    }
    if (shop === null && height <= 10) {
      draw(front, x, 0, height);
      continue;
    }
    const ground = Math.min(height, shop === null ? 6.4 : 3.9),
      upper = height - ground;
    const levels = Math.max(1, Math.ceil(upper / 3.65));
    // Two-storey elevations supply real upper windows even when the ground floor is a single-storey shop.
    const upperCell = [2, 4, 6, 7][(front + seed) % 4];
    for (let j = 0; j < levels && upper > 0; j++)
      draw(upperCell, x, (j * upper) / levels, upper / levels + 0.013, 0.02, 0.43);
    draw(shop ?? front, x, upper, ground);
  }
  return true;
}

// The lower row contains workshops and retail bays. The upper row contains two- and
// three-storey residential elevations. Keep the number of storeys plausible on taller walls.
export function coloniaMaterial(style, use, height, metres, seed) {
  if (!style) return null;
  if (use === 3) return metres < 14 ? 4 : 5 + (seed % 2);
  if (use === 4 && height < 8 && style.shop === null) return 7;
  if (style.shop !== null || (use !== 1 && use !== 6)) return null;
  if (height >= 10 && height <= 29) return 2 + (seed % 2);
  if (style.outer && height >= 5 && height < 10 && seed % 3 !== 0) return seed % 2;
  return null;
}
export function paintColoniaFront(ctx, sheet, cell, metres, height, seed) {
  if (!sheet?.naturalWidth) return !!sheet && !sheet.complete;
  if (metres < 2) return false;
  const w = sheet.width / 4,
    h = sheet.height / 2;
  const bays = Math.min(16, Math.max(1, Math.round(metres / (cell >= 5 && cell <= 6 ? 18 : 10))));
  const bw = metres / bays,
    repeat = cell === 2 || cell === 3 ? Math.max(1, Math.round(height / 9.5)) : 1;
  const bh = height / repeat;
  for (let i = 0; i < bays; i++) {
    const ix = cell <= 1 && bays > 3 && (i + seed) % 3 === 0 ? 1 - cell : cell;
    for (let j = 0; j < repeat; j++)
      ctx.drawImage(
        sheet,
        (ix % 4) * w + 1,
        Math.floor(ix / 4) * h + 1,
        w - 2,
        h - 2,
        i * bw,
        j * bh,
        bw + 0.01,
        bh + 0.01,
      );
  }
  return true;
}

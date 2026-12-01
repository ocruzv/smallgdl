// Each native-resolution fragment has the same one-metre bleed as its parent.
export function visibleDetail(tiles, size, [left, top, right, bottom], useMedium) {
  const visible = [];
  for (const tile of tiles) {
    const width = Math.min(right, tile.x + size) - Math.max(left, tile.x);
    const height = Math.min(bottom, tile.y + size) - Math.max(top, tile.y);
    if (width <= 0 || height <= 0) continue;
    if (!useMedium && tile.parts && width * height < size * size * 0.72) {
      const span = size / 4;
      for (let row = 0; row < 4; row++) {
        const y = tile.y + row * span;
        if (y >= bottom || y + span <= top) continue;
        for (let col = 0; col < 4; col++) {
          const x = tile.x + col * span;
          if (x < right && x + span > left)
            visible.push({ x, y, size: span, source: tile.parts[row * 4 + col], tile });
        }
      }
    } else {
      visible.push({
        x: tile.x,
        y: tile.y,
        size,
        source: (useMedium && tile.medium) || tile.compact || tile.image,
        tile,
      });
    }
  }
  return visible;
}

import { gzipSync } from "node:zlib";

// The fine survey has a roughness sample every eight height intervals.
// Shared rows and columns keep bilinear interpolation continuous across tile boundaries.
export async function splitTerrain(grid, source, emit) {
  const { w, h, mw, mh, step, origin } = grid;
  if (w - 1 !== 8 * (mw - 1) || h - 1 !== 8 * (mh - 1) || (w - 1) % 256 || (h - 1) % 256) return;
  const count = w * h,
    heights = new Int16Array(count);
  for (let y = 0; y < h; y++) {
    let height = 0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      height += source.readInt16LE(i * 2);
      heights[i] = height;
    }
  }
  async function patch(x0, y0, dx, dy, stride) {
    const width = dx / stride + 1,
      height = dy / stride + 1,
      mWidth = dx / 8 + 1,
      mHeight = dy / 8 + 1,
      n = width * height;
    const out = Buffer.alloc(3 * n + mWidth * mHeight);
    for (let y = 0; y < height; y++) {
      let last = 0;
      for (let x = 0; x < width; x++) {
        const i = (y0 + y * stride) * w + x0 + x * stride,
          k = y * width + x;
        out.writeInt16LE(heights[i] - last, 2 * k);
        out[2 * n + k] = source[2 * count + i];
        last = heights[i];
      }
    }
    for (let y = 0; y < mHeight; y++) {
      const i = 3 * count + (y0 / 8 + y) * mw + x0 / 8;
      source.copy(out, 3 * n + y * mWidth, i, i + mWidth);
    }
    return {
      w: width,
      h: height,
      mw: mWidth,
      mh: mHeight,
      origin: [origin[0] + step * x0, origin[1] - step * y0],
      step: step * stride,
      samples: await emit(gzipSync(out, { level: 7 })),
    };
  }
  grid.coarse = await patch(0, 0, w - 1, h - 1, 4);
  grid.patches = {};
  for (let y = 0; y < h - 1; y += 256)
    for (let x = 0; x < w - 1; x += 256) grid.patches[x / 256 + "_" + y / 256] = await patch(x, y, 256, 256, 1);
}

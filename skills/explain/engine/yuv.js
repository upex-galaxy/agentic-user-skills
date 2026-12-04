// RGBA to I420 with limited-range BT.709, for a Chrome that would otherwise encode a canvas as full range (Linux).

/** I420 bytes (Y, then U, then V) of RGBA pixels. `width` and `height` must be even; alpha is ignored. */
export function rgbaToI420(rgba, width, height, out = new Uint8Array(width * height * 3 / 2)) {
  const luma = width * height;
  const u = luma;
  const v = luma + luma / 4;
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let k = 0; k < 4; k++) {
        const at = (y + (k >> 1)) * width + x + (k & 1);
        const pr = rgba[at * 4];
        const pg = rgba[at * 4 + 1];
        const pb = rgba[at * 4 + 2];
        // 16.16 fixed point: 219/255 of the BT.709 weights, plus the 16 offset and rounding.
        out[at] = (11966 * pr + 40254 * pg + 4064 * pb + 1081344) >> 16;
        r += pr;
        g += pg;
        b += pb;
      }
      // The sums hold four pixels, so shift two bits further. 224/255 scale, 128 offset.
      const c = (y >> 1) * (width >> 1) + (x >> 1);
      out[u + c] = (-6596 * r - 22189 * g + 28785 * b + 33685504) >> 18;
      out[v + c] = (28784 * r - 26145 * g - 2639 * b + 33685504) >> 18;
    }
  }
  return out;
}

export const LIMITED_BT709 = { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false };

/** A function (timestamp, duration in seconds) that reads `canvas` into a limited-range I420 VideoFrame. */
export function i420Reader(canvas) {
  const { width, height } = canvas;
  const g = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
  const planes = new Uint8Array(width * height * 3 / 2);
  return (timestamp, duration) => {
    g.drawImage(canvas, 0, 0);
    rgbaToI420(g.getImageData(0, 0, width, height).data, width, height, planes);
    // The VideoFrame copies the planes, so the buffer is reused for the next frame.
    return new VideoFrame(planes, { format: 'I420', codedWidth: width, codedHeight: height, timestamp: Math.round(timestamp * 1e6), duration: Math.round(duration * 1e6), colorSpace: LIMITED_BT709 });
  };
}

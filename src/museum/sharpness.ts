// How sharp a photo is, worked out in the browser before anything is sent:
// the variance of the Laplacian on a 512 px grey copy, the usual blur
// measure. Edges make it large; a shaken or out-of-focus photo has few.

/**
 * Below this a photo is called blurry. Measured 2026-12-08 with the same
 * computation: the owner's 59 Met photos all score 420 or more, and the same
 * photos blurred by 1.5 px fall to 10–75. Of 1,003 Met visitor photos, the
 * ones under 40 are the visibly smeared (shake, focus on the glass); around
 * 100 they are small but clear, so the bar sits well under that.
 */
export const BLURRY = 40;

export async function sharpness(file: Blob): Promise<number | null> {
  try {
    const bitmap = await createImageBitmap(file, {imageOrientation: 'from-image'});
    const k = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(3, Math.round(bitmap.width * k)), h = Math.max(3, Math.round(bitmap.height * k));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const g = canvas.getContext('2d', {willReadFrequently: true});
    if (!g) return null;
    g.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    const rgba = g.getImageData(0, 0, w, h).data;
    const grey = new Float32Array(w * h);
    for (let i = 0; i < grey.length; i++) grey[i] = 0.2126 * rgba[i * 4] + 0.7152 * rgba[i * 4 + 1] + 0.0722 * rgba[i * 4 + 2];
    let s = 0, s2 = 0, n = 0;
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        const l = grey[i - 1] + grey[i + 1] + grey[i - w] + grey[i + w] - 4 * grey[i];
        s += l; s2 += l * l; n++;
      }
    return s2 / n - (s / n) ** 2;
  } catch {
    return null;
  }
}

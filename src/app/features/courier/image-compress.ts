/** Size that fits inside `max` on the longer side, never upscaling. */
export function fitSize(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export class ImageError extends Error {}

const MAX_INPUT_BYTES = 30 * 1024 * 1024;

async function decode(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; release: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bmp, width: bmp.width, height: bmp.height, release: () => bmp.close() };
    } catch {
      /* fall back to <img> below */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, release: () => undefined };
  } catch {
    throw new ImageError('decode');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Shrinks a photo to at most `max` px and returns a JPEG data URL. Throws ImageError for files that are not usable images. */
export async function compressImage(file: File, max = 640, quality = 0.7): Promise<string> {
  if (!file.type.startsWith('image/')) throw new ImageError('type');
  if (file.size > MAX_INPUT_BYTES) throw new ImageError('size');
  const img = await decode(file);
  try {
    const { width, height } = fitSize(img.width, img.height, max);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new ImageError('canvas');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img.source, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    img.release();
  }
}

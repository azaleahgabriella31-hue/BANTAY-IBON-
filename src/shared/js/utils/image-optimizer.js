import { computeTargetImageDimensions } from './pure-logic.js';

/**
 * Optimizes uploaded bird images on the client prior to upload and AI vision analysis:
 * resizes oversized photos to max 1280px on the longest edge and re-encodes as compressed JPEG/WEBP.
 * Gracefully falls back to the original File if browser decoding is unavailable.
 */
export async function optimizeBirdImageFile(file, options = {}) {
  const { maxDim = 1024, quality = 0.82 } = options;
  if (!file || typeof file !== 'object') return file;
  const mime = String(file.type || '').toLowerCase();
  if (!mime.startsWith('image/')) return file;

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return file;
  }

  let objectUrl = null;
  try {
    objectUrl = URL.createObjectURL(file);
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load failed'));
      el.src = objectUrl;
    });

    const naturalW = img.naturalWidth || img.width || 0;
    const naturalH = img.naturalHeight || img.height || 0;
    if (!naturalW || !naturalH) return file;

    const target = computeTargetImageDimensions(naturalW, naturalH, maxDim);
    // Keep already-compact images untouched unless oversized
    if (!target.resized && file.size <= 350 * 1024) {
      return file;
    }

    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.drawImage(img, 0, 0, target.width, target.height);

    const targetMime = mime === 'image/png' ? 'image/webp' : mime === 'image/webp' ? 'image/webp' : 'image/jpeg';
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, targetMime, quality));
    if (!blob || blob.size <= 0) return file;

    // Only replace if resized or meaningfully smaller
    if (!target.resized && blob.size >= file.size) {
      return file;
    }

    const ext = targetMime === 'image/webp' ? 'webp' : 'jpg';
    const baseName = String(file.name || 'bird-photo').replace(/\.[^.]+$/, '');
    return new File([blob], `${baseName}.${ext}`, {
      type: targetMime,
      lastModified: Date.now(),
    });
  } catch {
    return file;
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

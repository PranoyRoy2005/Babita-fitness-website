const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB raw file limit

const ALLOWED_IMAGE_MIME = /^image\/(png|jpe?g|webp|gif)$/i;
const SAFE_DATA_IMAGE = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

export function safeImageUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (SAFE_DATA_IMAGE.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) {
    // Allow same-origin asset paths, block protocol-relative URLs (//)
    if (trimmed.startsWith('//')) return null;
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function safeVideoUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export interface ProcessImageOptions {
  maxWidth?: number;
  quality?: number;
  preserveAlpha?: boolean;
}

/**
 * Reads an uploaded image file and resizes it cleanly so it can be stored
 * efficiently as a compact data URL without exceeding browser storage limits.
 */
export async function readImageFileAsDataUrl(
  file: File,
  options: ProcessImageOptions = {}
): Promise<{ dataUrl: string | null; error: string | null }> {
  if (!ALLOWED_IMAGE_MIME.test(file.type)) {
    return {
      dataUrl: null,
      error: 'Please choose a PNG, JPG, WebP, or GIF image file.',
    };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      dataUrl: null,
      error: 'Image file is too large. Please pick an image smaller than 8 MB.',
    };
  }

  const maxWidth = options.maxWidth ?? 1280;
  const quality = options.quality ?? 0.8;
  const preserveAlpha = options.preserveAlpha ?? file.type === 'image/png';

  try {
    const rawDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.readAsDataURL(file);
    });

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unable to decode image file.'));
      el.src = rawDataUrl;
    });

    const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
    const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
    const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { dataUrl: rawDataUrl, error: null };
    }

    ctx.drawImage(img, 0, 0, targetW, targetH);
    const outputMime = preserveAlpha ? 'image/png' : 'image/jpeg';
    const compressed = canvas.toDataURL(outputMime, preserveAlpha ? undefined : quality);

    if (!SAFE_DATA_IMAGE.test(compressed)) {
      return { dataUrl: null, error: 'Could not process this image format.' };
    }

    return { dataUrl: compressed, error: null };
  } catch {
    return { dataUrl: null, error: 'Could not read that image. Please try another file.' };
  }
}

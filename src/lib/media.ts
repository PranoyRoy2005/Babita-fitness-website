const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB raw image limit
export const MAX_VIDEO_BYTES = 45 * 1024 * 1024; // 45 MB video limit (fits inside 50 MB Supabase free-tier cap)

const ALLOWED_IMAGE_MIME = /^image\/(png|jpe?g|webp|gif)$/i;
const ALLOWED_VIDEO_MIME = /^video\/(mp4|webm)$/i;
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

export interface ProcessedImageResult {
  blob: Blob | null;
  dataUrl: string | null;
  mime: string | null;
  ext: string | null;
  error: string | null;
}

export function validateVideoFile(file: File): {
  valid: boolean;
  mime: string;
  ext: string;
  error: string | null;
} {
  if (!ALLOWED_VIDEO_MIME.test(file.type)) {
    return {
      valid: false,
      mime: '',
      ext: '',
      error: 'Please choose an MP4 or WebM video file.',
    };
  }
  if (file.size > MAX_VIDEO_BYTES) {
    return {
      valid: false,
      mime: '',
      ext: '',
      error: 'Video file is too large. Please keep the background video under 45 MB.',
    };
  }
  const mime = file.type.toLowerCase();
  const ext = mime === 'video/webm' ? 'webm' : 'mp4';
  return { valid: true, mime, ext, error: null };
}

/**
 * Resizes and compresses an uploaded image into WebP (falling back to PNG/JPEG)
 * so website logos, hero wallpapers, and gallery photos load fast on all devices.
 */
export async function processImageForUpload(
  file: File,
  options: ProcessImageOptions = {}
): Promise<ProcessedImageResult> {
  if (!ALLOWED_IMAGE_MIME.test(file.type)) {
    return {
      blob: null,
      dataUrl: null,
      mime: null,
      ext: null,
      error: 'Please choose a PNG, JPG, WebP, or GIF image file.',
    };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      blob: null,
      dataUrl: null,
      mime: null,
      ext: null,
      error: 'Image file is too large. Please pick an image smaller than 10 MB.',
    };
  }

  const maxWidth = options.maxWidth ?? 1280;
  const quality = options.quality ?? 0.82;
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
      return {
        blob: file,
        dataUrl: rawDataUrl,
        mime: file.type.toLowerCase(),
        ext: file.type.toLowerCase() === 'image/png' ? 'png' : 'jpg',
        error: null,
      };
    }

    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Prefer WebP for fast loading (supports alpha transparency too); fall back to PNG/JPEG
    let outputMime = 'image/webp';
    let ext = 'webp';
    let compressed = canvas.toDataURL('image/webp', quality);
    if (!compressed.startsWith('data:image/webp')) {
      outputMime = preserveAlpha ? 'image/png' : 'image/jpeg';
      ext = preserveAlpha ? 'png' : 'jpg';
      compressed = canvas.toDataURL(outputMime, preserveAlpha ? undefined : quality);
    }

    if (!SAFE_DATA_IMAGE.test(compressed)) {
      return {
        blob: null,
        dataUrl: null,
        mime: null,
        ext: null,
        error: 'Could not process this image format.',
      };
    }

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, outputMime, outputMime === 'image/png' ? undefined : quality)
    );

    return {
      blob,
      dataUrl: compressed,
      mime: outputMime,
      ext,
      error: null,
    };
  } catch {
    return {
      blob: null,
      dataUrl: null,
      mime: null,
      ext: null,
      error: 'Could not read that image. Please try another file.',
    };
  }
}

export async function readImageFileAsDataUrl(
  file: File,
  options: ProcessImageOptions = {}
): Promise<{ dataUrl: string | null; error: string | null }> {
  const result = await processImageForUpload(file, options);
  return { dataUrl: result.dataUrl, error: result.error };
}

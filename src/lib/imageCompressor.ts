import { supabase } from './supabase';

export interface CompressedImageResult {
  blob: Blob;
  dataUrl: string;
  sizeKB: number;
  originalSizeKB: number;
  width: number;
  height: number;
}

/**
 * Compresses an uploaded image client-side via HTML5 Canvas into lightweight WebP (~60-80KB)
 * to protect Supabase storage limits and keep storefront load times snappy on 3G/4G networks.
 */
export async function compressImageToWebP(
  file: File,
  options?: { maxWidth?: number; maxHeight?: number; targetMaxKB?: number; initialQuality?: number }
): Promise<CompressedImageResult> {
  const maxWidth = options?.maxWidth ?? 1000;
  const maxHeight = options?.maxHeight ?? 1000;
  const targetMaxKB = options?.targetMaxKB ?? 75;

  const originalSizeKB = Math.max(1, Math.round(file.size / 1024));

  const bitmap = await loadFileAsImage(file);
  let targetW = bitmap.width;
  let targetH = bitmap.height;

  const ratio = Math.min(maxWidth / targetW, maxHeight / targetH, 1);
  targetW = Math.max(1, Math.round(targetW * ratio));
  targetH = Math.max(1, Math.round(targetH * ratio));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is not available in this browser.');
  }

  let quality = options?.initialQuality ?? 0.78;
  let blob: Blob | null = null;

  // Adaptive loop: step down quality, and if still > targetMaxKB, step down dimensions slightly
  for (let attempt = 0; attempt < 8; attempt++) {
    canvas.width = targetW;
    canvas.height = targetH;
    ctx.clearRect(0, 0, targetW, targetH);
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);

    blob = await canvasToBlob(canvas, 'image/webp', quality);
    const sizeKB = blob.size / 1024;

    if (sizeKB <= targetMaxKB) {
      break;
    }

    if (quality > 0.45) {
      quality = Math.max(0.42, quality - 0.12);
    } else {
      targetW = Math.max(320, Math.round(targetW * 0.82));
      targetH = Math.max(320, Math.round(targetH * 0.82));
    }
  }

  if (!blob) {
    throw new Error('Image compression failed.');
  }

  const dataUrl = await blobToDataUrl(blob);

  return {
    blob,
    dataUrl,
    sizeKB: Math.max(1, Math.round(blob.size / 1024)),
    originalSizeKB,
    width: targetW,
    height: targetH,
  };
}

/**
 * Uploads the compressed WebP blob to Supabase Storage if a public bucket exists,
 * falling back cleanly to the lightweight WebP Data URL (~60-80KB) so sellers
 * never encounter broken uploads due to unconfigured storage buckets.
 */
export async function uploadOrEncodeWebP(
  compressed: CompressedImageResult,
  storeId: string,
  folder: 'products' | 'branding' | 'avatars' | 'support' | 'banners'
): Promise<{ url: string; viaStorage: boolean }> {
  const bucket = folder === 'branding' ? 'store-assets' : 'product-images';
  const filePath =
    folder === 'avatars'
      ? `avatars/${storeId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`
      : folder === 'support'
        ? `support/${storeId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`
        : folder === 'banners'
          ? `banners/${storeId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`
          : `${storeId}/${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`;

  try {
    const { error } = await supabase.storage
      .from(bucket)
      .upload(filePath, compressed.blob, {
        contentType: 'image/webp',
        upsert: true,
      });

    if (!error) {
      const { data } = supabase.storage.from(bucket).getPublicUrl(filePath);
      if (data?.publicUrl) {
        return { url: data.publicUrl, viaStorage: true };
      }
    }
  } catch {
    // Graceful fallback to lightweight compressed WebP Data URL
  }

  return { url: compressed.dataUrl, viaStorage: false };
}

function loadFileAsImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Invalid or unsupported image file.'));
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Failed to encode WebP blob.'));
      },
      mime,
      quality
    );
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to convert compressed image.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
}

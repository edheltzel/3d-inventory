import { findNearestFilamentColor, rgbToHex, rgbToHsl } from '../../shared/colors';

export interface ProcessedPhoto {
  dataUrl: string;
  dominantHex: string;
  dominantColorName: string;
}

const MAX_UPLOAD_DIMENSION = 1280;

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image'));
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

export function extractDominantColorFromCanvas(
  canvas: HTMLCanvasElement
): { hex: string; colorName: string } {
  const sampleSize = 64;
  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = sampleSize;
  sampleCanvas.height = sampleSize;
  const ctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { hex: '#EA580C', colorName: 'Signal Orange' };
  }

  // Focus on central 70% where the filament spool usually sits
  const cropX = Math.floor(canvas.width * 0.15);
  const cropY = Math.floor(canvas.height * 0.15);
  const cropW = Math.max(1, Math.floor(canvas.width * 0.7));
  const cropH = Math.max(1, Math.floor(canvas.height * 0.7));
  ctx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, sampleSize, sampleSize);

  const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);

  interface Bucket {
    weight: number;
    rSum: number;
    gSum: number;
    bSum: number;
  }

  const vibrantBuckets = new Map<string, Bucket>();
  const allBuckets = new Map<string, Bucket>();

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    const a = data[i + 3] ?? 255;
    if (a < 180) continue;

    const { s, l } = rgbToHsl(r, g, b);
    const key = `${r >> 4}-${g >> 4}-${b >> 4}`;

    const allEntry = allBuckets.get(key) ?? { weight: 0, rSum: 0, gSum: 0, bSum: 0 };
    allEntry.weight += 1;
    allEntry.rSum += r;
    allEntry.gSum += g;
    allEntry.bSum += b;
    allBuckets.set(key, allEntry);

    // Give chromatic filament colors priority over neutral table/cardboard backgrounds
    if (s >= 0.18 && l >= 0.1 && l <= 0.9) {
      const weight = 1 + s * 2.5;
      const vEntry = vibrantBuckets.get(key) ?? { weight: 0, rSum: 0, gSum: 0, bSum: 0 };
      vEntry.weight += weight;
      vEntry.rSum += r * weight;
      vEntry.gSum += g * weight;
      vEntry.bSum += b * weight;
      vibrantBuckets.set(key, vEntry);
    }
  }

  const totalPixels = sampleSize * sampleSize;
  let totalVibrantWeight = 0;
  for (const b of vibrantBuckets.values()) {
    totalVibrantWeight += b.weight;
  }

  // Only prefer vibrant buckets if at least ~8% of sampled area is colored
  const chosenMap =
    totalVibrantWeight > totalPixels * 0.12 && vibrantBuckets.size > 0
      ? vibrantBuckets
      : allBuckets;

  let winner: Bucket | null = null;
  for (const bucket of chosenMap.values()) {
    if (!winner || bucket.weight > winner.weight) {
      winner = bucket;
    }
  }

  if (!winner || winner.weight === 0) {
    return { hex: '#6B7280', colorName: 'Space Gray' };
  }

  const hex = rgbToHex(
    winner.rSum / winner.weight,
    winner.gSum / winner.weight,
    winner.bSum / winner.weight
  );
  const nearest = findNearestFilamentColor(hex);
  return { hex, colorName: nearest.name };
}

export async function processPhotoFromCanvas(
  sourceCanvas: HTMLCanvasElement
): Promise<ProcessedPhoto> {
  const { width, height } = sourceCanvas;
  const scale = Math.min(1, MAX_UPLOAD_DIMENSION / Math.max(width, height));
  const outCanvas = document.createElement('canvas');
  outCanvas.width = Math.max(1, Math.round(width * scale));
  outCanvas.height = Math.max(1, Math.round(height * scale));

  const ctx = outCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }
  ctx.drawImage(sourceCanvas, 0, 0, outCanvas.width, outCanvas.height);

  const { hex, colorName } = extractDominantColorFromCanvas(outCanvas);
  const dataUrl = outCanvas.toDataURL('image/jpeg', 0.86);

  return {
    dataUrl,
    dominantHex: hex,
    dominantColorName: colorName,
  };
}

export async function processPhotoFile(file: File): Promise<ProcessedPhoto> {
  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);

  const scale = Math.min(1, MAX_UPLOAD_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const { hex, colorName } = extractDominantColorFromCanvas(canvas);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.86);

  return {
    dataUrl,
    dominantHex: hex,
    dominantColorName: colorName,
  };
}

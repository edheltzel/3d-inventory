import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const ALLOWED_IMAGE_MIME_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export function ensureUploadsDir(uploadsDir: string): string {
  const resolved = path.resolve(uploadsDir);
  fs.mkdirSync(resolved, { recursive: true });
  return resolved;
}

export function saveImageBuffer(
  uploadsDir: string,
  buffer: Buffer,
  mimeType: string
): { filename: string; photoUrl: string } {
  const normalizedMime = mimeType.toLowerCase().split(';')[0]?.trim() || '';
  const ext = ALLOWED_IMAGE_MIME_TYPES[normalizedMime];
  if (!ext) {
    throw new Error(`Unsupported image type: ${mimeType}`);
  }
  if (buffer.length === 0) {
    throw new Error('Uploaded image is empty');
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error('Uploaded image exceeds 10 MB limit');
  }

  const resolvedDir = ensureUploadsDir(uploadsDir);
  const filename = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}${ext}`;
  const destination = path.join(resolvedDir, filename);
  fs.writeFileSync(destination, buffer);

  return {
    filename,
    photoUrl: `/api/uploads/${filename}`,
  };
}

export function parseDataUrlImage(dataUrl: string): { buffer: Buffer; mimeType: string; base64: string } {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match || !match[1] || !match[2]) {
    throw new Error('Invalid image data URL');
  }
  const mimeType = match[1].toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES[mimeType]) {
    throw new Error(`Unsupported image type: ${mimeType}`);
  }
  const base64 = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(base64, 'base64');
  if (buffer.length === 0) {
    throw new Error('Image data is empty');
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error('Image exceeds 10 MB limit');
  }
  return { buffer, mimeType, base64 };
}

export function resolveSafeUploadPath(uploadsDir: string, filename: string): string | null {
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    return null;
  }
  const resolvedDir = path.resolve(uploadsDir);
  const candidate = path.resolve(resolvedDir, filename);
  if (!candidate.startsWith(resolvedDir + path.sep)) {
    return null;
  }
  return candidate;
}

export function deleteUploadedPhoto(uploadsDir: string, photoUrl: string | null | undefined): void {
  if (!photoUrl || !photoUrl.startsWith('/api/uploads/')) return;
  const filename = photoUrl.slice('/api/uploads/'.length);
  const safePath = resolveSafeUploadPath(uploadsDir, filename);
  if (safePath && fs.existsSync(safePath)) {
    try {
      fs.unlinkSync(safePath);
    } catch {
      // Ignore cleanup errors for missing or locked files
    }
  }
}

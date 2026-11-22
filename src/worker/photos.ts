export const ALLOWED_IMAGE_MIME_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export const UPLOAD_URL_PREFIX = '/api/uploads/';

export class PhotoValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PhotoValidationError';
  }
}

export function normalizeImageMimeType(mimeType: string): { mime: string; ext: string } {
  const normalized = mimeType.toLowerCase().split(';')[0]?.trim() || '';
  const ext = ALLOWED_IMAGE_MIME_TYPES[normalized];
  if (!ext) {
    throw new PhotoValidationError(`Unsupported image type: ${mimeType}`);
  }
  const canonicalMime = normalized === 'image/jpg' ? 'image/jpeg' : normalized;
  return { mime: canonicalMime, ext };
}

export function isValidPhotoKey(key: string): boolean {
  return (
    key.length > 0 &&
    key.length <= 160 &&
    /^[a-zA-Z0-9._-]+$/.test(key) &&
    !key.includes('..')
  );
}

export function decodeBase64ToBytes(base64: string): Uint8Array {
  let binary: string;
  try {
    binary = atob(base64);
  } catch {
    throw new PhotoValidationError('Invalid base64 image data');
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeBytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function parseDataUrlImage(dataUrl: string): {
  bytes: Uint8Array;
  mimeType: string;
  base64: string;
} {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match || !match[1] || !match[2]) {
    throw new PhotoValidationError('Invalid image data URL');
  }
  const { mime } = normalizeImageMimeType(match[1]);
  const base64 = match[2].replace(/\s+/g, '');
  const bytes = decodeBase64ToBytes(base64);
  if (bytes.byteLength === 0) {
    throw new PhotoValidationError('Image data is empty');
  }
  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw new PhotoValidationError('Image exceeds 10 MB limit');
  }
  return { bytes, mimeType: mime, base64 };
}

export async function savePhotoToR2(
  bucket: R2Bucket,
  data: Uint8Array | ArrayBuffer,
  mimeType: string
): Promise<{ filename: string; photoUrl: string }> {
  const { mime, ext } = normalizeImageMimeType(mimeType);
  const byteLength = data instanceof Uint8Array ? data.byteLength : data.byteLength;
  if (byteLength === 0) {
    throw new PhotoValidationError('Uploaded image is empty');
  }
  if (byteLength > MAX_UPLOAD_BYTES) {
    throw new PhotoValidationError('Uploaded image exceeds 10 MB limit');
  }

  const filename = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}${ext}`;
  await bucket.put(filename, data, {
    httpMetadata: {
      contentType: mime,
      cacheControl: 'public, max-age=31536000, immutable',
    },
  });

  return {
    filename,
    photoUrl: `${UPLOAD_URL_PREFIX}${filename}`,
  };
}

export async function servePhotoFromR2(bucket: R2Bucket, key: string): Promise<Response | null> {
  if (!isValidPhotoKey(key)) {
    return null;
  }
  const object = await bucket.get(key);
  if (!object) {
    return null;
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  if (!headers.has('content-type')) {
    headers.set('content-type', 'application/octet-stream');
  }
  headers.set('cache-control', 'public, max-age=31536000, immutable');
  headers.set('etag', object.httpEtag);

  return new Response(object.body, { status: 200, headers });
}

export async function deletePhotoFromR2(
  bucket: R2Bucket,
  photoUrl: string | null | undefined
): Promise<void> {
  if (!photoUrl || !photoUrl.startsWith(UPLOAD_URL_PREFIX)) return;
  const key = photoUrl.slice(UPLOAD_URL_PREFIX.length);
  if (!isValidPhotoKey(key)) return;
  try {
    await bucket.delete(key);
  } catch {
    // Ignore best-effort cleanup errors
  }
}

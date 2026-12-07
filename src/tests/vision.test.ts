import { describe, expect, it, vi } from 'vitest';
import {
  analyzeFilamentPhoto,
  getVisionConfigStatus,
  normalizeMaterial,
  parseDiameterMm,
  parseVisionJsonResponse,
  parseWeightGrams,
} from '../worker/vision';

describe('vision parsing and normalization', () => {
  it('normalizes material aliases into canonical filament types', () => {
    expect(normalizeMaterial('PET-G')).toBe('PETG');
    expect(normalizeMaterial('Polylactic Acid')).toBe('PLA');
    expect(normalizeMaterial('PLA Pro')).toBe('PLA+');
    expect(normalizeMaterial('TPU 95A')).toBe('TPU');
    expect(normalizeMaterial('PA12')).toBe('Nylon');
    expect(normalizeMaterial('Unknown Polymer')).toBe('Other');
  });

  it('parses weight strings and numeric values in kg or grams', () => {
    expect(parseWeightGrams('1kg')).toBe(1000);
    expect(parseWeightGrams('0.75 kg')).toBe(750);
    expect(parseWeightGrams('500g')).toBe(500);
    expect(parseWeightGrams(1)).toBe(1000);
    expect(parseWeightGrams(1000)).toBe(1000);
    expect(parseWeightGrams(null)).toBeNull();
  });

  it('parses valid filament diameters and rejects out-of-range values', () => {
    expect(parseDiameterMm('1.75mm')).toBe(1.75);
    expect(parseDiameterMm(2.85)).toBe(2.85);
    expect(parseDiameterMm('0.4mm')).toBeNull();
    expect(parseDiameterMm('invalid')).toBeNull();
  });

  it('parses fenced JSON responses from vision models cleanly', () => {
    const raw = `Here is the spool data:
\`\`\`json
{
  "brand": "Polymaker",
  "colorName": "Army Beige",
  "colorHex": "#c29b6c",
  "material": "PLA Matte",
  "weightGrams": "1 kg",
  "diameterMm": "1.75 mm",
  "confidence": "high",
  "notes": "Cardboard spool"
}
\`\`\``;

    const result = parseVisionJsonResponse(raw, 'openai');
    expect(result.mode).toBe('ai');
    expect(result.provider).toBe('openai');
    expect(result.confidence).toBe('high');
    expect(result.detected).toEqual({
      brand: 'Polymaker',
      colorName: 'Army Beige',
      colorHex: '#C29B6C',
      material: 'PLA',
      weightGrams: 1000,
      diameterMm: 1.75,
      notes: 'Cardboard spool',
    });
  });

  it('detects provider configuration from Worker env secrets only', () => {
    expect(getVisionConfigStatus({})).toEqual({
      visionConfigured: false,
      visionProvider: 'fallback',
      visionSource: 'fallback',
    });
    expect(getVisionConfigStatus({ OPENAI_API_KEY: 'sk-test' })).toEqual({
      visionConfigured: true,
      visionProvider: 'openai',
      visionSource: 'server',
    });
    expect(getVisionConfigStatus({ ANTHROPIC_API_KEY: 'sk-ant-test' })).toEqual({
      visionConfigured: true,
      visionProvider: 'anthropic',
      visionSource: 'server',
    });
  });

  it('returns graceful fallback with local color when no API key is set', async () => {
    const result = await analyzeFilamentPhoto(
      {
        imageBase64: 'AAAA',
        mimeType: 'image/jpeg',
        fallbackColorHex: '#2563EB',
        fallbackColorName: 'Cobalt Blue',
      },
      {}
    );

    expect(result.mode).toBe('fallback');
    expect(result.provider).toBe('local_color');
    expect(result.notice).toContain('not configured');
    expect(result.detected.colorHex).toBe('#2563EB');
    expect(result.detected.colorName).toBe('Cobalt Blue');
  });

  it('calls OpenAI vision endpoint when OPENAI_API_KEY is configured', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                brand: 'Prusament',
                colorName: 'Prusa Orange',
                colorHex: '#F97316',
                material: 'PETG',
                weightGrams: 1000,
                diameterMm: 1.75,
                confidence: 'high',
                notes: 'PETG spool',
              }),
            },
          },
        ],
      }),
    }) as unknown as typeof fetch;

    const result = await analyzeFilamentPhoto(
      { imageBase64: 'AAAA', mimeType: 'image/jpeg' },
      { OPENAI_API_KEY: 'sk-live-secret' },
      mockFetch
    );

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(result.mode).toBe('ai');
    expect(result.provider).toBe('openai');
    expect(result.detected.brand).toBe('Prusament');
    expect(result.detected.material).toBe('PETG');
  });

  it('falls back gracefully when upstream vision API returns an error', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({}),
    }) as unknown as typeof fetch;

    const result = await analyzeFilamentPhoto(
      {
        imageBase64: 'AAAA',
        mimeType: 'image/jpeg',
        fallbackColorHex: '#16A34A',
      },
      { OPENAI_API_KEY: 'sk-test' },
      mockFetch
    );

    expect(result.mode).toBe('fallback');
    expect(result.notice).toContain('503');
    expect(result.detected.colorHex).toBe('#16A34A');
    expect(result.detected.colorName).toBe('Bambu Green');
  });
});

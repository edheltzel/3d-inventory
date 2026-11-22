import type { ColorFamily } from './types.js';

export interface NamedColor {
  name: string;
  hex: string;
  family: ColorFamily;
}

export const FILAMENT_COLOR_PALETTE: NamedColor[] = [
  { name: 'Jet Black', hex: '#18181B', family: 'black-gray' },
  { name: 'Matte Charcoal', hex: '#33363B', family: 'black-gray' },
  { name: 'Space Gray', hex: '#6B7280', family: 'black-gray' },
  { name: 'Silk Silver', hex: '#B8BDC4', family: 'black-gray' },
  { name: 'Cold White', hex: '#F4F4F5', family: 'white' },
  { name: 'Warm Ivory', hex: '#ECE5D8', family: 'white' },
  { name: 'Crimson Red', hex: '#C81E1E', family: 'red-orange' },
  { name: 'Fire Engine Red', hex: '#E02424', family: 'red-orange' },
  { name: 'Terracotta', hex: '#C65D3B', family: 'red-orange' },
  { name: 'Signal Orange', hex: '#EA580C', family: 'red-orange' },
  { name: 'Prusa Orange', hex: '#F97316', family: 'red-orange' },
  { name: 'Amber Gold', hex: '#D97706', family: 'brown-gold' },
  { name: 'Sunflower Yellow', hex: '#EAB308', family: 'yellow' },
  { name: 'Lemon Yellow', hex: '#FACC15', family: 'yellow' },
  { name: 'Lime Green', hex: '#65A30D', family: 'green' },
  { name: 'Bambu Green', hex: '#16A34A', family: 'green' },
  { name: 'Forest Green', hex: '#166534', family: 'green' },
  { name: 'Olive Drab', hex: '#556B2F', family: 'green' },
  { name: 'Mint Teal', hex: '#14B8A6', family: 'green' },
  { name: 'Cyan Blue', hex: '#06B6D4', family: 'blue' },
  { name: 'Sky Blue', hex: '#38BDF8', family: 'blue' },
  { name: 'Cobalt Blue', hex: '#2563EB', family: 'blue' },
  { name: 'Navy Blue', hex: '#1E3A8A', family: 'blue' },
  { name: 'Indigo', hex: '#4F46E5', family: 'purple-pink' },
  { name: 'Royal Purple', hex: '#7C3AED', family: 'purple-pink' },
  { name: 'Lavender', hex: '#A78BFA', family: 'purple-pink' },
  { name: 'Magenta Pink', hex: '#DB2777', family: 'purple-pink' },
  { name: 'Rose Pink', hex: '#F472B6', family: 'purple-pink' },
  { name: 'Silk Copper', hex: '#B87333', family: 'brown-gold' },
  { name: 'Silk Gold', hex: '#CA9A2E', family: 'brown-gold' },
  { name: 'Chocolate Brown', hex: '#6B4226', family: 'brown-gold' },
  { name: 'Wood Tan', hex: '#C29B6C', family: 'brown-gold' },
];

export function normalizeHexColor(input: string | null | undefined, fallback = '#6B7280'): string {
  if (!input) return fallback;
  const trimmed = input.trim();
  const shortMatch = trimmed.match(/^#?([0-9a-fA-F]{3})$/);
  if (shortMatch && shortMatch[1]) {
    const [r, g, b] = shortMatch[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  const fullMatch = trimmed.match(/^#?([0-9a-fA-F]{6})$/);
  if (fullMatch && fullMatch[1]) {
    return `#${fullMatch[1]}`.toUpperCase();
  }
  return fallback.toUpperCase();
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizeHexColor(hex).slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) {
    return { h: 0, s: 0, l };
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  switch (max) {
    case rn:
      h = (gn - bn) / d + (gn < bn ? 6 : 0);
      break;
    case gn:
      h = (bn - rn) / d + 2;
      break;
    case bn:
      h = (rn - gn) / d + 4;
      break;
  }
  return { h: h * 60, s, l };
}

export function classifyColorFamily(hex: string): ColorFamily {
  const { r, g, b } = hexToRgb(hex);
  const { h, s, l } = rgbToHsl(r, g, b);

  if (l >= 0.86 && s < 0.25) return 'white';
  if (l <= 0.14 || s < 0.12) return 'black-gray';

  // Warm brown / gold / tan tones
  if (h >= 20 && h < 50 && (l < 0.45 || (s < 0.55 && l < 0.68))) {
    return 'brown-gold';
  }

  if (h >= 340 || h < 32) return 'red-orange';
  if (h >= 32 && h < 66) return 'yellow';
  if (h >= 66 && h < 178) return 'green';
  if (h >= 178 && h < 252) return 'blue';
  return 'purple-pink';
}

export function findNearestFilamentColor(hex: string): NamedColor {
  const target = hexToRgb(hex);
  let best = FILAMENT_COLOR_PALETTE[0]!;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const candidate of FILAMENT_COLOR_PALETTE) {
    const c = hexToRgb(candidate.hex);
    // Weighted perceptual RGB distance (redmean approximation)
    const rMean = (target.r + c.r) / 2;
    const dr = target.r - c.r;
    const dg = target.g - c.g;
    const db = target.b - c.b;
    const distance =
      (2 + rMean / 256) * dr * dr +
      4 * dg * dg +
      (2 + (255 - rMean) / 256) * db * db;

    if (distance < bestDistance) {
      bestDistance = distance;
      best = candidate;
    }
  }

  return best;
}

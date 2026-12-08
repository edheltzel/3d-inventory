import { describe, expect, it } from 'vitest';
import { toasterTheme } from '../client/themes';
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

describe('toasterTheme', () => {
  it('follows a dark skin', () => {
    expect(toasterTheme('dark')).toBe('dark');
    expect(toasterTheme('only dark')).toBe('dark');
  });

  it('stays light for light skins and unset values', () => {
    expect(toasterTheme('light')).toBe('light');
    expect(toasterTheme('normal')).toBe('light');
    expect(toasterTheme('')).toBe('light');
    expect(toasterTheme('light dark')).toBe('light');
  });
});

const KIT_DIR = fileURLToPath(new URL('../client/components/ui/', import.meta.url));
const PALETTE_LITERAL = /\b(?:bg|text|border|ring|outline|fill|stroke|from|via|to|divide|caret|accent|decoration)-(?:white|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3})\b/g;

describe('kit components', () => {
  it('use theme roles, apart from the unused dialog overlays', () => {
    const literals = readdirSync(KIT_DIR)
      .filter((file) => file.endsWith('.tsx'))
      .sort()
      .flatMap((file) => [...readFileSync(KIT_DIR + file, 'utf8').matchAll(PALETTE_LITERAL)].map(([literal]) => `${file}: ${literal}`));
    expect(literals).toEqual(['alert-dialog.tsx: bg-black', 'dialog.tsx: bg-black']);
  });
});


import { describe, expect, it } from 'vitest';
import { toasterTheme } from '../client/themes';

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

import { describe, expect, it } from 'vitest';
import { consumeVisionRedirectOutcome, getVisionSettingsCallback } from "../client/lib/vision-redirect";

describe('vision redirect outcomes', () => {
  it.each(['connected', 'expired', 'denied', 'failed'])('accepts %s', (value) => {
    expect(consumeVisionRedirectOutcome(new URL(`https://layerhouse.test/?vision=${value}`))).toBe(value);
    expect(getVisionSettingsCallback(new URL(`https://layerhouse.test/?vision=${value}`))).toEqual({ open: true, outcome: value });
  });

  it.each(['', 'unknown', 'toString', 'CONNECTED'])('rejects %s and consumes only the vision parameter', (value) => {
    const url = new URL(`https://layerhouse.test/?keep=yes&vision=${value}#printers`);
    expect(consumeVisionRedirectOutcome(url)).toBeNull();
    expect(url.href).toBe('https://layerhouse.test/?keep=yes#printers');
    expect(getVisionSettingsCallback(new URL(`https://layerhouse.test/?keep=yes&vision=${value}#printers`))).toEqual({ open: false, outcome: null });
  });
});

import { describe, expect, it } from 'vitest';
import {
  classifyColorFamily,
  findNearestFilamentColor,
  normalizeHexColor,
} from '../shared/colors.js';

describe('color utilities', () => {
  it('normalizes 3-digit and 6-digit hex codes with or without #', () => {
    expect(normalizeHexColor('f90')).toBe('#FF9900');
    expect(normalizeHexColor('#ea580c')).toBe('#EA580C');
    expect(normalizeHexColor('invalid', '#123456')).toBe('#123456');
  });

  it('classifies filament colors into intuitive color families', () => {
    expect(classifyColorFamily('#18181B')).toBe('black-gray');
    expect(classifyColorFamily('#F4F4F5')).toBe('white');
    expect(classifyColorFamily('#EA580C')).toBe('red-orange');
    expect(classifyColorFamily('#FACC15')).toBe('yellow');
    expect(classifyColorFamily('#16A34A')).toBe('green');
    expect(classifyColorFamily('#2563EB')).toBe('blue');
    expect(classifyColorFamily('#7C3AED')).toBe('purple-pink');
    expect(classifyColorFamily('#6B4226')).toBe('brown-gold');
  });

  it('finds the nearest human-readable filament color name', () => {
    expect(findNearestFilamentColor('#F97316').name).toBe('Prusa Orange');
    expect(findNearestFilamentColor('#17171A').name).toBe('Jet Black');
    expect(findNearestFilamentColor('#2462EA').name).toBe('Cobalt Blue');
  });
});

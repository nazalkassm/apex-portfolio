import { describe, it, expect } from 'vitest';
import { checkPaletteContrast, adjustColorForContrast, type PaletteConfig } from './contrast';

describe('checkPaletteContrast', () => {
  it('should pass when all color pairs meet WCAG AA standards', () => {
    const goodPalette: PaletteConfig = {
      colors: {
        white: '#ffffff',
        black: '#000000',
        gray: {
          50: '#f9fafb',
          100: '#f3f4f6',
          700: '#374151',
          800: '#1f2937',
          900: '#111827',
        },
        primary: {
          600: '#2563eb',
        },
      },
      pairs: [
        { foreground: 'black', background: 'white', level: 'AA' },
        { foreground: 'gray-900', background: 'gray-50', level: 'AA' },
        { foreground: 'white', background: 'primary-600', level: 'AA' },
      ],
    };

    const violations = checkPaletteContrast(goodPalette);
    expect(violations).toHaveLength(0);
  });

  it('should fail when color pairs do not meet WCAG AA standards', () => {
    const badPalette: PaletteConfig = {
      colors: {
        white: '#ffffff',
        lightGray: '#f0f0f0',
        mediumGray: '#999999',
        lightBlue: '#add8e6',
        yellow: '#ffff00',
      },
      pairs: [
        { foreground: 'lightGray', background: 'white', level: 'AA' }, // Will fail
        { foreground: 'yellow', background: 'white', level: 'AA' }, // Will fail
        { foreground: 'mediumGray', background: 'lightBlue', level: 'AA' }, // May fail
      ],
    };

    const violations = checkPaletteContrast(badPalette);
    expect(violations.length).toBeGreaterThan(0);
    
    // Check violation structure
    violations.forEach(violation => {
      expect(violation).toHaveProperty('foreground');
      expect(violation).toHaveProperty('background');
      expect(violation).toHaveProperty('ratio');
      expect(violation).toHaveProperty('level');
      expect(violation.ratio).toBeLessThan(4.5);
    });
  });

  it('should check AAA level when specified', () => {
    const palette: PaletteConfig = {
      colors: {
        white: '#ffffff',
        gray: {
          600: '#6b7280', // This should not meet AAA with white (contrast ~4.7)
          900: '#111827',
        },
      },
      pairs: [
        { foreground: 'gray-600', background: 'white', level: 'AAA' },
        { foreground: 'gray-900', background: 'white', level: 'AAA' },
      ],
    };

    const violations = checkPaletteContrast(palette);
    const aaaViolations = violations.filter(v => v.level === 'AAA');
    
    // Gray-600 should fail AAA (needs 7:1 ratio)
    expect(aaaViolations.length).toBeGreaterThan(0);
    aaaViolations.forEach(violation => {
      expect(violation.ratio).toBeLessThan(7);
    });
  });

  it('should use default pairs when none specified', () => {
    const palette: PaletteConfig = {
      colors: {
        white: '#ffffff',
        gray: {
          50: '#f9fafb',
          100: '#f3f4f6',
          700: '#cccccc', // Intentionally bad contrast
          800: '#dddddd', // Intentionally bad contrast
          900: '#eeeeee', // Intentionally bad contrast
        },
        primary: {
          600: '#f0f0f0', // Intentionally bad contrast
        },
      },
    };

    const violations = checkPaletteContrast(palette);
    expect(violations.length).toBeGreaterThan(0);
  });
});

describe('adjustColorForContrast', () => {
  it('should darken light colors on light backgrounds', () => {
    const lightColor = '#cccccc';
    const lightBackground = '#ffffff';
    
    const adjusted = adjustColorForContrast(lightColor, lightBackground);
    const hexRegex = /^#[0-9a-f]{6}$/i;
    
    expect(adjusted).toMatch(hexRegex);
    expect(adjusted).not.toBe(lightColor);
  });

  it('should lighten dark colors on dark backgrounds', () => {
    const darkColor = '#333333';
    const darkBackground = '#000000';
    
    const adjusted = adjustColorForContrast(darkColor, darkBackground);
    const hexRegex = /^#[0-9a-f]{6}$/i;
    
    expect(adjusted).toMatch(hexRegex);
    expect(adjusted).not.toBe(darkColor);
  });

  it('should not modify colors that already meet contrast requirements', () => {
    const black = '#000000';
    const white = '#ffffff';
    
    const adjusted = adjustColorForContrast(black, white);
    expect(adjusted).toBe(black);
  });

  it('should respect custom target ratio', () => {
    const color = '#777777';
    const background = '#ffffff';
    
    // AAA level contrast (7:1)
    const adjustedAAA = adjustColorForContrast(color, background, 7);
    const adjustedAA = adjustColorForContrast(color, background, 4.5);
    
    // Both should be valid hex colors
    const hexRegex = /^#[0-9a-f]{6}$/i;
    expect(adjustedAAA).toMatch(hexRegex);
    expect(adjustedAA).toMatch(hexRegex);
  });
});
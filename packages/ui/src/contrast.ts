import * as wcag from 'wcag-contrast';

export interface PaletteColor {
  name: string;
  hex: string;
}

export interface ContrastViolation {
  foreground: string;
  background: string;
  ratio: number;
  level: 'AA' | 'AAA';
}

export interface PaletteConfig {
  colors: Record<string, string | Record<string, string>>;
  pairs?: Array<{ foreground: string; background: string; level?: 'AA' | 'AAA' }>;
}

export function checkPaletteContrast(palette: PaletteConfig): ContrastViolation[] {
  const violations: ContrastViolation[] = [];
  const flatColors: Record<string, string> = {};

  // Flatten nested color structure
  Object.entries(palette.colors).forEach(([key, value]) => {
    if (typeof value === 'string') {
      flatColors[key] = value;
    } else {
      Object.entries(value).forEach(([shade, hex]) => {
        flatColors[`${key}-${shade}`] = hex;
      });
    }
  });

  // Default pairs to check if not specified
  const defaultPairs = [
    { foreground: 'gray-900', background: 'white', level: 'AA' as const },
    { foreground: 'gray-800', background: 'gray-50', level: 'AA' as const },
    { foreground: 'primary-600', background: 'white', level: 'AA' as const },
    { foreground: 'white', background: 'primary-600', level: 'AA' as const },
    { foreground: 'gray-700', background: 'gray-100', level: 'AA' as const },
  ];

  const pairsToCheck = palette.pairs || defaultPairs;

  pairsToCheck.forEach(({ foreground, background, level = 'AA' }) => {
    const fgColor = flatColors[foreground];
    const bgColor = flatColors[background];

    if (!fgColor || !bgColor) {
      console.warn(`Missing color: ${!fgColor ? foreground : background}`);
      return;
    }

    const contrastRatio = wcag.hex(fgColor, bgColor);
    const minRatio = level === 'AAA' ? 7 : 4.5;

    if (contrastRatio < minRatio) {
      violations.push({
        foreground: `${foreground} (${fgColor})`,
        background: `${background} (${bgColor})`,
        ratio: contrastRatio,
        level,
      });
    }
  });

  return violations;
}

export function adjustColorForContrast(
  color: string,
  background: string,
  targetRatio: number = 4.5,
  maxIterations: number = 20
): string {
  let adjustedColor = color;
  let currentRatio = wcag.hex(adjustedColor, background);
  let iteration = 0;

  // Determine if we need to make color lighter or darker
  const needsLightening = isColorDark(background);

  while (currentRatio < targetRatio && iteration < maxIterations) {
    adjustedColor = needsLightening
      ? lightenColor(adjustedColor, 5)
      : darkenColor(adjustedColor, 5);
    
    currentRatio = wcag.hex(adjustedColor, background);
    iteration++;
  }

  return adjustedColor;
}

function isColorDark(hex: string): boolean {
  const rgb = hexToRgb(hex);
  const luminance = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
  return luminance < 0.5;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const shorthandRegex = /^#?([a-f\d])([a-f\d])([a-f\d])$/i;
  hex = hex.replace(shorthandRegex, (_, r, g, b) => r + r + g + g + b + b);

  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? {
        r: parseInt(result[1]!, 16),
        g: parseInt(result[2]!, 16),
        b: parseInt(result[3]!, 16),
      }
    : { r: 0, g: 0, b: 0 };
}

function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map(x => {
    const hex = Math.round(x).toString(16);
    return hex.length === 1 ? '0' + hex : hex;
  }).join('');
}

function lightenColor(hex: string, percent: number): string {
  const rgb = hexToRgb(hex);
  const factor = percent / 100;
  
  const r = Math.min(255, rgb.r + (255 - rgb.r) * factor);
  const g = Math.min(255, rgb.g + (255 - rgb.g) * factor);
  const b = Math.min(255, rgb.b + (255 - rgb.b) * factor);
  
  return rgbToHex(r, g, b);
}

function darkenColor(hex: string, percent: number): string {
  const rgb = hexToRgb(hex);
  const factor = 1 - percent / 100;
  
  const r = Math.max(0, rgb.r * factor);
  const g = Math.max(0, rgb.g * factor);
  const b = Math.max(0, rgb.b * factor);
  
  return rgbToHex(r, g, b);
}
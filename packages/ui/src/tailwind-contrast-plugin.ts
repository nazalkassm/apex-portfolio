import plugin from 'tailwindcss/plugin';
import * as wcag from 'wcag-contrast';

interface ColorPair {
  foreground: string;
  background: string;
  level?: 'AA' | 'AAA';
}

interface ContrastPluginOptions {
  colorPairs?: ColorPair[];
  autoAdjust?: boolean;
  adjustmentStep?: number;
  maxIterations?: number;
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

function isColorDark(hex: string): boolean {
  const rgb = hexToRgb(hex);
  const luminance = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
  return luminance < 0.5;
}

function adjustColorByStep(hex: string, step: number, lighten: boolean): string {
  const rgb = hexToRgb(hex);
  const factor = step / 100;
  
  if (lighten) {
    const r = Math.min(255, rgb.r + (255 - rgb.r) * factor);
    const g = Math.min(255, rgb.g + (255 - rgb.g) * factor);
    const b = Math.min(255, rgb.b + (255 - rgb.b) * factor);
    return rgbToHex(r, g, b);
  } else {
    const r = Math.max(0, rgb.r * (1 - factor));
    const g = Math.max(0, rgb.g * (1 - factor));
    const b = Math.max(0, rgb.b * (1 - factor));
    return rgbToHex(r, g, b);
  }
}

function adjustForContrast(
  foreground: string,
  background: string,
  targetLevel: 'AA' | 'AAA' = 'AA',
  step: number = 5,
  maxIterations: number = 20
): string {
  const targetRatio = targetLevel === 'AAA' ? 7 : 4.5;
  let adjustedColor = foreground;
  let currentRatio = wcag.hex(adjustedColor, background);
  let iteration = 0;

  if (currentRatio >= targetRatio) {
    return foreground;
  }

  // Determine adjustment direction
  const bgDark = isColorDark(background);
  const fgDark = isColorDark(foreground);
  const shouldLighten = bgDark && fgDark;

  while (currentRatio < targetRatio && iteration < maxIterations) {
    adjustedColor = adjustColorByStep(adjustedColor, step, shouldLighten);
    currentRatio = wcag.hex(adjustedColor, background);
    iteration++;
  }

  if (currentRatio < targetRatio) {
    console.warn(
      `Could not achieve target contrast ratio for ${foreground} on ${background}. ` +
      `Achieved: ${currentRatio.toFixed(2)}, Target: ${targetRatio}`
    );
  }

  return adjustedColor;
}

export const contrastPlugin = plugin.withOptions<ContrastPluginOptions>(
  function(options = {}) {
    return function({ theme, addUtilities, e }) {
      const {
        colorPairs = [],
        autoAdjust = true,
        adjustmentStep = 5,
        maxIterations = 20
      } = options;

      const colors = theme('colors', {});
      const utilities: Record<string, any> = {};

      // Default color pairs to check
      const defaultPairs: ColorPair[] = [
        { foreground: 'text', background: 'background', level: 'AA' },
        { foreground: 'primary.foreground', background: 'primary.DEFAULT', level: 'AA' },
        { foreground: 'secondary.foreground', background: 'secondary.DEFAULT', level: 'AA' },
        { foreground: 'muted.foreground', background: 'muted.DEFAULT', level: 'AA' },
      ];

      const pairsToCheck = colorPairs.length > 0 ? colorPairs : defaultPairs;

      // Helper to get color value from theme path
      const getColorValue = (path: string): string | null => {
        const parts = path.split('.');
        let value: any = colors;
        
        for (const part of parts) {
          if (value && typeof value === 'object' && part in value) {
            value = value[part];
          } else {
            return null;
          }
        }
        
        return typeof value === 'string' ? value : null;
      };

      // Process each color pair
      pairsToCheck.forEach(({ foreground, background, level = 'AA' }) => {
        const fgColor = getColorValue(foreground);
        const bgColor = getColorValue(background);

        if (!fgColor || !bgColor) {
          console.warn(`Missing color in theme: ${!fgColor ? foreground : background}`);
          return;
        }

        const targetRatio = level === 'AAA' ? 7 : 4.5;
        if (wcag.hex(fgColor, bgColor) < targetRatio) {
          if (autoAdjust) {
            const adjustedColor = adjustForContrast(
              fgColor,
              bgColor,
              level,
              adjustmentStep,
              maxIterations
            );

            // Create utility class for the adjusted color
            const className = `.${e(`contrast-${foreground.replace(/\./g, '-')}-on-${background.replace(/\./g, '-')}`)}`;
            utilities[className] = {
              color: adjustedColor,
            };

            console.log(
              `Auto-adjusted ${foreground} from ${fgColor} to ${adjustedColor} ` +
              `for ${level} contrast on ${background} (${bgColor})`
            );
          } else {
            const currentRatio = wcag.hex(fgColor, bgColor);
            const targetRatio = level === 'AAA' ? 7 : 4.5;
            console.error(
              `Contrast violation: ${foreground} (${fgColor}) on ${background} (${bgColor}) ` +
              `- Ratio: ${currentRatio.toFixed(2)}, Required: ${targetRatio}`
            );
          }
        }
      });

      // Add utilities for auto-adjusted colors
      if (Object.keys(utilities).length > 0) {
        addUtilities(utilities);
      }
    };
  },
  function() {
    return {
      theme: {
        extend: {
          colors: {
            // Placeholder for contrast-safe colors
            contrast: {
              safe: {
                text: 'var(--contrast-safe-text, #000000)',
                background: 'var(--contrast-safe-background, #ffffff)',
              },
            },
          },
        },
      },
    };
  }
);

// Named export for easier import
export default contrastPlugin;
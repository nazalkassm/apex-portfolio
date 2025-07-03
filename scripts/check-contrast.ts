#!/usr/bin/env -S npx tsx

import { checkPaletteContrast } from '@apex-portfolio/ui/contrast';
import { readFileSync } from 'fs';
import { resolve } from 'path';

/**
 * CI script to check color contrast compliance
 * Exits with code 1 if any WCAG AA violations are found
 */

interface ColorPalette {
  [key: string]: string;
}

interface ThemeConfig {
  colors?: ColorPalette;
  palette?: ColorPalette;
}

// Parse command line arguments
const args = process.argv.slice(2);
const configPath = args[0] || './theme.config.json';
const verbose = args.includes('--verbose');

try {
  // Read theme configuration
  const configFile = readFileSync(resolve(configPath), 'utf-8');
  const config: ThemeConfig = JSON.parse(configFile);
  
  const palette = config.colors || config.palette;
  
  if (!palette) {
    console.error('❌ No color palette found in configuration');
    process.exit(1);
  }

  console.log('🎨 Checking color contrast compliance...\n');

  // Check palette contrast
  const violations = checkPaletteContrast(palette);
  
  if (violations.length === 0) {
    console.log('✅ All color combinations meet WCAG AA standards!\n');
    process.exit(0);
  }
  
  // Report violations
  console.error(`❌ Found ${violations.length} WCAG AA contrast violations:\n`);
  
  violations.forEach((violation, index) => {
    console.error(`${index + 1}. ${violation.pair[0]} on ${violation.pair[1]}`);
    console.error(`   Contrast ratio: ${violation.ratio.toFixed(2)} (required: ${violation.required})`);
    console.error(`   Colors: ${violation.colors[0]} / ${violation.colors[1]}`);
    if (violation.suggestion) {
      console.error(`   Suggestion: ${violation.suggestion}`);
    }
    console.error('');
  });
  
  if (verbose) {
    console.log('\n💡 Tips for fixing contrast issues:');
    console.log('- Use the adjustColorForContrast function from @apex-portfolio/ui/contrast');
    console.log('- Consider using darker text colors or lighter backgrounds');
    console.log('- Test your palette at https://webaim.org/resources/contrastchecker/');
  }
  
  process.exit(1);
} catch (error) {
  console.error('❌ Error checking contrast:', error);
  process.exit(1);
}
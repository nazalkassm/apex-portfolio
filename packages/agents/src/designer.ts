import { Annotation } from '@langchain/langgraph';
import { z } from 'zod';
import { createClient } from '@supabase/supabase-js';
import { route } from '@apex-portfolio/shared';
import { checkPaletteContrast, adjustColorForContrast, getContrastRatio as uiGetContrastRatio } from '@apex-portfolio/ui';
import axios from 'axios';

// Define schemas
export const colorPaletteSchema = z.object({
  colors: z.array(z.object({
    name: z.string(),
    hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
    rgb: z.object({
      r: z.number().int().min(0).max(255),
      g: z.number().int().min(0).max(255),
      b: z.number().int().min(0).max(255)
    }),
    usage: z.string()
  }))
});

export const tailwindThemeSchema = z.object({
  colors: z.record(z.string(), z.union([
    z.string(),
    z.record(z.string(), z.string())
  ])),
  fontFamily: z.record(z.string(), z.array(z.string())).optional(),
  extend: z.object({
    spacing: z.record(z.string(), z.string()).optional(),
    borderRadius: z.record(z.string(), z.string()).optional(),
    fontSize: z.record(z.string(), z.tuple([z.string(), z.object({
      lineHeight: z.string(),
      letterSpacing: z.string().optional()
    })])).optional()
  }).optional()
});

export const contrastReportSchema = z.object({
  pairs: z.array(z.object({
    foreground: z.string(),
    background: z.string(),
    ratio: z.number(),
    wcagAA: z.boolean(),
    wcagAAA: z.boolean(),
    usage: z.string()
  })),
  overallCompliant: z.boolean(),
  failedPairs: z.number()
});

export type ColorPalette = z.infer<typeof colorPaletteSchema>;
export type TailwindTheme = z.infer<typeof tailwindThemeSchema>;
export type ContrastReport = z.infer<typeof contrastReportSchema>;

// Define the state type
export const DesignerState = Annotation.Root({
  jobId: Annotation<string>({
    reducer: (_, update) => update,
  }),
  copywriterOutputId: Annotation<number | null>({
    reducer: (_, update) => update,
  }),
  wizardData: Annotation<{
    name: string;
    headline: string;
    style_adjectives: string[];
    gpt_response?: any;
  } | null>({
    reducer: (_, update) => update,
  }),
  colorPalette: Annotation<ColorPalette | null>({
    reducer: (_, update) => update,
  }),
  tailwindTheme: Annotation<TailwindTheme | null>({
    reducer: (_, update) => update,
  }),
  contrastReport: Annotation<ContrastReport | null>({
    reducer: (_, update) => update,
  }),
  previewUrl: Annotation<string | null>({
    reducer: (_, update) => update,
  }),
  error: Annotation<string | null>({
    reducer: (_, update) => update,
  }),
});

export type State = typeof DesignerState.State;

// Initialize Supabase client
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY!
);

// System prompts
const DESIGNER_SYSTEM_PROMPT = `You are an expert UI/UX designer specializing in color theory and accessible web design.
Your task is to create a cohesive color palette for a portfolio website that:

1. Reflects the person's style adjectives and professional identity
2. PRIORITIZES WCAG AAA compliance (7:1 contrast ratio for normal text, 4.5:1 for large text) where the brand allows
3. Falls back to WCAG AA compliance (4.5:1 for normal text) only when AAA would compromise brand identity
4. Creates visual hierarchy and emotional resonance
5. Works well across different screen types and lighting conditions

IMPORTANT: Always attempt AAA contrast first. Only use AA if achieving AAA would significantly compromise the brand colors or user's style preferences.

Consider color psychology, industry standards, and modern design trends.
Generate a comprehensive palette with primary, secondary, accent, and neutral colors.`;

const THEME_GENERATOR_PROMPT = `You are a Tailwind CSS configuration expert.
Convert the provided color palette into a complete Tailwind theme configuration.

Include:
1. All color variants with semantic naming
2. Extended color scales (50-900 where applicable)
3. Font family suggestions based on the style
4. Spacing and typography extensions that complement the design
5. Special attention to dark mode compatibility

Ensure the configuration is production-ready and follows Tailwind best practices.`;

// Helper function to convert hex to RGB
export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) throw new Error(`Invalid hex color: ${hex}`);
  return {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16)
  };
}

// Helper function to convert RGB to hex
export function rgbToHex(rgb: { r: number; g: number; b: number }): string {
  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
}

// Helper function to generate color palette
async function generateColorPalette(
  wizardData: State['wizardData']
): Promise<{ palette: ColorPalette; tokens: number; latency: number }> {
  const prompt = `Create a color palette for ${wizardData!.name}'s portfolio website.

Style: ${wizardData!.style_adjectives.join(', ')}
Professional identity: ${wizardData!.headline}
${wizardData!.gpt_response?.tone ? `Tone: ${wizardData!.gpt_response.tone}` : ''}

Generate a palette with:
- Primary color (main brand color)
- Secondary color (complementary)
- Accent color (for CTAs and highlights)
- Background colors (light and dark variants)
- Text colors (primary and secondary)
- Success, warning, and error colors

CRITICAL REQUIREMENTS:
1. FIRST attempt to achieve WCAG AAA contrast (7:1 for normal text) for all text/background combinations
2. If AAA contrast would significantly compromise the brand aesthetic, provide AA compliant alternatives
3. Include both AAA and AA versions where applicable
4. Clearly indicate which color pairs achieve AAA vs AA compliance

Ensure all colors work well together and support the desired aesthetic while maximizing accessibility.`;

  const startTime = Date.now();
  
  const response = await route(
    {
      messages: [
        { role: 'system', content: DESIGNER_SYSTEM_PROMPT },
        { role: 'user', content: prompt }
      ],
      temperature: 0.8,
      max_tokens: 800,
      response_format: { type: 'json_object' }
    },
    {
      modelHint: 'openai/gpt-4o',
      timeout: 30000
    }
  );

  const latency = Date.now() - startTime;
  const content = response.data.choices[0].message?.content || '';
  const paletteData = JSON.parse(content);
  
  // Ensure RGB values are included
  const enrichedPalette = {
    colors: paletteData.colors.map((color: any) => ({
      ...color,
      rgb: color.rgb || hexToRgb(color.hex)
    }))
  };
  
  const palette = colorPaletteSchema.parse(enrichedPalette);
  const tokens = response.data.usage?.total_tokens || 0;

  return { palette, tokens, latency };
}

// Helper function to generate Tailwind theme
async function generateTailwindTheme(
  palette: ColorPalette,
  wizardData: State['wizardData']
): Promise<{ theme: TailwindTheme; tokens: number; latency: number }> {
  const prompt = `Convert this color palette into a Tailwind CSS theme configuration:

${JSON.stringify(palette, null, 2)}

Style context: ${wizardData!.style_adjectives.join(', ')}

Create a complete Tailwind config with:
1. All palette colors mapped to semantic names
2. Extended color scales where appropriate
3. Font family recommendations
4. Custom spacing if needed
5. Typography extensions

Make it production-ready and following Tailwind conventions.`;

  const startTime = Date.now();
  
  const response = await route(
    {
      messages: [
        { role: 'system', content: THEME_GENERATOR_PROMPT },
        { role: 'user', content: prompt }
      ],
      temperature: 0.6,
      max_tokens: 1000,
      response_format: { type: 'json_object' }
    },
    {
      modelHint: 'openai/gpt-4o',
      timeout: 30000
    }
  );

  const latency = Date.now() - startTime;
  const content = response.data.choices[0].message?.content || '';
  const theme = tailwindThemeSchema.parse(JSON.parse(content));
  const tokens = response.data.usage?.total_tokens || 0;

  return { theme, tokens, latency };
}

// Helper function to validate contrast using UI package utilities
function validateContrast(palette: ColorPalette): ContrastReport {
  // Convert palette to format expected by UI package
  const colorPalette: Record<string, string> = {};
  palette.colors.forEach(color => {
    colorPalette[color.name] = color.hex;
    // Also add by usage for easier lookup
    const usageKey = color.usage.toLowerCase().replace(/\s+/g, '-');
    colorPalette[usageKey] = color.hex;
  });
  
  // Check palette using UI package function
  const violations = checkPaletteContrast(colorPalette);
  
  // Convert violations to our report format
  const pairs: ContrastReport['pairs'] = [];
  const processedPairs = new Set<string>();
  
  // Define common text/background pairs to check
  const testPairs = [
    { fg: 'text-primary', bg: 'background', usage: 'Main text on background' },
    { fg: 'text-secondary', bg: 'background', usage: 'Secondary text on background' },
    { fg: 'white', bg: 'primary', usage: 'White text on primary color' },
    { fg: 'text-primary', bg: 'secondary', usage: 'Text on secondary background' },
    { fg: 'white', bg: 'accent', usage: 'White text on accent (CTAs)' },
  ];
  
  for (const pair of testPairs) {
    const fgColor = colorPalette[pair.fg] || colorPalette['#FFFFFF'];
    const bgColor = colorPalette[pair.bg];
    
    if (fgColor && bgColor) {
      const pairKey = `${fgColor}-${bgColor}`;
      if (!processedPairs.has(pairKey)) {
        processedPairs.add(pairKey);
        const ratio = uiGetContrastRatio(fgColor, bgColor);
        pairs.push({
          foreground: fgColor,
          background: bgColor,
          ratio: Math.round(ratio * 100) / 100,
          wcagAA: ratio >= 4.5,
          wcagAAA: ratio >= 7.0,
          usage: pair.usage
        });
      }
    }
  }
  
  // Add any violations found by the UI package that we didn't already check
  violations.forEach((violation: any) => {
    const pairKey = `${violation.colors[0]}-${violation.colors[1]}`;
    if (!processedPairs.has(pairKey)) {
      pairs.push({
        foreground: violation.colors[0],
        background: violation.colors[1],
        ratio: violation.ratio,
        wcagAA: violation.ratio >= 4.5,
        wcagAAA: violation.ratio >= 7.0,
        usage: `${violation.pair[0]} on ${violation.pair[1]}`
      });
    }
  });
  
  const failedPairs = pairs.filter(p => !p.wcagAA).length;
  
  return {
    pairs,
    overallCompliant: failedPairs === 0,
    failedPairs
  };
}

// Helper function to generate palette preview
async function generatePalettePreview(
  palette: ColorPalette,
  jobId: string
): Promise<{ url: string; tokens: number }> {
  console.log('[Designer] Generating palette preview image...');
  
  // Create HTML/CSS for the palette preview
  const html = `
    <div style="width: 800px; height: 600px; padding: 40px; background: #f9fafb; font-family: system-ui, -apple-system, sans-serif;">
      <h2 style="margin: 0 0 30px 0; color: #1f2937; font-size: 24px;">Color Palette Preview</h2>
      <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px;">
        ${palette.colors.map(color => `
          <div style="background: white; border-radius: 8px; padding: 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
            <div style="width: 100%; height: 80px; background: ${color.hex}; border-radius: 4px; margin-bottom: 12px;"></div>
            <div style="font-size: 14px; color: #374151; font-weight: 500;">${color.name}</div>
            <div style="font-size: 12px; color: #6b7280; margin-top: 4px;">${color.hex}</div>
            <div style="font-size: 11px; color: #9ca3af; margin-top: 2px;">${color.usage}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  // Use GPT-4o vision to generate the image
  const imagePrompt = `Create a professional color palette preview image showing these colors in a grid layout:
${palette.colors.map(c => `- ${c.name}: ${c.hex} (${c.usage})`).join('\n')}

Make it clean, modern, and suitable for a portfolio website preview.`;

  const response = await route(
    {
      model: 'openai/dall-e-3',
      prompt: imagePrompt,
      n: 1,
      size: '1024x1024',
      quality: 'standard',
      response_format: 'url'
    },
    {
      modelHint: 'openai/dall-e-3',
      timeout: 60000
    }
  );

  // Download the image
  const imageUrl = (response as any).data.data[0].url;
  const imageResponse = await axios.get(imageUrl, { responseType: 'arraybuffer' });
  const buffer = Buffer.from(imageResponse.data);

  // Upload to Supabase storage
  const fileName = `${jobId}-palette-preview.png`;
  const { data: uploadData, error: uploadError } = await supabase.storage
    .from('palette-previews')
    .upload(fileName, buffer, {
      contentType: 'image/png',
      upsert: true
    });

  if (uploadError) {
    throw new Error(`Failed to upload preview: ${uploadError.message}`);
  }

  // Get public URL
  const { data: { publicUrl } } = supabase.storage
    .from('palette-previews')
    .getPublicUrl(fileName);

  return {
    url: publicUrl,
    tokens: response.data.usage?.total_tokens || 0
  };
}

// Main designer node implementation
export async function designerNode(state: State): Promise<Partial<State>> {
  console.log('[Designer] Starting theme generation...');
  
  try {
    // Validate required state
    if (!state.wizardData) {
      throw new Error('Missing wizard data in state');
    }

    let totalLatency = 0;
    let totalTokens = 0;

    // Step 1: Generate color palette
    console.log('[Designer] Generating color palette...');
    const { palette, tokens: paletteTokens, latency: paletteLatency } = 
      await generateColorPalette(state.wizardData);
    totalTokens += paletteTokens;
    totalLatency += paletteLatency;

    // Step 2: Validate contrast
    console.log('[Designer] Validating WCAG contrast...');
    let contrastReport = validateContrast(palette);
    
    // If contrast fails, auto-adjust colors using UI package utilities
    if (!contrastReport.overallCompliant) {
      console.log('[Designer] Contrast validation failed, auto-adjusting colors...');
      
      // Create a map for quick color lookup
      const colorMap = new Map(palette.colors.map(c => [c.name, c]));
      const usageMap = new Map(palette.colors.map(c => [c.usage.toLowerCase().replace(/\s+/g, '-'), c]));
      
      // Auto-adjust failing color pairs
      contrastReport.pairs.filter(p => !p.wcagAA).forEach(pair => {
        console.log(`[Designer] Adjusting ${pair.usage} (current ratio: ${pair.ratio}:1)`);
        
        // Try to adjust the foreground color first (usually text)
        const adjustedFg = adjustColorForContrast(pair.foreground, pair.background, 4.5);
        
        if (adjustedFg !== pair.foreground) {
          // Update the color in palette
          palette.colors.forEach(color => {
            if (color.hex === pair.foreground) {
              color.hex = adjustedFg;
              color.rgb = hexToRgb(adjustedFg);
              console.log(`[Designer] Adjusted ${color.name} from ${pair.foreground} to ${adjustedFg}`);
            }
          });
        } else {
          // If foreground adjustment didn't work, try adjusting background
          const adjustedBg = adjustColorForContrast(pair.background, pair.foreground, 4.5, 'background');
          
          if (adjustedBg !== pair.background) {
            palette.colors.forEach(color => {
              if (color.hex === pair.background) {
                color.hex = adjustedBg;
                color.rgb = hexToRgb(adjustedBg);
                console.log(`[Designer] Adjusted ${color.name} from ${pair.background} to ${adjustedBg}`);
              }
            });
          }
        }
      });
      
      // Re-validate after adjustments
      contrastReport = validateContrast(palette);
      
      // If still not compliant, try one more time with AI assistance
      if (!contrastReport.overallCompliant && contrastReport.failedPairs > 0) {
        console.log('[Designer] Auto-adjustment incomplete, requesting AI assistance...');
        
        const constraintPrompt = `The palette has been auto-adjusted but still has ${contrastReport.failedPairs} failing contrast pairs.
Current palette: ${JSON.stringify(palette.colors.map(c => ({ name: c.name, hex: c.hex, usage: c.usage })), null, 2)}

Failed pairs after adjustment: ${contrastReport.pairs.filter(p => !p.wcagAA).map(p => `${p.usage}: ${p.ratio}:1`).join(', ')}

Please suggest minor tweaks to fix the remaining contrast issues while maintaining the overall design aesthetic.`;

        const response = await route(
          {
            messages: [
              { role: 'system', content: DESIGNER_SYSTEM_PROMPT },
              { role: 'user', content: constraintPrompt }
            ],
            temperature: 0.5,
            max_tokens: 800,
            response_format: { type: 'json_object' }
          },
          {
            modelHint: 'openai/gpt-4o',
            timeout: 30000
          }
        );

        const revisedContent = response.data.choices[0].message?.content || '';
        const revisedPaletteData = JSON.parse(revisedContent);
        
        // Apply only the specific color changes suggested
        if (revisedPaletteData.colors) {
          revisedPaletteData.colors.forEach((suggestedColor: any) => {
            const existingColor = palette.colors.find(c => c.name === suggestedColor.name);
            if (existingColor && suggestedColor.hex !== existingColor.hex) {
              existingColor.hex = suggestedColor.hex;
              existingColor.rgb = hexToRgb(suggestedColor.hex);
            }
          });
        }
        
        // Final validation
        contrastReport = validateContrast(palette);
        totalTokens += response.data.usage?.total_tokens || 0;
        totalLatency += 1000;
      }
    }

    // Step 3: Generate Tailwind theme
    console.log('[Designer] Generating Tailwind theme configuration...');
    const { theme, tokens: themeTokens, latency: themeLatency } = 
      await generateTailwindTheme(palette, state.wizardData);
    totalTokens += themeTokens;
    totalLatency += themeLatency;

    // Step 4: Generate preview image
    console.log('[Designer] Creating palette preview...');
    const { url: previewUrl, tokens: previewTokens } = 
      await generatePalettePreview(palette, state.jobId);
    totalTokens += previewTokens;

    // Store results in database
    const { error: dbError } = await supabase
      .from('designer_outputs')
      .insert([{
        job_id: state.jobId,
        copywriter_output_id: state.copywriterOutputId,
        theme_tokens: theme,
        color_palette: palette,
        contrast_report: contrastReport,
        preview_url: previewUrl,
        wcag_compliant: contrastReport.overallCompliant,
        model_used: 'openai/gpt-4o',
        generation_tokens: paletteTokens + themeTokens,
        vision_tokens: previewTokens,
        total_latency_ms: totalLatency
      }]);

    if (dbError) {
      console.error('[Designer] Database error:', dbError);
      throw new Error(`Failed to store designer output: ${dbError.message}`);
    }

    console.log('[Designer] Theme generation complete:', {
      colors: palette.colors.length,
      wcagCompliant: contrastReport.overallCompliant,
      failedPairs: contrastReport.failedPairs,
      previewUrl
    });

    return {
      colorPalette: palette,
      tailwindTheme: theme,
      contrastReport,
      previewUrl,
      error: null
    };

  } catch (error) {
    console.error('[Designer] Error:', error);
    
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    
    return {
      error: errorMessage
    };
  }
}

// Helper function to fetch copywriter data
export async function fetchCopywriterData(jobId: string): Promise<{
  copywriterId: number;
  wizardData: State['wizardData'];
}> {
  const { data, error } = await supabase
    .from('copywriter_outputs')
    .select(`
      id,
      strategist_outputs!inner(
        wizard_inputs!inner(
          name,
          headline,
          style_adjectives,
          gpt_response
        )
      )
    `)
    .eq('job_id', jobId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (error || !data) {
    throw new Error(`Failed to fetch copywriter data: ${error?.message || 'Not found'}`);
  }

  return {
    copywriterId: data.id,
    wizardData: {
      name: (data as any).strategist_outputs.wizard_inputs.name,
      headline: (data as any).strategist_outputs.wizard_inputs.headline,
      style_adjectives: (data as any).strategist_outputs.wizard_inputs.style_adjectives,
      gpt_response: (data as any).strategist_outputs.wizard_inputs.gpt_response
    }
  };
}

// Convenience function to run designer
export async function runDesigner(jobId: string): Promise<{
  theme: TailwindTheme;
  palette: ColorPalette;
  contrastReport: ContrastReport;
  previewUrl: string;
}> {
  // Fetch required data
  const { copywriterId, wizardData } = await fetchCopywriterData(jobId);

  // Create initial state
  const initialState: State = {
    jobId,
    copywriterOutputId: copywriterId,
    wizardData,
    colorPalette: null,
    tailwindTheme: null,
    contrastReport: null,
    previewUrl: null,
    error: null
  };

  // Run the node
  const result = await designerNode(initialState);
  const finalState = { ...initialState, ...result };

  if (finalState.error) {
    throw new Error(`Designer failed: ${finalState.error}`);
  }

  if (!finalState.tailwindTheme || !finalState.colorPalette || !finalState.contrastReport || !finalState.previewUrl) {
    throw new Error('Designer failed to generate all required outputs');
  }

  return {
    theme: finalState.tailwindTheme,
    palette: finalState.colorPalette,
    contrastReport: finalState.contrastReport,
    previewUrl: finalState.previewUrl
  };
}
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { 
  designerNode, 
  DesignerState, 
  getContrastRatio, 
  hexToRgb,
  fetchCopywriterData,
  runDesigner
} from './designer';
import type { State } from './designer';

// Mock dependencies
vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    from: vi.fn(() => ({
      insert: vi.fn(() => ({
        select: vi.fn(() => ({
          single: vi.fn()
        }))
      })),
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          order: vi.fn(() => ({
            limit: vi.fn(() => ({
              single: vi.fn()
            }))
          }))
        }))
      }))
    })),
    storage: {
      from: vi.fn(() => ({
        upload: vi.fn(),
        getPublicUrl: vi.fn()
      }))
    }
  }))
}));

vi.mock('@apex-portfolio/shared', () => ({
  route: vi.fn()
}));

vi.mock('axios', () => ({
  default: {
    get: vi.fn()
  }
}));

describe('WCAG Contrast Utilities', () => {
  describe('hexToRgb', () => {
    it('should convert hex colors to RGB', () => {
      expect(hexToRgb('#ffffff')).toEqual({ r: 255, g: 255, b: 255 });
      expect(hexToRgb('#000000')).toEqual({ r: 0, g: 0, b: 0 });
      expect(hexToRgb('#3B82F6')).toEqual({ r: 59, g: 130, b: 246 });
    });

    it('should handle hex without hash', () => {
      expect(hexToRgb('ffffff')).toEqual({ r: 255, g: 255, b: 255 });
    });

    it('should throw on invalid hex', () => {
      expect(() => hexToRgb('invalid')).toThrow('Invalid hex color');
      expect(() => hexToRgb('#gg0000')).toThrow('Invalid hex color');
    });
  });

  describe('getContrastRatio', () => {
    it('should calculate correct contrast ratios', () => {
      // White on black: 21:1
      const whiteOnBlack = getContrastRatio(
        { r: 255, g: 255, b: 255 },
        { r: 0, g: 0, b: 0 }
      );
      expect(whiteOnBlack).toBeCloseTo(21, 0);

      // Black on white: 21:1
      const blackOnWhite = getContrastRatio(
        { r: 0, g: 0, b: 0 },
        { r: 255, g: 255, b: 255 }
      );
      expect(blackOnWhite).toBeCloseTo(21, 0);

      // Gray on white: ~10.5:1
      const grayOnWhite = getContrastRatio(
        { r: 68, g: 68, b: 68 },
        { r: 255, g: 255, b: 255 }
      );
      expect(grayOnWhite).toBeGreaterThan(10);
      expect(grayOnWhite).toBeLessThan(11);
    });

    it('should meet WCAG AA standards', () => {
      // WCAG AA requires 4.5:1 for normal text
      const darkGrayOnWhite = getContrastRatio(
        { r: 95, g: 95, b: 95 },
        { r: 255, g: 255, b: 255 }
      );
      expect(darkGrayOnWhite).toBeGreaterThanOrEqual(4.5);

      // WCAG AAA requires 7:1 for normal text
      const veryDarkGrayOnWhite = getContrastRatio(
        { r: 68, g: 68, b: 68 },
        { r: 255, g: 255, b: 255 }
      );
      expect(veryDarkGrayOnWhite).toBeGreaterThanOrEqual(7);
    });

    it('should handle low contrast pairs', () => {
      // Light gray on white: low contrast
      const lightGrayOnWhite = getContrastRatio(
        { r: 220, g: 220, b: 220 },
        { r: 255, g: 255, b: 255 }
      );
      expect(lightGrayOnWhite).toBeLessThan(2);

      // Similar blues: low contrast
      const blueOnBlue = getContrastRatio(
        { r: 59, g: 130, b: 246 },
        { r: 96, g: 165, b: 250 }
      );
      expect(blueOnBlue).toBeLessThan(3);
    });
  });
});

describe('designerNode', () => {
  const mockWizardData = {
    name: 'Sarah Chen',
    headline: 'Product Designer & Design Systems Expert',
    style_adjectives: ['minimal', 'elegant', 'professional'],
    gpt_response: {
      tone: 'sophisticated',
      keywords: ['design systems', 'user experience', 'product design']
    }
  };

  const mockColorPalette = {
    colors: [
      { name: 'Primary', hex: '#2563EB', rgb: { r: 37, g: 99, b: 235 }, usage: 'primary' },
      { name: 'Secondary', hex: '#7C3AED', rgb: { r: 124, g: 58, b: 237 }, usage: 'secondary' },
      { name: 'Accent', hex: '#F59E0B', rgb: { r: 245, g: 158, b: 11 }, usage: 'accent' },
      { name: 'Background', hex: '#FFFFFF', rgb: { r: 255, g: 255, b: 255 }, usage: 'background' },
      { name: 'Text Primary', hex: '#1F2937', rgb: { r: 31, g: 41, b: 55 }, usage: 'text-primary' },
      { name: 'Text Secondary', hex: '#6B7280', rgb: { r: 107, g: 114, b: 128 }, usage: 'text-secondary' },
      { name: 'White', hex: '#FFFFFF', rgb: { r: 255, g: 255, b: 255 }, usage: 'white' }
    ]
  };

  const mockTailwindTheme = {
    colors: {
      primary: {
        DEFAULT: '#2563EB',
        50: '#EFF6FF',
        500: '#2563EB',
        900: '#1E3A8A'
      },
      secondary: '#7C3AED',
      accent: '#F59E0B',
      gray: {
        50: '#F9FAFB',
        700: '#374151',
        900: '#1F2937'
      }
    }
  };

  beforeEach(() => {
    vi.resetAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
    process.env.SUPABASE_SERVICE_KEY = 'test-service-key';
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('successful theme generation', () => {
    it('should generate WCAG compliant theme', async () => {
      const { route } = await import('@apex-portfolio/shared');
      const { createClient } = await import('@supabase/supabase-js');
      const axios = (await import('axios')).default;
      
      // Mock color palette generation
      (route as any).mockResolvedValueOnce({
        data: {
          choices: [{
            message: {
              content: JSON.stringify(mockColorPalette)
            }
          }],
          usage: { total_tokens: 200 }
        }
      });

      // Mock Tailwind theme generation
      (route as any).mockResolvedValueOnce({
        data: {
          choices: [{
            message: {
              content: JSON.stringify(mockTailwindTheme)
            }
          }],
          usage: { total_tokens: 300 }
        }
      });

      // Mock DALL-E image generation
      (route as any).mockResolvedValueOnce({
        data: {
          data: [{
            url: 'https://example.com/generated-image.png'
          }],
          usage: { total_tokens: 100 }
        }
      });

      // Mock image download
      (axios.get as any).mockResolvedValue({
        data: Buffer.from('mock-image-data')
      });

      // Mock Supabase storage
      const mockSupabase = {
        from: vi.fn(() => ({
          insert: vi.fn(() => ({
            select: vi.fn(() => ({
              single: vi.fn().mockResolvedValue({ data: {}, error: null })
            }))
          }))
        })),
        storage: {
          from: vi.fn(() => ({
            upload: vi.fn().mockResolvedValue({ data: {}, error: null }),
            getPublicUrl: vi.fn().mockReturnValue({
              data: { publicUrl: 'https://test.supabase.co/storage/v1/object/public/palette-previews/test-preview.png' }
            })
          }))
        }
      };
      (createClient as any).mockReturnValue(mockSupabase);

      const state: State = {
        jobId: 'test-job-123',
        copywriterOutputId: 1,
        wizardData: mockWizardData,
        colorPalette: null,
        tailwindTheme: null,
        contrastReport: null,
        previewUrl: null,
        error: null
      };

      const result = await designerNode(state);

      // Verify successful generation
      expect(result.error).toBeNull();
      expect(result.colorPalette).toBeDefined();
      expect(result.tailwindTheme).toBeDefined();
      expect(result.contrastReport).toBeDefined();
      expect(result.previewUrl).toBeDefined();

      // Verify contrast validation
      const report = result.contrastReport!;
      expect(report.overallCompliant).toBe(true);
      expect(report.failedPairs).toBe(0);

      // Verify all pairs meet WCAG AA
      for (const pair of report.pairs) {
        expect(pair.wcagAA).toBe(true);
        expect(pair.ratio).toBeGreaterThanOrEqual(4.5);
      }

      // Verify database insert
      expect(mockSupabase.from).toHaveBeenCalledWith('designer_outputs');
      expect(mockSupabase.from().insert).toHaveBeenCalledWith([
        expect.objectContaining({
          wcag_compliant: true,
          theme_tokens: mockTailwindTheme,
          color_palette: mockColorPalette
        })
      ]);

      // Verify storage upload
      expect(mockSupabase.storage.from).toHaveBeenCalledWith('palette-previews');
      expect(mockSupabase.storage.from().upload).toHaveBeenCalledWith(
        'test-job-123-palette-preview.png',
        expect.any(Buffer),
        { contentType: 'image/png', upsert: true }
      );
    });

    it('should regenerate palette when contrast fails', async () => {
      const { route } = await import('@apex-portfolio/shared');
      const { createClient } = await import('@supabase/supabase-js');
      const axios = (await import('axios')).default;
      
      // First palette with poor contrast
      const poorContrastPalette = {
        colors: [
          { name: 'Primary', hex: '#E0E7FF', rgb: { r: 224, g: 231, b: 255 }, usage: 'primary' },
          { name: 'Background', hex: '#FFFFFF', rgb: { r: 255, g: 255, b: 255 }, usage: 'background' },
          { name: 'Text Primary', hex: '#C7D2FE', rgb: { r: 199, g: 210, b: 254 }, usage: 'text-primary' }
        ]
      };

      // Improved palette with good contrast
      const improvedPalette = {
        colors: [
          { name: 'Primary', hex: '#4F46E5', rgb: { r: 79, g: 70, b: 229 }, usage: 'primary' },
          { name: 'Background', hex: '#FFFFFF', rgb: { r: 255, g: 255, b: 255 }, usage: 'background' },
          { name: 'Text Primary', hex: '#111827', rgb: { r: 17, g: 24, b: 39 }, usage: 'text-primary' }
        ]
      };

      // Mock initial palette generation (poor contrast)
      (route as any).mockResolvedValueOnce({
        data: {
          choices: [{
            message: {
              content: JSON.stringify(poorContrastPalette)
            }
          }],
          usage: { total_tokens: 150 }
        }
      });

      // Mock regeneration with constraints (good contrast)
      (route as any).mockResolvedValueOnce({
        data: {
          choices: [{
            message: {
              content: JSON.stringify(improvedPalette)
            }
          }],
          usage: { total_tokens: 180 }
        }
      });

      // Mock remaining calls
      (route as any).mockResolvedValue({
        data: {
          choices: [{
            message: {
              content: JSON.stringify(mockTailwindTheme)
            }
          }],
          usage: { total_tokens: 200 }
        }
      });

      (axios.get as any).mockResolvedValue({
        data: Buffer.from('mock-image-data')
      });

      const mockSupabase = {
        from: vi.fn(() => ({
          insert: vi.fn(() => ({
            select: vi.fn(() => ({
              single: vi.fn().mockResolvedValue({ data: {}, error: null })
            }))
          }))
        })),
        storage: {
          from: vi.fn(() => ({
            upload: vi.fn().mockResolvedValue({ data: {}, error: null }),
            getPublicUrl: vi.fn().mockReturnValue({
              data: { publicUrl: 'https://test.supabase.co/storage/v1/object/public/test.png' }
            })
          }))
        }
      };
      (createClient as any).mockReturnValue(mockSupabase);

      const state: State = {
        jobId: 'test-job-123',
        copywriterOutputId: 1,
        wizardData: mockWizardData,
        colorPalette: null,
        tailwindTheme: null,
        contrastReport: null,
        previewUrl: null,
        error: null
      };

      const result = await designerNode(state);

      // Should have called route twice for palette generation
      const routeCalls = (route as any).mock.calls;
      expect(routeCalls.length).toBeGreaterThanOrEqual(4); // Initial + regenerate + theme + image

      // Second call should mention contrast failure
      const regenerateCall = routeCalls[1][0].messages[1].content;
      expect(regenerateCall).toContain('failed WCAG AA contrast requirements');
      expect(regenerateCall).toContain('4.5:1 contrast ratio');

      // Final result should be compliant
      expect(result.contrastReport?.overallCompliant).toBe(true);
    });
  });

  describe('error handling', () => {
    it('should handle missing wizard data', async () => {
      const state: State = {
        jobId: 'test-job-123',
        copywriterOutputId: 1,
        wizardData: null,
        colorPalette: null,
        tailwindTheme: null,
        contrastReport: null,
        previewUrl: null,
        error: null
      };

      const result = await designerNode(state);

      expect(result.error).toBe('Missing wizard data in state');
    });

    it('should handle API failures', async () => {
      const { route } = await import('@apex-portfolio/shared');
      
      (route as any).mockRejectedValue(new Error('API rate limit exceeded'));

      const state: State = {
        jobId: 'test-job-123',
        copywriterOutputId: 1,
        wizardData: mockWizardData,
        colorPalette: null,
        tailwindTheme: null,
        contrastReport: null,
        previewUrl: null,
        error: null
      };

      const result = await designerNode(state);

      expect(result.error).toBe('API rate limit exceeded');
    });

    it('should handle storage upload failures', async () => {
      const { route } = await import('@apex-portfolio/shared');
      const { createClient } = await import('@supabase/supabase-js');
      const axios = (await import('axios')).default;
      
      // Mock successful API calls
      (route as any).mockResolvedValue({
        data: {
          choices: [{
            message: {
              content: JSON.stringify(mockColorPalette)
            }
          }],
          usage: { total_tokens: 200 }
        }
      });

      (axios.get as any).mockResolvedValue({
        data: Buffer.from('mock-image-data')
      });

      // Mock storage failure
      const mockSupabase = {
        from: vi.fn(() => ({
          insert: vi.fn(() => ({
            select: vi.fn(() => ({
              single: vi.fn().mockResolvedValue({ data: {}, error: null })
            }))
          }))
        })),
        storage: {
          from: vi.fn(() => ({
            upload: vi.fn().mockResolvedValue({ 
              data: null, 
              error: { message: 'Storage quota exceeded' } 
            }),
            getPublicUrl: vi.fn()
          }))
        }
      };
      (createClient as any).mockReturnValue(mockSupabase);

      const state: State = {
        jobId: 'test-job-123',
        copywriterOutputId: 1,
        wizardData: mockWizardData,
        colorPalette: null,
        tailwindTheme: null,
        contrastReport: null,
        previewUrl: null,
        error: null
      };

      const result = await designerNode(state);

      expect(result.error).toContain('Failed to upload preview');
    });
  });
});

describe('contrast validation edge cases', () => {
  it('should handle monochrome palettes', () => {
    const monochromeColors = [
      { r: 0, g: 0, b: 0 },      // Black
      { r: 64, g: 64, b: 64 },    // Dark gray
      { r: 128, g: 128, b: 128 },  // Medium gray
      { r: 192, g: 192, b: 192 },  // Light gray
      { r: 255, g: 255, b: 255 }   // White
    ];

    // Test all combinations
    for (let i = 0; i < monochromeColors.length; i++) {
      for (let j = i + 1; j < monochromeColors.length; j++) {
        const ratio = getContrastRatio(monochromeColors[i], monochromeColors[j]);
        expect(ratio).toBeGreaterThan(0);
        expect(ratio).toBeLessThanOrEqual(21); // Max possible ratio
      }
    }

    // Specific WCAG tests
    const blackOnWhite = getContrastRatio(monochromeColors[0], monochromeColors[4]);
    expect(blackOnWhite).toBeCloseTo(21, 0);

    const darkGrayOnWhite = getContrastRatio(monochromeColors[1], monochromeColors[4]);
    expect(darkGrayOnWhite).toBeGreaterThan(7); // Should meet AAA

    const mediumGrayOnWhite = getContrastRatio(monochromeColors[2], monochromeColors[4]);
    expect(mediumGrayOnWhite).toBeGreaterThan(3);
    expect(mediumGrayOnWhite).toBeLessThan(4.5); // Fails AA
  });

  it('should handle very similar colors', () => {
    const color1 = { r: 100, g: 100, b: 100 };
    const color2 = { r: 101, g: 101, b: 101 };
    
    const ratio = getContrastRatio(color1, color2);
    expect(ratio).toBeCloseTo(1, 1); // Nearly identical colors
    expect(ratio).toBeLessThan(1.1);
  });

  it('should be symmetric', () => {
    const color1 = { r: 59, g: 130, b: 246 };
    const color2 = { r: 255, g: 255, b: 255 };
    
    const ratio1 = getContrastRatio(color1, color2);
    const ratio2 = getContrastRatio(color2, color1);
    
    expect(ratio1).toBeCloseTo(ratio2, 5);
  });
});

describe('integration tests', () => {
  it('should run complete designer workflow', async () => {
    const { route } = await import('@apex-portfolio/shared');
    const { createClient } = await import('@supabase/supabase-js');
    const axios = (await import('axios')).default;
    
    // Mock database fetch
    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === 'copywriter_outputs') {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                order: vi.fn(() => ({
                  limit: vi.fn(() => ({
                    single: vi.fn().mockResolvedValue({
                      data: {
                        id: 1,
                        strategist_outputs: {
                          wizard_inputs: {
                            name: 'Test User',
                            headline: 'Test Designer',
                            style_adjectives: ['modern', 'bold'],
                            gpt_response: {}
                          }
                        }
                      },
                      error: null
                    })
                  }))
                }))
              }))
            }))
          };
        } else {
          return {
            insert: vi.fn(() => ({
              select: vi.fn(() => ({
                single: vi.fn().mockResolvedValue({ data: {}, error: null })
              }))
            }))
          };
        }
      }),
      storage: {
        from: vi.fn(() => ({
          upload: vi.fn().mockResolvedValue({ data: {}, error: null }),
          getPublicUrl: vi.fn().mockReturnValue({
            data: { publicUrl: 'https://test.supabase.co/storage/v1/object/public/test.png' }
          })
        }))
      }
    };
    (createClient as any).mockReturnValue(mockSupabase);

    // Mock successful API calls
    (route as any).mockResolvedValue({
      data: {
        choices: [{
          message: {
            content: JSON.stringify(mockColorPalette)
          }
        }],
        usage: { total_tokens: 200 }
      }
    });

    (axios.get as any).mockResolvedValue({
      data: Buffer.from('mock-image-data')
    });

    const result = await runDesigner('test-job-123');

    expect(result.theme).toBeDefined();
    expect(result.palette).toBeDefined();
    expect(result.contrastReport).toBeDefined();
    expect(result.previewUrl).toBeDefined();
    expect(result.contrastReport.overallCompliant).toBe(true);
  });
});
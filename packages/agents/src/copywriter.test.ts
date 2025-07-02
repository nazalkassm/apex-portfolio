import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { copywriterNode, CopywriterState, processAllSections, fetchStrategistOutput } from './copywriter';
import type { State } from './copywriter';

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
    }))
  }))
}));

vi.mock('@apex-portfolio/shared', () => ({
  route: vi.fn()
}));

describe('copywriterNode', () => {
  const mockWizardData = {
    name: 'Alex Johnson',
    headline: 'Senior UX Designer & Product Strategist',
    style_adjectives: ['modern', 'approachable', 'innovative'],
    gpt_response: {
      bio: 'Passionate about creating user-centered digital experiences',
      tagline: 'Designing tomorrow\'s digital experiences',
      specialties: ['User Research', 'Design Systems', 'Prototyping']
    }
  };

  const mockStrategistOutput = {
    sections: ['Home', 'About', 'Portfolio', 'Process', 'Contact'],
    seo_keywords: [
      'ux designer portfolio',
      'product strategist',
      'user experience design',
      'design systems expert',
      'digital product design'
    ]
  };

  beforeEach(() => {
    vi.resetAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
    process.env.SUPABASE_SERVICE_KEY = 'test-service-key';
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('self-critique loop', () => {
    it('should generate copy without rewrite when risk score ≤ 0.15', async () => {
      const { route } = await import('@apex-portfolio/shared');
      const { createClient } = await import('@supabase/supabase-js');
      
      const draftCopy = "Welcome to Alex Johnson's portfolio. As a Senior UX Designer and Product Strategist, I transform complex challenges into intuitive digital solutions. With a passion for user-centered design and years of experience crafting innovative experiences, I help businesses connect meaningfully with their audiences. My approach combines strategic thinking with creative execution, ensuring every project delivers both aesthetic appeal and functional excellence. Explore my work and discover how thoughtful design can elevate your digital presence.";

      // Mock draft generation
      (route as any).mockResolvedValueOnce({
        data: {
          choices: [{
            message: { content: draftCopy }
          }],
          usage: { total_tokens: 150 }
        }
      });

      // Mock critique with low risk score
      (route as any).mockResolvedValueOnce({
        data: {
          choices: [{
            message: {
              content: JSON.stringify({
                risk_score: 0.12,
                issues: [],
                suggestions: ['Consider adding a call-to-action'],
                overall_assessment: 'Excellent alignment with style adjectives. Tone is consistent and professional.'
              })
            }
          }],
          usage: { total_tokens: 80 }
        }
      });

      // Mock database insert
      const mockSupabase = {
        from: vi.fn(() => ({
          insert: vi.fn(() => ({
            select: vi.fn(() => ({
              single: vi.fn().mockResolvedValue({ data: {}, error: null })
            }))
          }))
        }))
      };
      (createClient as any).mockReturnValue(mockSupabase);

      const state: State = {
        jobId: 'test-job-123',
        strategistOutputId: 1,
        wizardData: mockWizardData,
        strategistOutput: mockStrategistOutput,
        currentSection: 'Home',
        sectionCopies: {},
        error: null
      };

      const result = await copywriterNode(state);

      // Verify no rewrite occurred
      expect(result.sectionCopies?.Home).toBeDefined();
      expect(result.sectionCopies!.Home.rewriteRequired).toBe(false);
      expect(result.sectionCopies!.Home.final).toBe(draftCopy);
      expect(result.sectionCopies!.Home.critique.risk_score).toBe(0.12);
      expect(result.error).toBeNull();

      // Verify only 2 LLM calls (draft + critique)
      expect(route).toHaveBeenCalledTimes(2);

      // Verify database insert
      expect(mockSupabase.from).toHaveBeenCalledWith('copywriter_outputs');
      expect(mockSupabase.from().insert).toHaveBeenCalledWith([
        expect.objectContaining({
          risk_score: 0.12,
          rewrite_required: false,
          draft_copy: draftCopy,
          final_copy: draftCopy
        })
      ]);
    });

    it('should rewrite copy when risk score > 0.15', async () => {
      const { route } = await import('@apex-portfolio/shared');
      const { createClient } = await import('@supabase/supabase-js');
      
      const draftCopy = "Hi there! I'm Alex and I make websites look pretty. I've been doing UX stuff for a while now and I think I'm pretty good at it. Check out my work - it's really cool and innovative! I love making things user-friendly and I'm always thinking outside the box. Let's work together!";

      const improvedCopy = "Welcome to my design portfolio. I'm Alex Johnson, a Senior UX Designer and Product Strategist dedicated to crafting meaningful digital experiences. My work bridges the gap between user needs and business goals through research-driven design and strategic thinking. With expertise in design systems and user-centered methodologies, I create solutions that are both innovative and accessible. I believe great design is invisible—it simply works. Let's explore how thoughtful design can transform your digital presence.";

      // Mock draft generation (poor quality)
      (route as any).mockResolvedValueOnce({
        data: {
          choices: [{
            message: { content: draftCopy }
          }],
          usage: { total_tokens: 120 }
        }
      });

      // Mock critique with high risk score
      (route as any).mockResolvedValueOnce({
        data: {
          choices: [{
            message: {
              content: JSON.stringify({
                risk_score: 0.45,
                issues: [
                  'Too casual and informal for professional portfolio',
                  'Lacks sophistication expected from "modern" and "innovative" style',
                  'Generic phrases like "pretty good at it" undermine expertise',
                  'Missing strategic positioning'
                ],
                suggestions: [
                  'Use more professional language',
                  'Emphasize expertise and unique value',
                  'Align tone with senior-level positioning',
                  'Remove colloquialisms'
                ],
                overall_assessment: 'Significant tone drift detected. Copy is too casual and doesn\'t match the professional, innovative style requested.'
              })
            }
          }],
          usage: { total_tokens: 100 }
        }
      });

      // Mock rewrite
      (route as any).mockResolvedValueOnce({
        data: {
          choices: [{
            message: { content: improvedCopy }
          }],
          usage: { total_tokens: 140 }
        }
      });

      // Mock database
      const mockSupabase = {
        from: vi.fn(() => ({
          insert: vi.fn(() => ({
            select: vi.fn(() => ({
              single: vi.fn().mockResolvedValue({ data: {}, error: null })
            }))
          }))
        }))
      };
      (createClient as any).mockReturnValue(mockSupabase);

      const state: State = {
        jobId: 'test-job-123',
        strategistOutputId: 1,
        wizardData: mockWizardData,
        strategistOutput: mockStrategistOutput,
        currentSection: 'About',
        sectionCopies: {},
        error: null
      };

      const result = await copywriterNode(state);

      // Verify rewrite occurred
      expect(result.sectionCopies?.About).toBeDefined();
      expect(result.sectionCopies!.About.rewriteRequired).toBe(true);
      expect(result.sectionCopies!.About.draft).toBe(draftCopy);
      expect(result.sectionCopies!.About.final).toBe(improvedCopy);
      expect(result.sectionCopies!.About.critique.risk_score).toBe(0.45);

      // Verify 3 LLM calls (draft + critique + rewrite)
      expect(route).toHaveBeenCalledTimes(3);

      // Verify the rewrite call included critique feedback
      expect(route).toHaveBeenNthCalledWith(3,
        expect.objectContaining({
          messages: expect.arrayContaining([
            expect.objectContaining({
              role: 'user',
              content: expect.stringContaining('Too casual and informal')
            })
          ])
        }),
        expect.any(Object)
      );
    });

    it('should only rewrite once even with high risk score', async () => {
      const { route } = await import('@apex-portfolio/shared');
      const { createClient } = await import('@supabase/supabase-js');
      
      // Mock database
      (createClient as any).mockReturnValue({
        from: vi.fn(() => ({
          insert: vi.fn(() => ({
            select: vi.fn(() => ({
              single: vi.fn().mockResolvedValue({ data: {}, error: null })
            }))
          }))
        }))
      });

      // Mock poor draft
      (route as any).mockResolvedValueOnce({
        data: {
          choices: [{
            message: { content: 'Poor quality draft' }
          }],
          usage: { total_tokens: 50 }
        }
      });

      // Mock high risk critique
      (route as any).mockResolvedValueOnce({
        data: {
          choices: [{
            message: {
              content: JSON.stringify({
                risk_score: 0.75,
                issues: ['Major tone issues'],
                suggestions: ['Complete rewrite needed'],
                overall_assessment: 'Poor quality'
              })
            }
          }],
          usage: { total_tokens: 50 }
        }
      });

      // Mock rewrite
      (route as any).mockResolvedValueOnce({
        data: {
          choices: [{
            message: { content: 'Improved copy after single rewrite' }
          }],
          usage: { total_tokens: 60 }
        }
      });

      const state: State = {
        jobId: 'test-job-123',
        strategistOutputId: 1,
        wizardData: mockWizardData,
        strategistOutput: mockStrategistOutput,
        currentSection: 'Portfolio',
        sectionCopies: {},
        error: null
      };

      await copywriterNode(state);

      // Should only call route 3 times (no second rewrite)
      expect(route).toHaveBeenCalledTimes(3);
    });
  });

  describe('error handling', () => {
    it('should handle missing required data', async () => {
      const state: State = {
        jobId: 'test-job-123',
        strategistOutputId: 1,
        wizardData: null, // Missing wizard data
        strategistOutput: mockStrategistOutput,
        currentSection: 'Home',
        sectionCopies: {},
        error: null
      };

      const result = await copywriterNode(state);

      expect(result.error).toBe('Missing required data in state');
      expect(result.sectionCopies).toBeUndefined();
    });

    it('should handle missing section', async () => {
      const state: State = {
        jobId: 'test-job-123',
        strategistOutputId: 1,
        wizardData: mockWizardData,
        strategistOutput: mockStrategistOutput,
        currentSection: null, // No section specified
        sectionCopies: {},
        error: null
      };

      const result = await copywriterNode(state);

      expect(result.error).toBe('No section specified for copywriting');
    });

    it('should handle API failures', async () => {
      const { route } = await import('@apex-portfolio/shared');
      
      // Mock API failure
      (route as any).mockRejectedValue(new Error('API rate limit exceeded'));

      const state: State = {
        jobId: 'test-job-123',
        strategistOutputId: 1,
        wizardData: mockWizardData,
        strategistOutput: mockStrategistOutput,
        currentSection: 'Contact',
        sectionCopies: {},
        error: null
      };

      const result = await copywriterNode(state);

      expect(result.error).toBe('API rate limit exceeded');
    });
  });
});

describe('processAllSections', () => {
  it('should process all sections sequentially', async () => {
    const { route } = await import('@apex-portfolio/shared');
    const { createClient } = await import('@supabase/supabase-js');
    
    // Mock successful responses for all sections
    const sections = ['Home', 'About', 'Contact'];
    
    // Mock database
    (createClient as any).mockReturnValue({
      from: vi.fn(() => ({
        insert: vi.fn(() => ({
          select: vi.fn(() => ({
            single: vi.fn().mockResolvedValue({ data: {}, error: null })
          }))
        }))
      }))
    });

    // Mock LLM responses for each section (2 calls per section)
    sections.forEach((section) => {
      // Draft
      (route as any).mockResolvedValueOnce({
        data: {
          choices: [{
            message: { content: `${section} section copy` }
          }],
          usage: { total_tokens: 100 }
        }
      });

      // Critique (low risk)
      (route as any).mockResolvedValueOnce({
        data: {
          choices: [{
            message: {
              content: JSON.stringify({
                risk_score: 0.10,
                issues: [],
                suggestions: [],
                overall_assessment: 'Good'
              })
            }
          }],
          usage: { total_tokens: 50 }
        }
      });
    });

    const initialState: State = {
      jobId: 'test-job-123',
      strategistOutputId: 1,
      wizardData: {
        name: 'Test User',
        headline: 'Test Headline',
        style_adjectives: ['test'],
        gpt_response: {}
      },
      strategistOutput: {
        sections,
        seo_keywords: ['test']
      },
      currentSection: null,
      sectionCopies: {},
      error: null
    };

    const finalState = await processAllSections(initialState);

    // Verify all sections were processed
    expect(Object.keys(finalState.sectionCopies)).toHaveLength(3);
    expect(finalState.sectionCopies.Home).toBeDefined();
    expect(finalState.sectionCopies.About).toBeDefined();
    expect(finalState.sectionCopies.Contact).toBeDefined();
    expect(finalState.error).toBeNull();

    // Verify correct number of LLM calls (2 per section)
    expect(route).toHaveBeenCalledTimes(6);
  });

  it('should stop processing on error', async () => {
    const { route } = await import('@apex-portfolio/shared');
    const { createClient } = await import('@supabase/supabase-js');
    
    // Mock database
    (createClient as any).mockReturnValue({
      from: vi.fn(() => ({
        insert: vi.fn(() => ({
          select: vi.fn(() => ({
            single: vi.fn().mockResolvedValue({ data: {}, error: null })
          }))
        }))
      }))
    });

    // Mock success for first section
    (route as any).mockResolvedValueOnce({
      data: {
        choices: [{
          message: { content: 'Home copy' }
        }],
        usage: { total_tokens: 100 }
      }
    });

    (route as any).mockResolvedValueOnce({
      data: {
        choices: [{
          message: {
            content: JSON.stringify({
              risk_score: 0.10,
              issues: [],
              suggestions: [],
              overall_assessment: 'Good'
            })
          }
        }],
        usage: { total_tokens: 50 }
      }
    });

    // Mock failure for second section
    (route as any).mockRejectedValue(new Error('API error'));

    const initialState: State = {
      jobId: 'test-job-123',
      strategistOutputId: 1,
      wizardData: {
        name: 'Test User',
        headline: 'Test Headline',
        style_adjectives: ['test'],
        gpt_response: {}
      },
      strategistOutput: {
        sections: ['Home', 'About', 'Contact'],
        seo_keywords: ['test']
      },
      currentSection: null,
      sectionCopies: {},
      error: null
    };

    const finalState = await processAllSections(initialState);

    // Should have processed only the first section
    expect(Object.keys(finalState.sectionCopies)).toHaveLength(1);
    expect(finalState.sectionCopies.Home).toBeDefined();
    expect(finalState.sectionCopies.About).toBeUndefined();
    expect(finalState.error).toBe('API error');
  });
});

describe('fetchStrategistOutput', () => {
  it('should fetch strategist output with wizard data', async () => {
    const { createClient } = await import('@supabase/supabase-js');
    
    const mockData = {
      id: 42,
      sections: ['Home', 'About'],
      seo_keywords: ['keyword1', 'keyword2'],
      wizard_inputs: {
        name: 'Test User',
        headline: 'Test Headline',
        style_adjectives: ['modern'],
        gpt_response: { bio: 'Test bio' }
      }
    };

    const mockSupabase = {
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            order: vi.fn(() => ({
              limit: vi.fn(() => ({
                single: vi.fn().mockResolvedValue({
                  data: mockData,
                  error: null
                })
              }))
            }))
          }))
        }))
      }))
    };
    (createClient as any).mockReturnValue(mockSupabase);

    const result = await fetchStrategistOutput('test-job-123');

    expect(result.id).toBe(42);
    expect(result.output.sections).toEqual(['Home', 'About']);
    expect(result.wizardData.name).toBe('Test User');
    
    // Verify the join query
    expect(mockSupabase.from).toHaveBeenCalledWith('strategist_outputs');
    expect(mockSupabase.from().select).toHaveBeenCalledWith(expect.stringContaining('wizard_inputs!inner'));
  });
});
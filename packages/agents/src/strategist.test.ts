import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { strategistNode, StrategistState, fetchWizardData, runStrategistAnalysis } from './strategist';
import type { State } from './strategist';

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
          single: vi.fn()
        }))
      }))
    }))
  }))
}));

vi.mock('@apex-portfolio/shared', () => ({
  route: vi.fn()
}));

describe('strategistNode', () => {
  const mockWizardData = {
    name: 'Jane Smith',
    headline: 'Senior Full Stack Developer & Tech Lead',
    bio_length: 'medium',
    style_adjectives: ['modern', 'professional', 'innovative'],
    gpt_response: {
      bio: 'Experienced developer with a passion for building scalable applications',
      specialties: ['React', 'Node.js', 'AWS', 'TypeScript'],
      keywords: ['full-stack', 'developer', 'tech-lead']
    }
  };

  const mockStrategistResponse = {
    sections: [
      'Home',
      'About',
      'Portfolio',
      'Skills & Technologies',
      'Experience',
      'Projects',
      'Blog',
      'Testimonials',
      'Contact'
    ],
    seo_keywords: [
      'senior full stack developer',
      'tech lead jane smith',
      'react developer portfolio',
      'node.js expert',
      'aws cloud architect',
      'typescript specialist',
      'scalable web applications',
      'technical leadership',
      'software engineering portfolio',
      'innovative tech solutions'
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

  describe('happy path', () => {
    it('should successfully generate site map and SEO keywords', async () => {
      const { route } = await import('@apex-portfolio/shared');
      const { createClient } = await import('@supabase/supabase-js');
      
      // Mock successful OpenRouter response
      (route as any).mockResolvedValue({
        data: {
          model: 'anthropic/claude-3-opus',
          choices: [{
            message: {
              content: JSON.stringify(mockStrategistResponse)
            }
          }],
          usage: {
            prompt_tokens: 150,
            completion_tokens: 120,
            total_tokens: 270
          }
        }
      });

      // Mock successful database insert
      const mockSupabase = {
        from: vi.fn(() => ({
          insert: vi.fn(() => ({
            select: vi.fn(() => ({
              single: vi.fn().mockResolvedValue({
                data: {
                  id: 1,
                  job_id: 'test-job-123',
                  sections: mockStrategistResponse.sections,
                  seo_keywords: mockStrategistResponse.seo_keywords
                },
                error: null
              })
            }))
          }))
        }))
      };
      (createClient as any).mockReturnValue(mockSupabase);

      // Create initial state
      const state: State = {
        jobId: 'test-job-123',
        wizardInputId: 42,
        wizardData: mockWizardData,
        strategistOutput: null,
        error: null,
        retryCount: 0
      };

      // Run the node
      const result = await strategistNode(state);

      // Verify the output
      expect(result.strategistOutput).toEqual(mockStrategistResponse);
      expect(result.error).toBeNull();

      // Verify OpenRouter was called with correct parameters
      expect(route).toHaveBeenCalledWith(
        expect.objectContaining({
          messages: expect.arrayContaining([
            expect.objectContaining({ role: 'system' }),
            expect.objectContaining({ role: 'user' })
          ]),
          temperature: 0.7,
          max_tokens: 1000,
          response_format: { type: 'json_object' }
        }),
        expect.objectContaining({
          role: 'strategist',
          modelHint: 'anthropic/claude-3-opus',
          maxRetries: 3
        })
      );

      // Verify database insert
      expect(mockSupabase.from).toHaveBeenCalledWith('strategist_outputs');
      expect(mockSupabase.from().insert).toHaveBeenCalledWith([
        expect.objectContaining({
          job_id: 'test-job-123',
          wizard_input_id: 42,
          sections: mockStrategistResponse.sections,
          seo_keywords: mockStrategistResponse.seo_keywords,
          model_used: 'anthropic/claude-3-opus',
          retry_count: 0
        })
      ]);
    });
  });

  describe('error handling and retries', () => {
    it('should retry on model failure', async () => {
      const { route } = await import('@apex-portfolio/shared');
      const { createClient } = await import('@supabase/supabase-js');
      
      // Mock failed OpenRouter response
      (route as any).mockRejectedValue(new Error('Model timeout'));

      // Mock database for error logging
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
        wizardInputId: 42,
        wizardData: mockWizardData,
        strategistOutput: null,
        error: null,
        retryCount: 0
      };

      const result = await strategistNode(state);

      // Should return error and increment retry count
      expect(result.error).toBe('Model timeout');
      expect(result.retryCount).toBe(1);
      expect(result.strategistOutput).toBeUndefined();

      // Verify error was logged to database
      expect(mockSupabase.from).toHaveBeenCalledWith('strategist_outputs');
      expect(mockSupabase.from().insert).toHaveBeenCalledWith([
        expect.objectContaining({
          error_message: 'Model timeout',
          retry_count: 1
        })
      ]);
    });

    it('should fail permanently after max retries', async () => {
      const { route } = await import('@apex-portfolio/shared');
      
      // Mock persistent failure
      (route as any).mockRejectedValue(new Error('Persistent error'));

      const state: State = {
        jobId: 'test-job-123',
        wizardInputId: 42,
        wizardData: mockWizardData,
        strategistOutput: null,
        error: 'Previous error',
        retryCount: 3 // Already at max retries
      };

      const result = await strategistNode(state);

      // Should fail permanently
      expect(result.error).toContain('Failed after 3 retries');
      expect(result.strategistOutput).toBeNull();
    });

    it('should handle invalid model response', async () => {
      const { route } = await import('@apex-portfolio/shared');
      
      // Mock invalid response (missing required fields)
      (route as any).mockResolvedValue({
        data: {
          choices: [{
            message: {
              content: JSON.stringify({
                sections: ['Home'], // Valid
                // Missing seo_keywords
              })
            }
          }]
        }
      });

      const state: State = {
        jobId: 'test-job-123',
        wizardInputId: 42,
        wizardData: mockWizardData,
        strategistOutput: null,
        error: null,
        retryCount: 0
      };

      const result = await strategistNode(state);

      // Should return validation error
      expect(result.error).toBeDefined();
      expect(result.error).toContain('Required');
      expect(result.retryCount).toBe(1);
    });

    it('should handle missing wizard data', async () => {
      const state: State = {
        jobId: 'test-job-123',
        wizardInputId: null,
        wizardData: null, // Missing data
        strategistOutput: null,
        error: null,
        retryCount: 0
      };

      const result = await strategistNode(state);

      expect(result.error).toBe('Missing wizard data in state');
      expect(result.retryCount).toBe(1);
    });
  });
});

describe('fetchWizardData', () => {
  it('should fetch wizard data from Supabase', async () => {
    const { createClient } = await import('@supabase/supabase-js');
    
    const mockWizardRecord = {
      id: 42,
      job_id: 'test-job-123',
      name: 'Jane Smith',
      headline: 'Senior Developer',
      bio_length: 'medium',
      style_adjectives: ['modern', 'clean'],
      gpt_response: { bio: 'Test bio' }
    };

    const mockSupabase = {
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            single: vi.fn().mockResolvedValue({
              data: mockWizardRecord,
              error: null
            })
          }))
        }))
      }))
    };
    (createClient as any).mockReturnValue(mockSupabase);

    const result = await fetchWizardData('test-job-123');

    expect(result).toEqual({
      id: 42,
      name: 'Jane Smith',
      headline: 'Senior Developer',
      bio_length: 'medium',
      style_adjectives: ['modern', 'clean'],
      gpt_response: { bio: 'Test bio' }
    });

    expect(mockSupabase.from).toHaveBeenCalledWith('wizard_inputs');
  });

  it('should throw error when wizard data not found', async () => {
    const { createClient } = await import('@supabase/supabase-js');
    
    const mockSupabase = {
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            single: vi.fn().mockResolvedValue({
              data: null,
              error: { message: 'Not found' }
            })
          }))
        }))
      }))
    };
    (createClient as any).mockReturnValue(mockSupabase);

    await expect(fetchWizardData('invalid-job-id')).rejects.toThrow('Failed to fetch wizard data: Not found');
  });
});

describe('runStrategistAnalysis', () => {
  it('should run complete analysis workflow', async () => {
    const { route } = await import('@apex-portfolio/shared');
    const { createClient } = await import('@supabase/supabase-js');
    
    // Mock wizard data fetch
    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === 'wizard_inputs') {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn().mockResolvedValue({
                  data: {
                    id: 42,
                    name: 'Test User',
                    headline: 'Developer',
                    bio_length: 'short',
                    style_adjectives: ['minimal'],
                    gpt_response: {}
                  },
                  error: null
                })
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
      })
    };
    (createClient as any).mockReturnValue(mockSupabase);

    // Mock successful strategist response
    (route as any).mockResolvedValue({
      data: {
        model: 'anthropic/claude-3-opus',
        choices: [{
          message: {
            content: JSON.stringify({
              sections: ['Home', 'About', 'Contact'],
              seo_keywords: ['developer', 'portfolio', 'test']
            })
          }
        }]
      }
    });

    const result = await runStrategistAnalysis('test-job-123');

    expect(result).toEqual({
      sections: ['Home', 'About', 'Contact'],
      seo_keywords: ['developer', 'portfolio', 'test']
    });
  });

  it('should handle retries in the workflow', async () => {
    const { route } = await import('@apex-portfolio/shared');
    const { createClient } = await import('@supabase/supabase-js');
    
    // Mock wizard data fetch
    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === 'wizard_inputs') {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                single: vi.fn().mockResolvedValue({
                  data: {
                    id: 42,
                    name: 'Test User',
                    headline: 'Developer',
                    bio_length: 'short',
                    style_adjectives: ['minimal'],
                    gpt_response: {}
                  },
                  error: null
                })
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
      })
    };
    (createClient as any).mockReturnValue(mockSupabase);

    // Mock failure then success
    (route as any)
      .mockRejectedValueOnce(new Error('Temporary failure'))
      .mockResolvedValueOnce({
        data: {
          choices: [{
            message: {
              content: JSON.stringify({
                sections: ['Home', 'About'],
                seo_keywords: ['test', 'portfolio']
              })
            }
          }]
        }
      });

    const result = await runStrategistAnalysis('test-job-123');

    expect(result).toEqual({
      sections: ['Home', 'About'],
      seo_keywords: ['test', 'portfolio']
    });

    // Should have been called twice (initial + retry)
    expect(route).toHaveBeenCalledTimes(2);
  });
});
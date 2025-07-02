import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { POST, GET } from './route';
import { NextRequest } from 'next/server';

// Mock Supabase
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
          eq: vi.fn(() => ({
            order: vi.fn(() => ({
              limit: vi.fn(() => ({
                single: vi.fn()
              }))
            }))
          })),
          single: vi.fn()
        }))
      }))
    }))
  }))
}));

// Mock axios
vi.mock('axios', () => ({
  default: {
    post: vi.fn(),
    isAxiosError: vi.fn()
  }
}));

// Mock crypto.randomUUID
global.crypto = {
  randomUUID: vi.fn(() => 'test-job-id-1234')
} as any;

describe('/api/wizard', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetAllMocks();
    process.env = { ...originalEnv };
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
    process.env.SUPABASE_SERVICE_KEY = 'test-service-key';
    process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com';
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('POST', () => {
    const createRequest = (body: any) => {
      return new NextRequest('http://localhost:3000/api/wizard', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body)
      });
    };

    const mockPromptData = {
      name: 'portfolio_wizard',
      version: '1.0',
      content: 'Generate portfolio for {name}, {headline}, {bio_length}, {style_adjectives}',
      system_prompt: 'You are a portfolio designer',
      variables: ['name', 'headline', 'bio_length', 'style_adjectives'],
      is_active: true
    };

    const mockGPTResponse = {
      bio: 'A compelling bio text',
      tagline: 'Innovative Developer',
      specialties: ['React', 'Node.js', 'TypeScript'],
      color_scheme: {
        primary: '#3B82F6',
        secondary: '#10B981',
        accent: '#F59E0B'
      },
      tone: 'professional',
      keywords: ['developer', 'full-stack', 'innovative']
    };

    it('should create wizard configuration successfully', async () => {
      const { createClient } = await import('@supabase/supabase-js');
      const axios = (await import('axios')).default;
      
      const mockSupabase = {
        from: vi.fn().mockImplementation((table: string) => {
          if (table === 'prompts') {
            return {
              select: vi.fn(() => ({
                eq: vi.fn(() => ({
                  eq: vi.fn(() => ({
                    order: vi.fn(() => ({
                      limit: vi.fn(() => ({
                        single: vi.fn().mockResolvedValue({
                          data: mockPromptData,
                          error: null
                        })
                      }))
                    }))
                  }))
                }))
              }))
            };
          } else if (table === 'wizard_inputs') {
            return {
              insert: vi.fn(() => ({
                select: vi.fn(() => ({
                  single: vi.fn().mockResolvedValue({
                    data: {
                      id: 1,
                      job_id: 'test-job-id-1234',
                      name: 'John Doe',
                      headline: 'Full Stack Developer',
                      bio_length: 'medium',
                      style_adjectives: ['modern', 'professional'],
                      prompt_version: '1.0',
                      gpt_response: mockGPTResponse,
                      created_at: new Date().toISOString(),
                      updated_at: new Date().toISOString()
                    },
                    error: null
                  })
                }))
              }))
            };
          }
        })
      };

      (createClient as any).mockReturnValue(mockSupabase);
      
      (axios.post as any).mockResolvedValue({
        data: {
          choices: [{
            message: {
              content: JSON.stringify(mockGPTResponse)
            }
          }]
        }
      });

      const request = createRequest({
        name: 'John Doe',
        headline: 'Full Stack Developer',
        bio_length: 'medium',
        style_adjectives: ['modern', 'professional']
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.job_id).toBe('test-job-id-1234');
      expect(data.status).toBe('success');
      expect(data.data.gpt_response).toEqual(mockGPTResponse);
      
      // Verify GPT-4o was called
      expect(axios.post).toHaveBeenCalledWith(
        'https://openrouter.ai/api/v1/chat/completions',
        expect.objectContaining({
          model: 'openai/gpt-4o',
          messages: expect.any(Array),
          temperature: 0.7,
          max_tokens: 1000,
          response_format: { type: 'json_object' }
        }),
        expect.objectContaining({
          headers: expect.objectContaining({
            'Authorization': 'Bearer test-openrouter-key'
          })
        })
      );
    });

    it('should handle validation errors', async () => {
      const request = createRequest({
        name: '', // Invalid: empty name
        headline: 'Developer',
        bio_length: 'invalid', // Invalid: not in enum
        style_adjectives: [] // Invalid: empty array
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toBe('Validation error');
      expect(data.details).toBeDefined();
    });

    it('should handle missing OPENROUTER_API_KEY', async () => {
      delete process.env.OPENROUTER_API_KEY;

      const { createClient } = await import('@supabase/supabase-js');
      
      (createClient as any).mockReturnValue({
        from: vi.fn(() => ({
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              eq: vi.fn(() => ({
                order: vi.fn(() => ({
                  limit: vi.fn(() => ({
                    single: vi.fn().mockResolvedValue({
                      data: mockPromptData,
                      error: null
                    })
                  }))
                }))
              }))
            }))
          }))
        }))
      });

      const request = createRequest({
        name: 'John Doe',
        headline: 'Developer',
        bio_length: 'medium',
        style_adjectives: ['modern']
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(500);
      expect(data.error).toContain('OPENROUTER_API_KEY');
    });

    it('should handle GPT API errors', async () => {
      const { createClient } = await import('@supabase/supabase-js');
      const axios = (await import('axios')).default;
      
      (createClient as any).mockReturnValue({
        from: vi.fn(() => ({
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              eq: vi.fn(() => ({
                order: vi.fn(() => ({
                  limit: vi.fn(() => ({
                    single: vi.fn().mockResolvedValue({
                      data: mockPromptData,
                      error: null
                    })
                  }))
                }))
              }))
            }))
          }))
        }))
      });

      const mockError = {
        response: {
          data: {
            error: {
              message: 'Rate limit exceeded'
            }
          }
        }
      };
      
      (axios.post as any).mockRejectedValue(mockError);
      (axios.isAxiosError as any).mockReturnValue(true);

      const request = createRequest({
        name: 'John Doe',
        headline: 'Developer',
        bio_length: 'medium',
        style_adjectives: ['modern']
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(500);
      expect(data.error).toContain('Rate limit exceeded');
    });
  });

  describe('GET', () => {
    const createGetRequest = (jobId?: string) => {
      const url = jobId 
        ? `http://localhost:3000/api/wizard?job_id=${jobId}`
        : 'http://localhost:3000/api/wizard';
      
      return new NextRequest(url, {
        method: 'GET',
      });
    };

    it('should retrieve wizard configuration by job_id', async () => {
      const { createClient } = await import('@supabase/supabase-js');
      
      const mockWizardData = {
        id: 1,
        job_id: 'test-job-id-1234',
        name: 'John Doe',
        headline: 'Full Stack Developer',
        bio_length: 'medium',
        style_adjectives: ['modern', 'professional'],
        prompt_version: '1.0',
        gpt_response: {
          bio: 'A compelling bio text',
          tagline: 'Innovative Developer',
          specialties: ['React', 'Node.js'],
          color_scheme: {
            primary: '#3B82F6',
            secondary: '#10B981',
            accent: '#F59E0B'
          },
          tone: 'professional',
          keywords: ['developer', 'full-stack']
        },
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      (createClient as any).mockReturnValue({
        from: vi.fn(() => ({
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              single: vi.fn().mockResolvedValue({
                data: mockWizardData,
                error: null
              })
            }))
          }))
        }))
      });

      const request = createGetRequest('test-job-id-1234');
      const response = await GET(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.status).toBe('success');
      expect(data.data).toEqual(mockWizardData);
    });

    it('should return 400 for missing job_id', async () => {
      const request = createGetRequest();
      const response = await GET(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toBe('job_id parameter is required');
    });

    it('should return 400 for invalid job_id format', async () => {
      const request = createGetRequest('invalid-uuid');
      const response = await GET(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toBe('Invalid job_id format');
    });

    it('should return 404 when wizard not found', async () => {
      const { createClient } = await import('@supabase/supabase-js');
      
      (createClient as any).mockReturnValue({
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
      });

      const request = createGetRequest('00000000-0000-0000-0000-000000000000');
      const response = await GET(request);
      const data = await response.json();

      expect(response.status).toBe(404);
      expect(data.error).toBe('Wizard configuration not found');
    });
  });
});
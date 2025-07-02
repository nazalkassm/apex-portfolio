import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import axios from 'axios';
import { OpenRouterClient, route } from './router';

// Mock axios
vi.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('OpenRouterClient', () => {
  let client: OpenRouterClient;
  const originalEnv = process.env;

  beforeEach(() => {
    // Reset environment variables
    process.env = {
      ...originalEnv,
      OPENROUTER_API_KEY: 'test-api-key',
      OPENROUTER_MODE: 'auto',
      OPENROUTER_BASE_URL: 'https://openrouter.ai/api/v1',
      OPENROUTER_TIMEOUT: '30000',
    };

    // Clear all mocks
    vi.clearAllMocks();
    
    // Reset axios mock
    mockedAxios.isAxiosError = axios.isAxiosError;
    
    // Create new client instance
    client = new OpenRouterClient();
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  describe('constructor', () => {
    test('should throw error if API key is missing', () => {
      delete process.env.OPENROUTER_API_KEY;
      expect(() => new OpenRouterClient()).toThrow('OPENROUTER_API_KEY environment variable is required');
    });

    test('should use default values when env vars are not set', () => {
      process.env.OPENROUTER_API_KEY = 'test-key';
      delete process.env.OPENROUTER_MODE;
      delete process.env.OPENROUTER_BASE_URL;
      delete process.env.OPENROUTER_TIMEOUT;
      
      const client = new OpenRouterClient();
      expect(client).toBeDefined();
    });
  });

  describe('route', () => {
    const mockResponse = {
      data: {
        id: 'test-id',
        model: 'openai/gpt-4o',
        choices: [{
          message: { role: 'assistant', content: 'Test response' },
          finish_reason: 'stop',
        }],
        usage: {
          prompt_tokens: 10,
          completion_tokens: 20,
          total_tokens: 30,
        },
      },
      status: 200,
      statusText: 'OK',
      headers: {},
      config: {},
    };

    test('should route with auto mode when no override provided', async () => {
      mockedAxios.mockResolvedValueOnce(mockResponse);

      const payload = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      const response = await client.route(payload);

      expect(mockedAxios).toHaveBeenCalledWith({
        method: 'POST',
        url: 'https://openrouter.ai/api/v1/chat/completions',
        headers: expect.objectContaining({
          'Authorization': 'Bearer test-api-key',
          'Content-Type': 'application/json',
        }),
        data: expect.not.objectContaining({ model: expect.any(String) }),
        timeout: 30000,
      });

      expect(response.data).toEqual(mockResponse.data);
    });

    test('should use model hint when provided', async () => {
      mockedAxios.mockResolvedValueOnce(mockResponse);

      const payload = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      await client.route(payload, { modelHint: 'anthropic/claude-3-opus' });

      expect(mockedAxios).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ model: 'anthropic/claude-3-opus' }),
        })
      );
    });

    test('should use agent override for strategist role', async () => {
      mockedAxios.mockResolvedValueOnce(mockResponse);

      const payload = {
        messages: [{ role: 'user', content: 'Strategy question' }],
      };

      await client.route(payload, {
        role: 'strategist',
        agentOverride: 'anthropic/claude-3-opus',
      });

      expect(mockedAxios).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ model: 'anthropic/claude-3-opus' }),
        })
      );
    });

    test('should ignore agent override for non-strategist roles', async () => {
      mockedAxios.mockResolvedValueOnce(mockResponse);

      const payload = {
        messages: [{ role: 'user', content: 'Analysis question' }],
      };

      await client.route(payload, {
        role: 'analyzer',
        agentOverride: 'some-other-model',
      });

      expect(mockedAxios).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.not.objectContaining({ model: 'some-other-model' }),
        })
      );
    });

    test('should handle timeout and fallback to next model', async () => {
      // First call times out
      const timeoutError = new Error('timeout');
      (timeoutError as any).code = 'ECONNABORTED';
      mockedAxios.mockRejectedValueOnce(timeoutError);

      // Second call succeeds with fallback model
      const fallbackResponse = {
        ...mockResponse,
        data: { ...mockResponse.data, model: 'openai/gpt-4o' },
      };
      mockedAxios.mockResolvedValueOnce(fallbackResponse);

      const payload = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      const response = await client.route(payload, {
        modelHint: 'anthropic/claude-3-opus',
        maxRetries: 2,
      });

      // Should be called twice
      expect(mockedAxios).toHaveBeenCalledTimes(2);
      
      // First call with original model
      expect(mockedAxios).toHaveBeenNthCalledWith(1,
        expect.objectContaining({
          data: expect.objectContaining({ model: 'anthropic/claude-3-opus' }),
        })
      );

      // Second call with fallback model
      expect(mockedAxios).toHaveBeenNthCalledWith(2,
        expect.objectContaining({
          data: expect.objectContaining({ model: 'openai/gpt-4o' }),
        })
      );

      expect(response.data.model).toBe('openai/gpt-4o');
    });

    test('should handle 504 Gateway Timeout and fallback', async () => {
      // First call returns 504
      const gatewayError = {
        isAxiosError: true,
        response: { status: 504 },
      };
      mockedAxios.mockRejectedValueOnce(gatewayError);
      
      // Mock isAxiosError to return true for our error
      mockedAxios.isAxiosError = (error: any) => error.isAxiosError === true;

      // Second call succeeds
      mockedAxios.mockResolvedValueOnce(mockResponse);

      const payload = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      const response = await client.route(payload, {
        modelHint: 'anthropic/claude-3-opus',
      });

      expect(mockedAxios).toHaveBeenCalledTimes(2);
      expect(response.data).toEqual(mockResponse.data);
    });

    test('should retry on 5xx errors with exponential backoff', async () => {
      vi.useFakeTimers();

      // First two calls fail with 500
      const serverError = {
        isAxiosError: true,
        response: { status: 500 },
      };
      mockedAxios.mockRejectedValueOnce(serverError);
      mockedAxios.mockRejectedValueOnce(serverError);
      
      // Mock isAxiosError
      mockedAxios.isAxiosError = (error: any) => error.isAxiosError === true;

      // Third call succeeds
      mockedAxios.mockResolvedValueOnce(mockResponse);

      const payload = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      const routePromise = client.route(payload, { maxRetries: 3 });

      // Fast-forward through delays
      await vi.advanceTimersByTimeAsync(1000); // First retry delay
      await vi.advanceTimersByTimeAsync(2000); // Second retry delay

      const response = await routePromise;

      expect(mockedAxios).toHaveBeenCalledTimes(3);
      expect(response.data).toEqual(mockResponse.data);

      vi.useRealTimers();
    });

    test('should throw error after exhausting retries', async () => {
      const serverError = {
        isAxiosError: true,
        response: { status: 500 },
        message: 'Internal Server Error',
      };
      
      mockedAxios.mockRejectedValue(serverError);
      mockedAxios.isAxiosError = (error: any) => error.isAxiosError === true;

      const payload = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      await expect(client.route(payload, { maxRetries: 2 }))
        .rejects.toThrow();

      expect(mockedAxios).toHaveBeenCalledTimes(2);
    });

    test('should set role-based defaults', async () => {
      mockedAxios.mockResolvedValue(mockResponse);

      // Test strategist role
      await client.route({}, { role: 'strategist' });
      expect(mockedAxios).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ model: 'anthropic/claude-3-opus' }),
        })
      );

      // Test analyzer role
      await client.route({}, { role: 'analyzer' });
      expect(mockedAxios).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ model: 'openai/gpt-4o' }),
        })
      );

      // Test summarizer role
      await client.route({}, { role: 'summarizer' });
      expect(mockedAxios).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ model: 'anthropic/claude-3-sonnet' }),
        })
      );
    });
  });

  describe('isFeatureSupported', () => {
    test('should correctly identify supported features', () => {
      expect(client.isFeatureSupported('openai/gpt-4o', 'function_calling')).toBe(true);
      expect(client.isFeatureSupported('openai/gpt-4o', 'vision')).toBe(true);
      expect(client.isFeatureSupported('openai/gpt-4o', 'streaming')).toBe(true);
      
      expect(client.isFeatureSupported('some-random-model', 'function_calling')).toBe(false);
      expect(client.isFeatureSupported('openai/gpt-4o', 'unknown-feature')).toBe(false);
    });
  });

  describe('route function', () => {
    test('should use singleton instance', async () => {
      mockedAxios.mockResolvedValueOnce(mockResponse);

      const payload = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      const response = await route(payload);

      expect(mockedAxios).toHaveBeenCalled();
      expect(response.data).toEqual(mockResponse.data);
    });
  });
});

describe('Latency spike simulation', () => {
  let client: OpenRouterClient;

  beforeEach(() => {
    process.env = {
      OPENROUTER_API_KEY: 'test-api-key',
      OPENROUTER_MODE: 'auto',
      OPENROUTER_TIMEOUT: '1000', // 1 second timeout for testing
    };

    vi.clearAllMocks();
    mockedAxios.isAxiosError = axios.isAxiosError;
    client = new OpenRouterClient();
  });

  test('should fallback from Opus 4 to GPT-4o when latency > 1s', async () => {
    vi.useFakeTimers();

    // First request to Opus times out after 1s
    const timeoutError = new Error('timeout');
    (timeoutError as any).code = 'ECONNABORTED';
    mockedAxios.mockRejectedValueOnce(timeoutError);

    // Second request to GPT-4o succeeds quickly
    const gpt4Response = {
      data: {
        id: 'test-id',
        model: 'openai/gpt-4o',
        choices: [{
          message: { role: 'assistant', content: 'Fast response from GPT-4o' },
          finish_reason: 'stop',
        }],
      },
      status: 200,
      statusText: 'OK',
      headers: {},
      config: {},
    };
    mockedAxios.mockResolvedValueOnce(gpt4Response);

    const payload = {
      messages: [{ role: 'user', content: 'Complex query' }],
    };

    // Start with Opus hint
    const routePromise = client.route(payload, {
      modelHint: 'anthropic/claude-3-opus',
      timeout: 1000, // 1 second timeout
    });

    // Advance timers to trigger timeout
    await vi.advanceTimersByTimeAsync(1100);

    const response = await routePromise;

    // Verify fallback occurred
    expect(mockedAxios).toHaveBeenCalledTimes(2);
    
    // First attempt with Opus
    expect(mockedAxios).toHaveBeenNthCalledWith(1,
      expect.objectContaining({
        data: expect.objectContaining({ model: 'anthropic/claude-3-opus' }),
        timeout: 1000,
      })
    );

    // Second attempt with GPT-4o
    expect(mockedAxios).toHaveBeenNthCalledWith(2,
      expect.objectContaining({
        data: expect.objectContaining({ model: 'openai/gpt-4o' }),
        timeout: 1000,
      })
    );

    expect(response.data.model).toBe('openai/gpt-4o');
    expect(response.data.choices[0].message.content).toContain('GPT-4o');

    vi.useRealTimers();
  });
});
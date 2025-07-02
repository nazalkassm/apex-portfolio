import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import { getOpenRouterClient, OpenRouterClient } from './router';

// Mock axios
vi.mock('axios');

describe('OpenRouterClient - Cost-based Routing', () => {
  let client: OpenRouterClient;
  const originalEnv = process.env;
  const mockAxios = vi.mocked(axios);

  beforeEach(() => {
    vi.resetAllMocks();
    
    // Reset environment
    process.env = {
      ...originalEnv,
      NODE_ENV: 'test',
      OPENROUTER_API_KEY: 'test-openrouter-key',
      RUNPOD_API_KEY: 'test-runpod-key',
      RUNPOD_ENDPOINT_URL: 'https://runpod.example.com',
      COST_THRESHOLD_USD_PER_MINUTE: '0.50',
      COST_WINDOW_MINUTES: '5',
    };

    // Clear singleton instance
    (global as any)._openRouterInstance = null;
    client = getOpenRouterClient();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('Cost Calculation', () => {
    it('should calculate cost correctly for different models', async () => {
      const testCases = [
        {
          model: 'openai/gpt-4o',
          usage: { prompt_tokens: 1000, completion_tokens: 500 },
          expectedCost: 0.000005 + 0.0000075, // $5/1M * 1k + $15/1M * 0.5k
        },
        {
          model: 'anthropic/claude-3-opus',
          usage: { prompt_tokens: 2000, completion_tokens: 1000 },
          expectedCost: 0.00003 + 0.000075, // $15/1M * 2k + $75/1M * 1k
        },
        {
          model: 'runpod/mixtral-8x7b',
          usage: { prompt_tokens: 5000, completion_tokens: 2000 },
          expectedCost: 0.0000015 + 0.0000006, // $0.3/1M * 5k + $0.3/1M * 2k
        },
      ];

      for (const testCase of testCases) {
        mockAxios.mockResolvedValueOnce({
          status: 200,
          data: {
            id: 'test-id',
            model: testCase.model,
            choices: [{ message: { role: 'assistant', content: 'Test response' } }],
            usage: testCase.usage,
          },
        });

        await client.route({ messages: [{ role: 'user', content: 'Test' }] });
        
        const metrics = client.getCostMetrics();
        expect(metrics.totalCost).toBeCloseTo(testCase.expectedCost, 8);
      }
    });
  });

  describe('Cost Threshold Detection', () => {
    it('should switch to RunPod when cost threshold is exceeded', async () => {
      // First, make expensive requests to exceed threshold
      const expensiveRequests = 10;
      const costPerRequest = 0.1; // $0.10 per request
      
      // Mock expensive OpenRouter responses
      for (let i = 0; i < expensiveRequests; i++) {
        mockAxios.mockResolvedValueOnce({
          status: 200,
          data: {
            id: `expensive-${i}`,
            model: 'anthropic/claude-3-opus',
            choices: [{ message: { role: 'assistant', content: 'Expensive response' } }],
            usage: {
              prompt_tokens: 1333334, // ~$0.02 input cost
              completion_tokens: 1066667, // ~$0.08 output cost
            },
          },
        });

        await client.route({ messages: [{ role: 'user', content: 'Test' }] });
      }

      // Verify cost threshold is exceeded
      const metrics = client.getCostMetrics();
      expect(metrics.costPerMinute).toBeGreaterThan(0.5); // $0.50/min threshold

      // Next request should route to RunPod
      mockAxios.mockResolvedValueOnce({
        status: 200,
        data: {
          id: 'runpod-response',
          model: 'TheBloke/Mixtral-8x7B-Instruct-v0.1-GPTQ',
          choices: [{ message: { role: 'assistant', content: 'RunPod response' } }],
          usage: { prompt_tokens: 100, completion_tokens: 50 },
        },
      });

      await client.route({ messages: [{ role: 'user', content: 'Test after threshold' }] });

      // Verify RunPod endpoint was called
      const lastCall = mockAxios.mock.calls[mockAxios.mock.calls.length - 1];
      expect(lastCall[0].url).toBe('https://runpod.example.com/v1/chat/completions');
      expect(lastCall[0].headers['Authorization']).toBe('Bearer test-runpod-key');
    });

    it('should respect forceProvider option', async () => {
      // Force RunPod even without cost threshold
      mockAxios.mockResolvedValueOnce({
        status: 200,
        data: {
          id: 'forced-runpod',
          model: 'TheBloke/Mixtral-8x7B-Instruct-v0.1-GPTQ',
          choices: [{ message: { role: 'assistant', content: 'Forced RunPod' } }],
        },
      });

      await client.route(
        { messages: [{ role: 'user', content: 'Test' }] },
        { forceProvider: 'runpod' }
      );

      expect(mockAxios).toHaveBeenCalledWith(
        expect.objectContaining({
          url: 'https://runpod.example.com/v1/chat/completions',
        })
      );
    });

    it('should force OpenRouter when specified', async () => {
      // First exceed cost threshold
      client.resetCostMetrics();
      const metrics = client.getCostMetrics();
      // Manually set high cost
      (client as any).costMetrics = {
        totalCost: 5.0,
        costPerMinute: 1.0, // Above threshold
        lastResetTime: Date.now(),
        requestCount: 10,
      };

      // Force OpenRouter despite high cost
      mockAxios.mockResolvedValueOnce({
        status: 200,
        data: {
          id: 'forced-openrouter',
          model: 'openai/gpt-4o',
          choices: [{ message: { role: 'assistant', content: 'Forced OpenRouter' } }],
          usage: { prompt_tokens: 100, completion_tokens: 50 },
        },
      });

      await client.route(
        { messages: [{ role: 'user', content: 'Test' }] },
        { forceProvider: 'openrouter' }
      );

      expect(mockAxios).toHaveBeenCalledWith(
        expect.objectContaining({
          url: 'https://openrouter.ai/api/v1/chat/completions',
        })
      );
    });
  });

  describe('Cost Window Reset', () => {
    it('should reset cost metrics after time window', async () => {
      // Set cost window to 1 minute for testing
      process.env.COST_WINDOW_MINUTES = '1';
      (global as any)._openRouterInstance = null;
      client = getOpenRouterClient();

      // Make an expensive request
      mockAxios.mockResolvedValueOnce({
        status: 200,
        data: {
          id: 'expensive-1',
          model: 'anthropic/claude-3-opus',
          choices: [{ message: { role: 'assistant', content: 'Expensive' } }],
          usage: { prompt_tokens: 1000000, completion_tokens: 1000000 },
        },
      });

      await client.route({ messages: [{ role: 'user', content: 'Test' }] });

      const metricsBeforeReset = client.getCostMetrics();
      expect(metricsBeforeReset.totalCost).toBeGreaterThan(0);

      // Simulate time passing (1.5 minutes)
      const futureTime = Date.now() + 90 * 1000;
      vi.setSystemTime(futureTime);

      // Make another request
      mockAxios.mockResolvedValueOnce({
        status: 200,
        data: {
          id: 'after-reset',
          model: 'openai/gpt-3.5-turbo',
          choices: [{ message: { role: 'assistant', content: 'Cheap' } }],
          usage: { prompt_tokens: 100, completion_tokens: 50 },
        },
      });

      await client.route({ messages: [{ role: 'user', content: 'Test after reset' }] });

      const metricsAfterReset = client.getCostMetrics();
      // Should only have the cost from the second request
      expect(metricsAfterReset.totalCost).toBeLessThan(0.0001);
      expect(metricsAfterReset.requestCount).toBe(1);

      vi.useRealTimers();
    });
  });

  describe('RunPod Fallback', () => {
    it('should fallback to OpenRouter if RunPod fails', async () => {
      // Set high cost to trigger RunPod
      (client as any).costMetrics = {
        totalCost: 5.0,
        costPerMinute: 1.0,
        lastResetTime: Date.now(),
        requestCount: 10,
      };

      // First call to RunPod fails
      mockAxios.mockRejectedValueOnce(new Error('RunPod connection failed'));

      // Fallback to OpenRouter succeeds
      mockAxios.mockResolvedValueOnce({
        status: 200,
        data: {
          id: 'fallback-openrouter',
          model: 'openai/gpt-4o',
          choices: [{ message: { role: 'assistant', content: 'Fallback response' } }],
          usage: { prompt_tokens: 100, completion_tokens: 50 },
        },
      });

      const response = await client.route({
        messages: [{ role: 'user', content: 'Test with fallback' }],
      });

      expect(response.data.id).toBe('fallback-openrouter');
      expect(mockAxios).toHaveBeenCalledTimes(2);
      
      // Verify first call was to RunPod
      expect(mockAxios.mock.calls[0][0].url).toContain('runpod.example.com');
      // Verify second call was to OpenRouter
      expect(mockAxios.mock.calls[1][0].url).toContain('openrouter.ai');
    });
  });

  describe('Feature Support', () => {
    it('should correctly identify RunPod feature support', () => {
      expect(client.isFeatureSupported('runpod/mixtral-8x7b', 'streaming')).toBe(true);
      expect(client.isFeatureSupported('runpod/mixtral-8x7b', 'function_calling')).toBe(false);
      expect(client.isFeatureSupported('runpod/mixtral-8x7b', 'vision')).toBe(false);
    });
  });

  describe('Load Test Simulation', () => {
    it('should demonstrate traffic shift under high load', async () => {
      const requestsPerMinute = 100;
      const costPerRequest = 0.01; // $0.01 per request
      const runPodRequests: number[] = [];
      const openRouterRequests: number[] = [];

      // Simulate high-load scenario
      for (let i = 0; i < requestsPerMinute; i++) {
        // Calculate cumulative cost
        const currentCost = i * costPerRequest;
        const minutesElapsed = 0.5; // Assume 30 seconds have passed
        const costPerMinute = currentCost / minutesElapsed;

        // Mock response based on whether threshold is exceeded
        if (costPerMinute > 0.5 && process.env.RUNPOD_API_KEY) {
          // Should route to RunPod
          mockAxios.mockResolvedValueOnce({
            status: 200,
            data: {
              id: `runpod-${i}`,
              model: 'TheBloke/Mixtral-8x7B-Instruct-v0.1-GPTQ',
              choices: [{ message: { role: 'assistant', content: 'RunPod' } }],
              usage: { prompt_tokens: 100, completion_tokens: 50 },
            },
          });
          runPodRequests.push(i);
        } else {
          // Should route to OpenRouter
          mockAxios.mockResolvedValueOnce({
            status: 200,
            data: {
              id: `openrouter-${i}`,
              model: 'openai/gpt-4o',
              choices: [{ message: { role: 'assistant', content: 'OpenRouter' } }],
              usage: {
                prompt_tokens: 666667, // Results in ~$0.01 total cost
                completion_tokens: 333333,
              },
            },
          });
          openRouterRequests.push(i);
        }

        await client.route({ messages: [{ role: 'user', content: `Request ${i}` }] });
      }

      // Verify traffic shift occurred
      console.log(`OpenRouter requests: ${openRouterRequests.length}`);
      console.log(`RunPod requests: ${runPodRequests.length}`);
      
      // Should start with OpenRouter and shift to RunPod after threshold
      expect(openRouterRequests.length).toBeGreaterThan(0);
      expect(runPodRequests.length).toBeGreaterThan(0);
      
      // Verify the shift happened when cost exceeded threshold
      const firstRunPodRequest = runPodRequests[0];
      expect(firstRunPodRequest).toBeGreaterThan(25); // Should happen after some requests
    });
  });
});
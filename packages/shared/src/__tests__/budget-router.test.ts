import { BudgetRouter, BudgetAlert, ModelConfig } from '../budget-router';
import { OpenRouterClient, OpenRouterPayload, OpenRouterResponse } from '../router';
import { AxiosResponse } from 'axios';

// Mock the OpenRouterClient
jest.mock('../router', () => {
  return {
    OpenRouterClient: jest.fn().mockImplementation(() => ({
      route: jest.fn()
    }))
  };
});

describe('BudgetRouter', () => {
  let budgetRouter: BudgetRouter;
  let mockOpenRouterClient: jest.Mocked<OpenRouterClient>;
  let alertCallback: jest.Mock;

  beforeEach(() => {
    // Clear all mocks
    jest.clearAllMocks();
    
    // Create mock OpenRouter client
    mockOpenRouterClient = new OpenRouterClient() as jest.Mocked<OpenRouterClient>;
    
    // Create BudgetRouter instance with $100 budget and 2000ms SLA
    budgetRouter = new BudgetRouter(100, 2000, mockOpenRouterClient);
    
    // Set up alert callback
    alertCallback = jest.fn();
    budgetRouter.onAlert(alertCallback);
  });

  describe('Model Selection', () => {
    it('should select cheapest model meeting SLA requirements', async () => {
      const mockResponse: AxiosResponse<OpenRouterResponse> = {
        data: {
          id: 'test-123',
          model: 'openai/gpt-4o',
          choices: [{
            message: { role: 'assistant', content: 'Test response' }
          }],
          usage: {
            prompt_tokens: 100,
            completion_tokens: 200,
            total_tokens: 300
          }
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as any
      };

      mockOpenRouterClient.route.mockResolvedValue(mockResponse);

      const payload: OpenRouterPayload = {
        messages: [{ role: 'user', content: 'Hello' }]
      };

      await budgetRouter.routeCall(payload);

      // Should use gpt-4o as it's the cheapest model meeting 2000ms SLA
      expect(mockOpenRouterClient.route).toHaveBeenCalledWith(
        payload,
        expect.objectContaining({
          modelHint: 'openai/gpt-4o'
        })
      );
    });

    it('should select faster model when SLA is strict', async () => {
      // Create router with 500ms SLA
      const strictSlaRouter = new BudgetRouter(100, 500, mockOpenRouterClient);
      
      const mockResponse: AxiosResponse<OpenRouterResponse> = {
        data: {
          id: 'test-123',
          model: 'anthropic/claude-3-haiku',
          choices: [{
            message: { role: 'assistant', content: 'Test response' }
          }],
          usage: {
            prompt_tokens: 100,
            completion_tokens: 200,
            total_tokens: 300
          }
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as any
      };

      mockOpenRouterClient.route.mockResolvedValue(mockResponse);

      const payload: OpenRouterPayload = {
        messages: [{ role: 'user', content: 'Hello' }]
      };

      await strictSlaRouter.routeCall(payload);

      // Should use claude-3-haiku as no model meets 500ms SLA
      expect(mockOpenRouterClient.route).toHaveBeenCalledWith(
        payload,
        expect.objectContaining({
          modelHint: 'anthropic/claude-3-haiku'
        })
      );
    });
  });

  describe('Budget Tracking', () => {
    it('should track token usage and calculate costs correctly', async () => {
      const mockResponse: AxiosResponse<OpenRouterResponse> = {
        data: {
          id: 'test-123',
          model: 'openai/gpt-4o',
          choices: [{
            message: { role: 'assistant', content: 'Test response' }
          }],
          usage: {
            prompt_tokens: 1000,
            completion_tokens: 2000,
            total_tokens: 3000
          }
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as any
      };

      mockOpenRouterClient.route.mockResolvedValue(mockResponse);

      await budgetRouter.routeCall({ messages: [] });

      const metrics = budgetRouter.getMetrics();
      
      // Cost calculation: (1000/1M * $5) + (2000/1M * $15) = $0.005 + $0.03 = $0.035
      expect(metrics.totalSpend).toBeCloseTo(0.035, 4);
      expect(metrics.tokenUsage.input).toBe(1000);
      expect(metrics.tokenUsage.output).toBe(2000);
      expect(metrics.requestCount).toBe(1);
      expect(metrics.budgetUtilization).toBeCloseTo(0.00035, 5);
    });

    it('should emit budget warning at 90% utilization', async () => {
      // Set spend to 90% of budget
      budgetRouter.setSpendForTesting(90);

      const mockResponse: AxiosResponse<OpenRouterResponse> = {
        data: {
          id: 'test-123',
          model: 'openai/gpt-4o',
          choices: [{
            message: { role: 'assistant', content: 'Test response' }
          }],
          usage: {
            prompt_tokens: 100,
            completion_tokens: 100,
            total_tokens: 200
          }
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as any
      };

      mockOpenRouterClient.route.mockResolvedValue(mockResponse);

      await budgetRouter.routeCall({ messages: [] });

      expect(alertCallback).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'budget_warning',
          budgetUtilization: expect.any(Number)
        })
      );
    });

    it('should emit budget exceeded alert at 100% utilization', async () => {
      // Set spend to exceed budget
      budgetRouter.setSpendForTesting(100);

      const mockResponse: AxiosResponse<OpenRouterResponse> = {
        data: {
          id: 'test-123',
          model: 'openai/gpt-4o',
          choices: [{
            message: { role: 'assistant', content: 'Test response' }
          }],
          usage: {
            prompt_tokens: 100,
            completion_tokens: 100,
            total_tokens: 200
          }
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as any
      };

      mockOpenRouterClient.route.mockResolvedValue(mockResponse);

      await budgetRouter.routeCall({ messages: [] });

      expect(alertCallback).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'budget_exceeded',
          currentSpend: expect.any(Number)
        })
      );
    });
  });

  describe('Spend Spike Simulation', () => {
    it('should downgrade model tier when spend exceeds 80% of budget', async () => {
      // Initial metrics check
      let metrics = budgetRouter.getMetrics();
      expect(metrics.currentModel).toBe('openai/gpt-4o'); // Standard tier initially

      // Simulate spending 80% of budget
      budgetRouter.setSpendForTesting(80);

      const mockResponse: AxiosResponse<OpenRouterResponse> = {
        data: {
          id: 'test-123',
          model: 'openai/gpt-3.5-turbo',
          choices: [{
            message: { role: 'assistant', content: 'Test response' }
          }],
          usage: {
            prompt_tokens: 1000,
            completion_tokens: 1000,
            total_tokens: 2000
          }
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as any
      };

      mockOpenRouterClient.route.mockResolvedValue(mockResponse);

      // Make a request that triggers the downgrade
      await budgetRouter.routeCall({ messages: [] });

      // Check that model was downgraded
      metrics = budgetRouter.getMetrics();
      expect(metrics.currentModel).toBe('openai/gpt-3.5-turbo'); // Budget tier

      // Verify downgrade alert was emitted
      expect(alertCallback).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'model_downgrade',
          modelSwitched: {
            from: 'openai/gpt-4o',
            to: 'openai/gpt-3.5-turbo'
          }
        })
      );

      // Verify the router now uses budget tier model
      await budgetRouter.routeCall({ messages: [] });
      expect(mockOpenRouterClient.route).toHaveBeenLastCalledWith(
        expect.any(Object),
        expect.objectContaining({
          modelHint: 'openai/gpt-3.5-turbo'
        })
      );
    });

    it('should progressively downgrade from premium to standard to budget', async () => {
      // Create router starting in premium tier
      const premiumRouter = new BudgetRouter(100, 3000, mockOpenRouterClient);
      premiumRouter.onAlert(alertCallback);

      // Initial model should be premium tier
      let metrics = premiumRouter.getMetrics();
      expect(metrics.currentModel).toBe('anthropic/claude-3-opus');

      // Mock responses
      const mockResponse: AxiosResponse<OpenRouterResponse> = {
        data: {
          id: 'test-123',
          model: 'anthropic/claude-3-opus',
          choices: [{
            message: { role: 'assistant', content: 'Test response' }
          }],
          usage: {
            prompt_tokens: 1000,
            completion_tokens: 1000,
            total_tokens: 2000
          }
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as any
      };

      mockOpenRouterClient.route.mockResolvedValue(mockResponse);

      // First spend spike - 80% utilization
      premiumRouter.setSpendForTesting(80);
      await premiumRouter.routeCall({ messages: [] });

      // Should downgrade to standard tier
      metrics = premiumRouter.getMetrics();
      expect(['openai/gpt-4o', 'anthropic/claude-3-sonnet']).toContain(metrics.currentModel);

      // Verify first downgrade alert
      expect(alertCallback).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'model_downgrade',
          message: expect.stringContaining('premium to standard')
        })
      );

      // Clear previous alerts
      alertCallback.mockClear();

      // Second spend spike - maintain 80%+ utilization
      premiumRouter.setSpendForTesting(85);
      await premiumRouter.routeCall({ messages: [] });

      // Should downgrade to budget tier
      metrics = premiumRouter.getMetrics();
      expect(['openai/gpt-3.5-turbo', 'anthropic/claude-3-haiku', 'runpod/mixtral-8x7b']).toContain(metrics.currentModel);

      // Verify second downgrade alert
      expect(alertCallback).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'model_downgrade',
          message: expect.stringContaining('standard to budget')
        })
      );
    });

    it('should handle rapid consecutive requests during spend spike', async () => {
      // Set initial high spend
      budgetRouter.setSpendForTesting(79);

      const mockResponse: AxiosResponse<OpenRouterResponse> = {
        data: {
          id: 'test-123',
          model: 'openai/gpt-4o',
          choices: [{
            message: { role: 'assistant', content: 'Test response' }
          }],
          usage: {
            prompt_tokens: 10000, // Large usage to trigger spike
            completion_tokens: 10000,
            total_tokens: 20000
          }
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as any
      };

      mockOpenRouterClient.route.mockResolvedValue(mockResponse);

      // Make multiple rapid requests
      const requests = Array(5).fill(null).map(() => 
        budgetRouter.routeCall({ messages: [] })
      );

      await Promise.all(requests);

      // Should have downgraded and emitted appropriate alerts
      const metrics = budgetRouter.getMetrics();
      expect(metrics.currentModel).toBe('openai/gpt-3.5-turbo');
      
      // Should have multiple alerts including downgrade and budget warnings
      expect(alertCallback).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'model_downgrade'
        })
      );
      expect(alertCallback).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'budget_warning'
        })
      );
    });
  });

  describe('Alert Management', () => {
    it('should support multiple alert subscribers', async () => {
      const secondCallback = jest.fn();
      budgetRouter.onAlert(secondCallback);

      budgetRouter.setSpendForTesting(90);

      const mockResponse: AxiosResponse<OpenRouterResponse> = {
        data: {
          id: 'test-123',
          model: 'openai/gpt-4o',
          choices: [{
            message: { role: 'assistant', content: 'Test response' }
          }],
          usage: {
            prompt_tokens: 100,
            completion_tokens: 100,
            total_tokens: 200
          }
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as any
      };

      mockOpenRouterClient.route.mockResolvedValue(mockResponse);

      await budgetRouter.routeCall({ messages: [] });

      // Both callbacks should be called
      expect(alertCallback).toHaveBeenCalled();
      expect(secondCallback).toHaveBeenCalled();
    });

    it('should allow unsubscribing from alerts', async () => {
      budgetRouter.offAlert(alertCallback);

      budgetRouter.setSpendForTesting(90);

      const mockResponse: AxiosResponse<OpenRouterResponse> = {
        data: {
          id: 'test-123',
          model: 'openai/gpt-4o',
          choices: [{
            message: { role: 'assistant', content: 'Test response' }
          }],
          usage: {
            prompt_tokens: 100,
            completion_tokens: 100,
            total_tokens: 200
          }
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as any
      };

      mockOpenRouterClient.route.mockResolvedValue(mockResponse);

      await budgetRouter.routeCall({ messages: [] });

      // Callback should not be called after unsubscribing
      expect(alertCallback).not.toHaveBeenCalled();
    });
  });

  describe('Metrics Management', () => {
    it('should reset metrics correctly', async () => {
      // Make some requests to populate metrics
      const mockResponse: AxiosResponse<OpenRouterResponse> = {
        data: {
          id: 'test-123',
          model: 'openai/gpt-4o',
          choices: [{
            message: { role: 'assistant', content: 'Test response' }
          }],
          usage: {
            prompt_tokens: 1000,
            completion_tokens: 2000,
            total_tokens: 3000
          }
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as any
      };

      mockOpenRouterClient.route.mockResolvedValue(mockResponse);

      await budgetRouter.routeCall({ messages: [] });

      // Verify metrics are populated
      let metrics = budgetRouter.getMetrics();
      expect(metrics.totalSpend).toBeGreaterThan(0);
      expect(metrics.requestCount).toBe(1);

      // Reset metrics
      budgetRouter.resetMetrics();

      // Verify metrics are reset
      metrics = budgetRouter.getMetrics();
      expect(metrics.totalSpend).toBe(0);
      expect(metrics.requestCount).toBe(0);
      expect(metrics.tokenUsage.input).toBe(0);
      expect(metrics.tokenUsage.output).toBe(0);
      expect(metrics.budgetUtilization).toBe(0);
    });
  });

  describe('Error Handling', () => {
    it('should fallback to lower tier on request failure', async () => {
      // First request fails
      mockOpenRouterClient.route
        .mockRejectedValueOnce(new Error('Request timeout'))
        .mockResolvedValueOnce({
          data: {
            id: 'test-123',
            model: 'openai/gpt-3.5-turbo',
            choices: [{
              message: { role: 'assistant', content: 'Test response' }
            }],
            usage: {
              prompt_tokens: 100,
              completion_tokens: 100,
              total_tokens: 200
            }
          },
          status: 200,
          statusText: 'OK',
          headers: {},
          config: {} as any
        });

      await budgetRouter.routeCall({ messages: [] });

      // Should have tried twice - once with original model, once with fallback
      expect(mockOpenRouterClient.route).toHaveBeenCalledTimes(2);
      
      // Second call should use a budget tier model
      expect(mockOpenRouterClient.route).toHaveBeenLastCalledWith(
        expect.any(Object),
        expect.objectContaining({
          modelHint: expect.stringMatching(/gpt-3\.5-turbo|claude-3-haiku|mixtral-8x7b/)
        })
      );
    });

    it('should handle unknown models gracefully', async () => {
      const mockResponse: AxiosResponse<OpenRouterResponse> = {
        data: {
          id: 'test-123',
          model: 'unknown/model-xyz',
          choices: [{
            message: { role: 'assistant', content: 'Test response' }
          }],
          usage: {
            prompt_tokens: 1000,
            completion_tokens: 1000,
            total_tokens: 2000
          }
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as any
      };

      mockOpenRouterClient.route.mockResolvedValue(mockResponse);

      // Should not throw error
      await expect(budgetRouter.routeCall({ messages: [] })).resolves.toBeDefined();

      // Should use default pricing
      const metrics = budgetRouter.getMetrics();
      expect(metrics.totalSpend).toBeCloseTo(0.002, 4); // Default $1 per million tokens
    });
  });
});
import axios, { AxiosRequestConfig, AxiosResponse } from 'axios';

export interface RouteOptions {
  modelHint?: string;
  role?: string;
  agentOverride?: string;
  timeout?: number;
  maxRetries?: number;
  forceProvider?: 'openrouter' | 'runpod';
}

export interface OpenRouterPayload {
  model?: string;
  messages?: Array<{
    role: string;
    content: string;
  }>;
  temperature?: number;
  max_tokens?: number;
  stream?: boolean;
  [key: string]: any;
}

export interface OpenRouterResponse {
  id: string;
  model: string;
  choices: Array<{
    message?: {
      role: string;
      content: string;
    };
    delta?: {
      role?: string;
      content?: string;
    };
    finish_reason?: string;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

// Cost tracking interface
interface CostMetrics {
  totalCost: number;
  costPerMinute: number;
  lastResetTime: number;
  requestCount: number;
}

// Model pricing (USD per 1M tokens)
const MODEL_PRICING: Record<string, { input: number; output: number }> = {
  // OpenAI models
  'openai/gpt-4o': { input: 5.0, output: 15.0 },
  'openai/gpt-4-turbo': { input: 10.0, output: 30.0 },
  'openai/gpt-3.5-turbo': { input: 0.5, output: 1.5 },
  
  // Anthropic models
  'anthropic/claude-3-opus': { input: 15.0, output: 75.0 },
  'anthropic/claude-3-sonnet': { input: 3.0, output: 15.0 },
  'anthropic/claude-3-haiku': { input: 0.25, output: 1.25 },
  
  // RunPod Mixtral (self-hosted pricing estimate)
  'runpod/mixtral-8x7b': { input: 0.3, output: 0.3 },
};

export class OpenRouterClient {
  private readonly apiKey: string;
  private readonly baseURL: string;
  private readonly mode: string;
  private readonly defaultTimeout: number;
  private readonly autoFallbackModels: string[];
  
  // RunPod configuration
  private readonly runpodApiKey: string;
  private readonly runpodEndpointUrl: string;
  private readonly runpodEnabled: boolean;
  
  // Cost tracking
  private costMetrics: CostMetrics;
  private readonly costThreshold: number;
  private readonly costWindowMinutes: number;

  constructor() {
    this.apiKey = process.env.OPENROUTER_API_KEY || '';
    this.baseURL = process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1';
    this.mode = process.env.OPENROUTER_MODE || 'auto';
    this.defaultTimeout = parseInt(process.env.OPENROUTER_TIMEOUT || '30000', 10);
    
    // RunPod configuration
    this.runpodApiKey = process.env.RUNPOD_API_KEY || '';
    this.runpodEndpointUrl = process.env.RUNPOD_ENDPOINT_URL || '';
    this.runpodEnabled = !!(this.runpodApiKey && this.runpodEndpointUrl);
    
    // Cost management
    this.costThreshold = parseFloat(process.env.COST_THRESHOLD_USD_PER_MINUTE || '0.50');
    this.costWindowMinutes = parseInt(process.env.COST_WINDOW_MINUTES || '5', 10);
    
    // Initialize cost metrics
    this.costMetrics = {
      totalCost: 0,
      costPerMinute: 0,
      lastResetTime: Date.now(),
      requestCount: 0,
    };
    
    // Fallback models in order of preference when auto mode detects high latency
    this.autoFallbackModels = [
      'anthropic/claude-3-opus',
      'openai/gpt-4o',
      'openai/gpt-4-turbo',
      'anthropic/claude-3-sonnet',
      'runpod/mixtral-8x7b', // Add RunPod as last resort
    ];

    if (!this.apiKey && !this.runpodApiKey) {
      throw new Error('Either OPENROUTER_API_KEY or RUNPOD_API_KEY must be set');
    }
  }

  /**
   * Calculate cost for a request based on token usage
   */
  private calculateCost(model: string, usage?: { prompt_tokens: number; completion_tokens: number }): number {
    if (!usage) return 0;
    
    const pricing = MODEL_PRICING[model] || { input: 1.0, output: 1.0 };
    const inputCost = (usage.prompt_tokens / 1_000_000) * pricing.input;
    const outputCost = (usage.completion_tokens / 1_000_000) * pricing.output;
    
    return inputCost + outputCost;
  }

  /**
   * Update cost metrics and check if threshold is exceeded
   */
  private updateCostMetrics(cost: number): boolean {
    const now = Date.now();
    const timeSinceReset = now - this.costMetrics.lastResetTime;
    const minutesSinceReset = timeSinceReset / (1000 * 60);
    
    // Reset metrics if window has passed
    if (minutesSinceReset >= this.costWindowMinutes) {
      this.costMetrics = {
        totalCost: cost,
        costPerMinute: cost / this.costWindowMinutes,
        lastResetTime: now,
        requestCount: 1,
      };
    } else {
      // Update running metrics
      this.costMetrics.totalCost += cost;
      this.costMetrics.requestCount += 1;
      this.costMetrics.costPerMinute = this.costMetrics.totalCost / minutesSinceReset;
    }
    
    // Log cost metrics for monitoring
    if (process.env.NODE_ENV !== 'test') {
      console.log(`[Router] Cost metrics: $${this.costMetrics.costPerMinute.toFixed(4)}/min (threshold: $${this.costThreshold}/min)`);
    }
    
    // Check if threshold is exceeded
    return this.costMetrics.costPerMinute > this.costThreshold;
  }

  /**
   * Route request to RunPod
   */
  private async routeToRunPod(
    payload: OpenRouterPayload,
    timeout: number
  ): Promise<AxiosResponse<OpenRouterResponse>> {
    if (!this.runpodEnabled) {
      throw new Error('RunPod is not configured');
    }

    const config: AxiosRequestConfig = {
      method: 'POST',
      url: `${this.runpodEndpointUrl}/v1/chat/completions`,
      headers: {
        'Authorization': `Bearer ${this.runpodApiKey}`,
        'Content-Type': 'application/json',
      },
      data: {
        ...payload,
        model: 'TheBloke/Mixtral-8x7B-Instruct-v0.1-GPTQ', // RunPod model name
      },
      timeout,
    };

    const response = await axios(config);
    
    // Transform response to match OpenRouter format
    return {
      ...response,
      data: {
        ...response.data,
        model: 'runpod/mixtral-8x7b', // Normalize model name
      },
    };
  }

  /**
   * Route a request to OpenRouter with auto routing or manual override
   */
  async route(
    payload: OpenRouterPayload,
    options: RouteOptions = {}
  ): Promise<AxiosResponse<OpenRouterResponse>> {
    const {
      modelHint,
      role,
      agentOverride,
      timeout = this.defaultTimeout,
      maxRetries = 3,
      forceProvider,
    } = options;

    // Check if we should force RunPod due to cost
    const costExceeded = this.costMetrics.costPerMinute > this.costThreshold;
    const shouldUseRunPod = forceProvider === 'runpod' || 
                           (costExceeded && this.runpodEnabled && !forceProvider);

    if (shouldUseRunPod) {
      console.log('[Router] Routing to RunPod due to cost threshold');
      try {
        return await this.routeToRunPod(payload, timeout);
      } catch (error) {
        console.error('[Router] RunPod request failed, falling back to OpenRouter', error);
        // Fall through to OpenRouter
      }
    }

    // Determine the model to use
    let model = this.selectModel(modelHint, role, agentOverride);
    
    // Build the request payload
    const requestPayload: OpenRouterPayload = {
      ...payload,
    };
    
    // Only add model if we have one (don't override if payload already has a model)
    if (!requestPayload.model && model) {
      requestPayload.model = model;
    }

    console.log('[OpenRouter] Request details:', {
      mode: this.mode,
      agentOverride,
      role,
      model: requestPayload.model,
      hasMessages: !!requestPayload.messages,
      messageCount: requestPayload.messages?.length
    });

    // If auto mode is enabled and no override, let OpenRouter handle routing
    if (this.mode === 'auto' && !agentOverride && role !== 'strategist') {
      // Use OpenRouter's auto-routing by not specifying a model
      delete requestPayload.model;
      console.log('[OpenRouter] Auto mode: removing model from request');
    }

    // Configure axios request
    const config: AxiosRequestConfig = {
      method: 'POST',
      url: `${this.baseURL}/chat/completions`,
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        'X-Title': 'Apex Portfolio',
        'HTTP-Referer': process.env.NEXT_PUBLIC_SITE_URL || process.env.APP_URL || 'http://localhost:3000',
      },
      data: requestPayload,
      timeout,
    };

    // Implement retry logic with exponential backoff
    let lastError: Error | null = null;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const response = await axios(config);
        
        // Update cost metrics
        const cost = this.calculateCost(response.data.model, response.data.usage);
        const thresholdExceeded = this.updateCostMetrics(cost);
        
        // Log successful routing for monitoring
        if (process.env.NODE_ENV !== 'test') {
          console.log(`[OpenRouter] Successfully routed to: ${response.data.model} (cost: $${cost.toFixed(6)})`);
          if (thresholdExceeded) {
            console.warn(`[OpenRouter] Cost threshold exceeded! Consider using RunPod for next requests.`);
          }
        }
        
        return response;
      } catch (error) {
        lastError = error as Error;
        
        // Check if it's a timeout or high latency issue
        if (axios.isAxiosError(error) && (error.code === 'ECONNABORTED' || error.response?.status === 504)) {
          console.warn(`[OpenRouter] High latency detected for ${model}, attempt ${attempt}/${maxRetries}`);
          
          // If we haven't exhausted retries, try with a fallback model
          if (attempt < maxRetries && this.mode === 'auto' && !agentOverride) {
            model = this.getFallbackModel(model);
            requestPayload.model = model;
            config.data = requestPayload;
            
            // Exponential backoff
            await this.delay(Math.pow(2, attempt - 1) * 1000);
            continue;
          }
        }
        
        // For other errors, check if we should retry
        if (axios.isAxiosError(error) && error.response?.status && error.response.status >= 500) {
          if (attempt < maxRetries) {
            await this.delay(Math.pow(2, attempt - 1) * 1000);
            continue;
          }
        }
        
        // Non-retryable error or exhausted retries
        if (axios.isAxiosError(error) && error.response) {
          console.error('[OpenRouter] API Error:', {
            status: error.response.status,
            data: error.response.data,
            headers: error.response.headers
          });
        }
        throw error;
      }
    }
    
    throw lastError || new Error('Failed to route request after retries');
  }

  /**
   * Select the appropriate model based on hints, role, and overrides
   */
  private selectModel(modelHint?: string, role?: string, agentOverride?: string): string {
    // Priority 1: Agent override (for strategist role)
    if (agentOverride && role === 'strategist') {
      return agentOverride;
    }

    // Priority 2: Model hint
    if (modelHint) {
      return modelHint;
    }

    // Priority 3: Role-based defaults
    if (role) {
      switch (role) {
        case 'strategist':
          return 'anthropic/claude-3-opus';
        case 'analyzer':
          return 'openai/gpt-4o';
        case 'summarizer':
          return 'anthropic/claude-3-sonnet';
        default:
          // Let auto mode handle unknown roles
          return '';
      }
    }

    // Priority 4: Let OpenRouter auto-route
    return '';
  }

  /**
   * Get a fallback model when high latency is detected
   */
  private getFallbackModel(currentModel: string): string {
    const currentIndex = this.autoFallbackModels.indexOf(currentModel);
    
    // If current model is not in fallback list, use the first fallback
    if (currentIndex === -1) {
      return this.autoFallbackModels[0] || currentModel;
    }
    
    // If we're already at the last fallback, stick with it
    if (currentIndex >= this.autoFallbackModels.length - 1) {
      return currentModel;
    }
    
    // Move to the next fallback model
    return this.autoFallbackModels[currentIndex + 1] || currentModel;
  }

  /**
   * Delay helper for exponential backoff
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Check if a model supports a specific feature
   */
  isFeatureSupported(model: string, feature: string): boolean {
    const featureMap: Record<string, string[]> = {
      'function_calling': [
        'openai/gpt-4o',
        'openai/gpt-4-turbo',
        'anthropic/claude-3-opus',
        'anthropic/claude-3-sonnet',
      ],
      'vision': [
        'openai/gpt-4o',
        'openai/gpt-4-turbo',
        'anthropic/claude-3-opus',
        'anthropic/claude-3-sonnet',
      ],
      'streaming': [
        'openai/gpt-4o',
        'openai/gpt-4-turbo',
        'anthropic/claude-3-opus',
        'anthropic/claude-3-sonnet',
        'anthropic/claude-3-haiku',
        'runpod/mixtral-8x7b',
      ],
    };

    return featureMap[feature]?.includes(model) || false;
  }

  /**
   * Get current cost metrics
   */
  getCostMetrics(): CostMetrics {
    return { ...this.costMetrics };
  }

  /**
   * Reset cost metrics (useful for testing)
   */
  resetCostMetrics(): void {
    this.costMetrics = {
      totalCost: 0,
      costPerMinute: 0,
      lastResetTime: Date.now(),
      requestCount: 0,
    };
  }
}

// Export singleton instance (lazy initialization for testing)
let _openRouterInstance: OpenRouterClient | null = null;

export function getOpenRouterClient(): OpenRouterClient {
  if (!_openRouterInstance) {
    _openRouterInstance = new OpenRouterClient();
  }
  return _openRouterInstance;
}

export const openRouter = new Proxy({} as OpenRouterClient, {
  get(_target, prop, receiver) {
    const instance = getOpenRouterClient();
    return Reflect.get(instance, prop, receiver);
  }
});

// Export convenience function
export async function route(
  payload: OpenRouterPayload,
  options: RouteOptions = {}
): Promise<AxiosResponse<OpenRouterResponse>> {
  const client = getOpenRouterClient();
  return client.route(payload, options);
}
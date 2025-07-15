import { OpenRouterClient, OpenRouterPayload, OpenRouterResponse, RouteOptions } from './router';
import { AxiosResponse } from 'axios';

export interface ModelConfig {
  name: string;
  costPerMillionTokens: {
    input: number;
    output: number;
  };
  averageLatencyMs: number;
  tier: 'premium' | 'standard' | 'budget';
}

export interface BudgetAlert {
  type: 'budget_warning' | 'model_downgrade' | 'budget_exceeded';
  message: string;
  timestamp: Date;
  currentSpend: number;
  budgetUtilization: number;
  modelSwitched?: {
    from: string;
    to: string;
  };
}

export interface BudgetMetrics {
  totalSpend: number;
  requestCount: number;
  tokenUsage: {
    input: number;
    output: number;
  };
  startTime: Date;
  currentModel: string;
  budgetUtilization: number;
}

export type AlertCallback = (alert: BudgetAlert) => void;

export class BudgetRouter {
  private readonly budgetUSD: number;
  private readonly slaMs: number;
  private readonly openRouterClient: OpenRouterClient;
  private metrics: BudgetMetrics;
  private readonly alertCallbacks: Set<AlertCallback> = new Set();
  private currentTier: 'premium' | 'standard' | 'budget' = 'premium';
  
  private readonly modelConfigs: ModelConfig[] = [
    // Premium tier models
    {
      name: 'anthropic/claude-3-opus',
      costPerMillionTokens: { input: 15.0, output: 75.0 },
      averageLatencyMs: 2500,
      tier: 'premium'
    },
    {
      name: 'openai/gpt-4-turbo',
      costPerMillionTokens: { input: 10.0, output: 30.0 },
      averageLatencyMs: 2000,
      tier: 'premium'
    },
    // Standard tier models
    {
      name: 'openai/gpt-4o',
      costPerMillionTokens: { input: 5.0, output: 15.0 },
      averageLatencyMs: 1500,
      tier: 'standard'
    },
    {
      name: 'anthropic/claude-3-sonnet',
      costPerMillionTokens: { input: 3.0, output: 15.0 },
      averageLatencyMs: 1200,
      tier: 'standard'
    },
    // Budget tier models
    {
      name: 'openai/gpt-4o-mini',
      costPerMillionTokens: { input: 0.15, output: 0.6 },
      averageLatencyMs: 800,
      tier: 'budget'
    },
    {
      name: 'anthropic/claude-3-haiku',
      costPerMillionTokens: { input: 0.25, output: 1.25 },
      averageLatencyMs: 600,
      tier: 'budget'
    },
    {
      name: 'mistralai/mixtral-8x7b-instruct',
      costPerMillionTokens: { input: 0.24, output: 0.24 },
      averageLatencyMs: 1000,
      tier: 'budget'
    }
  ];

  constructor(budgetUSD: number, slaMs: number, openRouterClient?: OpenRouterClient) {
    this.budgetUSD = budgetUSD;
    this.slaMs = slaMs;
    this.openRouterClient = openRouterClient || new OpenRouterClient();
    
    this.metrics = {
      totalSpend: 0,
      requestCount: 0,
      tokenUsage: { input: 0, output: 0 },
      startTime: new Date(),
      currentModel: this.selectOptimalModel(),
      budgetUtilization: 0
    };
  }

  /**
   * Subscribe to budget alerts (for AgentOps integration)
   */
  onAlert(callback: AlertCallback): void {
    this.alertCallbacks.add(callback);
  }

  /**
   * Remove alert subscription
   */
  offAlert(callback: AlertCallback): void {
    this.alertCallbacks.delete(callback);
  }

  /**
   * Emit an alert to all subscribers
   */
  private emitAlert(alert: BudgetAlert): void {
    this.alertCallbacks.forEach(callback => {
      try {
        callback(alert);
      } catch (error) {
        console.error('[BudgetRouter] Error in alert callback:', error);
      }
    });
  }

  /**
   * Select the optimal model based on current tier and SLA requirements
   */
  private selectOptimalModel(): string {
    const eligibleModels = this.modelConfigs.filter(model => {
      // Filter by tier
      if (this.currentTier === 'premium') return true;
      if (this.currentTier === 'standard') return model.tier !== 'premium';
      if (this.currentTier === 'budget') return model.tier === 'budget';
      return false;
    });

    // Filter by SLA
    const slaCompliantModels = eligibleModels.filter(model => model.averageLatencyMs <= this.slaMs);
    
    if (slaCompliantModels.length === 0) {
      // If no models meet SLA, pick the fastest from eligible models
      const fastestModel = eligibleModels.sort((a, b) => a.averageLatencyMs - b.averageLatencyMs)[0];
      if (!fastestModel) {
        throw new Error('[BudgetRouter] No eligible models available');
      }
      console.warn(`[BudgetRouter] No models meet SLA of ${this.slaMs}ms, using fastest available: ${fastestModel.name}`);
      return fastestModel.name;
    }

    // Pick the cheapest model that meets SLA
    const optimalModel = slaCompliantModels.sort((a, b) => {
      const aCost = (a.costPerMillionTokens.input + a.costPerMillionTokens.output) / 2;
      const bCost = (b.costPerMillionTokens.input + b.costPerMillionTokens.output) / 2;
      return aCost - bCost;
    })[0];

    if (!optimalModel) {
      throw new Error('[BudgetRouter] No optimal model found');
    }

    return optimalModel.name;
  }

  /**
   * Calculate cost for token usage
   */
  private calculateCost(model: string, promptTokens: number, completionTokens: number): number {
    const config = this.modelConfigs.find(m => m.name === model);
    if (!config) {
      console.warn(`[BudgetRouter] Unknown model: ${model}, using default pricing`);
      return (promptTokens / 1_000_000) * 1.0 + (completionTokens / 1_000_000) * 1.0;
    }

    const inputCost = (promptTokens / 1_000_000) * config.costPerMillionTokens.input;
    const outputCost = (completionTokens / 1_000_000) * config.costPerMillionTokens.output;
    return inputCost + outputCost;
  }

  /**
   * Update metrics and check budget status
   */
  private updateMetrics(model: string, usage: { prompt_tokens: number; completion_tokens: number }): void {
    const cost = this.calculateCost(model, usage.prompt_tokens, usage.completion_tokens);
    
    this.metrics.totalSpend += cost;
    this.metrics.requestCount += 1;
    this.metrics.tokenUsage.input += usage.prompt_tokens;
    this.metrics.tokenUsage.output += usage.completion_tokens;
    this.metrics.budgetUtilization = this.metrics.totalSpend / this.budgetUSD;

    // Check budget thresholds
    if (this.metrics.budgetUtilization >= 1.0) {
      this.emitAlert({
        type: 'budget_exceeded',
        message: `Monthly budget of $${this.budgetUSD} has been exceeded`,
        timestamp: new Date(),
        currentSpend: this.metrics.totalSpend,
        budgetUtilization: this.metrics.budgetUtilization
      });
    } else if (this.metrics.budgetUtilization >= 0.9) {
      this.emitAlert({
        type: 'budget_warning',
        message: `90% of monthly budget consumed ($${this.metrics.totalSpend.toFixed(2)} of $${this.budgetUSD})`,
        timestamp: new Date(),
        currentSpend: this.metrics.totalSpend,
        budgetUtilization: this.metrics.budgetUtilization
      });
    }

    // Check if we need to downgrade tier
    if (this.metrics.budgetUtilization >= 0.8 && this.currentTier !== 'budget') {
      const previousModel = this.metrics.currentModel;
      const previousTier = this.currentTier;
      
      if (this.currentTier === 'premium') {
        this.currentTier = 'standard';
      } else {
        this.currentTier = 'budget';
      }
      
      const newModel = this.selectOptimalModel();
      this.metrics.currentModel = newModel;

      this.emitAlert({
        type: 'model_downgrade',
        message: `Downgraded from ${previousTier} to ${this.currentTier} tier due to budget constraints`,
        timestamp: new Date(),
        currentSpend: this.metrics.totalSpend,
        budgetUtilization: this.metrics.budgetUtilization,
        modelSwitched: {
          from: previousModel,
          to: newModel
        }
      });
    }
  }

  /**
   * Route a call with budget awareness
   */
  async routeCall(
    payload: OpenRouterPayload,
    options: RouteOptions = {}
  ): Promise<AxiosResponse<OpenRouterResponse>> {
    // Select model based on current budget status
    const model = this.metrics.currentModel;
    
    // Override the model in options
    const budgetAwareOptions: RouteOptions = {
      ...options,
      modelHint: model
    };

    try {
      // Route through the underlying OpenRouter client
      const response = await this.openRouterClient.route(payload, budgetAwareOptions);
      
      // Update metrics based on usage
      if (response.data.usage) {
        this.updateMetrics(response.data.model, response.data.usage);
      }

      return response;
    } catch (error) {
      // If the request fails due to latency, try downgrading
      if (this.currentTier !== 'budget') {
        console.warn('[BudgetRouter] Request failed, attempting with lower tier model');
        this.currentTier = this.currentTier === 'premium' ? 'standard' : 'budget';
        const fallbackModel = this.selectOptimalModel();
        
        const fallbackOptions: RouteOptions = {
          ...options,
          modelHint: fallbackModel
        };

        return this.openRouterClient.route(payload, fallbackOptions);
      }
      
      throw error;
    }
  }

  /**
   * Get current budget metrics
   */
  getMetrics(): BudgetMetrics {
    return { ...this.metrics };
  }

  /**
   * Reset metrics (useful for testing or new billing period)
   */
  resetMetrics(): void {
    this.metrics = {
      totalSpend: 0,
      requestCount: 0,
      tokenUsage: { input: 0, output: 0 },
      startTime: new Date(),
      currentModel: this.selectOptimalModel(),
      budgetUtilization: 0
    };
    this.currentTier = 'premium';
  }

  /**
   * Manually set spend for testing
   */
  setSpendForTesting(spend: number): void {
    this.metrics.totalSpend = spend;
    this.metrics.budgetUtilization = spend / this.budgetUSD;
  }
}
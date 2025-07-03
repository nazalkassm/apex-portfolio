import tracer from 'dd-trace';

// Initialize Datadog APM only in production
if (process.env.NODE_ENV === 'production' && process.env.DD_AGENT_HOST) {
  tracer.init({
    logInjection: true,
    env: process.env.DD_ENV || 'production',
    service: 'apex-portfolio-web',
    version: process.env.DD_VERSION || '1.0.0',
    
    // Runtime metrics
    runtimeMetrics: true,
    
    // Profiling
    profiling: true,
    
    // Tags
    tags: {
      team: 'portfolio',
      component: 'web',
    },
    
    // Sample rate
    sampleRate: 0.1,
    
    // Log configuration
    logger: {
      error: (err) => console.error('[Datadog Error]', err),
      warn: (msg) => console.warn('[Datadog Warning]', msg),
      info: (msg) => console.log('[Datadog Info]', msg),
      debug: () => {}, // Disable debug logs in production
    },
  });
}

// Custom metrics helper
export function recordMetric(name: string, value: number, tags?: Record<string, string>) {
  if (process.env.NODE_ENV === 'production' && tracer) {
    const dogstatsd = tracer.dogstatsd;
    if (dogstatsd) {
      dogstatsd.gauge(name, value, tags);
    }
  }
}

// Custom span helper
export function createSpan(name: string, fn: () => Promise<any>) {
  if (process.env.NODE_ENV === 'production' && tracer) {
    const span = tracer.startSpan(name);
    return fn().finally(() => span.finish());
  }
  return fn();
}

// Track AI model costs
export function trackModelCost(model: string, tokens: number, cost: number) {
  recordMetric('ai.tokens.used', tokens, { model });
  recordMetric('ai.cost.usd', cost, { model });
}

// Track API latency
export function trackApiLatency(endpoint: string, latency: number) {
  recordMetric('api.latency', latency, { endpoint });
}

// Track portfolio generation
export function trackPortfolioGeneration(style: string, duration: number, success: boolean) {
  recordMetric('portfolio.generation.duration', duration, { style, success: success.toString() });
  recordMetric('portfolio.generation.count', 1, { style, success: success.toString() });
}

export default tracer;
# A/B Testing with Langfuse

This guide explains how to use Langfuse for A/B testing different AI models in the Apex Portfolio system.

## Overview

The Apex Portfolio system supports A/B testing between different AI models (e.g., Claude Opus 4 vs GPT-4o) using release tags. Every trace includes a `release_tag` that allows you to compare performance metrics across different model configurations.

## Release Tag Strategy

Release tags follow the format: `YYYY-MM-DD-description`

Examples:
- `2025-07-29-model-mix` - Testing mixed model routing
- `2025-07-30-opus-only` - All requests to Opus 4
- `2025-07-31-gpt4o-priority` - GPT-4o as primary model

## Setting Up Release Tags

1. Set the `RELEASE_TAG` environment variable in your deployment:
   ```bash
   RELEASE_TAG=2025-07-29-model-mix
   ```

2. The tracing system automatically adds this tag to all traces and spans.

## Dashboard Setup

Run the Langfuse dashboard setup script to create pre-configured A/B testing dashboards:

```bash
npm run langfuse:setup
# or
node scripts/langfuse-setup.mjs
```

This creates:
- **A/B Model Performance Explorer** dashboard
- Custom queries for latency and cost comparisons
- Performance delta alerts

## Key Metrics to Track

### 1. Latency Comparison
- Average latency per model
- P95 latency per model
- Latency delta between models

### 2. Cost Analysis
- Total cost per model
- Cost per successful request
- Token usage efficiency

### 3. Success Metrics
- Success rate by model
- Error rate by release tag
- Request volume distribution

## Viewing Results

1. Navigate to your Langfuse dashboard
2. Select the "A/B Model Performance Explorer"
3. Filter by release tag to compare specific deployments

### Example Queries

**Latency Delta Query:**
```sql
SELECT 
  release_tag,
  AVG(CASE WHEN model = 'claude-3-opus-20240229' THEN latency_ms END) as opus_latency,
  AVG(CASE WHEN model = 'gpt-4o' THEN latency_ms END) as gpt4o_latency,
  AVG(CASE WHEN model = 'claude-3-opus-20240229' THEN latency_ms END) - 
  AVG(CASE WHEN model = 'gpt-4o' THEN latency_ms END) as latency_delta
FROM traces
WHERE release_tag LIKE '2025-%'
GROUP BY release_tag
ORDER BY release_tag DESC;
```

**Cost Efficiency Query:**
```sql
SELECT 
  model,
  release_tag,
  SUM(total_cost_usd) / COUNT(*) as avg_cost_per_request,
  AVG(completion_tokens) as avg_completion_tokens
FROM traces
WHERE release_tag IS NOT NULL
GROUP BY model, release_tag
ORDER BY avg_cost_per_request ASC;
```

## Best Practices

1. **Consistent Tagging**: Always deploy with meaningful release tags
2. **Sufficient Sample Size**: Run tests for at least 24 hours to gather meaningful data
3. **Monitor Alerts**: Set up alerts for significant performance deltas
4. **Regular Reviews**: Weekly review of A/B test results

## Interpreting Results

When comparing Opus 4 vs GPT-4o:

- **Latency**: Opus 4 may have higher latency but better quality
- **Cost**: GPT-4o is typically more cost-effective
- **Quality**: Use user feedback and error rates to assess quality differences

## Rolling Back

If a release shows poor performance:

1. Check the dashboard for the problematic release tag
2. Use the rollback webhook to revert to a previous configuration
3. Update the `RELEASE_TAG` to reflect the rollback

## Advanced Configuration

### Custom Model Weights

Configure model routing weights based on A/B test results:

```typescript
// In your model selection logic
const modelWeights = {
  'claude-3-opus-20240229': process.env.OPUS_WEIGHT || 0.5,
  'gpt-4o': process.env.GPT4O_WEIGHT || 0.5,
};
```

### Feature Flags

Combine release tags with feature flags for more granular control:

```typescript
const features = {
  useOpusForComplexTasks: releaseTag.includes('opus-complex'),
  enableCostOptimization: releaseTag.includes('cost-opt'),
};
```

## Troubleshooting

### Missing Release Tags

If traces don't show release tags:
1. Verify `RELEASE_TAG` environment variable is set
2. Restart your application after setting the variable
3. Check Langfuse connection in logs

### Dashboard Not Loading

If the dashboard doesn't appear:
1. Verify Langfuse API keys are correct
2. Run `node scripts/langfuse-setup.mjs` again
3. Check Langfuse service status

## Related Documentation

- [Langfuse Documentation](https://langfuse.com/docs)
- [Tracing Configuration](../api/tracing.md)
- [Environment Variables](../deployment/environment.md)
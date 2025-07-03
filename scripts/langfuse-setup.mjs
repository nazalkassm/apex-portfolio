#!/usr/bin/env node

import { config } from 'dotenv';
import fetch from 'node-fetch';

// Load environment variables
config();

const LANGFUSE_BASE_URL = process.env.LANGFUSE_BASE_URL || 'https://cloud.langfuse.com';
const LANGFUSE_PUBLIC_KEY = process.env.LANGFUSE_PUBLIC_KEY;
const LANGFUSE_SECRET_KEY = process.env.LANGFUSE_SECRET_KEY;

if (!LANGFUSE_PUBLIC_KEY || !LANGFUSE_SECRET_KEY) {
  console.error('❌ Missing LANGFUSE_PUBLIC_KEY or LANGFUSE_SECRET_KEY in environment variables');
  process.exit(1);
}

// Dashboard configuration for A/B testing
const dashboardConfig = {
  name: 'A/B Model Performance Explorer',
  description: 'Compare performance metrics between different model releases (Opus 4 vs GPT-4o)',
  filters: [
    {
      type: 'release_tag',
      operator: 'contains',
      value: '2025-',
    },
  ],
  charts: [
    {
      name: 'Model Latency Comparison',
      type: 'timeseries',
      metric: 'latency',
      groupBy: ['model', 'release_tag'],
      aggregation: 'p95',
      timeRange: '7d',
    },
    {
      name: 'Cost per Model',
      type: 'bar',
      metric: 'cost',
      groupBy: ['model', 'release_tag'],
      aggregation: 'sum',
      timeRange: '24h',
    },
    {
      name: 'Request Volume by Model',
      type: 'pie',
      metric: 'count',
      groupBy: ['model'],
      timeRange: '24h',
    },
    {
      name: 'Error Rate by Release',
      type: 'line',
      metric: 'error_rate',
      groupBy: ['release_tag'],
      aggregation: 'avg',
      timeRange: '7d',
    },
    {
      name: 'Average Token Usage',
      type: 'stacked_bar',
      metric: 'tokens',
      groupBy: ['model', 'type'],
      aggregation: 'avg',
      timeRange: '24h',
    },
    {
      name: 'Success Rate by Model',
      type: 'gauge',
      metric: 'success_rate',
      groupBy: ['model'],
      aggregation: 'percentage',
      timeRange: '24h',
    },
  ],
  layout: {
    rows: [
      { charts: ['Model Latency Comparison', 'Cost per Model'] },
      { charts: ['Request Volume by Model', 'Error Rate by Release'] },
      { charts: ['Average Token Usage', 'Success Rate by Model'] },
    ],
  },
};

// Custom queries for specific A/B metrics
const customQueries = [
  {
    name: 'Opus 4 vs GPT-4o Latency Delta',
    description: 'Calculate the latency difference between models for the same release tag',
    query: `
      WITH model_latencies AS (
        SELECT 
          release_tag,
          model,
          AVG(latency_ms) as avg_latency,
          PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY latency_ms) as p95_latency
        FROM traces
        WHERE 
          release_tag IS NOT NULL
          AND model IN ('claude-3-opus-20240229', 'gpt-4o')
          AND created_at >= NOW() - INTERVAL '7 days'
        GROUP BY release_tag, model
      )
      SELECT 
        release_tag,
        MAX(CASE WHEN model = 'claude-3-opus-20240229' THEN avg_latency END) as opus_avg_latency,
        MAX(CASE WHEN model = 'gpt-4o' THEN avg_latency END) as gpt4o_avg_latency,
        MAX(CASE WHEN model = 'claude-3-opus-20240229' THEN p95_latency END) as opus_p95_latency,
        MAX(CASE WHEN model = 'gpt-4o' THEN p95_latency END) as gpt4o_p95_latency,
        (MAX(CASE WHEN model = 'claude-3-opus-20240229' THEN avg_latency END) - 
         MAX(CASE WHEN model = 'gpt-4o' THEN avg_latency END)) as avg_latency_delta,
        (MAX(CASE WHEN model = 'claude-3-opus-20240229' THEN p95_latency END) - 
         MAX(CASE WHEN model = 'gpt-4o' THEN p95_latency END)) as p95_latency_delta
      FROM model_latencies
      GROUP BY release_tag
      ORDER BY release_tag DESC;
    `,
  },
  {
    name: 'Cost Efficiency by Model and Release',
    description: 'Compare cost per successful request across models and releases',
    query: `
      SELECT 
        release_tag,
        model,
        COUNT(*) as total_requests,
        SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as successful_requests,
        SUM(total_cost_usd) as total_cost,
        SUM(total_cost_usd) / NULLIF(SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END), 0) as cost_per_success,
        AVG(completion_tokens + prompt_tokens) as avg_total_tokens
      FROM traces
      WHERE 
        release_tag IS NOT NULL
        AND model IN ('claude-3-opus-20240229', 'gpt-4o')
        AND created_at >= NOW() - INTERVAL '24 hours'
      GROUP BY release_tag, model
      ORDER BY release_tag DESC, model;
    `,
  },
];

async function createDashboard() {
  try {
    console.log('🚀 Creating Langfuse A/B testing dashboard...');

    // Create dashboard via Langfuse API
    const dashboardResponse = await fetch(`${LANGFUSE_BASE_URL}/api/public/dashboards`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${LANGFUSE_SECRET_KEY}`,
        'X-Langfuse-Public-Key': LANGFUSE_PUBLIC_KEY,
      },
      body: JSON.stringify(dashboardConfig),
    });

    if (!dashboardResponse.ok) {
      const error = await dashboardResponse.text();
      throw new Error(`Failed to create dashboard: ${error}`);
    }

    const dashboard = await dashboardResponse.json();
    console.log('✅ Dashboard created successfully:', dashboard.id);

    // Create custom queries
    for (const query of customQueries) {
      console.log(`📊 Creating custom query: ${query.name}`);
      
      const queryResponse = await fetch(`${LANGFUSE_BASE_URL}/api/public/queries`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${LANGFUSE_SECRET_KEY}`,
          'X-Langfuse-Public-Key': LANGFUSE_PUBLIC_KEY,
        },
        body: JSON.stringify({
          ...query,
          dashboard_id: dashboard.id,
        }),
      });

      if (!queryResponse.ok) {
        const error = await queryResponse.text();
        console.warn(`⚠️  Failed to create query "${query.name}": ${error}`);
      } else {
        console.log(`✅ Query created: ${query.name}`);
      }
    }

    // Create alerts for significant performance deltas
    const alertConfig = {
      name: 'Model Performance Delta Alert',
      description: 'Alert when latency delta between Opus 4 and GPT-4o exceeds threshold',
      condition: {
        metric: 'latency_delta',
        operator: 'greater_than',
        threshold: 500, // 500ms delta
        window: '5m',
      },
      channels: ['email', 'slack'],
      dashboard_id: dashboard.id,
    };

    const alertResponse = await fetch(`${LANGFUSE_BASE_URL}/api/public/alerts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${LANGFUSE_SECRET_KEY}`,
        'X-Langfuse-Public-Key': LANGFUSE_PUBLIC_KEY,
      },
      body: JSON.stringify(alertConfig),
    });

    if (alertResponse.ok) {
      console.log('✅ Performance delta alert created');
    } else {
      console.warn('⚠️  Could not create alert (this is optional)');
    }

    console.log('\n🎉 Langfuse A/B testing dashboard setup complete!');
    console.log(`📈 View your dashboard at: ${LANGFUSE_BASE_URL}/project/${LANGFUSE_PUBLIC_KEY}/dashboards/${dashboard.id}`);
    
  } catch (error) {
    console.error('❌ Error creating dashboard:', error.message);
    process.exit(1);
  }
}

// Run the setup
createDashboard();
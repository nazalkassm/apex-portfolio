import { route } from '@apex-portfolio/shared';
import { NextResponse } from 'next/server';

// Models to test based on the configurations found
const modelsToTest = [
  // Budget router models
  { name: 'anthropic/claude-3-opus', agent: 'budget-router' },
  { name: 'openai/gpt-4-turbo', agent: 'budget-router' },
  { name: 'openai/gpt-4o', agent: 'budget-router' },
  { name: 'anthropic/claude-3-sonnet', agent: 'budget-router' },
  { name: 'openai/gpt-4o-mini', agent: 'budget-router' },
  { name: 'anthropic/claude-3-haiku', agent: 'budget-router' },
  { name: 'mistralai/mixtral-8x7b-instruct', agent: 'budget-router' },
  
  // Agent-specific models
  { name: 'google/gemini-2.5-pro', agent: 'strategist' },
  { name: 'openai/gpt-4o', agent: 'copywriter/designer' },
  { name: 'anthropic/claude-3-opus-20240229', agent: 'tone-guard' }
];

async function testModel(modelName: string, role: string) {
  const testPrompt = {
    messages: [
      { role: 'system' as const, content: 'You are a helpful assistant. Respond with a simple confirmation.' },
      { role: 'user' as const, content: 'Please respond with "Model working" if you receive this message.' }
    ],
    temperature: 0.7,
    max_tokens: 50
  };

  try {
    const startTime = Date.now();
    
    const response = await route(testPrompt, {
      modelHint: modelName,
      maxRetries: 1,
      timeout: 15000
    });
    
    const latency = Date.now() - startTime;
    const actualModel = response.data.model || 'unknown';
    const content = response.data.choices[0]?.message?.content || 'No response';
    
    return { 
      model: modelName, 
      role,
      status: 'success', 
      actualModel, 
      latency,
      response: content.substring(0, 50)
    };
  } catch (error) {
    return { 
      model: modelName, 
      role,
      status: 'failed', 
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

export async function GET() {
  try {
    console.log('Starting model availability test...');
    
    const results = [];
    
    // Test models in parallel batches to speed up testing
    const batchSize = 3;
    for (let i = 0; i < modelsToTest.length; i += batchSize) {
      const batch = modelsToTest.slice(i, i + batchSize);
      const batchResults = await Promise.all(
        batch.map(model => testModel(model.name, model.agent))
      );
      results.push(...batchResults);
      
      // Small delay between batches to avoid rate limiting
      if (i + batchSize < modelsToTest.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }
    
    const successCount = results.filter(r => r.status === 'success').length;
    const failedCount = results.filter(r => r.status === 'failed').length;
    
    const summary = {
      timestamp: new Date().toISOString(),
      totalTested: results.length,
      successful: successCount,
      failed: failedCount,
      results: results,
      failedModels: results.filter(r => r.status === 'failed').map(r => ({
        model: r.model,
        error: r.error
      })),
      modelRouting: results.filter(r => r.status === 'success' && r.model !== r.actualModel).map(r => ({
        requested: r.model,
        actual: r.actualModel
      }))
    };
    
    return NextResponse.json(summary, { status: 200 });
  } catch (error) {
    console.error('Test failed:', error);
    return NextResponse.json(
      { error: 'Failed to test models', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
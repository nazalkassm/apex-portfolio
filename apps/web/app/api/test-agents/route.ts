import { NextResponse } from 'next/server';
import { route } from '@apex-portfolio/shared';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    // Don't run during build
    if (process.env.NODE_ENV === 'production' && !process.env.VERCEL) {
      return NextResponse.json({ message: 'Test endpoint disabled in production' });
    }
    
    // Test Claude Opus 4
    console.log('Testing Claude Opus 4...');
    const claudeResponse = await route({
      model: 'anthropic/claude-opus-4',
      messages: [{ role: 'user', content: 'Say hello in 5 words' }],
      max_tokens: 20,
    }, {
      agentOverride: 'anthropic/claude-opus-4',
    });
    
    // Test GPT-4o
    console.log('Testing GPT-4o...');
    const gptResponse = await route({
      model: 'openai/gpt-4o',
      messages: [{ role: 'user', content: 'Say hello in 5 words' }],
      max_tokens: 20,
    }, {
      agentOverride: 'openai/gpt-4o',
    });
    
    return NextResponse.json({
      success: true,
      claude: {
        model: claudeResponse.data.model,
        content: claudeResponse.data.choices[0]?.message?.content,
      },
      gpt: {
        model: gptResponse.data.model,
        content: gptResponse.data.choices[0]?.message?.content,
      }
    });
  } catch (error: any) {
    console.error('Test error:', error);
    console.error('Response data:', error.response?.data);
    console.error('Response status:', error.response?.status);
    return NextResponse.json({
      error: error instanceof Error ? error.message : String(error),
      responseData: error.response?.data,
      responseStatus: error.response?.status,
      stack: error instanceof Error ? error.stack : undefined,
    }, { status: 500 });
  }
}
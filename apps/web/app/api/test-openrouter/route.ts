import { NextRequest, NextResponse } from 'next/server';
import axios from 'axios';

export async function GET(_request: NextRequest) {
  try {
    const openrouterApiKey = process.env.OPENROUTER_API_KEY;
    
    if (!openrouterApiKey) {
      return NextResponse.json({
        error: 'OPENROUTER_API_KEY is not configured'
      }, { status: 500 });
    }

    // Test with a simple prompt
    const response = await axios.post(
      'https://openrouter.ai/api/v1/chat/completions',
      {
        model: 'openai/gpt-4o-mini', // Using cheaper model for testing
        messages: [
          {
            role: 'user',
            content: 'Say "Hello from OpenRouter!" in JSON format with a key called "message"'
          }
        ],
        temperature: 0.7,
        max_tokens: 100,
        response_format: { type: 'json_object' }
      },
      {
        headers: {
          'Authorization': `Bearer ${openrouterApiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
          'X-Title': 'Apex Portfolio Test'
        },
        timeout: 10000
      }
    );

    return NextResponse.json({
      success: true,
      model: response.data.model,
      usage: response.data.usage,
      message: JSON.parse(response.data.choices[0].message.content)
    });

  } catch (error) {
    console.error('OpenRouter test error:', error);
    
    if (axios.isAxiosError(error)) {
      return NextResponse.json({
        error: 'OpenRouter API error',
        status: error.response?.status,
        message: error.response?.data?.error?.message || error.message,
        details: error.response?.data
      }, { status: error.response?.status || 500 });
    }

    return NextResponse.json({
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}
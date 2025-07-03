/**
 * AI Router integration for the web app
 * Provides a simple interface to OpenRouter with auto-routing
 */

import { route } from '@apex-portfolio/shared/router';

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface ChatOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  role?: 'strategist' | 'analyzer' | 'summarizer';
}

/**
 * Send a chat completion request with auto-routing
 */
export async function chat(
  messages: ChatMessage[],
  options: ChatOptions = {}
): Promise<string> {
  try {
    const response = await route(
      {
        messages,
        temperature: options.temperature ?? 0.7,
        max_tokens: options.maxTokens ?? 1000,
      },
      {
        modelHint: options.model || 'auto',
        role: options.role || 'analyzer',
      }
    );

    return response?.data?.choices?.[0]?.message?.content || '';
  } catch (error) {
    console.error('[AI Router] Error:', error);
    throw new Error('Failed to get AI response');
  }
}

/**
 * Quick helper for single-turn conversations
 */
export async function quickChat(
  prompt: string,
  options: ChatOptions = {}
): Promise<string> {
  return chat([{ role: 'user', content: prompt }], options);
}

/**
 * Stream a chat completion (returns async iterator)
 */
export async function* streamChat(
  messages: ChatMessage[],
  options: ChatOptions = {}
): AsyncGenerator<string, void, unknown> {
  try {
    const response = await route(
      {
        messages,
        temperature: options.temperature ?? 0.7,
        max_tokens: options.maxTokens ?? 1000,
        stream: true,
      },
      {
        modelHint: options.model || 'auto',
        role: options.role || 'analyzer',
      }
    );

    // In a real implementation, this would handle SSE streaming
    // For now, just yield the complete response
    yield response?.data?.choices?.[0]?.delta?.content || '';
  } catch (error) {
    console.error('[AI Router] Stream error:', error);
    throw new Error('Failed to stream AI response');
  }
}

/**
 * Example usage in React components:
 * 
 * const [response, setResponse] = useState('');
 * 
 * const handleSubmit = async () => {
 *   const result = await quickChat('Explain quantum computing', {
 *     role: 'analyzer',
 *     temperature: 0.5
 *   });
 *   setResponse(result);
 * };
 */
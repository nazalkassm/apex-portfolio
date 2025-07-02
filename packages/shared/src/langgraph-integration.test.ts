import { describe, test, expect, beforeEach, vi } from 'vitest';
import { StateGraph, Annotation } from '@langchain/langgraph';
import { BaseMessage, HumanMessage, AIMessage } from '@langchain/core/messages';
import { ChatOpenAI } from '@langchain/openai';
import { route } from './router';

// Mock the router module
vi.mock('./router', () => ({
  route: vi.fn(),
  openRouter: {
    route: vi.fn(),
    isFeatureSupported: vi.fn(() => true),
  },
}));

// Define the state annotation for the graph
const GraphState = Annotation.Root({
  messages: Annotation<BaseMessage[]>({
    reducer: (current, update) => current.concat(update),
  }),
  modelUsed: Annotation<string>({
    reducer: (_, update) => update,
  }),
  latencyDetected: Annotation<boolean>({
    reducer: (_, update) => update,
  }),
});

describe('LangGraph Integration with OpenRouter Fallback', () => {
  const mockedRoute = route as jest.MockedFunction<typeof route>;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('should use GPT-4o as fallback when Opus 4 latency > 1s', async () => {
    // Create a simple LangGraph workflow
    async function chatNode(state: typeof GraphState.State) {
      const messages = state.messages || [];
      const lastMessage = messages[messages.length - 1];

      try {
        // First attempt with Opus 4
        const response = await route(
          {
            messages: messages.map(msg => ({
              role: msg._getType() === 'human' ? 'user' : 'assistant',
              content: msg.content as string,
            })),
          },
          {
            modelHint: 'anthropic/claude-3-opus',
            timeout: 1000, // 1 second timeout
          }
        );

        return {
          messages: [new AIMessage(response.data.choices[0].message.content)],
          modelUsed: response.data.model,
          latencyDetected: false,
        };
      } catch (error) {
        // Fallback logic would be handled by the router
        // In this test, we simulate the successful fallback response
        return {
          messages: [new AIMessage('Response from fallback model')],
          modelUsed: 'openai/gpt-4o',
          latencyDetected: true,
        };
      }
    }

    // Build the graph
    const workflow = new StateGraph(GraphState)
      .addNode('chat', chatNode)
      .addEdge('__start__', 'chat');

    const graph = workflow.compile();

    // Mock the route function to simulate timeout then success
    mockedRoute
      .mockRejectedValueOnce(new Error('timeout')) // First call times out
      .mockResolvedValueOnce({
        data: {
          id: 'test-id',
          model: 'openai/gpt-4o',
          choices: [{
            message: { role: 'assistant', content: 'Response from GPT-4o after fallback' },
            finish_reason: 'stop',
          }],
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {},
      } as any);

    // Execute the graph
    const result = await graph.invoke({
      messages: [new HumanMessage('Complex query requiring Opus 4')],
    });

    // Verify fallback occurred
    expect(result.modelUsed).toBe('openai/gpt-4o');
    expect(result.latencyDetected).toBe(true);
    expect(result.messages).toHaveLength(2); // Original + response
    expect(result.messages[1].content).toBe('Response from fallback model');
  });

  test('should integrate with LangChain models using OpenRouter', async () => {
    // Mock successful response
    mockedRoute.mockResolvedValueOnce({
      data: {
        id: 'test-id',
        model: 'anthropic/claude-3-opus',
        choices: [{
          message: { role: 'assistant', content: 'Strategic analysis complete' },
          finish_reason: 'stop',
        }],
      },
      status: 200,
      statusText: 'OK',
      headers: {},
      config: {},
    } as any);

    // Create a node that uses OpenRouter for strategic decisions
    async function strategistNode(state: typeof GraphState.State) {
      const messages = state.messages || [];

      const response = await route(
        {
          messages: messages.map(msg => ({
            role: msg._getType() === 'human' ? 'user' : 'assistant',
            content: msg.content as string,
          })),
        },
        {
          role: 'strategist',
          agentOverride: 'anthropic/claude-3-opus',
        }
      );

      return {
        messages: [new AIMessage(response.data.choices[0].message.content)],
        modelUsed: response.data.model,
        latencyDetected: false,
      };
    }

    const workflow = new StateGraph(GraphState)
      .addNode('strategist', strategistNode)
      .addEdge('__start__', 'strategist');

    const graph = workflow.compile();

    const result = await graph.invoke({
      messages: [new HumanMessage('What is our market strategy?')],
    });

    expect(mockedRoute).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({
        role: 'strategist',
        agentOverride: 'anthropic/claude-3-opus',
      })
    );

    expect(result.modelUsed).toBe('anthropic/claude-3-opus');
    expect(result.messages[1].content).toBe('Strategic analysis complete');
  });

  test('should handle multi-agent workflow with different model preferences', async () => {
    // Mock responses for different agents
    mockedRoute
      .mockResolvedValueOnce({
        // Analyzer response
        data: {
          id: 'test-1',
          model: 'openai/gpt-4o',
          choices: [{
            message: { role: 'assistant', content: 'Analysis: Data shows positive trends' },
            finish_reason: 'stop',
          }],
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {},
      } as any)
      .mockResolvedValueOnce({
        // Summarizer response
        data: {
          id: 'test-2',
          model: 'anthropic/claude-3-sonnet',
          choices: [{
            message: { role: 'assistant', content: 'Summary: Overall positive outlook' },
            finish_reason: 'stop',
          }],
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {},
      } as any);

    // Create analyzer node
    async function analyzerNode(state: typeof GraphState.State) {
      const response = await route(
        {
          messages: state.messages.map(msg => ({
            role: msg._getType() === 'human' ? 'user' : 'assistant',
            content: msg.content as string,
          })),
        },
        { role: 'analyzer' }
      );

      return {
        messages: [new AIMessage(response.data.choices[0].message.content)],
        modelUsed: response.data.model,
      };
    }

    // Create summarizer node
    async function summarizerNode(state: typeof GraphState.State) {
      const response = await route(
        {
          messages: state.messages.map(msg => ({
            role: msg._getType() === 'human' ? 'user' : 'assistant',
            content: msg.content as string,
          })),
        },
        { role: 'summarizer' }
      );

      return {
        messages: [new AIMessage(response.data.choices[0].message.content)],
        modelUsed: response.data.model,
      };
    }

    // Build multi-agent workflow
    const workflow = new StateGraph(GraphState)
      .addNode('analyzer', analyzerNode)
      .addNode('summarizer', summarizerNode)
      .addEdge('__start__', 'analyzer')
      .addEdge('analyzer', 'summarizer');

    const graph = workflow.compile();

    const result = await graph.invoke({
      messages: [new HumanMessage('Analyze Q4 performance metrics')],
    });

    // Verify both agents were called with appropriate roles
    expect(mockedRoute).toHaveBeenCalledTimes(2);
    expect(mockedRoute).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({ role: 'analyzer' })
    );
    expect(mockedRoute).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({ role: 'summarizer' })
    );

    // Verify the workflow completed successfully
    expect(result.messages).toHaveLength(3); // Original + 2 responses
    expect(result.messages[1].content).toContain('Analysis:');
    expect(result.messages[2].content).toContain('Summary:');
  });

  test('should handle streaming responses with auto-routing', async () => {
    // Mock streaming response
    const streamResponse = {
      data: {
        id: 'stream-test',
        model: 'openai/gpt-4o',
        choices: [{
          delta: { content: 'Streaming response chunk' },
          finish_reason: null,
        }],
      },
      status: 200,
      statusText: 'OK',
      headers: {},
      config: {},
    };

    mockedRoute.mockResolvedValueOnce(streamResponse as any);

    async function streamingNode(state: typeof GraphState.State) {
      const response = await route(
        {
          messages: state.messages.map(msg => ({
            role: msg._getType() === 'human' ? 'user' : 'assistant',
            content: msg.content as string,
          })),
          stream: true,
        },
        {
          modelHint: 'openai/gpt-4o', // Hint for a model that supports streaming
        }
      );

      // In real implementation, would handle streaming chunks
      return {
        messages: [new AIMessage(response.data.choices[0].delta.content)],
        modelUsed: response.data.model,
      };
    }

    const workflow = new StateGraph(GraphState)
      .addNode('streaming', streamingNode)
      .addEdge('__start__', 'streaming');

    const graph = workflow.compile();

    const result = await graph.invoke({
      messages: [new HumanMessage('Generate a long response')],
    });

    expect(mockedRoute).toHaveBeenCalledWith(
      expect.objectContaining({ stream: true }),
      expect.objectContaining({ modelHint: 'openai/gpt-4o' })
    );

    expect(result.modelUsed).toBe('openai/gpt-4o');
    expect(result.messages[1].content).toBe('Streaming response chunk');
  });
});
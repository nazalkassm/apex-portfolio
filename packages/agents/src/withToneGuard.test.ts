import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { withToneGuard, toneCritiqueSchema, type ToneCritique, type TracingInterface } from './withToneGuard';
import type { LLMFunctionParams, LLMFunctionOptions } from './withToneGuard';

// Mock the dependencies
vi.mock('@apex-portfolio/shared', () => ({
  route: vi.fn()
}));

import { route } from '@apex-portfolio/shared';

describe('withToneGuard', () => {
  const mockRoute = route as any;

  // Mock tracing
  const mockTracing: TracingInterface = {
    trace: vi.fn(() => ({
      id: 'mock-trace-id',
      span: vi.fn(() => ({
        end: vi.fn()
      })),
      update: vi.fn()
    })),
    generation: vi.fn()
  };

  // Mock agent function
  const mockAgentFn = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should pass through calls without tone guard options', async () => {
    const guardedFn = withToneGuard(mockAgentFn, mockTracing);
    const params: LLMFunctionParams = {
      messages: [{ role: 'user', content: 'Test message' }],
      temperature: 0.7
    };
    const options: LLMFunctionOptions = { modelHint: 'test-model' };

    const expectedResponse = {
      data: {
        choices: [{
          message: { content: 'Test response' }
        }]
      }
    };

    mockAgentFn.mockResolvedValue(expectedResponse);

    const result = await guardedFn(params, options);

    expect(mockAgentFn).toHaveBeenCalledWith(params, options);
    expect(result).toBe(expectedResponse);
    expect(mockRoute).not.toHaveBeenCalled();
  });

  it('should not rewrite when risk score is below threshold', async () => {
    const guardedFn = withToneGuard(mockAgentFn, mockTracing);
    const params: LLMFunctionParams = {
      messages: [{ role: 'user', content: 'Write a professional bio' }],
      temperature: 0.7
    };
    const options = {
      modelHint: 'test-model',
      toneGuard: {
        style: 'professional',
        styleAdjectives: ['professional', 'confident']
      }
    };

    const initialResponse = {
      data: {
        choices: [{
          message: { content: 'I am a skilled professional with extensive experience.' }
        }]
      }
    };

    const lowRiskCritique: ToneCritique = {
      risk_score: 0.1,
      issues: [],
      suggestions: [],
      overall_assessment: 'Excellent tone consistency',
      violated_constraints: []
    };

    mockAgentFn.mockResolvedValue(initialResponse);
    mockRoute.mockResolvedValue({
      data: {
        choices: [{
          message: { content: JSON.stringify(lowRiskCritique) }
        }]
      }
    });

    const result = await guardedFn(params, options);

    // Verify critique was performed
    expect(mockRoute).toHaveBeenCalledTimes(1);
    expect(mockRoute).toHaveBeenCalledWith(
      expect.objectContaining({
        messages: expect.arrayContaining([
          expect.objectContaining({ role: 'system' }),
          expect.objectContaining({ role: 'user', content: expect.stringContaining('professional') })
        ]),
        temperature: 0.3,
        response_format: { type: 'json_object' }
      }),
      expect.objectContaining({
        modelHint: 'anthropic/claude-3-opus-20240229'
      })
    );

    // Verify no rewrite occurred
    expect(mockAgentFn).toHaveBeenCalledTimes(1);
    
    // Verify metadata was added
    expect(result.data.choices[0].message.metadata).toEqual({
      toneGuard: {
        rewritten: false,
        riskScore: 0.1,
        critique: lowRiskCritique
      }
    });
  });

  it('should rewrite content when risk score exceeds threshold', async () => {
    const guardedFn = withToneGuard(mockAgentFn, mockTracing);
    const params: LLMFunctionParams = {
      messages: [{ role: 'user', content: 'Write a formal bio' }],
      temperature: 0.7
    };
    const options = {
      modelHint: 'test-model',
      toneGuard: {
        style: 'formal',
        styleAdjectives: ['formal', 'authoritative'],
        traceId: 'test-trace-id'
      }
    };

    const slangResponse = {
      data: {
        choices: [{
          message: { content: "Hey! I'm basically this cool developer who makes awesome stuff." }
        }],
        usage: { total_tokens: 50 }
      }
    };

    const highRiskCritique: ToneCritique = {
      risk_score: 0.8,
      issues: [
        'Uses informal greeting "Hey!"',
        'Contains slang terms like "cool" and "awesome"',
        'Lacks professional vocabulary'
      ],
      suggestions: [
        'Start with a professional introduction',
        'Use formal vocabulary throughout',
        'Maintain authoritative tone'
      ],
      overall_assessment: 'Significant tone drift detected',
      violated_constraints: ['avoidTerms', 'requireElements']
    };

    const rewrittenResponse = {
      data: {
        choices: [{
          message: { 
            content: 'I am a distinguished software developer specializing in enterprise solutions.',
            metadata: {}
          }
        }],
        usage: { total_tokens: 60 }
      }
    };

    // First call returns slang content
    mockAgentFn.mockResolvedValueOnce(slangResponse);
    // Second call (rewrite) returns formal content
    mockAgentFn.mockResolvedValueOnce(rewrittenResponse);

    // Critique detects high risk
    mockRoute.mockResolvedValue({
      data: {
        choices: [{
          message: { content: JSON.stringify(highRiskCritique) }
        }]
      }
    });

    const result = await guardedFn(params, options);

    // Verify critique was performed
    expect(mockRoute).toHaveBeenCalledTimes(1);

    // Verify rewrite was triggered
    expect(mockAgentFn).toHaveBeenCalledTimes(2);
    
    // Verify the rewrite prompt includes critique feedback
    const rewriteCall = mockAgentFn.mock.calls[1];
    expect(rewriteCall[0].messages).toHaveLength(params.messages.length);
    const lastMessage = rewriteCall[0].messages[rewriteCall[0].messages.length - 1];
    expect(lastMessage.content).toContain('IMPORTANT: The previous attempt had tone consistency issues');
    expect(lastMessage.content).toContain('Uses informal greeting');
    expect(lastMessage.content).toContain('formal tone');

    // Verify metadata indicates rewrite
    expect(result.data.choices[0].message.metadata).toEqual({
      toneGuard: {
        rewritten: true,
        originalRiskScore: 0.8,
        critique: highRiskCritique
      }
    });

    // Verify Langfuse generation was logged
    expect(mockTracing.generation).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'tone-guard-rewrite',
        model: 'test-model',
        metadata: expect.objectContaining({
          originalRiskScore: 0.8,
          style: 'formal',
          violatedConstraints: ['avoidTerms', 'requireElements']
        })
      })
    );
  });

  it('should handle errors gracefully', async () => {
    const guardedFn = withToneGuard(mockAgentFn, mockTracing);
    const params: LLMFunctionParams = {
      messages: [{ role: 'user', content: 'Test message' }]
    };
    const options = {
      toneGuard: {
        style: 'professional',
        styleAdjectives: ['professional']
      }
    };

    const error = new Error('LLM API error');
    mockAgentFn.mockRejectedValue(error);

    // Create a mock trace object that tracks updates
    const mockTraceObject = {
      id: 'mock-trace-id',
      span: vi.fn(() => ({
        end: vi.fn()
      })),
      update: vi.fn()
    };
    
    // Make trace return our mock object
    (mockTracing.trace as any).mockReturnValue(mockTraceObject);

    await expect(guardedFn(params, options)).rejects.toThrow('LLM API error');

    // Verify trace was updated with error
    expect(mockTraceObject.update).toHaveBeenCalledWith({
      level: 'ERROR',
      statusMessage: 'LLM API error'
    });
  });

  it('should validate critique response schema', async () => {
    const guardedFn = withToneGuard(mockAgentFn, mockTracing);
    const params: LLMFunctionParams = {
      messages: [{ role: 'user', content: 'Test message' }]
    };
    const options = {
      toneGuard: {
        style: 'casual',
        styleAdjectives: ['casual', 'friendly']
      }
    };

    mockAgentFn.mockResolvedValue({
      data: {
        choices: [{
          message: { content: 'Test response' }
        }]
      }
    });

    // Return invalid critique format
    mockRoute.mockResolvedValue({
      data: {
        choices: [{
          message: { content: JSON.stringify({ invalid: 'format' }) }
        }]
      }
    });

    await expect(guardedFn(params, options)).rejects.toThrow();
  });

  it('should use correct style constraints for different styles', async () => {
    const guardedFn = withToneGuard(mockAgentFn, mockTracing);
    
    // Test with minimalist style
    const params: LLMFunctionParams = {
      messages: [{ role: 'user', content: 'Write a bio' }]
    };
    const options = {
      toneGuard: {
        style: 'minimalist',
        styleAdjectives: ['minimalist', 'clean']
      }
    };

    mockAgentFn.mockResolvedValue({
      data: {
        choices: [{
          message: { content: 'Simple. Direct. Effective.' }
        }]
      }
    });

    mockRoute.mockResolvedValue({
      data: {
        choices: [{
          message: { content: JSON.stringify({
            risk_score: 0.05,
            issues: [],
            suggestions: [],
            overall_assessment: 'Perfect minimalist tone',
            violated_constraints: []
          }) }
        }]
      }
    });

    await guardedFn(params, options);

    // Verify the critique prompt includes minimalist constraints
    const critiqueCall = mockRoute.mock.calls[0];
    expect(critiqueCall[0].messages[1].content).toContain('minimalist');
    expect(critiqueCall[0].messages[1].content).toContain('simplicityFocus');
  });
});
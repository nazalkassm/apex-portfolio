import { z } from 'zod';
import { route } from '@apex-portfolio/shared';
import styleGuide from './styleGuide.json';

// Tracing interface - will be injected or mocked
export interface TracingInterface {
  trace: (params: any) => any;
  generation: (params: any) => void;
}

// Default no-op tracing for when Langfuse is not available
const noOpTracing: TracingInterface = {
  trace: (_params: any) => ({
    id: 'no-op-trace',
    span: () => ({ end: () => {} }),
    update: () => {}
  }),
  generation: () => {}
};

// Schema for tone critique result
export const toneCritiqueSchema = z.object({
  risk_score: z.number().min(0).max(1).describe('Risk score for tone deviation (0-1)'),
  issues: z.array(z.string()).describe('Specific tone/style violations found'),
  suggestions: z.array(z.string()).describe('Suggestions for improving tone consistency'),
  overall_assessment: z.string().describe('Summary of tone alignment'),
  violated_constraints: z.array(z.string()).describe('Specific style guide constraints violated')
});

export type ToneCritique = z.infer<typeof toneCritiqueSchema>;

// Self-critique prompt template
export const TONE_CRITIQUE_PROMPT_TEMPLATE = `You are an expert copy editor specializing in tone consistency and brand voice alignment.

Analyze the following content for tone deviation from the specified style guide.

Target Style: {{style}}
Style Adjectives: {{styleAdjectives}}
Content to Evaluate:
"{{content}}"

Style Guide Constraints:
{{constraints}}

Evaluation Criteria:
{{evaluationCriteria}}

Evaluate the content based on:
1. Tone Consistency (40% weight): How well does it match the {{style}} tone?
2. Vocabulary Alignment (30% weight): Does it use appropriate vocabulary?
3. Structural Compliance (20% weight): Does it follow sentence structure guidelines?
4. Brand Voice (10% weight): Is it consistent with the overall brand personality?

Provide a risk score (0-1) where:
- 0.0-0.15: Excellent alignment, no rewrite needed
- 0.16-0.30: Minor deviations, optional improvements
- 0.31-0.50: Moderate issues, rewrite recommended
- 0.51-1.0: Significant deviation, rewrite required

List specific violations and actionable suggestions for improvement.`;

// Type for LLM function parameters
export interface LLMFunctionParams {
  messages: Array<{ role: string; content: string }>;
  temperature?: number;
  max_tokens?: number;
  response_format?: { type: string };
}

export interface LLMFunctionOptions {
  modelHint?: string;
  timeout?: number;
}

export interface ToneGuardOptions {
  style: string;
  styleAdjectives: string[];
  traceId?: string;
  sessionId?: string;
  userId?: string;
}

// Helper function to get style constraints from the guide
function getStyleConstraints(style: string): any {
  const styleKey = style.toLowerCase();
  return styleGuide.toneStyles[styleKey as keyof typeof styleGuide.toneStyles] || styleGuide.toneStyles.professional;
}

// Helper function to interpolate template
function interpolateTemplate(template: string, values: Record<string, any>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    return values[key] || match;
  });
}

// Main withToneGuard mixin function
export function withToneGuard(
  agentFn: (params: LLMFunctionParams, options?: LLMFunctionOptions) => Promise<any>,
  tracing: TracingInterface = noOpTracing
) {
  return async function guardedAgentFn(
    params: LLMFunctionParams,
    options?: LLMFunctionOptions & { toneGuard?: ToneGuardOptions }
  ): Promise<any> {
    // If no tone guard options, proceed normally
    if (!options?.toneGuard) {
      return agentFn(params, options);
    }

    const { style, styleAdjectives, traceId, sessionId, userId } = options.toneGuard;
    
    // Start Langfuse trace
    const langfuseTrace = tracing.trace({
      id: traceId,
      name: 'tone-guard-wrapper',
      sessionId,
      userId,
      tags: ['tone-guard', `style:${style}`],
      metadata: { styleAdjectives }
    });

    try {
      // Step 1: Generate initial content
      const generationSpan = langfuseTrace.span({
        name: 'initial-generation',
        input: params
      });

      const initialResponse = await agentFn(params, options);
      const content = initialResponse.data?.choices?.[0]?.message?.content || '';

      generationSpan.end({
        output: content,
        level: 'INFO'
      });

      // Step 2: Critique the content for tone
      const critiqueSpan = langfuseTrace.span({
        name: 'tone-critique',
        input: { content, style, styleAdjectives }
      });

      const styleConstraints = getStyleConstraints(style);
      const critiquePrompt = interpolateTemplate(TONE_CRITIQUE_PROMPT_TEMPLATE, {
        style,
        styleAdjectives: styleAdjectives.join(', '),
        content,
        constraints: JSON.stringify(styleConstraints.constraints, null, 2),
        evaluationCriteria: JSON.stringify(styleGuide.evaluationCriteria, null, 2)
      });

      const critiqueResponse = await route(
        {
          messages: [
            { 
              role: 'system', 
              content: 'You are an expert copy editor. Analyze content for tone consistency and provide structured feedback.'
            },
            { role: 'user', content: critiquePrompt }
          ],
          temperature: 0.3,
          max_tokens: 500,
          response_format: { type: 'json_object' }
        },
        {
          modelHint: 'anthropic/claude-3-opus-20240229',
          timeout: 30000
        }
      );

      const critiqueContent = critiqueResponse.data?.choices?.[0]?.message?.content || '{}';
      const critique = toneCritiqueSchema.parse(JSON.parse(critiqueContent));

      critiqueSpan.end({
        output: critique,
        level: critique.risk_score > styleGuide.riskThresholds.rewriteTrigger ? 'WARNING' : 'INFO'
      });

      // Step 3: Rewrite if risk score exceeds threshold
      if (critique.risk_score > styleGuide.riskThresholds.rewriteTrigger) {
        const rewriteSpan = langfuseTrace.span({
          name: 'tone-rewrite',
          input: { 
            originalContent: content, 
            critique,
            riskScore: critique.risk_score 
          },
          tags: ['auto-rewrite']
        });

        // Enhance original prompt with critique feedback
        const lastMessage = params.messages[params.messages.length - 1];
        if (!lastMessage) {
          throw new Error('No messages to rewrite');
        }
        const rewritePrompt = `${lastMessage.content}

IMPORTANT: The previous attempt had tone consistency issues:
${critique.issues.join('\n- ')}

Please rewrite with these improvements:
${critique.suggestions.join('\n- ')}

Ensure the content strictly adheres to the ${style} tone and uses these style adjectives: ${styleAdjectives.join(', ')}.`;

        const rewriteParams: LLMFunctionParams = {
          ...params,
          messages: [
            ...params.messages.slice(0, -1),
            { role: lastMessage.role, content: rewritePrompt }
          ]
        };

        const rewriteResponse = await agentFn(rewriteParams, options);
        const rewrittenContent = rewriteResponse.data?.choices?.[0]?.message?.content || '';

        rewriteSpan.end({
          output: rewrittenContent,
          level: 'INFO'
        });

        // Log generation event for tracking
        tracing.generation({
          name: 'tone-guard-rewrite',
          model: options.modelHint || 'unknown',
          modelParameters: {
            temperature: params.temperature,
            maxTokens: params.max_tokens
          },
          input: rewritePrompt,
          output: rewrittenContent,
          metadata: {
            originalRiskScore: critique.risk_score,
            style,
            styleAdjectives,
            violatedConstraints: critique.violated_constraints
          },
          traceId: langfuseTrace.id
        });

        // Update response with rewritten content
        rewriteResponse.data.choices[0].message.metadata = {
          toneGuard: {
            rewritten: true,
            originalRiskScore: critique.risk_score,
            critique
          }
        };

        langfuseTrace.update({
          output: {
            rewritten: true,
            riskScore: critique.risk_score,
            finalContent: rewrittenContent
          }
        });

        return rewriteResponse;
      }

      // No rewrite needed, add metadata
      initialResponse.data.choices[0].message.metadata = {
        toneGuard: {
          rewritten: false,
          riskScore: critique.risk_score,
          critique
        }
      };

      langfuseTrace.update({
        output: {
          rewritten: false,
          riskScore: critique.risk_score,
          finalContent: content
        }
      });

      return initialResponse;

    } catch (error) {
      langfuseTrace.update({
        level: 'ERROR',
        statusMessage: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  };
}
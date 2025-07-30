import { Annotation } from '@langchain/langgraph';
import { z } from 'zod';
import { createClient } from '@supabase/supabase-js';
import { route, MemoryService } from '@apex-portfolio/shared';

// Define the output schema using Zod
export const strategistOutputSchema = z.object({
  sections: z.array(z.string()).min(1).describe('Site map sections for the portfolio'),
  seo_keywords: z.array(z.string()).min(1).max(10).describe('Top SEO keywords')
});

export type StrategistOutput = z.infer<typeof strategistOutputSchema>;

// Define the state type for the strategist agent
export const StrategistState = Annotation.Root({
  jobId: Annotation<string>({
    reducer: (_, update) => update,
  }),
  wizardInputId: Annotation<number | null>({
    reducer: (_, update) => update,
  }),
  wizardData: Annotation<{
    name: string;
    headline: string;
    bio_length: string;
    style_adjectives: string[];
    gpt_response?: any;
    cv_text?: string;
    cv_data?: any;
  } | null>({
    reducer: (_, update) => update,
  }),
  strategistOutput: Annotation<StrategistOutput | null>({
    reducer: (_, update) => update,
  }),
  error: Annotation<string | null>({
    reducer: (_, update) => update,
  }),
  retryCount: Annotation<number>({
    reducer: (current, update) => current + update,
    default: () => 0,
  }),
});

export type State = typeof StrategistState.State;

// Initialize Supabase client
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY!
);

// System prompt for the strategist
const STRATEGIST_SYSTEM_PROMPT = `You are a strategic portfolio architect specializing in personal branding and SEO optimization. 
Your role is to analyze the user's profile and create an optimal site structure and SEO strategy.

Based on the provided information, you must:
1. Design a logical site map with sections that showcase the person's skills and experience
2. Identify the top 10 SEO keywords that will help the portfolio rank well in search engines

Consider:
- The person's professional headline and expertise
- Their style preferences (adjectives provided)
- Best practices for portfolio site structure
- SEO keywords should be specific and relevant to their niche

Your response must be a valid JSON object matching this exact structure:
{
  "sections": ["Home", "About", "Portfolio", "Skills", "Experience", "Blog", "Contact"],
  "seo_keywords": ["keyword1", "keyword2", "keyword3", "keyword4", "keyword5", "keyword6", "keyword7", "keyword8", "keyword9", "keyword10"]
}`;

// Main strategist node implementation
export async function strategistNode(state: State): Promise<Partial<State>> {
  console.log('[Strategist] Starting analysis...');
  
  try {
    // Validate required state
    if (!state.wizardData) {
      throw new Error('Missing wizard data in state');
    }

    // Get similar user profiles for personalization
    let similarProfilesContext = '';
    try {
      const memoryService = new MemoryService(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_KEY!,
        process.env.OPENROUTER_API_KEY!
      );

      // Query for similar profiles
      const { data: similarProfiles } = await supabase
        .from('wizard_inputs')
        .select('job_id, name, headline, style_adjectives, gpt_response')
        .neq('job_id', state.jobId)
        .order('created_at', { ascending: false })
        .limit(5);

      if (similarProfiles && similarProfiles.length > 0) {
        // Get embeddings for similarity check
        const profileText = `${state.wizardData.name} ${state.wizardData.headline} ${state.wizardData.style_adjectives.join(' ')}`;
        const similarUsers = await memoryService.getSimilarUsersByText(profileText, 0.4, 3);
        
        if (similarUsers.length > 0) {
          const relevantProfiles = similarProfiles.filter(p => 
            similarUsers.some(su => su.user_id === p.job_id)
          );
          
          if (relevantProfiles.length > 0) {
            similarProfilesContext = `\n\nSimilar successful portfolios for inspiration:
${relevantProfiles.map(p => `- ${p.headline}: Style: ${p.style_adjectives.join(', ')}`).join('\n')}`;
          }
        }
      }
    } catch (memoryError) {
      console.log('[Strategist] Memory service error (non-fatal):', memoryError);
    }

    const { name, headline, style_adjectives, gpt_response, cv_text, cv_data } = state.wizardData;
    
    // Build CV context if available
    let cvContext = '';
    if (cv_data) {
      const cvInfo: string[] = [];
      if (cv_data.experience?.length > 0) {
        cvInfo.push(`Experience: ${cv_data.experience.length} positions`);
      }
      if (cv_data.skills?.length > 0) {
        cvInfo.push(`Skills: ${cv_data.skills.slice(0, 10).join(', ')}`);
      }
      if (cv_data.education?.length > 0) {
        cvInfo.push(`Education: ${cv_data.education.map((e: any) => e.degree).join(', ')}`);
      }
      if (cv_data.projects?.length > 0) {
        cvInfo.push(`Projects: ${cv_data.projects.length} projects`);
      }
      if (cvInfo.length > 0) {
        cvContext = `\n\nCV Information:\n${cvInfo.join('\n')}`;
      }
    } else if (cv_text) {
      cvContext = `\n\nCV Summary: ${cv_text.substring(0, 500)}...`;
    }
    
    // Construct the prompt
    const userPrompt = `Create a portfolio site structure and SEO strategy for:

Name: ${name}
Professional Headline: ${headline}
Style Preferences: ${style_adjectives.join(', ')}
${gpt_response?.bio ? `Bio: ${gpt_response.bio}` : ''}
${gpt_response?.specialties ? `Specialties: ${gpt_response.specialties.join(', ')}` : ''}
${gpt_response?.keywords ? `Initial Keywords: ${gpt_response.keywords.join(', ')}` : ''}${cvContext}${similarProfilesContext}

Generate an optimal site map with sections and the top 10 SEO keywords for maximum visibility.`;

    console.log('[Strategist] Calling Opus 4 via OpenRouter...');
    
    const startTime = Date.now();
    
    // Call Opus 4 via OpenRouter with strategist role
    const response = await route(
      {
        messages: [
          { role: 'system', content: STRATEGIST_SYSTEM_PROMPT },
          { role: 'user', content: userPrompt }
        ],
        temperature: 0.7,
        max_tokens: 1000,
        response_format: { type: 'json_object' }
      },
      {
        role: 'strategist',
        modelHint: 'google/gemini-2.5-pro',
        maxRetries: 3
      }
    );

    const latency = Date.now() - startTime;
    
    // Parse and validate the response
    const content = response.data.choices[0]?.message?.content;
    if (!content) {
      throw new Error('No content in model response');
    }

    const parsedOutput = JSON.parse(content);
    const validatedOutput = strategistOutputSchema.parse(parsedOutput);

    console.log('[Strategist] Analysis complete:', {
      sections: validatedOutput.sections.length,
      keywords: validatedOutput.seo_keywords.length,
      latency: `${latency}ms`
    });

    // Store the results in Supabase
    const { error: dbError } = await supabase
      .from('strategist_outputs')
      .insert([{
        job_id: state.jobId,
        wizard_input_id: state.wizardInputId,
        sections: validatedOutput.sections,
        seo_keywords: validatedOutput.seo_keywords,
        model_used: response.data.model || 'anthropic/claude-3-opus',
        prompt_tokens: response.data.usage?.prompt_tokens,
        completion_tokens: response.data.usage?.completion_tokens,
        total_tokens: response.data.usage?.total_tokens,
        latency_ms: latency,
        retry_count: state.retryCount || 0
      }])
      .select()
      .single();

    if (dbError) {
      console.error('[Strategist] Database error:', dbError);
      throw new Error(`Failed to store strategist output: ${dbError.message}`);
    }

    // Return updated state
    return {
      strategistOutput: validatedOutput,
      error: null
    };

  } catch (error) {
    console.error('[Strategist] Error:', error);
    
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    
    // Check if we should retry
    const currentRetries = state.retryCount || 0;
    const maxRetries = 3;
    
    if (currentRetries < maxRetries) {
      console.log(`[Strategist] Retrying... (${currentRetries + 1}/${maxRetries})`);
      
      // Store error attempt in database
      await supabase
        .from('strategist_outputs')
        .insert([{
          job_id: state.jobId,
          wizard_input_id: state.wizardInputId,
          sections: [],
          seo_keywords: [],
          model_used: 'anthropic/claude-3-opus',
          error_message: errorMessage,
          retry_count: currentRetries + 1
        }]);
      
      return {
        error: errorMessage,
        retryCount: 1 // Increment retry count
      };
    }
    
    // Max retries exceeded, fail permanently
    return {
      error: `Failed after ${maxRetries} retries: ${errorMessage}`,
      strategistOutput: null
    };
  }
}

// Helper function to fetch wizard data from Supabase
export async function fetchWizardData(jobId: string): Promise<State['wizardData'] & { id: number }> {
  const { data, error } = await supabase
    .from('wizard_inputs')
    .select('*')
    .eq('job_id', jobId)
    .single();

  if (error || !data) {
    throw new Error(`Failed to fetch wizard data: ${error?.message || 'Not found'}`);
  }

  return {
    id: data.id,
    name: data.name,
    headline: data.headline,
    bio_length: data.bio_length,
    style_adjectives: data.style_adjectives,
    gpt_response: data.gpt_response
  };
}

// Convenience function to run strategist analysis
export async function runStrategistAnalysis(jobId: string): Promise<StrategistOutput> {
  // Fetch wizard data
  const wizardData = await fetchWizardData(jobId);
  
  // Create initial state
  const initialState: State = {
    jobId,
    wizardInputId: wizardData.id,
    wizardData,
    strategistOutput: null,
    error: null,
    retryCount: 0
  };
  
  // Run the node
  let currentState = initialState;
  let attempts = 0;
  const maxAttempts = 4; // Initial + 3 retries
  
  while (attempts < maxAttempts) {
    const result = await strategistNode(currentState);
    currentState = { ...currentState, ...result };
    
    if (currentState.strategistOutput) {
      return currentState.strategistOutput;
    }
    
    if (currentState.error && currentState.retryCount >= 3) {
      throw new Error(currentState.error);
    }
    
    attempts++;
  }
  
  throw new Error('Failed to complete strategist analysis');
}
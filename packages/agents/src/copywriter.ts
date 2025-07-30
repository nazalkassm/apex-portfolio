import { Annotation } from '@langchain/langgraph';
import { z } from 'zod';
import { createClient } from '@supabase/supabase-js';
import { route, MemoryService } from '@apex-portfolio/shared';
import type { StrategistOutput } from './strategist';

// Define the critique result schema
export const critiqueResultSchema = z.object({
  risk_score: z.number().min(0).max(1).describe('Risk score for tone drift (0-1)'),
  issues: z.array(z.string()).describe('List of identified tone/style issues'),
  suggestions: z.array(z.string()).describe('Suggestions for improvement'),
  overall_assessment: z.string().describe('Overall assessment of the copy')
});

export type CritiqueResult = z.infer<typeof critiqueResultSchema>;

// Define the state type for the copywriter agent
export const CopywriterState = Annotation.Root({
  jobId: Annotation<string>({
    reducer: (_, update) => update,
  }),
  strategistOutputId: Annotation<number | null>({
    reducer: (_, update) => update,
  }),
  wizardData: Annotation<{
    name: string;
    headline: string;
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
  currentSection: Annotation<string | null>({
    reducer: (_, update) => update,
  }),
  sectionCopies: Annotation<Record<string, {
    draft: string;
    critique: CritiqueResult;
    final: string;
    rewriteRequired: boolean;
  }>>({
    reducer: (current, update) => ({ ...current, ...update }),
    default: () => ({}),
  }),
  error: Annotation<string | null>({
    reducer: (_, update) => update,
  }),
});

export type State = typeof CopywriterState.State;

// Initialize Supabase client
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY!
);

// System prompts
const COPYWRITER_SYSTEM_PROMPT = `You are an expert copywriter specializing in personal portfolio websites. 
Your task is to write compelling, engaging copy for a specific section of a portfolio website.

Guidelines:
- Write approximately 120 words for the section
- Match the tone and style based on the provided style adjectives
- Make the copy personal and authentic to the individual
- Use active voice and clear, concise language
- Avoid clichés and generic statements
- Focus on unique value propositions and achievements

Remember: The copy should feel genuine and reflect the person's professional identity.`;

const CRITIQUE_SYSTEM_PROMPT = `You are a copy editor with expertise in tone consistency and brand voice.
Your role is to critique portfolio copy for tone drift and style consistency.

Evaluate the copy based on:
1. Alignment with the specified style adjectives
2. Consistency with the person's professional identity
3. Authenticity and genuineness
4. Clarity and engagement
5. Avoidance of clichés or generic language

Provide a risk score (0-1) where:
- 0.0-0.15: Excellent alignment, no issues
- 0.16-0.30: Minor tone drift, small adjustments needed
- 0.31-0.50: Moderate issues, noticeable inconsistencies
- 0.51-1.0: Significant tone drift, major rewrite needed

Be specific about issues and provide actionable suggestions.`;

// Helper function to generate copy for a section
async function generateSectionCopy(
  section: string,
  wizardData: State['wizardData'],
  context: string
): Promise<{ copy: string; tokens: number; latency: number }> {
  // Build CV context for the specific section
  let cvSectionContext = '';
  if (wizardData!.cv_data) {
    const cvData = wizardData!.cv_data;
    
    if (section.toLowerCase().includes('experience') && cvData.experience?.length > 0) {
      cvSectionContext = `\n\nActual Experience:\n${cvData.experience.slice(0, 3).map((exp: any) => 
        `- ${exp.title} at ${exp.company} (${exp.duration})`
      ).join('\n')}`;
    } else if (section.toLowerCase().includes('skill') && cvData.skills?.length > 0) {
      cvSectionContext = `\n\nActual Skills: ${cvData.skills.join(', ')}`;
    } else if (section.toLowerCase().includes('education') && cvData.education?.length > 0) {
      cvSectionContext = `\n\nEducation:\n${cvData.education.map((edu: any) => 
        `- ${edu.degree} from ${edu.school}`
      ).join('\n')}`;
    } else if (section.toLowerCase().includes('project') && cvData.projects?.length > 0) {
      cvSectionContext = `\n\nProjects:\n${cvData.projects.slice(0, 3).map((proj: any) => 
        `- ${proj.name}: ${proj.description}`
      ).join('\n')}`;
    } else if (section.toLowerCase().includes('about') && cvData.summary) {
      cvSectionContext = `\n\nProfessional Summary: ${cvData.summary}`;
    }
  }

  const prompt = `Write compelling copy for the "${section}" section of ${wizardData!.name}'s portfolio website.

Context:
- Professional headline: ${wizardData!.headline}
- Style: ${wizardData!.style_adjectives.join(', ')}
- Additional context: ${context}${cvSectionContext}

Write approximately 120 words that captures their unique value and personality. If actual data from their CV is provided, use it to create accurate and specific content.`;

  const startTime = Date.now();
  
  const response = await route(
    {
      messages: [
        { role: 'system', content: COPYWRITER_SYSTEM_PROMPT },
        { role: 'user', content: prompt }
      ],
      temperature: 0.8,
      max_tokens: 200,
    },
    {
      modelHint: 'openai/gpt-4o', // Using gpt-4o for availability
      timeout: 30000
    }
  );

  const latency = Date.now() - startTime;
  const copy = response.data.choices[0]?.message?.content || '';
  const tokens = response.data.usage?.total_tokens || 0;

  return { copy, tokens, latency };
}

// Helper function to critique copy
async function critiqueCopy(
  section: string,
  copy: string,
  wizardData: State['wizardData']
): Promise<{ critique: CritiqueResult; tokens: number; latency: number }> {
  const prompt = `Critique the following copy for the "${section}" section of a portfolio website.

Person: ${wizardData!.name}
Style adjectives: ${wizardData!.style_adjectives.join(', ')}
Professional identity: ${wizardData!.headline}

Copy to critique:
"${copy}"

Evaluate for tone drift and style consistency. Provide a risk score and detailed feedback.`;

  const startTime = Date.now();
  
  const response = await route(
    {
      messages: [
        { role: 'system', content: CRITIQUE_SYSTEM_PROMPT },
        { role: 'user', content: prompt }
      ],
      temperature: 0.3, // Lower temperature for more consistent critique
      max_tokens: 300,
      response_format: { type: 'json_object' }
    },
    {
      modelHint: 'openai/gpt-4o',
      timeout: 30000
    }
  );

  const latency = Date.now() - startTime;
  const content = response.data.choices[0]?.message?.content || '';
  const critique = critiqueResultSchema.parse(JSON.parse(content));
  const tokens = response.data.usage?.total_tokens || 0;

  return { critique, tokens, latency };
}

// Helper function to generate OG metadata
async function generateOGMetadata(
  wizardData: State['wizardData'],
  strategistOutput: State['strategistOutput']
): Promise<{ ogTitle: string; ogDescription: string; ogImagePrompt: string; tokens: number; latency: number }> {
  const prompt = `Generate Open Graph metadata for ${wizardData!.name}'s portfolio website.

Profile:
- Name: ${wizardData!.name}
- Headline: ${wizardData!.headline}
- Style: ${wizardData!.style_adjectives.join(', ')}
- Keywords: ${strategistOutput!.seo_keywords.slice(0, 5).join(', ')}

Create:
1. og_title: Compelling title (max 60 chars) that includes their name
2. og_description: Engaging description (max 160 chars) highlighting their expertise
3. og_image_prompt: Detailed prompt for generating a 1200x630 hero image that represents their professional identity

Return as JSON with keys: og_title, og_description, og_image_prompt`;

  const startTime = Date.now();
  
  const response = await route(
    {
      messages: [
        { role: 'system', content: 'You are an expert in social media optimization and visual storytelling.' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.7,
      max_tokens: 300,
      response_format: { type: 'json_object' }
    },
    {
      modelHint: 'openai/gpt-4o',
      timeout: 30000
    }
  );

  const latency = Date.now() - startTime;
  const content = response.data.choices[0]?.message?.content || '';
  const parsed = JSON.parse(content);
  const tokens = response.data.usage?.total_tokens || 0;

  return {
    ogTitle: parsed.og_title,
    ogDescription: parsed.og_description,
    ogImagePrompt: parsed.og_image_prompt,
    tokens,
    latency
  };
}

// Main copywriter node implementation
export async function copywriterNode(state: State): Promise<Partial<State>> {
  console.log('[Copywriter] Starting copy generation...');
  
  try {
    // Validate required state
    if (!state.wizardData || !state.strategistOutput) {
      throw new Error('Missing required data in state');
    }

    if (!state.currentSection) {
      throw new Error('No section specified for copywriting');
    }

    const section = state.currentSection;
    const { wizardData, strategistOutput } = state;

    console.log(`[Copywriter] Generating copy for section: ${section}`);

    // Get similar profiles for copy inspiration
    let similarCopyExamples = '';
    try {
      const memoryService = new MemoryService(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_KEY!,
        process.env.OPENROUTER_API_KEY!
      );

      // Query for similar profiles
      const profileText = `${wizardData.name} ${wizardData.headline} ${wizardData.style_adjectives.join(' ')}`;
      const similarUsers = await memoryService.getSimilarUsersByText(profileText, 0.4, 3);
      
      if (similarUsers.length > 0) {
        // Get copywriter outputs for similar users
        const { data: similarCopies } = await supabase
          .from('copywriter_outputs')
          .select('section_name, final_copy')
          .in('job_id', similarUsers.map(u => u.user_id))
          .eq('section_name', section)
          .limit(2);

        if (similarCopies && similarCopies.length > 0) {
          similarCopyExamples = `\n\nExamples from similar profiles (for style reference only):
${similarCopies.map(sc => `- ${sc.final_copy.substring(0, 100)}...`).join('\n')}`;
        }
      }
    } catch (memoryError) {
      console.log('[Copywriter] Memory service error (non-fatal):', memoryError);
    }

    // Build context from wizard and strategist data
    const context = [
      wizardData.gpt_response?.bio ? `Bio: ${wizardData.gpt_response.bio}` : '',
      wizardData.gpt_response?.tagline ? `Tagline: ${wizardData.gpt_response.tagline}` : '',
      wizardData.gpt_response?.specialties ? `Specialties: ${wizardData.gpt_response.specialties.join(', ')}` : '',
      `Target SEO keywords: ${strategistOutput.seo_keywords.slice(0, 5).join(', ')}`,
      similarCopyExamples
    ].filter(Boolean).join('\n');

    let totalLatency = 0;

    // Step 1: Generate initial draft
    console.log('[Copywriter] Generating initial draft...');
    const { copy: draftCopy, tokens: draftTokens, latency: draftLatency } = 
      await generateSectionCopy(section, wizardData, context);
    totalLatency += draftLatency;

    // Step 2: Critique the draft
    console.log('[Copywriter] Critiquing draft for tone consistency...');
    const { critique, tokens: critiqueTokens, latency: critiqueLatency } = 
      await critiqueCopy(section, draftCopy, wizardData);
    totalLatency += critiqueLatency;

    console.log(`[Copywriter] Risk score: ${critique.risk_score}`);

    let finalCopy = draftCopy;
    let rewriteRequired = false;
    let rewriteTokens = 0;

    // Step 3: Rewrite if risk score > 0.15
    if (critique.risk_score > 0.15) {
      console.log('[Copywriter] Risk score exceeds threshold, rewriting...');
      rewriteRequired = true;

      const rewritePrompt = `Rewrite the following copy to address these issues:
${critique.issues.join('\n- ')}

Suggestions:
${critique.suggestions.join('\n- ')}

Original copy: "${draftCopy}"

Maintain the ~120 word length and ensure it aligns with the ${wizardData.style_adjectives.join(', ')} style.`;

      const rewriteStart = Date.now();
      const rewriteResponse = await route(
        {
          messages: [
            { role: 'system', content: COPYWRITER_SYSTEM_PROMPT },
            { role: 'user', content: rewritePrompt }
          ],
          temperature: 0.7,
          max_tokens: 200,
        },
        {
          modelHint: 'openai/gpt-4o',
          timeout: 30000
        }
      );
      
      totalLatency += (Date.now() - rewriteStart);
      finalCopy = rewriteResponse.data.choices[0]?.message?.content || draftCopy;
      rewriteTokens = rewriteResponse.data.usage?.total_tokens || 0;
    }

    // Generate OG metadata for the first section only
    let ogData: { ogTitle?: string; ogDescription?: string; ogImagePrompt?: string } = {};
    
    if (section === strategistOutput.sections[0]) {
      console.log('[Copywriter] Generating OG metadata for first section...');
      const { ogTitle, ogDescription, ogImagePrompt, latency: ogLatency } = 
        await generateOGMetadata(wizardData, strategistOutput);
      
      ogData = { ogTitle, ogDescription, ogImagePrompt };
      totalLatency += ogLatency;
      
      console.log('[Copywriter] OG metadata generated');
    }

    // Store results in database
    const { error: dbError } = await supabase
      .from('copywriter_outputs')
      .insert([{
        job_id: state.jobId,
        strategist_output_id: state.strategistOutputId,
        section_name: section,
        draft_copy: draftCopy,
        critique_result: critique,
        risk_score: critique.risk_score,
        final_copy: finalCopy,
        rewrite_required: rewriteRequired,
        model_used: 'openai/gpt-4o',
        draft_tokens: draftTokens,
        critique_tokens: critiqueTokens,
        rewrite_tokens: rewriteTokens,
        total_latency_ms: totalLatency,
        ...(ogData.ogTitle && {
          og_title: ogData.ogTitle,
          og_description: ogData.ogDescription,
          og_image_prompt: ogData.ogImagePrompt
        })
      }]);

    if (dbError) {
      console.error('[Copywriter] Database error:', dbError);
      throw new Error(`Failed to store copywriter output: ${dbError.message}`);
    }

    // Update state with the section copy
    const sectionResult = {
      draft: draftCopy,
      critique,
      final: finalCopy,
      rewriteRequired
    };

    console.log(`[Copywriter] Completed section "${section}" (rewrite: ${rewriteRequired})`);

    return {
      sectionCopies: {
        [section]: sectionResult
      },
      error: null
    };

  } catch (error) {
    console.error('[Copywriter] Error:', error);
    
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    
    return {
      error: errorMessage
    };
  }
}

// Helper function to process all sections
export async function processAllSections(state: State): Promise<State> {
  if (!state.strategistOutput?.sections) {
    throw new Error('No sections available from strategist');
  }

  const sections = state.strategistOutput.sections;
  let currentState = state;

  for (const section of sections) {
    console.log(`[Copywriter] Processing section: ${section}`);
    
    // Update current section
    currentState = {
      ...currentState,
      currentSection: section
    };

    // Run copywriter node for this section
    const result = await copywriterNode(currentState);
    
    // Update state with results
    currentState = {
      ...currentState,
      ...result
    };

    // Check for errors
    if (currentState.error) {
      console.error(`[Copywriter] Failed to process section "${section}": ${currentState.error}`);
      break;
    }
  }

  return currentState;
}

// Helper function to fetch strategist output
export async function fetchStrategistOutput(jobId: string): Promise<{
  id: number;
  output: StrategistOutput;
  wizardData: State['wizardData'];
}> {
  const { data, error } = await supabase
    .from('strategist_outputs')
    .select(`
      id,
      sections,
      seo_keywords,
      wizard_inputs!inner(
        name,
        headline,
        style_adjectives,
        gpt_response
      )
    `)
    .eq('job_id', jobId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (error || !data) {
    throw new Error(`Failed to fetch strategist output: ${error?.message || 'Not found'}`);
  }

  return {
    id: data.id,
    output: {
      sections: data.sections,
      seo_keywords: data.seo_keywords
    },
    wizardData: {
      name: (data as any).wizard_inputs.name,
      headline: (data as any).wizard_inputs.headline,
      style_adjectives: (data as any).wizard_inputs.style_adjectives,
      gpt_response: (data as any).wizard_inputs.gpt_response
    }
  };
}

// Convenience function to run copywriter for all sections
export async function runCopywriterForAllSections(jobId: string): Promise<State['sectionCopies']> {
  // Fetch required data
  const { id, output, wizardData } = await fetchStrategistOutput(jobId);

  // Create initial state
  const initialState: State = {
    jobId,
    strategistOutputId: id,
    wizardData,
    strategistOutput: output,
    currentSection: null,
    sectionCopies: {},
    error: null
  };

  // Process all sections
  const finalState = await processAllSections(initialState);

  if (finalState.error) {
    throw new Error(`Copywriter failed: ${finalState.error}`);
  }

  return finalState.sectionCopies;
}
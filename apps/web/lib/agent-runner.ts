import { createClient } from '@supabase/supabase-js';
import { route } from '@apex-portfolio/shared';
import { z } from 'zod';

// Schema definitions
const strategistOutputSchema = z.object({
  sections: z.array(z.string()),
  seo_keywords: z.array(z.string()),
});

const sectionCopySchema = z.record(z.object({
  headline: z.string().optional(),
  subheadline: z.string().optional(),
  content: z.string(),
}));

const colorPaletteSchema = z.object({
  primary: z.string(),
  secondary: z.string(),
  accent: z.string(),
  background: z.string().optional(),
  text: z.string().optional(),
});

export interface AgentRunResult {
  strategist: any;
  copywriter: any;
  designer: any;
}

// Helper function to clean JSON from markdown code blocks
function cleanJsonResponse(content: string): string {
  console.log('[JSON Cleaner] Original content:', content);
  console.log('[JSON Cleaner] Content length:', content.length);
  
  let cleaned = content;
  
  // Remove markdown code blocks
  if (cleaned.includes('```json')) {
    cleaned = cleaned.replace(/```json\s*/g, '').replace(/```\s*/g, '');
    console.log('[JSON Cleaner] Removed ```json blocks');
  }
  // Also handle generic code blocks
  if (cleaned.includes('```')) {
    cleaned = cleaned.replace(/```\s*/g, '');
    console.log('[JSON Cleaner] Removed ``` blocks');
  }
  
  // Trim whitespace
  cleaned = cleaned.trim();
  
  // Log first 200 chars of cleaned content
  console.log('[JSON Cleaner] Cleaned content (first 200 chars):', cleaned.substring(0, 200));
  console.log('[JSON Cleaner] Cleaned content length:', cleaned.length);
  
  // Check if it starts and ends with valid JSON markers
  if (!cleaned.startsWith('{') && !cleaned.startsWith('[')) {
    console.log('[JSON Cleaner] WARNING: Content does not start with { or [');
  }
  if (!cleaned.endsWith('}') && !cleaned.endsWith(']')) {
    console.log('[JSON Cleaner] WARNING: Content does not end with } or ]');
  }
  
  return cleaned;
}

export async function runAllAgents(jobId: string): Promise<AgentRunResult> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseServiceKey) {
    throw new Error('Supabase configuration missing');
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  console.log(`[Agent Runner] Starting agent pipeline for job: ${jobId}`);

  // 1. Run Strategist
  console.log('[Agent Runner] Running strategist...');
  const strategistResult = await runStrategist(supabase, jobId);
  if (!strategistResult) throw new Error('Strategist failed');

  // 2. Run Copywriter
  console.log('[Agent Runner] Running copywriter...');
  const copywriterResult = await runCopywriter(supabase, jobId, strategistResult);
  if (!copywriterResult) throw new Error('Copywriter failed');

  // 3. Run Designer
  console.log('[Agent Runner] Running designer...');
  const designerResult = await runDesigner(supabase, jobId, copywriterResult);
  if (!designerResult) throw new Error('Designer failed');

  console.log('[Agent Runner] All agents completed successfully!');

  return {
    strategist: strategistResult,
    copywriter: copywriterResult,
    designer: designerResult,
  };
}

async function runStrategist(supabase: any, jobId: string) {
  // Check if already exists
  const { data: existing } = await supabase
    .from('strategist_outputs')
    .select('*')
    .eq('job_id', jobId)
    .single();

  if (existing) {
    console.log('[Strategist] Using existing output');
    return existing;
  }

  // Fetch wizard data
  const { data: wizardData, error: wizardError } = await supabase
    .from('wizard_inputs')
    .select('*')
    .eq('job_id', jobId)
    .single();

  if (wizardError || !wizardData) {
    throw new Error(`Failed to fetch wizard data: ${wizardError?.message}`);
  }

  // Generate content with AI
  const prompt = `You are a strategic portfolio architect specializing in personal branding and SEO optimization.
Analyze this user profile and create an optimal site structure and SEO strategy.

User Profile:
- Name: ${wizardData.name}
- Headline: ${wizardData.headline}
- Bio Length Preference: ${wizardData.bio_length}
- Style: ${wizardData.style_adjectives.join(', ')}
- Specialties: ${wizardData.gpt_response?.specialties?.join(', ') || 'Not specified'}

Create a portfolio structure with:
1. Essential sections for a ${wizardData.style_adjectives.join(' ')} portfolio
2. SEO keywords based on their expertise and industry

Consider their style preferences and create sections that align with a ${wizardData.style_adjectives.join(' ')} aesthetic.

Return a JSON object with:
- sections: array of section names (e.g., ["hero", "about", "skills", "experience", "portfolio", "testimonials", "contact"])
- seo_keywords: array of relevant SEO keywords based on their profile`;

  const startTime = Date.now();
  
  try {
    console.log('[Strategist] Calling route function with OpenRouter...');
    console.log('[Strategist] OpenRouter API Key exists:', !!process.env.OPENROUTER_API_KEY);
    console.log('[Strategist] OpenRouter API Key length:', process.env.OPENROUTER_API_KEY?.length);
    
    // Format prompt for structured output
    const structuredPrompt = `${prompt}

Please provide your response in the following JSON format:
{
  "sections": ["section1", "section2", ...],
  "seo_keywords": ["keyword1", "keyword2", ...]
}`;

    const response = await route({
      model: 'openai/gpt-4o',
      messages: [
        {
          role: 'system',
          content: 'You are a strategic portfolio advisor. Always respond with valid JSON.'
        },
        {
          role: 'user',
          content: structuredPrompt
        }
      ],
      temperature: 0.7,
      max_tokens: 1000,
    }, {
      modelHint: 'openai/gpt-4o',
      role: 'strategist',
    });
    console.log('[Strategist] Route response status:', response.status);
    console.log('[Strategist] Route response model:', response.data.model);
    console.log('[Strategist] Route response content:', response.data.choices[0]?.message?.content);

    const latency = Date.now() - startTime;

    // Parse the JSON response
    const content = response.data.choices[0]?.message?.content;
    if (!content) {
      throw new Error('No content in response');
    }
    
    const cleanedContent = cleanJsonResponse(content);
    let parsedResponse;
    try {
      parsedResponse = JSON.parse(cleanedContent);
    } catch (parseError) {
      console.error('[Strategist] Failed to parse JSON:', cleanedContent);
      console.error('[Strategist] Parse error:', parseError);
      throw new Error(`JSON parse error: ${parseError instanceof Error ? parseError.message : String(parseError)}`);
    }
    const validatedResponse = strategistOutputSchema.parse(parsedResponse);

    // Save to database
    const { data, error } = await supabase
      .from('strategist_outputs')
      .insert({
        job_id: jobId,
        sections: validatedResponse.sections,
        seo_keywords: validatedResponse.seo_keywords,
        model_used: response.data.model || 'anthropic/claude-opus-4',
        prompt_tokens: response.data.usage?.prompt_tokens,
        completion_tokens: response.data.usage?.completion_tokens,
        total_tokens: response.data.usage?.total_tokens,
        latency_ms: latency,
        retry_count: 0,
      })
      .select()
      .single();

    if (error) {
      throw new Error(`Failed to save strategist output: ${error.message}`);
    }

    return data;
  } catch (error) {
    console.error('[Strategist] Error details:', error);
    if (error instanceof Error) {
      console.error('[Strategist] Error message:', error.message);
      console.error('[Strategist] Error stack:', error.stack);
    }
    
    // Log error and save to database
    await supabase
      .from('strategist_outputs')
      .insert({
        job_id: jobId,
        sections: [],
        seo_keywords: [],
        model_used: 'openai/gpt-4o',
        error_message: error instanceof Error ? error.message : String(error),
        retry_count: 0,
      });
    
    throw error;
  }
}

async function runCopywriter(supabase: any, jobId: string, strategistData: any) {
  // Check if already exists
  const { data: existing } = await supabase
    .from('copywriter_outputs')
    .select('*')
    .eq('job_id', jobId)
    .single();

  if (existing) {
    console.log('[Copywriter] Using existing output');
    return existing;
  }

  // Fetch wizard data for context
  const { data: wizardData } = await supabase
    .from('wizard_inputs')
    .select('*')
    .eq('job_id', jobId)
    .single();

  const prompt = `You are an expert copywriter specializing in personal branding and portfolio content.
Create compelling, engaging copy for each section of this portfolio.

User Profile:
- Name: ${wizardData.name}
- Headline: ${wizardData.headline}
- Bio: ${wizardData.gpt_response?.bio}
- Tagline: ${wizardData.gpt_response?.tagline}
- Specialties: ${wizardData.gpt_response?.specialties?.join(', ')}
- Style: ${wizardData.style_adjectives.join(', ')}

Sections to write for: ${strategistData.sections.join(', ')}

For each section, create engaging HTML content that:
1. Reflects their ${wizardData.style_adjectives.join(' ')} style
2. Highlights their expertise and unique value proposition
3. Uses proper HTML tags (h1, h2, h3, p, ul, li, etc.) for structure
4. Is optimized for the keywords: ${strategistData.seo_keywords.slice(0, 5).join(', ')}

Return a JSON object where keys are section names and values have a "content" field with HTML.
Make the content personal, authentic, and compelling.`;

  const startTime = Date.now();

  try {
    // Format prompt for structured output
    const structuredPrompt = `${prompt}

Please provide your response as a JSON object where each key is a section name and the value is an object with a "content" field containing HTML.
Example format:
{
  "About Me": {
    "content": "<h2>About Me</h2><p>Content here...</p>"
  },
  "Experience": {
    "content": "<h2>Experience</h2><p>Content here...</p>"
  }
}`;

    const response = await route({
      model: 'openai/gpt-4o',
      messages: [
        {
          role: 'system',
          content: 'You are an expert copywriter. Always respond with valid JSON.'
        },
        {
          role: 'user',
          content: structuredPrompt
        }
      ],
      temperature: 0.8,
      max_tokens: 2000,
    }, {
      modelHint: 'openai/gpt-4o',
      role: 'copywriter',
    });

    const latency = Date.now() - startTime;

    // Parse the JSON response
    const content = response.data.choices[0]?.message?.content;
    if (!content) {
      throw new Error('No content in response');
    }
    
    const cleanedContent = cleanJsonResponse(content);
    const parsedResponse = JSON.parse(cleanedContent);
    const validatedResponse = sectionCopySchema.parse(parsedResponse);

    // Generate OG metadata
    const ogTitle = `${wizardData.name} - ${wizardData.headline}`;
    const ogDescription = wizardData.gpt_response?.bio?.substring(0, 160) || wizardData.headline;

    // Save to database
    const { data, error } = await supabase
      .from('copywriter_outputs')
      .insert({
        strategist_output_id: strategistData.id,
        job_id: jobId,
        section_copy: validatedResponse,
        og_title: ogTitle,
        og_description: ogDescription,
        model_used: response.data.model || 'openai/gpt-4o',
        prompt_tokens: response.data.usage?.prompt_tokens,
        completion_tokens: response.data.usage?.completion_tokens,
        total_tokens: response.data.usage?.total_tokens,
        latency_ms: latency,
        retry_count: 0,
      })
      .select()
      .single();

    if (error) {
      throw new Error(`Failed to save copywriter output: ${error.message}`);
    }

    return data;
  } catch (error) {
    await supabase
      .from('copywriter_outputs')
      .insert({
        strategist_output_id: strategistData.id,
        job_id: jobId,
        section_copy: {},
        model_used: 'openai/gpt-4o',
        error_message: error instanceof Error ? error.message : String(error),
        retry_count: 0,
      });
    
    throw error;
  }
}

async function runDesigner(supabase: any, jobId: string, copywriterData: any) {
  // Check if already exists
  const { data: existing } = await supabase
    .from('designer_outputs')
    .select('*')
    .eq('job_id', jobId)
    .single();

  if (existing) {
    console.log('[Designer] Using existing output');
    return existing;
  }

  // Fetch wizard data for style context
  const { data: wizardData } = await supabase
    .from('wizard_inputs')
    .select('*')
    .eq('job_id', jobId)
    .single();

  const prompt = `You are an expert UI/UX designer specializing in portfolio design systems.
Create a cohesive color palette and design system for this portfolio.

User Profile:
- Style Preferences: ${wizardData.style_adjectives.join(', ')}
- Existing Color Suggestions: ${JSON.stringify(wizardData.gpt_response?.color_scheme || {})}
- Industry/Field: ${wizardData.gpt_response?.specialties?.join(', ') || 'Technology'}

Create a design system that:
1. Reflects their ${wizardData.style_adjectives.join(' ')} aesthetic
2. Ensures excellent contrast ratios for accessibility (WCAG AA standards)
3. Creates visual hierarchy and professional appeal
4. Works well for a portfolio website

Return a JSON object with hex color codes:
{
  "primary": "#...",     // Main brand color
  "secondary": "#...",   // Supporting color
  "accent": "#...",      // Call-to-action/highlight color
  "background": "#...",  // Main background color
  "text": "#..."         // Main text color
}

Ensure colors work well together and create a cohesive, professional look.`;

  const startTime = Date.now();

  try {
    // Format prompt for structured output
    const structuredPrompt = `${prompt}`;

    const response = await route({
      model: 'openai/gpt-4o',
      messages: [
        {
          role: 'system',
          content: 'You are an expert UI/UX designer. Always respond with valid JSON.'
        },
        {
          role: 'user',
          content: structuredPrompt
        }
      ],
      temperature: 0.7,
      max_tokens: 500,
    }, {
      modelHint: 'openai/gpt-4o',
      role: 'designer',
    });

    const latency = Date.now() - startTime;

    // Parse the JSON response
    const content = response.data.choices[0]?.message?.content;
    if (!content) {
      throw new Error('No content in response');
    }
    
    const cleanedContent = cleanJsonResponse(content);
    const parsedResponse = JSON.parse(cleanedContent);
    const validatedResponse = colorPaletteSchema.parse(parsedResponse);

    // Create typography recommendations
    const typography = {
      headingFont: wizardData.style_adjectives.includes('modern') ? 'Inter' : 'Playfair Display',
      bodyFont: 'Inter',
      baseFontSize: '16px',
      scale: 1.25, // Modular scale
    };

    // Create layout recommendations
    const layoutRecommendations = {
      style: wizardData.style_adjectives.join(' '),
      theme: `${wizardData.style_adjectives[0]} portfolio`,
      spacing: wizardData.style_adjectives.includes('minimalist') ? 'generous' : 'balanced',
      imagery: wizardData.style_adjectives.includes('bold') ? 'full-width' : 'contained',
    };

    // Save to database
    const { data, error } = await supabase
      .from('designer_outputs')
      .insert({
        copywriter_output_id: copywriterData.id,
        job_id: jobId,
        color_palette: validatedResponse,
        typography: typography,
        layout_recommendations: layoutRecommendations,
        model_used: response.data.model || 'openai/gpt-4o',
        prompt_tokens: response.data.usage?.prompt_tokens,
        completion_tokens: response.data.usage?.completion_tokens,
        total_tokens: response.data.usage?.total_tokens,
        latency_ms: latency,
        retry_count: 0,
      })
      .select()
      .single();

    if (error) {
      throw new Error(`Failed to save designer output: ${error.message}`);
    }

    return data;
  } catch (error) {
    await supabase
      .from('designer_outputs')
      .insert({
        copywriter_output_id: copywriterData.id,
        job_id: jobId,
        color_palette: wizardData.gpt_response?.color_scheme || {
          primary: '#0a74da',
          secondary: '#34495e',
          accent: '#1abc9c',
          background: '#ffffff',
          text: '#2c3e50',
        },
        typography: {
          headingFont: 'Inter',
          bodyFont: 'Inter',
          baseFontSize: '16px',
        },
        layout_recommendations: {
          style: wizardData.style_adjectives.join(' '),
          theme: 'modern portfolio',
        },
        model_used: 'openai/gpt-4o',
        error_message: error instanceof Error ? error.message : String(error),
        retry_count: 0,
      });
    
    throw error;
  }
}
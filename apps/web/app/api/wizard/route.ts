import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@supabase/supabase-js';
import axios from 'axios';
import { MemoryService } from '@apex-portfolio/shared';

// Supabase client will be initialized in route handlers

// Input validation schema
const wizardInputSchema = z.object({
  name: z.string().min(1).max(100),
  headline: z.string().min(1).max(200),
  bio_length: z.enum(['short', 'medium', 'long']),
  style_adjectives: z.array(z.string()).min(1).max(10),
  cv_text: z.string().optional(),
  cv_data: z.any().optional()
});

// Type for the GPT response
interface GPTResponse {
  bio: string;
  tagline: string;
  specialties: string[];
  color_scheme: {
    primary: string;
    secondary: string;
    accent: string;
  };
  tone: string;
  keywords: string[];
}

// Function to call GPT-4o via OpenRouter
async function callGPT4o(prompt: string, systemPrompt: string): Promise<GPTResponse> {
  const openrouterApiKey = process.env.OPENROUTER_API_KEY;
  if (!openrouterApiKey) {
    throw new Error('OPENROUTER_API_KEY is not configured');
  }

  try {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
    console.log('Calling OpenRouter with site URL:', siteUrl);
    
    const response = await axios.post(
      'https://openrouter.ai/api/v1/chat/completions',
      {
        model: 'openai/gpt-4o',
        messages: [
          {
            role: 'system',
            content: systemPrompt
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.7,
        max_tokens: 1000,
        response_format: { type: 'json_object' }
      },
      {
        headers: {
          'Authorization': `Bearer ${openrouterApiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': siteUrl,
          'X-Title': 'Apex Portfolio Wizard'
        },
        timeout: 30000
      }
    );

    const content = response.data.choices[0].message.content;
    return JSON.parse(content) as GPTResponse;
  } catch (error) {
    console.error('OpenRouter API error:', error);
    if (axios.isAxiosError(error)) {
      console.error('OpenRouter response:', {
        status: error.response?.status,
        data: error.response?.data,
        headers: error.response?.headers
      });
      const errorMessage = error.response?.data?.error?.message || 
                          error.response?.data?.message || 
                          error.message;
      throw new Error(`OpenRouter API failed: ${errorMessage}`);
    }
    throw error;
  }
}

// Function to get the active prompt from Supabase
async function getActivePrompt(promptName: string, supabase: any) {
  const { data, error } = await supabase
    .from('prompts')
    .select('*')
    .eq('name', promptName)
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (error) {
    console.error('Database error fetching prompt:', {
      error: error,
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint
    });
    
    // Check for auth errors specifically
    if (error.message?.includes('Invalid API key') || error.code === 'PGRST301') {
      throw new Error('Invalid Supabase Service Role Key. Please check SUPABASE_SERVICE_ROLE_KEY in Vercel environment variables.');
    }
    
    throw new Error(`Database error: ${error.message}. Make sure the prompts table exists and has data.`);
  }
  
  if (!data) {
    throw new Error(`No active prompt found with name '${promptName}'. Please ensure the prompts table is populated with the portfolio_wizard prompt.`);
  }

  return data;
}

// Function to interpolate variables in the prompt
function interpolatePrompt(template: string, variables: Record<string, any>): string {
  return template.replace(/{(\w+)}/g, (match, key) => {
    if (key in variables) {
      const value = variables[key];
      return Array.isArray(value) ? value.join(', ') : String(value);
    }
    return match;
  });
}

export async function POST(request: NextRequest) {
  console.log('[Wizard API] POST request received');
  
  try {
    // Initialize Supabase client
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    console.log('[Wizard API] Environment check:', {
      hasSupabaseUrl: !!supabaseUrl,
      hasSiteUrl: !!process.env.NEXT_PUBLIC_SITE_URL,
      siteUrl: process.env.NEXT_PUBLIC_SITE_URL || 'NOT SET'
    });

    if (!supabaseUrl || !supabaseKey) {
      console.error('Missing Supabase configuration:', {
        url: supabaseUrl ? 'SET' : 'NOT SET',
        key: supabaseKey ? 'SET' : 'NOT SET',
        envKeys: Object.keys(process.env).filter(k => k.includes('SUPABASE'))
      });
      return NextResponse.json(
        { error: 'Server configuration error - missing Supabase credentials' },
        { status: 500 }
      );
    }

    // Validate Supabase URL format
    try {
      new URL(supabaseUrl);
    } catch (urlError) {
      console.error('[Wizard API] Invalid Supabase URL:', {
        url: supabaseUrl,
        error: urlError,
        type: typeof supabaseUrl,
        length: supabaseUrl?.length
      });
      return NextResponse.json(
        { 
          error: 'Invalid Supabase URL configuration',
          debug: {
            message: 'The Supabase URL is not a valid URL',
            currentValue: supabaseUrl?.substring(0, 50) + '...',
            hint: 'Check that NEXT_PUBLIC_SUPABASE_URL in Vercel is a valid URL starting with https://'
          }
        },
        { status: 500 }
      );
    }

    let supabase;
    try {
      supabase = createClient(supabaseUrl, supabaseKey);
    } catch (clientError) {
      console.error('[Wizard API] Failed to create Supabase client:', clientError);
      return NextResponse.json(
        { error: 'Failed to initialize database client' },
        { status: 500 }
      );
    }
    
    // Parse and validate input
    let body;
    try {
      body = await request.json();
    } catch (parseError) {
      console.error('[Wizard API] Failed to parse request body:', parseError);
      return NextResponse.json(
        { error: 'Invalid request body' },
        { status: 400 }
      );
    }
    
    const validatedInput = wizardInputSchema.parse(body);

    // Generate job ID
    const jobId = crypto.randomUUID();

    // Generate subdomain from name
    const { data: subdomainResult, error: subdomainError } = await supabase
      .rpc('generate_subdomain', { input_name: validatedInput.name });
    
    if (subdomainError) {
      console.error('Failed to generate subdomain:', subdomainError);
    }
    
    const subdomain = subdomainResult || validatedInput.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').substring(0, 50);

    // Get the active prompt template
    console.log('Fetching portfolio_wizard prompt from database...');
    const promptData = await getActivePrompt('portfolio_wizard', supabase);
    console.log('Prompt fetched successfully:', { version: promptData.version });

    // Interpolate the prompt with user inputs
    const promptVariables: any = {
      name: validatedInput.name,
      headline: validatedInput.headline,
      bio_length: validatedInput.bio_length,
      style_adjectives: validatedInput.style_adjectives
    };

    // Add CV context if available
    if (validatedInput.cv_text) {
      promptVariables.cv_context = `\n\nCV/Resume Content:\n${validatedInput.cv_text.substring(0, 2000)}`;
    }

    const interpolatedPrompt = interpolatePrompt(promptData.content, promptVariables);

    // Call GPT-4o
    let gptResponse;
    try {
      gptResponse = await callGPT4o(
        interpolatedPrompt,
        promptData.system_prompt || ''
      );
    } catch (error) {
      console.error('GPT-4o call failed:', error);
      throw new Error(`Failed to generate portfolio: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }

    // Store the results in Supabase
    const { data: wizardData, error: insertError } = await supabase
      .from('wizard_inputs')
      .insert([{
        job_id: jobId,
        name: validatedInput.name,
        headline: validatedInput.headline,
        bio_length: validatedInput.bio_length,
        style_adjectives: validatedInput.style_adjectives,
        prompt_version: String(promptData.version),
        gpt_response: gptResponse,
        cv_text: validatedInput.cv_text || null,
        cv_data: validatedInput.cv_data || null,
        subdomain: subdomain,
        is_premium: false
      }])
      .select()
      .single();

    if (insertError) {
      console.error('Failed to store wizard data:', insertError);
      throw new Error('Failed to store wizard configuration');
    }

    // Save user embedding for personalization
    try {
      const openRouterKey = process.env.OPENROUTER_API_KEY;
      if (!openRouterKey) {
        throw new Error('OpenRouter API key not configured');
      }
      
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
      
      const memoryService = new MemoryService(
        supabaseUrl,
        supabaseKey,
        openRouterKey,
        siteUrl
      );

      console.log('Initializing MemoryService with:', {
        supabaseUrl: supabaseUrl ? 'SET' : 'NOT SET',
        hasServiceKey: !!supabaseKey,
        hasOpenRouterKey: !!openRouterKey,
        siteUrl: siteUrl
      });

      await memoryService.saveUserEmbedding(jobId, {
        name: validatedInput.name,
        headline: validatedInput.headline,
        bio_length: validatedInput.bio_length,
        style_adjectives: validatedInput.style_adjectives,
        gpt_response: gptResponse
      });

      console.log('User embedding saved successfully');
    } catch (embeddingError) {
      // Log error but don't fail the request
      console.error('Failed to save user embedding:', embeddingError);
    }

    // Trigger agent pipeline
    console.log(`Triggering agent pipeline for job ${jobId}...`);
    try {
      const agentResponse = await fetch(`${process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'}/api/agents/run`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ jobId }),
      });

      if (!agentResponse.ok) {
        const errorData = await agentResponse.json();
        console.error('Agent pipeline failed:', errorData);
        // Don't fail the wizard, but log the error
      } else {
        console.log('Agent pipeline triggered successfully');
      }
    } catch (agentError) {
      console.error('Failed to trigger agent pipeline:', agentError);
      // Don't fail the wizard, but log the error
    }

    // Return success response
    return NextResponse.json({
      job_id: jobId,
      subdomain: subdomain,
      status: 'success',
      data: {
        ...wizardData,
        gpt_response: gptResponse
      }
    }, { status: 200 });

  } catch (error) {
    console.error('Wizard API error:', error);
    
    // Log more details for debugging
    if (error instanceof Error) {
      console.error('Error details:', {
        message: error.message,
        stack: error.stack,
        name: error.name
      });
    }

    // Handle validation errors
    if (error instanceof z.ZodError) {
      return NextResponse.json({
        error: 'Validation error',
        details: error.errors
      }, { status: 400 });
    }

    // Check for specific URL errors
    if (error instanceof Error && error.message === 'Invalid URL') {
      console.error('[Wizard API] Invalid URL error caught. This usually means:');
      console.error('1. NEXT_PUBLIC_SITE_URL is not set in Vercel environment variables');
      console.error('2. Or the URL value is malformed');
      console.error('Current NEXT_PUBLIC_SITE_URL:', process.env.NEXT_PUBLIC_SITE_URL || 'NOT SET');
      
      return NextResponse.json({
        error: 'Invalid URL configuration. Please ensure NEXT_PUBLIC_SITE_URL is set in environment variables.',
        debug: {
          message: 'The site URL is not properly configured',
          currentValue: process.env.NEXT_PUBLIC_SITE_URL || 'NOT SET',
          hint: 'Add NEXT_PUBLIC_SITE_URL=https://apex-portfolio-nine.vercel.app to Vercel environment variables'
        }
      }, { status: 500 });
    }

    // Handle other errors
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json({
      error: message,
      details: process.env.NODE_ENV === 'development' ? error : undefined
    }, { status: 500 });
  }
}

// GET endpoint to retrieve wizard results by job_id
export async function GET(request: NextRequest) {
  try {
    // Initialize Supabase client
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
      console.error('Missing Supabase configuration:', {
        url: supabaseUrl ? 'SET' : 'NOT SET',
        key: supabaseKey ? 'SET' : 'NOT SET',
        envKeys: Object.keys(process.env).filter(k => k.includes('SUPABASE'))
      });
      return NextResponse.json(
        { error: 'Server configuration error - missing Supabase credentials' },
        { status: 500 }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseKey);
    
    // Construct absolute URL for parsing
    const url = new URL(request.url, `http://${request.headers.get('host') || 'localhost'}`);
    const jobId = url.searchParams.get('job_id');

    if (!jobId) {
      return NextResponse.json({
        error: 'job_id parameter is required'
      }, { status: 400 });
    }

    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(jobId)) {
      return NextResponse.json({
        error: 'Invalid job_id format'
      }, { status: 400 });
    }

    // Fetch the wizard data
    const { data, error } = await supabase
      .from('wizard_inputs')
      .select('*')
      .eq('job_id', jobId)
      .single();

    if (error || !data) {
      return NextResponse.json({
        error: 'Wizard configuration not found'
      }, { status: 404 });
    }

    return NextResponse.json({
      status: 'success',
      data
    }, { status: 200 });

  } catch (error) {
    console.error('Wizard GET error:', error);
    return NextResponse.json({
      error: 'Internal server error'
    }, { status: 500 });
  }
}
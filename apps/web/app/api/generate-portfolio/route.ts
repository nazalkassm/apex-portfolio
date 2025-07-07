import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { route } from '@apex-portfolio/shared';
import { z } from 'zod';

// Schema for strategist output
const strategistOutputSchema = z.object({
  sections: z.array(z.string()),
  seo_keywords: z.array(z.string()),
});

// Schema for copywriter output
const sectionCopySchema = z.record(z.object({
  headline: z.string().optional(),
  subheadline: z.string().optional(),
  content: z.string(),
}));

// Color palette schema
const colorPaletteSchema = z.object({
  primary: z.string(),
  secondary: z.string(),
  accent: z.string(),
  background: z.string().optional(),
  text: z.string().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const { jobId } = await request.json();
    
    if (!jobId) {
      return NextResponse.json({ error: 'Job ID is required' }, { status: 400 });
    }

    console.log('[Generate Portfolio API] Starting for job:', jobId);

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceKey) {
      return NextResponse.json({ error: 'Supabase configuration missing' }, { status: 500 });
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Get wizard data
    const { data: wizardData, error: wizardError } = await supabase
      .from('wizard_inputs')
      .select('*')
      .eq('job_id', jobId)
      .single();

    if (wizardError || !wizardData) {
      console.error('[Generate Portfolio API] Wizard data not found:', wizardError);
      return NextResponse.json({ error: 'Wizard data not found' }, { status: 404 });
    }

    console.log('[Generate Portfolio API] Found wizard data for:', wizardData.name);

    // Check if outputs already exist
    const { data: existingStrategist } = await supabase
      .from('strategist_outputs')
      .select('*')
      .eq('job_id', jobId)
      .single();

    if (existingStrategist) {
      console.log('[Generate Portfolio API] Portfolio already generated for job:', jobId);
      return NextResponse.json({ 
        success: true, 
        message: 'Portfolio already generated',
        jobId 
      });
    }

    // STRATEGIST PHASE
    console.log('[Generate Portfolio API] Running strategist phase...');
    
    const strategistPrompt = `You are a strategic portfolio architect specializing in personal branding and SEO optimization.
Analyze this user profile and create an optimal site structure and SEO strategy.

User Profile:
- Name: ${wizardData.name}
- Headline: ${wizardData.headline}
- Bio Length Preference: ${wizardData.bio_length}
- Style: ${wizardData.style_adjectives.join(', ')}
- GPT Response: ${JSON.stringify(wizardData.gpt_response)}

Create a portfolio structure with:
1. Essential sections for a ${wizardData.style_adjectives.join(' ')} portfolio
2. SEO keywords based on their expertise

Return a JSON object with:
{
  "sections": ["hero", "about", "skills", ...],
  "seo_keywords": ["keyword1", "keyword2", ...]
}`;

    let strategistResponse;
    try {
      strategistResponse = await route({
        prompt: strategistPrompt,
        temperature: 0.7,
        response_model: strategistOutputSchema,
      });
    } catch (routeError) {
      console.error('[Generate Portfolio API] Strategist route error:', routeError);
      return NextResponse.json({ 
        error: 'Failed to generate strategist content',
        details: routeError instanceof Error ? routeError.message : String(routeError)
      }, { status: 500 });
    }

    // Save strategist output
    const { data: strategistData, error: strategistError } = await supabase
      .from('strategist_outputs')
      .insert({
        wizard_input_id: wizardData.id,
        job_id: jobId,
        sections: strategistResponse.object.sections,
        seo_keywords: strategistResponse.object.seo_keywords,
      })
      .select()
      .single();

    if (strategistError) {
      console.error('[Generate Portfolio API] Strategist error:', strategistError);
      return NextResponse.json({ error: 'Failed to save strategist output' }, { status: 500 });
    }

    console.log('[Generate Portfolio API] Strategist phase completed');

    // COPYWRITER PHASE
    console.log('[Generate Portfolio API] Running copywriter phase...');
    
    const copywriterPrompt = `You are an expert copywriter specializing in personal branding.
Create compelling copy for each section of this portfolio.

User Profile:
- Name: ${wizardData.name}
- Headline: ${wizardData.headline}
- Bio: ${wizardData.gpt_response.bio}
- Tagline: ${wizardData.gpt_response.tagline}
- Specialties: ${wizardData.gpt_response.specialties.join(', ')}
- Style: ${wizardData.style_adjectives.join(', ')}

Sections to write for: ${strategistResponse.object.sections.join(', ')}

For each section, create engaging HTML content that reflects their ${wizardData.style_adjectives.join(' ')} style.
Use proper HTML tags (h1, h2, p, ul, li, etc.) for structure.

Return a JSON object where keys are section names and values have a "content" field with HTML:
{
  "hero": { "content": "<h1>...</h1><p>...</p>" },
  "about": { "content": "<h2>About Me</h2><p>...</p>" },
  ...
}`;

    const copywriterResponse = await route({
      prompt: copywriterPrompt,
      temperature: 0.8,
      response_model: sectionCopySchema,
    });

    // Save copywriter output
    const { data: copywriterData, error: copywriterError } = await supabase
      .from('copywriter_outputs')
      .insert({
        strategist_output_id: strategistData.id,
        job_id: jobId,
        section_copy: copywriterResponse.object,
      })
      .select()
      .single();

    if (copywriterError) {
      console.error('[Generate Portfolio API] Copywriter error:', copywriterError);
      return NextResponse.json({ error: 'Failed to save copywriter output' }, { status: 500 });
    }

    console.log('[Generate Portfolio API] Copywriter phase completed');

    // DESIGNER PHASE
    console.log('[Generate Portfolio API] Running designer phase...');
    
    const designerPrompt = `You are an expert UI/UX designer specializing in portfolio design.
Create a color palette and design system for this portfolio.

User Profile:
- Style: ${wizardData.style_adjectives.join(', ')}
- Existing Color Preferences: ${JSON.stringify(wizardData.gpt_response.color_scheme)}

Create a cohesive color palette that reflects their ${wizardData.style_adjectives.join(' ')} style.
Ensure good contrast ratios for accessibility.

Return a JSON object with hex color codes:
{
  "primary": "#...",
  "secondary": "#...",
  "accent": "#...",
  "background": "#...",
  "text": "#..."
}`;

    const designerResponse = await route({
      prompt: designerPrompt,
      temperature: 0.7,
      response_model: colorPaletteSchema,
    });

    // Save designer output
    const { data: designerData, error: designerError } = await supabase
      .from('designer_outputs')
      .insert({
        copywriter_output_id: copywriterData.id,
        job_id: jobId,
        color_palette: designerResponse.object,
        typography: {
          headingFont: 'Inter',
          bodyFont: 'Inter',
          baseFontSize: '16px',
        },
        layout_recommendations: {
          style: wizardData.style_adjectives.join(' '),
          theme: `${wizardData.style_adjectives[0]} portfolio`,
        },
      })
      .select()
      .single();

    if (designerError) {
      console.error('[Generate Portfolio API] Designer error:', designerError);
      return NextResponse.json({ error: 'Failed to save designer output' }, { status: 500 });
    }

    console.log('[Generate Portfolio API] Designer phase completed');
    console.log('[Generate Portfolio API] All phases completed successfully!');

    return NextResponse.json({ 
      success: true, 
      message: 'Portfolio generation completed successfully',
      jobId,
      portfolioUrl: `/portfolio/${jobId}`,
      outputs: {
        strategist: strategistData,
        copywriter: copywriterData,
        designer: designerData,
      }
    });
  } catch (error) {
    console.error('[Generate Portfolio API] Error:', error);
    return NextResponse.json({ 
      error: 'Failed to generate portfolio',
      details: error instanceof Error ? error.message : String(error)
    }, { status: 500 });
  }
}
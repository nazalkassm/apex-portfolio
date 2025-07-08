import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(request: NextRequest) {
  try {
    const { jobId } = await request.json();
    
    if (!jobId) {
      return NextResponse.json({ error: 'Job ID is required' }, { status: 400 });
    }

    console.log('[Generate Portfolio Simple] Starting for job:', jobId);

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
      console.error('[Generate Portfolio Simple] Wizard data not found:', wizardError);
      return NextResponse.json({ error: 'Wizard data not found' }, { status: 404 });
    }

    console.log('[Generate Portfolio Simple] Found wizard data for:', wizardData.name);

    // Check if outputs already exist
    const { data: existingStrategist, error: checkError } = await supabase
      .from('strategist_outputs')
      .select('*')
      .eq('job_id', jobId)
      .single();

    console.log('[Generate Portfolio Simple] Existing strategist check:', { existingStrategist, checkError });

    if (existingStrategist && !checkError) {
      console.log('[Generate Portfolio Simple] Portfolio already generated for job:', jobId);
      return NextResponse.json({ 
        success: true, 
        message: 'Portfolio already generated',
        jobId,
        portfolioUrl: `/en/portfolio/${jobId}`
      });
    }

    // Create strategist output based on wizard data
    const sections = ['hero', 'about', 'skills', 'experience', 'portfolio', 'testimonials', 'contact'];
    const seoKeywords = [
      ...wizardData.gpt_response.keywords || [],
      ...wizardData.gpt_response.specialties || [],
      wizardData.headline.toLowerCase(),
    ].filter(Boolean);

    console.log('[Generate Portfolio Simple] Inserting strategist data:', {
      wizard_input_id: wizardData.id,
      job_id: jobId,
      sections: sections,
      seo_keywords: seoKeywords,
    });

    const { data: strategistData, error: strategistError } = await supabase
      .from('strategist_outputs')
      .insert({
        wizard_input_id: wizardData.id,
        job_id: jobId,
        sections: sections,
        seo_keywords: seoKeywords,
        model_used: 'gpt-4o-mini',  // Same model as wizard
        retry_count: 0,
      })
      .select()
      .single();

    if (strategistError) {
      console.error('[Generate Portfolio Simple] Strategist error:', strategistError);
      console.error('[Generate Portfolio Simple] Strategist error details:', {
        message: strategistError.message,
        details: strategistError.details,
        hint: strategistError.hint,
        code: strategistError.code
      });
      return NextResponse.json({ 
        error: 'Failed to save strategist output',
        details: strategistError.message 
      }, { status: 500 });
    }

    // Create copywriter output with content from wizard data
    const sectionCopy = {
      hero: {
        headline: wizardData.name,
        subheadline: wizardData.headline,
        content: `<h1>${wizardData.name}</h1><p class="lead">${wizardData.headline}</p><p>${wizardData.gpt_response.tagline}</p>`
      },
      about: {
        content: `<h2>About Me</h2><p>${wizardData.gpt_response.bio}</p>`
      },
      skills: {
        content: `<h2>Core Expertise</h2><div class="skills-grid">${wizardData.gpt_response.specialties.map((skill: string) => 
          `<div class="skill-item"><h3>${skill}</h3></div>`
        ).join('')}</div>`
      },
      experience: {
        content: `<h2>Professional Journey</h2><p>With expertise in ${wizardData.gpt_response.specialties.join(', ')}, I bring a unique perspective to every project.</p>`
      },
      portfolio: {
        content: '<h2>Featured Work</h2><p>Explore my latest projects and see how I turn ideas into reality.</p>'
      },
      testimonials: {
        content: '<h2>Client Testimonials</h2><blockquote>"A talented professional who delivers exceptional results."</blockquote>'
      },
      contact: {
        content: '<h2>Let\'s Connect</h2><p>Ready to start your next project? I\'d love to hear from you.</p>'
      }
    };

    const { data: copywriterData, error: copywriterError } = await supabase
      .from('copywriter_outputs')
      .insert({
        strategist_output_id: strategistData.id,
        job_id: jobId,
        section_copy: sectionCopy,
      })
      .select()
      .single();

    if (copywriterError) {
      console.error('[Generate Portfolio Simple] Copywriter error:', copywriterError);
      return NextResponse.json({ error: 'Failed to save copywriter output' }, { status: 500 });
    }

    // Create designer output using colors from wizard
    const colorPalette = wizardData.gpt_response.color_scheme || {
      primary: '#0a74da',
      secondary: '#34495e',
      accent: '#1abc9c',
      background: '#ffffff',
      text: '#2c3e50'
    };

    const { data: designerData, error: designerError } = await supabase
      .from('designer_outputs')
      .insert({
        copywriter_output_id: copywriterData.id,
        job_id: jobId,
        color_palette: colorPalette,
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
      console.error('[Generate Portfolio Simple] Designer error:', designerError);
      return NextResponse.json({ error: 'Failed to save designer output' }, { status: 500 });
    }

    console.log('[Generate Portfolio Simple] All phases completed successfully!');

    return NextResponse.json({ 
      success: true, 
      message: 'Portfolio generation completed successfully',
      jobId,
      portfolioUrl: `/en/portfolio/${jobId}`,
      outputs: {
        strategist: strategistData,
        copywriter: copywriterData,
        designer: designerData,
      }
    });
  } catch (error) {
    console.error('[Generate Portfolio Simple] Error:', error);
    return NextResponse.json({ 
      error: 'Failed to generate portfolio',
      details: error instanceof Error ? error.message : String(error)
    }, { status: 500 });
  }
}
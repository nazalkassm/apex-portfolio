import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(request: NextRequest) {
  try {
    const { jobId } = await request.json();
    
    if (!jobId) {
      return NextResponse.json({ error: 'Job ID is required' }, { status: 400 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceKey) {
      return NextResponse.json({ error: 'Supabase configuration missing' }, { status: 500 });
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Get wizard data first
    const { data: wizardData, error: wizardError } = await supabase
      .from('wizard_inputs')
      .select('*')
      .eq('job_id', jobId)
      .single();

    if (wizardError || !wizardData) {
      return NextResponse.json({ error: 'Wizard data not found' }, { status: 404 });
    }

    // Check if strategist output already exists
    const { data: existingStrategist } = await supabase
      .from('strategist_outputs')
      .select('*')
      .eq('job_id', jobId)
      .single();

    let strategistData;
    if (existingStrategist) {
      strategistData = existingStrategist;
    } else {
      // Create mock strategist output
      const strategistOutput = {
        wizard_input_id: wizardData.id,
        job_id: jobId,
        sections: [
          'Hero',
          'About',
          'Skills',
          'Experience',
          'Portfolio',
          'Testimonials',
          'Contact'
        ],
        seo_keywords: [
          'full stack developer',
          'AI enthusiast',
          'software engineer',
          'web development',
          'modern technology'
        ]
      };

      const { data: newStrategist, error: strategistError } = await supabase
        .from('strategist_outputs')
        .insert(strategistOutput)
        .select()
        .single();
      
      if (strategistError) {
        console.error('Strategist error:', strategistError);
        return NextResponse.json({ error: 'Failed to create strategist output' }, { status: 500 });
      }
      
      strategistData = newStrategist;
    }


    // Check if copywriter output already exists
    const { data: existingCopywriter } = await supabase
      .from('copywriter_outputs')
      .select('*')
      .eq('job_id', jobId)
      .single();

    let copywriterData;
    if (existingCopywriter) {
      copywriterData = existingCopywriter;
    } else {
      // Create mock copywriter output in the correct array format
      const copywriterOutput = {
      strategist_output_id: strategistData.id,
      job_id: jobId,
      section_copy: [
        {
          section: 'Hero',
          content: `<p>${wizardData.gpt_response.bio}</p><p>I specialize in ${wizardData.gpt_response.specialties.join(', ')}.</p>`
        },
        {
          section: 'About',
          content: `<p>${wizardData.gpt_response.bio}</p><p>With a passion for ${wizardData.style_adjectives.join(', ')} design and development, I create digital experiences that make a difference.</p>`
        },
        {
          section: 'Skills',
          content: `<h3>Core Competencies</h3><ul>${wizardData.gpt_response.specialties.map((skill: string) => `<li>${skill}</li>`).join('')}</ul><h3>Technical Stack</h3><p>React, Next.js, TypeScript, Node.js, Python, AWS, and more.</p>`
        },
        {
          section: 'Experience',
          content: '<p>Over the years, I have worked on numerous projects that showcase my expertise in modern web development and AI integration.</p><ul><li>Led development of enterprise SaaS platforms</li><li>Architected scalable cloud solutions</li><li>Mentored junior developers</li></ul>'
        },
        {
          section: 'Portfolio',
          content: '<p>Check out some of my recent work that demonstrates my skills in action.</p><div class="grid grid-cols-1 md:grid-cols-2 gap-6"><div class="project"><h3>E-commerce Platform</h3><p>Built a full-stack e-commerce solution with React and Node.js</p></div><div class="project"><h3>AI Dashboard</h3><p>Created an analytics dashboard with real-time data visualization</p></div></div>'
        },
        {
          section: 'Testimonials',
          content: '<blockquote>"An exceptional developer who delivers quality results on time and exceeds expectations." - Sarah Chen, CEO</blockquote><blockquote>"Their attention to detail and technical expertise made our project a success." - Michael Rodriguez, CTO</blockquote>'
        },
        {
          section: 'Contact',
          content: `<p>Let's discuss how I can help bring your ideas to life. I'm always excited to work on new challenges and innovative projects.</p><p>Email: ${wizardData.name.toLowerCase().replace(' ', '.')}@example.com</p>`
        }
      ]
    };

      const { data: newCopywriter, error: copywriterError } = await supabase
        .from('copywriter_outputs')
        .insert(copywriterOutput)
        .select()
        .single();

      if (copywriterError) {
        console.error('Copywriter error:', copywriterError);
        return NextResponse.json({ error: 'Failed to create copywriter output' }, { status: 500 });
      }
      
      copywriterData = newCopywriter;
    }

    // Check if designer output already exists
    const { data: existingDesigner } = await supabase
      .from('designer_outputs')
      .select('*')
      .eq('job_id', jobId)
      .single();

    let designerData;
    if (existingDesigner) {
      designerData = existingDesigner;
    } else {
      // Create mock designer output
      const designerOutput = {
      copywriter_output_id: copywriterData.id,
      job_id: jobId,
      color_palette: wizardData.gpt_response.color_scheme || {
        primary: '#0a74da',
        secondary: '#34495e',
        accent: '#1abc9c',
        background: '#f8f9fa',
        text: '#2c3e50'
      },
      typography: {
        headingFont: 'Inter',
        bodyFont: 'Inter',
        baseFontSize: '16px'
      },
      layout_recommendations: {
        style: wizardData.style_adjectives.join(' '),
        theme: 'modern professional'
      }
    };

      const { data: newDesigner, error: designerError } = await supabase
        .from('designer_outputs')
        .insert(designerOutput)
        .select()
        .single();

      if (designerError) {
        console.error('Designer error:', designerError);
        return NextResponse.json({ error: 'Failed to create designer output' }, { status: 500 });
      }
      
      designerData = newDesigner;
    }

    return NextResponse.json({ 
      success: true, 
      message: 'Mock agent outputs created successfully',
      jobId,
      outputs: {
        strategist: strategistData,
        copywriter: copywriterData,
        designer: designerData
      }
    });
  } catch (error) {
    console.error('[Mock Agents API] Error:', error);
    return NextResponse.json({ 
      error: 'Failed to create mock outputs',
      details: error instanceof Error ? error.message : String(error)
    }, { status: 500 });
  }
}
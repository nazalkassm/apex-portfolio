import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(request: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceKey) {
      return NextResponse.json({ 
        error: 'Supabase configuration missing',
        details: { url: !!supabaseUrl, serviceKey: !!supabaseServiceKey }
      }, { status: 500 });
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    
    // Generate unique job ID (UUID)
    const jobId = crypto.randomUUID();
    
    // 1. Create wizard input
    const { data: wizardData, error: wizardError } = await supabase
      .from('wizard_inputs')
      .insert({
        job_id: jobId,
        name: 'John Doe',
        headline: 'Full Stack Developer & Creative Technologist',
        bio_length: 'medium',
        style_adjectives: ['professional', 'innovative', 'modern'],
        prompt_version: '1.0',
        gpt_response: {
          bio: 'Experienced Full Stack Developer with over 10 years creating innovative digital solutions.',
          specialties: ['Web Development', 'UI/UX Design', 'Technical Consulting'],
          keywords: ['full stack developer', 'web development', 'UI/UX design']
        }
      })
      .select()
      .single();
    
    if (wizardError) {
      return NextResponse.json({ 
        error: 'Failed to create wizard input', 
        details: wizardError 
      }, { status: 500 });
    }
    
    // 2. Create strategist output
    const { data: strategistData, error: strategistError } = await supabase
      .from('strategist_outputs')
      .insert({
        job_id: jobId,
        sections: ['About', 'Services', 'Experience', 'Skills', 'Contact'],
        seo_keywords: ['full stack developer', 'web development', 'UI/UX design', 'consulting'],
        model_used: 'google/gemini-2.5-pro',
        prompt_tokens: 500,
        completion_tokens: 200,
        total_tokens: 700,
        latency_ms: 1500,
        retry_count: 0
      })
      .select()
      .single();
    
    if (strategistError) {
      return NextResponse.json({ 
        error: 'Failed to create strategist output', 
        details: strategistError 
      }, { status: 500 });
    }
    
    // 3. Create copywriter output
    const { data: copywriterData, error: copywriterError } = await supabase
      .from('copywriter_outputs')
      .insert({
        job_id: jobId,
        strategist_output_id: strategistData.id,
        section_copy: [
          {
            section: 'About',
            content: '<p>Welcome! I\'m John Doe, a passionate Full Stack Developer with over 10 years of experience creating innovative digital solutions. I specialize in building scalable web applications that combine cutting-edge technology with intuitive user experiences.</p><p>My journey in tech began with a curiosity about how things work on the internet, and has evolved into a career dedicated to solving complex problems through elegant code. I believe in the power of technology to transform ideas into reality.</p>'
          },
          {
            section: 'Services',
            content: '<h3>Web Development</h3><p>From concept to deployment, I build robust, scalable web applications using modern frameworks and best practices. Whether you need a simple website or a complex web application, I deliver solutions that perform.</p><h3>UI/UX Design</h3><p>Great products start with great design. I create user interfaces that are not only beautiful but also intuitive and accessible, ensuring your users have the best possible experience.</p><h3>Technical Consulting</h3><p>Need guidance on your technical strategy? I provide expert consulting to help you make informed decisions about your technology stack, architecture, and development processes.</p>'
          },
          {
            section: 'Experience',
            content: '<p>Throughout my career, I\'ve had the privilege of working with startups, agencies, and Fortune 500 companies. Some highlights include:</p><ul><li>Led the development of a SaaS platform that serves over 100,000 users</li><li>Architected microservices infrastructure handling millions of requests daily</li><li>Mentored junior developers and established coding standards for teams</li><li>Contributed to open-source projects with over 10,000 GitHub stars</li></ul>'
          },
          {
            section: 'Skills',
            content: '<h3>Frontend</h3><p>React, Next.js, TypeScript, Tailwind CSS, Vue.js, Angular</p><h3>Backend</h3><p>Node.js, Python, Go, PostgreSQL, MongoDB, Redis</p><h3>Cloud & DevOps</h3><p>AWS, Google Cloud, Docker, Kubernetes, CI/CD, Terraform</p><h3>Tools & Methods</h3><p>Git, Agile/Scrum, TDD, Code Review, Performance Optimization</p>'
          },
          {
            section: 'Contact',
            content: '<p>Ready to bring your ideas to life? Let\'s connect and discuss how we can work together to create something amazing.</p><p>Email: john.doe@example.com<br>LinkedIn: linkedin.com/in/johndoe<br>GitHub: github.com/johndoe</p>'
          }
        ],
        og_title: 'John Doe - Full Stack Developer & Creative Technologist',
        og_description: 'Experienced Full Stack Developer specializing in scalable web applications, UI/UX design, and technical consulting.',
        og_image_prompt: 'Modern tech workspace with code on screens, professional and innovative atmosphere',
        model_used: 'openai/gpt-4o',
        prompt_tokens: 800,
        completion_tokens: 500,
        total_tokens: 1300,
        latency_ms: 2000,
        retry_count: 0
      })
      .select()
      .single();
    
    if (copywriterError) {
      return NextResponse.json({ 
        error: 'Failed to create copywriter output', 
        details: copywriterError 
      }, { status: 500 });
    }
    
    // 4. Create designer output  
    const { error: designerError } = await supabase
      .from('designer_outputs')
      .insert({
        job_id: jobId,
        copywriter_output_id: copywriterData.id,
        color_palette: {
          primary: '#2563eb',
          secondary: '#64748b',
          accent: '#10b981',
          background: '#ffffff',
          text: '#1e293b'
        },
        typography: {
          heading: 'Inter, system-ui, -apple-system, sans-serif',
          body: 'Inter, system-ui, -apple-system, sans-serif'
        },
        layout_recommendations: {
          style: 'modern',
          sections: ['hero', 'about', 'services', 'experience', 'skills', 'contact']
        },
        model_used: 'openai/gpt-4o',
        prompt_tokens: 600,
        completion_tokens: 300,
        total_tokens: 900,
        latency_ms: 1800,
        retry_count: 0
      });
    
    if (designerError) {
      return NextResponse.json({ 
        error: 'Failed to create designer output', 
        details: designerError 
      }, { status: 500 });
    }
    
    return NextResponse.json({
      success: true,
      jobId,
      portfolioUrls: {
        english: `/en/portfolio/${jobId}`,
        spanish: `/es/portfolio/${jobId}`,
        french: `/fr/portfolio/${jobId}`,
        fullUrl: `${process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin}/en/portfolio/${jobId}`
      },
      message: 'Test portfolio created successfully!'
    });
    
  } catch (error) {
    console.error('Error creating test portfolio:', error);
    return NextResponse.json({ 
      error: 'Failed to create test portfolio',
      details: error instanceof Error ? error.message : String(error)
    }, { status: 500 });
  }
}

// GET endpoint to show instructions
export async function GET() {
  return NextResponse.json({
    message: 'Use POST method to create a test portfolio',
    example: 'curl -X POST http://localhost:3000/api/create-test-portfolio'
  });
}
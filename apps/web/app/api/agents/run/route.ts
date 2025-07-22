import { NextRequest, NextResponse } from 'next/server';
import { runAllAgents } from '@/lib/agent-runner';

export async function POST(request: NextRequest) {
  try {
    const body = await request.text();
    console.log('[Agents API] Raw body:', body);
    
    let jobId;
    try {
      const parsedBody = JSON.parse(body);
      jobId = parsedBody.jobId;
    } catch (parseError) {
      console.error('[Agents API] Failed to parse body:', parseError);
      return NextResponse.json({ 
        error: 'Invalid JSON in request body',
        details: parseError instanceof Error ? parseError.message : String(parseError)
      }, { status: 400 });
    }
    
    if (!jobId) {
      return NextResponse.json({ error: 'Job ID required' }, { status: 400 });
    }

    console.log(`[Agents API] Starting agent pipeline for job: ${jobId}`);

    // Check environment variables
    const missingVars = [];
    if (!process.env.OPENROUTER_API_KEY) missingVars.push('OPENROUTER_API_KEY');
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL) missingVars.push('NEXT_PUBLIC_SUPABASE_URL');
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) missingVars.push('SUPABASE_SERVICE_ROLE_KEY');

    if (missingVars.length > 0) {
      return NextResponse.json({ 
        error: 'Missing required environment variables',
        missing: missingVars,
        hint: 'Add these to your apps/web/.env.local file'
      }, { status: 500 });
    }

    // Run all agents
    const results = await runAllAgents(jobId);
    
    console.log(`[Agents API] All agents completed successfully for job: ${jobId}`);

    return NextResponse.json({
      success: true,
      jobId,
      results,
      portfolioUrl: `/en/portfolio/${jobId}`,
      message: 'All agents completed successfully'
    });
  } catch (error) {
    console.error('[Agents API] Error:', error);
    
    // Detailed error response for debugging
    const errorMessage = error instanceof Error ? error.message : String(error);
    const isApiKeyError = errorMessage.includes('401') || errorMessage.includes('API key');
    const isDatabaseError = errorMessage.includes('relation') || errorMessage.includes('does not exist');

    if (isApiKeyError) {
      return NextResponse.json({ 
        error: 'API authentication failed',
        details: errorMessage,
        hint: 'Check your OPENROUTER_API_KEY is valid and has credits'
      }, { status: 401 });
    }

    if (isDatabaseError) {
      return NextResponse.json({ 
        error: 'Database tables not found',
        details: errorMessage,
        hint: 'Run the migration SQL in your Supabase dashboard'
      }, { status: 500 });
    }

    return NextResponse.json({ 
      error: 'Failed to run agents',
      details: errorMessage
    }, { status: 500 });
  }
}

// GET endpoint to check agent status
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const jobId = searchParams.get('jobId');

  if (!jobId) {
    return NextResponse.json({ error: 'Job ID required' }, { status: 400 });
  }

  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceKey) {
      return NextResponse.json({ error: 'Supabase configuration missing' }, { status: 500 });
    }

    const { createClient } = await import('@supabase/supabase-js');
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Check status of each agent
    const [strategist, copywriter, designer] = await Promise.all([
      supabase.from('strategist_outputs').select('id, created_at').eq('job_id', jobId).single(),
      supabase.from('copywriter_outputs').select('id, created_at').eq('job_id', jobId).single(),
      supabase.from('designer_outputs').select('id, created_at').eq('job_id', jobId).single(),
    ]);

    const status = {
      jobId,
      strategist: strategist.data ? 'completed' : 'pending',
      copywriter: copywriter.data ? 'completed' : 'pending',
      designer: designer.data ? 'completed' : 'pending',
      allCompleted: !!(strategist.data && copywriter.data && designer.data),
      portfolioUrl: `/en/portfolio/${jobId}`,
    };

    return NextResponse.json(status);
  } catch (error) {
    console.error('[Agents Status API] Error:', error);
    return NextResponse.json({ 
      error: 'Failed to check agent status',
      details: error instanceof Error ? error.message : String(error)
    }, { status: 500 });
  }
}
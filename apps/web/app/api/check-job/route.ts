import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const jobId = searchParams.get('jobId');
    
    if (!jobId) {
      return NextResponse.json({ error: 'jobId parameter is required' }, { status: 400 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceKey) {
      return NextResponse.json({ 
        error: 'Supabase configuration missing',
        supabaseUrl: supabaseUrl ? 'SET' : 'NOT SET',
        supabaseServiceKey: supabaseServiceKey ? 'SET' : 'NOT SET'
      }, { status: 500 });
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Check if job exists in wizard_inputs
    const { data: wizardData, error: wizardError } = await supabase
      .from('wizard_inputs')
      .select('job_id, name, created_at')
      .eq('job_id', jobId)
      .single();

    // Check other tables
    const [strategist, copywriter, designer] = await Promise.all([
      supabase.from('strategist_outputs').select('job_id').eq('job_id', jobId).single(),
      supabase.from('copywriter_outputs').select('job_id').eq('job_id', jobId).single(),
      supabase.from('designer_outputs').select('job_id').eq('job_id', jobId).single()
    ]);

    return NextResponse.json({
      jobId,
      exists: {
        wizard_inputs: wizardData ? true : false,
        strategist_outputs: strategist.data ? true : false,
        copywriter_outputs: copywriter.data ? true : false,
        designer_outputs: designer.data ? true : false
      },
      wizardData: wizardData || null,
      errors: {
        wizard: wizardError?.message || null,
        strategist: strategist.error?.message || null,
        copywriter: copywriter.error?.message || null,
        designer: designer.error?.message || null
      },
      portfolioUrls: {
        correct: `/en/portfolio/${jobId}`,
        alternates: [
          `/es/portfolio/${jobId}`,
          `/fr/portfolio/${jobId}`,
          `/de/portfolio/${jobId}`
        ]
      }
    });
  } catch (error) {
    return NextResponse.json({ 
      error: 'Failed to check job',
      details: error instanceof Error ? error.message : String(error)
    }, { status: 500 });
  }
}
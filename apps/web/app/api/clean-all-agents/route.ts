import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(request: NextRequest) {
  try {
    const { jobId } = await request.json();
    
    if (!jobId) {
      return NextResponse.json({ error: 'Job ID required' }, { status: 400 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceKey) {
      return NextResponse.json({ error: 'Supabase configuration missing' }, { status: 500 });
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Delete ALL agent outputs for this job (not just failed ones)
    const deletions = await Promise.all([
      supabase
        .from('strategist_outputs')
        .delete()
        .eq('job_id', jobId),
      
      supabase
        .from('copywriter_outputs')
        .delete()
        .eq('job_id', jobId),
      
      supabase
        .from('designer_outputs')
        .delete()
        .eq('job_id', jobId),
    ]);

    return NextResponse.json({
      success: true,
      deleted: {
        strategist: deletions[0].error ? 'error' : 'all',
        copywriter: deletions[1].error ? 'error' : 'all',
        designer: deletions[2].error ? 'error' : 'all',
      }
    });
  } catch (error) {
    return NextResponse.json({ 
      error: 'Failed to clean agent outputs',
      details: error instanceof Error ? error.message : String(error)
    }, { status: 500 });
  }
}
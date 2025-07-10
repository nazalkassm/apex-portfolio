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

    // Delete failed agent outputs (ones with error_message)
    const deletions = await Promise.all([
      supabase
        .from('strategist_outputs')
        .delete()
        .eq('job_id', jobId)
        .not('error_message', 'is', null),
      
      supabase
        .from('copywriter_outputs')
        .delete()
        .eq('job_id', jobId)
        .not('error_message', 'is', null),
      
      supabase
        .from('designer_outputs')
        .delete()
        .eq('job_id', jobId)
        .not('error_message', 'is', null),
    ]);

    return NextResponse.json({
      success: true,
      deleted: {
        strategist: deletions[0].error ? 0 : deletions[0].data?.length || 0,
        copywriter: deletions[1].error ? 0 : deletions[1].data?.length || 0,
        designer: deletions[2].error ? 0 : deletions[2].data?.length || 0,
      }
    });
  } catch (error) {
    return NextResponse.json({ 
      error: 'Failed to clean agent outputs',
      details: error instanceof Error ? error.message : String(error)
    }, { status: 500 });
  }
}
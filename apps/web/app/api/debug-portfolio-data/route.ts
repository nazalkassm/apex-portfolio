import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const jobId = searchParams.get('jobId');
    
    if (!jobId) {
      return NextResponse.json({ error: 'jobId parameter required' }, { status: 400 });
    }
    
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    
    if (!supabaseUrl || !supabaseServiceKey) {
      return NextResponse.json({ error: 'Supabase configuration missing' }, { status: 500 });
    }
    
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    
    // Fetch all data for this job ID
    const [wizardResult, strategistResult, copywriterResult, designerResult] = await Promise.all([
      supabase.from('wizard_inputs').select('*').eq('job_id', jobId).single(),
      supabase.from('strategist_outputs').select('*').eq('job_id', jobId).single(),
      supabase.from('copywriter_outputs').select('*').eq('job_id', jobId).single(),
      supabase.from('designer_outputs').select('*').eq('job_id', jobId).single()
    ]);
    
    const debugInfo = {
      jobId,
      wizard_inputs: {
        exists: !wizardResult.error,
        data: wizardResult.data,
        error: wizardResult.error
      },
      strategist_outputs: {
        exists: !strategistResult.error,
        data: strategistResult.data,
        error: strategistResult.error
      },
      copywriter_outputs: {
        exists: !copywriterResult.error,
        data: copywriterResult.data,
        error: copywriterResult.error
      },
      designer_outputs: {
        exists: !designerResult.error,
        data: designerResult.data,
        error: designerResult.error
      },
      dataFlow: {
        wizardToStrategist: wizardResult.data && strategistResult.data ? 'OK' : 'BROKEN',
        strategistToCopywriter: strategistResult.data && copywriterResult.data ? 'OK' : 'BROKEN',
        copywriterToDesigner: copywriterResult.data && designerResult.data ? 'OK' : 'BROKEN'
      }
    };
    
    // Check if section_copy is properly formatted
    if (copywriterResult.data?.section_copy) {
      debugInfo.copywriter_outputs.sectionCopyFormat = {
        isArray: Array.isArray(copywriterResult.data.section_copy),
        sampleSection: copywriterResult.data.section_copy[0] || 'No sections found',
        totalSections: Array.isArray(copywriterResult.data.section_copy) 
          ? copywriterResult.data.section_copy.length 
          : Object.keys(copywriterResult.data.section_copy).length
      };
    }
    
    return NextResponse.json(debugInfo, { status: 200 });
    
  } catch (error) {
    console.error('Debug error:', error);
    return NextResponse.json({ 
      error: 'Failed to debug portfolio data',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}
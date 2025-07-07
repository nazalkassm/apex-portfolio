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

    // Simple check - just see if we can view the portfolio
    const { data: portfolioData, error } = await supabase
      .from('wizard_inputs')
      .select('*')
      .eq('job_id', jobId)
      .single();

    if (error || !portfolioData) {
      return NextResponse.json({ error: 'Portfolio not found' }, { status: 404 });
    }

    // For now, just return success - the portfolio page can display with just wizard data
    return NextResponse.json({ 
      success: true, 
      message: 'Portfolio data found',
      data: portfolioData
    });
  } catch (error) {
    console.error('[Simple Mock API] Error:', error);
    return NextResponse.json({ 
      error: 'Failed to check portfolio',
      details: error instanceof Error ? error.message : String(error)
    }, { status: 500 });
  }
}
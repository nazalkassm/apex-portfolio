import { NextRequest, NextResponse } from 'next/server';
import { runStrategistAnalysis, runCopywriterForAllSections, runDesigner } from '@apex-portfolio/agents';

export async function POST(request: NextRequest) {
  try {
    const { jobId } = await request.json();
    
    if (!jobId) {
      return NextResponse.json({ error: 'Job ID is required' }, { status: 400 });
    }

    console.log('[Run Agents API] Starting agent pipeline for job:', jobId);
    
    // Run strategist
    console.log('[Run Agents API] Running strategist...');
    await runStrategistAnalysis(jobId);
    console.log('[Run Agents API] Strategist completed!');
    
    // Run copywriter
    console.log('[Run Agents API] Running copywriter...');
    await runCopywriterForAllSections(jobId);
    console.log('[Run Agents API] Copywriter completed!');
    
    // Run designer
    console.log('[Run Agents API] Running designer...');
    await runDesigner(jobId);
    console.log('[Run Agents API] Designer completed!');
    
    console.log('[Run Agents API] All agents completed successfully!');
    
    return NextResponse.json({ 
      success: true, 
      message: 'All agents completed successfully',
      jobId 
    });
  } catch (error) {
    console.error('[Run Agents API] Error:', error);
    return NextResponse.json({ 
      error: 'Failed to run agents',
      details: error instanceof Error ? error.message : String(error)
    }, { status: 500 });
  }
}
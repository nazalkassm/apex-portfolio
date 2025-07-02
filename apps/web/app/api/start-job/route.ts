import { NextRequest, NextResponse } from 'next/server';
import { trace, flushAsync } from '@/lib/tracing';

export async function POST(request: NextRequest) {
  const traceId = crypto.randomUUID();
  
  return trace({
    id: traceId,
    name: 'start-job',
    metadata: {
      endpoint: '/api/start-job',
      method: 'POST',
    },
  }, async (span) => {
    try {
      const body = await request.json();
      
      // Your job processing logic here
      span.update({
        input: body,
        metadata: { userId: body.userId },
      });
      
      // Simulate job processing
      const result = { jobId: crypto.randomUUID(), status: 'started' };
      
      span.update({ output: result });
      await flushAsync();
      return NextResponse.json(result);
    } catch (error) {
      span.update({ statusMessage: error instanceof Error ? error.message : String(error) });
      await flushAsync();
      throw error;
    }
  });
}
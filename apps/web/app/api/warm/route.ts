import { NextRequest, NextResponse } from 'next/server';
import { headers } from 'next/headers';

// Vercel Cron job authentication
function isValidCronRequest(request: NextRequest): boolean {
  const authHeader = headers().get('authorization');
  
  // In production, Vercel adds this header to cron requests
  if (process.env.NODE_ENV === 'production') {
    return authHeader === `Bearer ${process.env.CRON_SECRET}`;
  }
  
  // Allow in development
  return true;
}

export async function GET(request: NextRequest) {
  // Verify this is a legitimate cron request
  if (!isValidCronRequest(request)) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 401 }
    );
  }

  const startTime = Date.now();
  
  try {
    // List of critical endpoints to warm
    const endpointsToWarm = [
      '/',
      '/api/health',
      '/portfolio',
      '/projects',
    ];

    // Get the deployment URL
    const deploymentUrl = process.env.VERCEL_URL 
      ? `https://${process.env.VERCEL_URL}`
      : process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

    // Warm up each endpoint
    const warmupResults = await Promise.allSettled(
      endpointsToWarm.map(async (endpoint) => {
        const url = `${deploymentUrl}${endpoint}`;
        const endpointStart = Date.now();
        
        try {
          const response = await fetch(url, {
            method: 'GET',
            headers: {
              'User-Agent': 'Vercel-Cron-Warmer/1.0',
            },
            // Don't follow redirects, we just want to trigger the cold start
            redirect: 'manual',
            // Short timeout since we're just warming
            signal: AbortSignal.timeout(5000),
          });

          const duration = Date.now() - endpointStart;
          
          return {
            endpoint,
            status: response.status,
            duration,
            success: response.status < 400,
          };
        } catch (error) {
          return {
            endpoint,
            status: 0,
            duration: Date.now() - endpointStart,
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error',
          };
        }
      })
    );

    // Process results
    const results = warmupResults.map((result, index) => {
      if (result.status === 'fulfilled') {
        return result.value;
      } else {
        return {
          endpoint: endpointsToWarm[index],
          status: 0,
          duration: 0,
          success: false,
          error: result.reason,
        };
      }
    });

    const totalDuration = Date.now() - startTime;
    const successCount = results.filter(r => r.success).length;
    const allSuccess = successCount === results.length;

    // Log warming results for monitoring
    console.log('[Warm API] Warming completed', {
      totalDuration,
      successCount,
      totalEndpoints: results.length,
      results,
    });

    // Return response within 1 second as required
    return NextResponse.json({
      status: allSuccess ? 'success' : 'partial',
      message: `Warmed ${successCount}/${results.length} endpoints`,
      duration: totalDuration,
      timestamp: new Date().toISOString(),
      results,
    });

  } catch (error) {
    console.error('[Warm API] Error:', error);
    
    return NextResponse.json(
      {
        status: 'error',
        message: error instanceof Error ? error.message : 'Unknown error',
        duration: Date.now() - startTime,
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}

// Also support POST for Vercel cron
export async function POST(request: NextRequest) {
  return GET(request);
}
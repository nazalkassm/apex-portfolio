import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { recordMetric } from '../../../lib/datadog';

export async function GET(request: NextRequest) {
  const startTime = Date.now();
  const checks: Record<string, { status: 'healthy' | 'unhealthy'; message?: string }> = {};

  // Check Supabase connection
  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_KEY!
    );
    
    const { error } = await supabase.from('jobs').select('count').limit(1);
    
    if (error) throw error;
    
    checks.database = { status: 'healthy' };
  } catch (error) {
    checks.database = { 
      status: 'unhealthy', 
      message: error instanceof Error ? error.message : 'Unknown error' 
    };
  }

  // Check environment variables
  const requiredEnvVars = [
    'NEXT_PUBLIC_SUPABASE_URL',
    'SUPABASE_SERVICE_KEY',
    'OPENROUTER_API_KEY',
  ];
  
  const missingEnvVars = requiredEnvVars.filter(varName => !process.env[varName]);
  
  if (missingEnvVars.length === 0) {
    checks.environment = { status: 'healthy' };
  } else {
    checks.environment = { 
      status: 'unhealthy', 
      message: `Missing: ${missingEnvVars.join(', ')}` 
    };
  }

  // Calculate overall health
  const isHealthy = Object.values(checks).every(check => check.status === 'healthy');
  const latency = Date.now() - startTime;

  // Record metrics
  recordMetric('health.check.latency', latency);
  recordMetric('health.check.status', isHealthy ? 1 : 0);

  return NextResponse.json({
    status: isHealthy ? 'healthy' : 'unhealthy',
    timestamp: new Date().toISOString(),
    version: process.env.DD_VERSION || '1.0.0',
    latency: `${latency}ms`,
    checks,
  }, {
    status: isHealthy ? 200 : 503,
  });
}
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { recordMetric } from '../../../lib/datadog';

// Force dynamic rendering for this route
export const dynamic = 'force-dynamic';

export async function GET(_request: NextRequest) {
  const startTime = Date.now();
  const checks: Record<string, { status: 'healthy' | 'unhealthy'; message?: string }> = {};

  // Check Supabase connection
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    
    if (!supabaseUrl || !supabaseKey) {
      throw new Error('Supabase configuration missing');
    }
    
    const supabase = createClient(supabaseUrl, supabaseKey);
    
    // Add timeout for database check
    const dbCheckPromise = supabase.from('jobs').select('count').limit(1);
    const timeoutPromise = new Promise((_, reject) => 
      setTimeout(() => reject(new Error('Database check timeout')), 5000)
    );
    
    const { error } = await Promise.race([dbCheckPromise, timeoutPromise]) as any;
    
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
import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  // Only allow in development or with a secret key
  const authHeader = request.headers.get('authorization');
  const isDev = process.env.NODE_ENV === 'development';
  const hasValidKey = authHeader === `Bearer ${process.env.DEBUG_SECRET}`;
  
  if (!isDev && !hasValidKey) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const envVars = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || 'NOT SET',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ? 'SET (hidden)' : 'NOT SET',
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY ? 'SET (hidden)' : 'NOT SET',
    OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY ? 'SET (hidden)' : 'NOT SET',
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || 'NOT SET',
    NODE_ENV: process.env.NODE_ENV || 'NOT SET',
    VERCEL_ENV: process.env.VERCEL_ENV || 'NOT SET',
  };

  // Check URL validity
  const urlChecks: Record<string, any> = {};
  
  if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
    try {
      const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
      urlChecks.NEXT_PUBLIC_SUPABASE_URL = {
        valid: true,
        protocol: url.protocol,
        hostname: url.hostname,
        length: process.env.NEXT_PUBLIC_SUPABASE_URL.length
      };
    } catch (e) {
      urlChecks.NEXT_PUBLIC_SUPABASE_URL = {
        valid: false,
        error: e instanceof Error ? e.message : 'Unknown error',
        value: process.env.NEXT_PUBLIC_SUPABASE_URL?.substring(0, 50) + '...',
        type: typeof process.env.NEXT_PUBLIC_SUPABASE_URL,
        length: process.env.NEXT_PUBLIC_SUPABASE_URL?.length
      };
    }
  }

  if (process.env.NEXT_PUBLIC_SITE_URL) {
    try {
      const url = new URL(process.env.NEXT_PUBLIC_SITE_URL);
      urlChecks.NEXT_PUBLIC_SITE_URL = {
        valid: true,
        protocol: url.protocol,
        hostname: url.hostname
      };
    } catch (e) {
      urlChecks.NEXT_PUBLIC_SITE_URL = {
        valid: false,
        error: e instanceof Error ? e.message : 'Unknown error',
        value: process.env.NEXT_PUBLIC_SITE_URL
      };
    }
  }

  return NextResponse.json({
    envVars,
    urlChecks,
    timestamp: new Date().toISOString()
  });
}
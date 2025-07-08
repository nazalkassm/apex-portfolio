import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const jobId = searchParams.get('jobId') || 'test-job-id';
  
  // Check environment variables
  const envVars = {
    NEXT_PUBLIC_SUPABASE_URL: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || 'not set'
  };
  
  // Generate all possible portfolio URLs
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;
  const portfolioUrls = {
    // With locale prefix (required by middleware)
    withLocaleEn: `/en/portfolio/${jobId}`,
    withLocaleEs: `/es/portfolio/${jobId}`,
    withLocaleFr: `/fr/portfolio/${jobId}`,
    
    // Without locale (will be redirected by middleware)
    withoutLocale: `/portfolio/${jobId}`,
    
    // Simple portfolio variant
    simpleWithLocale: `/en/portfolio-simple/${jobId}`,
    simpleWithoutLocale: `/portfolio-simple/${jobId}`,
    
    // Full URLs
    fullUrlWithLocale: `${baseUrl}/en/portfolio/${jobId}`,
    fullUrlWithoutLocale: `${baseUrl}/portfolio/${jobId}`,
  };
  
  // Middleware configuration info
  const middlewareInfo = {
    localePrefix: 'always',
    defaultLocale: 'en',
    supportedLocales: ['en', 'es', 'fr', 'de', 'it', 'pt', 'zh', 'ja', 'ko', 'ar', 'hi', 'ru'],
    note: 'The middleware enforces locale prefixes for all non-API routes'
  };
  
  return NextResponse.json({
    jobId,
    environmentVariables: envVars,
    portfolioUrls,
    middlewareInfo,
    recommendations: [
      'Always use locale-prefixed URLs (e.g., /en/portfolio/[jobId])',
      'The middleware will automatically redirect /portfolio/[jobId] to /en/portfolio/[jobId]',
      'Ensure all environment variables are properly set',
      'Check if the job ID exists in the database using /api/check-job?jobId=' + jobId
    ]
  });
}
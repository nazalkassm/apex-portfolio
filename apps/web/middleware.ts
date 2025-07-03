import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import createMiddleware from 'next-intl/middleware';

// List of supported locales
export const locales = ['en', 'es', 'fr', 'de', 'it', 'pt', 'zh', 'ja', 'ko', 'ar', 'hi', 'ru'];

// Create the next-intl middleware
const intlMiddleware = createMiddleware({
  locales,
  defaultLocale: 'en',
  localePrefix: 'as-needed'
});

export function middleware(request: NextRequest) {
  // Check if the pathname is for API routes, static files, or other excluded paths
  const pathname = request.nextUrl.pathname;
  
  // Exclude paths that shouldn't be internationalized
  const shouldExclude = 
    pathname.startsWith('/api/') ||
    pathname.startsWith('/_next/') ||
    pathname.startsWith('/static/') ||
    pathname.includes('.') || // files with extensions
    pathname.startsWith('/stripe/') ||
    pathname.startsWith('/supabase/');

  if (shouldExclude) {
    return NextResponse.next();
  }

  // Apply internationalization middleware
  return intlMiddleware(request);
}

export const config = {
  // Match all pathnames except for those starting with:
  // - api (API routes)
  // - _next/static (static files)
  // - _next/image (image optimization files)
  // - favicon.ico (favicon file)
  // - public files
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|og/.*).*)']
};
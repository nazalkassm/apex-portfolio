import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import createMiddleware from 'next-intl/middleware';

// List of supported locales
export const locales = ['en', 'es', 'fr', 'de', 'it', 'pt', 'zh', 'ja', 'ko', 'ar', 'hi', 'ru'];

// Create the next-intl middleware
const intlMiddleware = createMiddleware({
  locales,
  defaultLocale: 'en',
  localePrefix: 'always'
});

function getSubdomain(hostname: string): string | null {
  // For localhost development
  if (hostname.includes('localhost')) {
    // Support subdomain.localhost:3000 format
    const parts = hostname.split('.');
    if (parts.length > 1 && parts[0] && parts[0] !== 'localhost') {
      return parts[0];
    }
    return null;
  }
  
  // For Vercel deployments
  if (hostname.includes('.vercel.app')) {
    // Format: apex-portfolio-nine-username.vercel.app
    const hostnameParts = hostname.split('.');
    if (!hostnameParts[0]) return null;
    const parts = hostnameParts[0].split('-');
    
    // If we have more parts than the base project name
    // apex-portfolio-nine-john-doe -> ['apex', 'portfolio', 'nine', 'john', 'doe']
    if (parts.length > 3) {
      // Extract everything after 'apex-portfolio-nine-'
      const baseParts = 3; // 'apex-portfolio-nine' has 3 parts
      const subdomainParts = parts.slice(baseParts);
      return subdomainParts.join('-');
    }
    return null;
  }
  
  // For custom domains (future)
  const parts = hostname.split('.');
  if (parts.length >= 3 && parts[0]) {
    return parts[0];
  }
  
  return null;
}

export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const hostname = request.headers.get('host') || '';
  
  // Check if the pathname is for API routes, static files, or other excluded paths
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

  // Check for subdomain
  const subdomain = getSubdomain(hostname);
  
  // If there's a subdomain and it's not 'www', treat it as a portfolio
  if (subdomain && subdomain !== 'www') {
    // Rewrite to the portfolio subdomain route
    const url = request.nextUrl.clone();
    // Keep the locale prefix if present
    const localeMatch = pathname.match(/^\/([a-z]{2})(\/|$)/);
    const locale = localeMatch ? localeMatch[1] : 'en';
    
    // Rewrite to portfolio subdomain route
    url.pathname = `/${locale}/portfolio-subdomain/${subdomain}`;
    return NextResponse.rewrite(url);
  }

  // Apply internationalization middleware for main domain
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
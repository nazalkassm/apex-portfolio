import { NextRequest, NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { createClient } from '@supabase/supabase-js';

// Supabase client will be initialized in route handler

// Vercel Cron job authentication
function isValidCronRequest(_request: NextRequest): boolean {
  const authHeader = headers().get('authorization');
  
  if (process.env.NODE_ENV === 'production') {
    return authHeader === `Bearer ${process.env.CRON_SECRET}`;
  }
  
  return true;
}

// Extract links from HTML content
function extractLinks(html: string, baseUrl: string): string[] {
  const linkRegex = /<a[^>]+href=["']([^"']+)["'][^>]*>/gi;
  const links: string[] = [];
  let match;

  while ((match = linkRegex.exec(html)) !== null) {
    const href = match[1];
    
    // Skip if href is undefined
    if (!href) {
      continue;
    }
    
    // Skip anchors, mailto, tel, and javascript links
    if (href.startsWith('#') || 
        href.startsWith('mailto:') || 
        href.startsWith('tel:') || 
        href.startsWith('javascript:')) {
      continue;
    }

    // Convert relative URLs to absolute
    try {
      const absoluteUrl = new URL(href, baseUrl).toString();
      links.push(absoluteUrl);
    } catch (e) {
      // Invalid URL, skip it
    }
  }

  return [...new Set(links)]; // Remove duplicates
}

// Check if a link is broken
async function checkLink(url: string): Promise<{
  url: string;
  status: number;
  valid: boolean;
  error?: string;
  responseTime: number;
}> {
  const startTime = Date.now();
  
  try {
    const response = await fetch(url, {
      method: 'HEAD', // Use HEAD to avoid downloading full content
      redirect: 'follow',
      signal: AbortSignal.timeout(10000), // 10 second timeout
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; ApexPortfolio-LinkChecker/1.0)',
      },
    });

    const responseTime = Date.now() - startTime;

    return {
      url,
      status: response.status,
      valid: response.status >= 200 && response.status < 400,
      responseTime,
    };
  } catch (error) {
    const responseTime = Date.now() - startTime;
    
    return {
      url,
      status: 0,
      valid: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      responseTime,
    };
  }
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
  const checkId = crypto.randomUUID();

  // Initialize Supabase client first
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.json(
      { error: 'Server configuration error' },
      { status: 500 }
    );
  }

  const supabase = createClient(supabaseUrl, supabaseKey);

  try {
    // Get the deployment URL
    const deploymentUrl = process.env.VERCEL_URL 
      ? `https://${process.env.VERCEL_URL}`
      : process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

    // Pages to check for links
    const pagesToCheck = [
      '/',
      '/portfolio',
      '/projects',
      '/about',
      '/contact',
    ];

    const allLinks: Map<string, Set<string>> = new Map();
    const pageErrors: string[] = [];

    // Extract links from each page
    for (const page of pagesToCheck) {
      try {
        const pageUrl = `${deploymentUrl}${page}`;
        const response = await fetch(pageUrl, {
          headers: {
            'User-Agent': 'ApexPortfolio-LinkChecker/1.0',
          },
          signal: AbortSignal.timeout(15000),
        });

        if (!response.ok) {
          pageErrors.push(`${page}: HTTP ${response.status}`);
          continue;
        }

        const html = await response.text();
        const links = extractLinks(html, pageUrl);
        
        // Track which pages contain each link
        links.forEach(link => {
          if (!allLinks.has(link)) {
            allLinks.set(link, new Set());
          }
          allLinks.get(link)!.add(page);
        });
      } catch (error) {
        pageErrors.push(`${page}: ${error instanceof Error ? error.message : 'Failed to fetch'}`);
      }
    }

    // Check all unique links
    const uniqueLinks = Array.from(allLinks.keys());
    const linkResults = await Promise.all(
      uniqueLinks.map(link => checkLink(link))
    );

    // Prepare data for Supabase
    const linkCheckData = linkResults.map(result => ({
      check_id: checkId,
      url: result.url,
      status_code: result.status,
      is_valid: result.valid,
      error_message: result.error || null,
      response_time_ms: result.responseTime,
      found_on_pages: Array.from(allLinks.get(result.url) || []),
      checked_at: new Date().toISOString(),
    }));

    // Insert results into Supabase
    const { error: insertError } = await supabase
      .from('link_checks')
      .insert(linkCheckData);

    if (insertError) {
      console.error('[Link Check] Failed to insert results:', insertError);
    }

    // Calculate statistics
    const brokenLinks = linkResults.filter(r => !r.valid);
    const totalDuration = Date.now() - startTime;

    // Create summary
    const summary = {
      check_id: checkId,
      status: brokenLinks.length === 0 ? 'success' : 'issues_found',
      total_links: uniqueLinks.length,
      broken_links: brokenLinks.length,
      pages_checked: pagesToCheck.length,
      page_errors: pageErrors.length,
      duration_ms: totalDuration,
      timestamp: new Date().toISOString(),
      deployment_url: deploymentUrl,
    };

    // Insert summary into Supabase
    await supabase
      .from('link_check_summaries')
      .insert([{
        ...summary,
        broken_link_urls: brokenLinks.map(l => l.url),
      }]);

    // Log results
    console.log('[Link Check] Completed', {
      ...summary,
      pageErrors,
      brokenLinks: brokenLinks.map(l => ({
        url: l.url,
        status: l.status,
        error: l.error,
      })),
    });

    // Return response
    return NextResponse.json({
      ...summary,
      page_errors: pageErrors,
      broken_links: brokenLinks.map(l => ({
        url: l.url,
        status: l.status,
        error: l.error,
        found_on: Array.from(allLinks.get(l.url) || []),
      })),
    });

  } catch (error) {
    console.error('[Link Check] Fatal error:', error);
    
    // Try to log error to Supabase
    try {
      await supabase
        .from('link_check_summaries')
        .insert([{
          check_id: checkId,
          status: 'error',
          total_links: 0,
          broken_links: 0,
          pages_checked: 0,
          page_errors: 1,
          duration_ms: Date.now() - startTime,
          timestamp: new Date().toISOString(),
          deployment_url: process.env.VERCEL_URL || 'unknown',
          error_message: error instanceof Error ? error.message : 'Unknown error',
        }]);
    } catch (e) {
      // Ignore Supabase errors in error handler
    }

    return NextResponse.json(
      {
        status: 'error',
        message: error instanceof Error ? error.message : 'Unknown error',
        check_id: checkId,
        duration_ms: Date.now() - startTime,
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}
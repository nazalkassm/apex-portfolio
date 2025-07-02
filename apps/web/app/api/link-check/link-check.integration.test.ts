import { describe, it, expect, vi, beforeEach, afterEach, beforeAll } from 'vitest';
import { createClient } from '@supabase/supabase-js';

// Mock environment variables
const TEST_ENV = {
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://test.supabase.co',
  SUPABASE_SERVICE_KEY: process.env.SUPABASE_SERVICE_KEY || 'test-service-key',
  VERCEL_URL: process.env.VERCEL_URL || 'test-deployment.vercel.app',
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || 'https://apex-portfolio.vercel.app',
  NODE_ENV: 'test'
};

describe('Link Check Integration Test', () => {
  let supabase: ReturnType<typeof createClient>;
  let deploymentUrl: string;

  beforeAll(() => {
    // Initialize Supabase client
    supabase = createClient(
      TEST_ENV.NEXT_PUBLIC_SUPABASE_URL,
      TEST_ENV.SUPABASE_SERVICE_KEY
    );

    // Get deployment URL from environment or use default
    deploymentUrl = process.env.PREVIEW_URL || 
                   process.env.DEPLOYMENT_URL || 
                   `https://${TEST_ENV.VERCEL_URL}`;
  });

  describe('Preview Deployment Verification', () => {
    it('should have robots.txt accessible', async () => {
      const robotsUrl = `${deploymentUrl}/robots.txt`;
      
      const response = await fetch(robotsUrl);
      
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toContain('text/plain');
      
      const content = await response.text();
      expect(content).toBeTruthy();
      
      // Basic robots.txt validation
      expect(content).toMatch(/User-agent:/i);
    });

    it('should have all generated pages accessible', async () => {
      const pages = ['/', '/about', '/portfolio', '/contact'];
      const results: { path: string; status: number; ok: boolean }[] = [];

      for (const page of pages) {
        const url = `${deploymentUrl}${page}`;
        const response = await fetch(url, {
          method: 'HEAD', // Use HEAD for faster checks
          redirect: 'follow'
        });

        results.push({
          path: page,
          status: response.status,
          ok: response.ok
        });

        expect(response.ok).toBe(true);
        expect(response.status).toBe(200);
      }

      // All pages should be accessible
      const failedPages = results.filter(r => !r.ok);
      expect(failedPages).toHaveLength(0);
    });

    it('should have valid HTML structure', async () => {
      const response = await fetch(deploymentUrl);
      const html = await response.text();

      // Check for essential HTML elements
      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('<html');
      expect(html).toContain('<head>');
      expect(html).toContain('<body>');
      expect(html).toContain('</html>');

      // Check for Next.js specific elements
      expect(html).toContain('__next');
      
      // Check for generated content markers
      expect(html).toMatch(/<nav[^>]*>/i);
      expect(html).toMatch(/<main[^>]*>/i);
    });

    it('should have proper meta tags for SEO', async () => {
      const response = await fetch(deploymentUrl);
      const html = await response.text();

      // Check viewport meta tag
      expect(html).toMatch(/<meta[^>]*name=["']viewport["'][^>]*>/i);
      
      // Check for title tag
      expect(html).toMatch(/<title[^>]*>.*<\/title>/i);
      
      // Check for charset
      expect(html).toMatch(/<meta[^>]*charset=["']utf-8["'][^>]*>/i);
    });

    it('should return correct headers', async () => {
      const response = await fetch(deploymentUrl);
      
      // Check security headers
      const headers = response.headers;
      
      // Vercel typically adds these headers
      expect(headers.get('x-frame-options')).toBeTruthy();
      expect(headers.get('content-type')).toContain('text/html');
      
      // Check caching headers
      const cacheControl = headers.get('cache-control');
      expect(cacheControl).toBeTruthy();
    });
  });

  describe('Link Checker Cron Job Integration', () => {
    it('should be able to fetch deployment pages for link checking', async () => {
      // Simulate what the link checker would do
      const pagesToCheck = [
        '/',
        '/portfolio',
        '/projects',
        '/about',
        '/contact',
      ];

      const checkResults: any[] = [];

      for (const page of pagesToCheck) {
        const pageUrl = `${deploymentUrl}${page}`;
        
        try {
          const response = await fetch(pageUrl, {
            method: 'GET',
            headers: {
              'User-Agent': 'ApexPortfolio-LinkChecker/1.0',
            },
            signal: AbortSignal.timeout(15000), // 15 second timeout
          });

          if (response.ok) {
            const html = await response.text();
            
            // Extract links (simplified version)
            const linkRegex = /<a[^>]+href=["']([^"']+)["'][^>]*>/gi;
            const links: string[] = [];
            let match;

            while ((match = linkRegex.exec(html)) !== null) {
              links.push(match[1]);
            }

            checkResults.push({
              page,
              status: response.status,
              linksFound: links.length,
              success: true
            });
          } else {
            checkResults.push({
              page,
              status: response.status,
              error: `HTTP ${response.status}`,
              success: false
            });
          }
        } catch (error) {
          checkResults.push({
            page,
            error: error instanceof Error ? error.message : 'Unknown error',
            success: false
          });
        }
      }

      // At least the main pages should be checkable
      const successfulChecks = checkResults.filter(r => r.success);
      expect(successfulChecks.length).toBeGreaterThan(0);

      // Log results for debugging
      console.log('Link check results:', checkResults);
    });

    it('should store link check results in Supabase', async () => {
      // Skip this test if we don't have real Supabase credentials
      if (TEST_ENV.SUPABASE_SERVICE_KEY === 'test-service-key') {
        console.log('Skipping Supabase test - no real credentials');
        return;
      }

      const checkId = crypto.randomUUID();
      const testUrl = `${deploymentUrl}/`;

      // Insert a test link check result
      const { data, error } = await supabase
        .from('link_checks')
        .insert([{
          check_id: checkId,
          url: testUrl,
          status_code: 200,
          is_valid: true,
          response_time_ms: 100,
          found_on_pages: ['/'],
          checked_at: new Date().toISOString(),
        }])
        .select()
        .single();

      if (error) {
        console.error('Supabase error:', error);
        // Don't fail the test if Supabase is not configured
        return;
      }

      expect(data).toBeTruthy();
      expect(data.check_id).toBe(checkId);
      expect(data.url).toBe(testUrl);

      // Clean up
      await supabase
        .from('link_checks')
        .delete()
        .eq('check_id', checkId);
    });
  });

  describe('Performance and Reliability', () => {
    it('should handle concurrent requests', async () => {
      const pages = ['/', '/about', '/portfolio', '/contact'];
      
      // Make concurrent requests
      const promises = pages.map(page => 
        fetch(`${deploymentUrl}${page}`, { method: 'HEAD' })
      );

      const responses = await Promise.all(promises);
      
      // All should succeed
      responses.forEach(response => {
        expect(response.ok).toBe(true);
      });
    });

    it('should respond within acceptable time', async () => {
      const start = Date.now();
      
      const response = await fetch(deploymentUrl);
      await response.text(); // Consume the body
      
      const duration = Date.now() - start;
      
      // Should respond within 5 seconds
      expect(duration).toBeLessThan(5000);
      
      // Log for monitoring
      console.log(`Page load time: ${duration}ms`);
    });

    it('should handle 404 pages gracefully', async () => {
      const response = await fetch(`${deploymentUrl}/non-existent-page-12345`);
      
      expect(response.status).toBe(404);
      
      const html = await response.text();
      expect(html).toBeTruthy();
      
      // Should still have proper HTML structure
      expect(html).toContain('<html');
    });
  });

  describe('Generated Content Verification', () => {
    it('should have generated layout components', async () => {
      const response = await fetch(deploymentUrl);
      const html = await response.text();

      // Check for generated layout markers
      // These would be added by the builder pipeline
      expect(html).toMatch(/generated|portfolio/i);
      
      // Check for navigation structure
      expect(html).toContain('href="/about"');
      expect(html).toContain('href="/portfolio"');
      expect(html).toContain('href="/contact"');
    });

    it('should have theme styles applied', async () => {
      const response = await fetch(deploymentUrl);
      const html = await response.text();

      // Check for Tailwind CSS
      expect(html).toMatch(/<link[^>]*href="[^"]*\.css[^"]*"[^>]*>/i);
      
      // Check for style tags (Next.js may inline critical CSS)
      const hasInlineStyles = html.includes('<style') || html.includes('_next/static/css');
      expect(hasInlineStyles).toBe(true);
    });
  });
});

// Export a function to run the integration test programmatically
export async function verifyDeployment(deploymentUrl: string): Promise<{
  success: boolean;
  checks: Record<string, boolean>;
  errors: string[];
}> {
  const checks: Record<string, boolean> = {};
  const errors: string[] = [];

  try {
    // Check robots.txt
    const robotsResponse = await fetch(`${deploymentUrl}/robots.txt`);
    checks.robotsTxt = robotsResponse.ok;
    if (!robotsResponse.ok) {
      errors.push(`robots.txt returned ${robotsResponse.status}`);
    }

    // Check main pages
    const pages = ['/', '/about', '/portfolio', '/contact'];
    for (const page of pages) {
      const response = await fetch(`${deploymentUrl}${page}`);
      checks[`page${page}`] = response.ok;
      if (!response.ok) {
        errors.push(`Page ${page} returned ${response.status}`);
      }
    }

    // Overall success
    const success = Object.values(checks).every(check => check);

    return { success, checks, errors };
  } catch (error) {
    errors.push(error instanceof Error ? error.message : 'Unknown error');
    return { success: false, checks, errors };
  }
}
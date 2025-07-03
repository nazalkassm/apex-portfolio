import { writeFileSync } from 'fs';
import path from 'path';

export interface SitemapPage {
  loc: string;
  lastmod?: string;
  changefreq?: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';
  priority?: number;
}

export interface SitemapOptions {
  baseUrl: string;
  pages: SitemapPage[];
  outputPath?: string;
}

/**
 * Generates a sitemap.xml file for SEO
 * @param options Sitemap generation options
 * @returns The generated XML content
 */
export function generateSitemap(options: SitemapOptions): string {
  const { baseUrl, pages } = options;

  // XML header and urlset opening tag
  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';

  // Add each page to the sitemap
  for (const page of pages) {
    xml += '  <url>\n';
    xml += `    <loc>${baseUrl}${page.loc}</loc>\n`;
    
    if (page.lastmod) {
      xml += `    <lastmod>${page.lastmod}</lastmod>\n`;
    }
    
    if (page.changefreq) {
      xml += `    <changefreq>${page.changefreq}</changefreq>\n`;
    }
    
    if (page.priority !== undefined) {
      xml += `    <priority>${page.priority.toFixed(1)}</priority>\n`;
    }
    
    xml += '  </url>\n';
  }

  // Close urlset tag
  xml += '</urlset>';

  return xml;
}

/**
 * Writes sitemap to file system
 * @param sitemap The sitemap XML content
 * @param outputPath Path to write the sitemap (defaults to public/sitemap.xml)
 */
export function writeSitemapToFile(sitemap: string, outputPath?: string): void {
  const filePath = outputPath || path.join(process.cwd(), 'public', 'sitemap.xml');
  writeFileSync(filePath, sitemap, 'utf-8');
}

/**
 * Generate sitemap for Next.js app
 * This can be called during build time or via an API route
 */
export function generateNextJsSitemap(baseUrl: string, dynamicPaths: string[] = []): string {
  const staticPages = [
    '/',
    '/templates',
    '/pricing',
    '/about',
    '/privacy',
    '/terms',
  ];

  const allPaths = [...staticPages, ...dynamicPaths];
  const currentDate = new Date().toISOString().split('T')[0]!;

  const pages: SitemapPage[] = allPaths.map(path => {
    const changefreq: 'daily' | 'weekly' = path === '/' ? 'daily' : 'weekly';
    return {
      loc: path,
      lastmod: currentDate,
      changefreq,
      priority: path === '/' ? 1.0 : path.startsWith('/templates') ? 0.8 : 0.5,
    };
  });

  return generateSitemap({ baseUrl, pages });
}

/**
 * Example usage in Next.js API route or build script:
 * 
 * // In an API route (app/api/sitemap/route.ts):
 * export async function GET() {
 *   const sitemap = generateNextJsSitemap('https://apex-portfolio.vercel.app');
 *   return new Response(sitemap, {
 *     headers: {
 *       'Content-Type': 'application/xml',
 *       'Cache-Control': 'public, max-age=3600',
 *     },
 *   });
 * }
 * 
 * // Or in a build script:
 * const sitemap = generateNextJsSitemap('https://apex-portfolio.vercel.app');
 * writeSitemapToFile(sitemap);
 */
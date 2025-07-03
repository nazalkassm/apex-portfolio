import { generateNextJsSitemap } from '@/lib/seo/generateSitemap';

export async function GET() {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://apex-portfolio.vercel.app';
  
  // TODO: Add dynamic paths from database (e.g., user portfolios, templates)
  const dynamicPaths: string[] = [];
  
  const sitemap = generateNextJsSitemap(baseUrl, dynamicPaths);
  
  return new Response(sitemap, {
    headers: {
      'Content-Type': 'application/xml',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}
import { generateSitemap, generateNextJsSitemap, SitemapPage } from '../generateSitemap';

describe('generateSitemap', () => {
  it('generates valid XML sitemap', () => {
    const pages: SitemapPage[] = [
      {
        loc: '/',
        lastmod: '2024-01-01',
        changefreq: 'daily',
        priority: 1.0,
      },
      {
        loc: '/about',
        lastmod: '2024-01-01',
        changefreq: 'monthly',
        priority: 0.5,
      },
    ];

    const sitemap = generateSitemap({
      baseUrl: 'https://example.com',
      pages,
    });

    expect(sitemap).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(sitemap).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(sitemap).toContain('<loc>https://example.com/</loc>');
    expect(sitemap).toContain('<loc>https://example.com/about</loc>');
    expect(sitemap).toContain('<lastmod>2024-01-01</lastmod>');
    expect(sitemap).toContain('<changefreq>daily</changefreq>');
    expect(sitemap).toContain('<priority>1.0</priority>');
    expect(sitemap).toContain('</urlset>');
  });

  it('handles pages without optional fields', () => {
    const pages: SitemapPage[] = [
      {
        loc: '/minimal',
      },
    ];

    const sitemap = generateSitemap({
      baseUrl: 'https://example.com',
      pages,
    });

    expect(sitemap).toContain('<loc>https://example.com/minimal</loc>');
    expect(sitemap).not.toContain('<lastmod>');
    expect(sitemap).not.toContain('<changefreq>');
    expect(sitemap).not.toContain('<priority>');
  });

  it('formats priority with one decimal place', () => {
    const pages: SitemapPage[] = [
      {
        loc: '/test',
        priority: 0.12345,
      },
    ];

    const sitemap = generateSitemap({
      baseUrl: 'https://example.com',
      pages,
    });

    expect(sitemap).toContain('<priority>0.1</priority>');
  });
});

describe('generateNextJsSitemap', () => {
  it('includes default static pages', () => {
    const sitemap = generateNextJsSitemap('https://example.com');

    expect(sitemap).toContain('<loc>https://example.com/</loc>');
    expect(sitemap).toContain('<loc>https://example.com/templates</loc>');
    expect(sitemap).toContain('<loc>https://example.com/pricing</loc>');
    expect(sitemap).toContain('<loc>https://example.com/about</loc>');
    expect(sitemap).toContain('<loc>https://example.com/privacy</loc>');
    expect(sitemap).toContain('<loc>https://example.com/terms</loc>');
  });

  it('includes dynamic paths', () => {
    const dynamicPaths = ['/portfolio/user1', '/portfolio/user2'];
    const sitemap = generateNextJsSitemap('https://example.com', dynamicPaths);

    expect(sitemap).toContain('<loc>https://example.com/portfolio/user1</loc>');
    expect(sitemap).toContain('<loc>https://example.com/portfolio/user2</loc>');
  });

  it('sets appropriate priorities', () => {
    const sitemap = generateNextJsSitemap('https://example.com');

    // Home page should have highest priority
    const homeMatch = sitemap.match(/<loc>https:\/\/example\.com\/<\/loc>\s*<lastmod>[^<]+<\/lastmod>\s*<changefreq>daily<\/changefreq>\s*<priority>1\.0<\/priority>/);
    expect(homeMatch).toBeTruthy();

    // Templates should have 0.8 priority
    const templatesMatch = sitemap.match(/<loc>https:\/\/example\.com\/templates<\/loc>[\s\S]*?<priority>0\.8<\/priority>/);
    expect(templatesMatch).toBeTruthy();

    // Other pages should have 0.5 priority
    const aboutMatch = sitemap.match(/<loc>https:\/\/example\.com\/about<\/loc>[\s\S]*?<priority>0\.5<\/priority>/);
    expect(aboutMatch).toBeTruthy();
  });

  it('sets current date as lastmod', () => {
    const sitemap = generateNextJsSitemap('https://example.com');
    const currentDate = new Date().toISOString().split('T')[0];
    
    expect(sitemap).toContain(`<lastmod>${currentDate}</lastmod>`);
  });

  it('sets appropriate change frequencies', () => {
    const sitemap = generateNextJsSitemap('https://example.com');

    // Home page should be daily
    const homeSection = sitemap.match(/<url>\s*<loc>https:\/\/example\.com\/<\/loc>[\s\S]*?<changefreq>daily<\/changefreq>[\s\S]*?<\/url>/);
    expect(homeSection).toBeTruthy();

    // Other pages should be weekly
    const aboutSection = sitemap.match(/<url>\s*<loc>https:\/\/example\.com\/about<\/loc>[\s\S]*?<changefreq>weekly<\/changefreq>[\s\S]*?<\/url>/);
    expect(aboutSection).toBeTruthy();
  });
});
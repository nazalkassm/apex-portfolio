import React from 'react';
import { render } from '@testing-library/react';
import SeoHead, { SeoMetaProps } from '../SeoHead';

// Mock Next.js Script component
jest.mock('next/script', () => ({
  __esModule: true,
  default: ({ children, ...props }: any) => {
    if (props.dangerouslySetInnerHTML) {
      return <script {...props} />;
    }
    return <script {...props}>{children}</script>;
  },
}));

describe('SeoHead', () => {
  const defaultMeta: SeoMetaProps = {
    title: 'Test Portfolio',
    description: 'A test portfolio description',
    keywords: ['portfolio', 'web', 'design'],
  };

  beforeEach(() => {
    // Clear document head before each test
    document.head.innerHTML = '';
  });

  it('renders basic meta tags', () => {
    render(<SeoHead meta={defaultMeta} />);

    const description = document.querySelector('meta[name="description"]');
    const keywords = document.querySelector('meta[name="keywords"]');
    const robots = document.querySelector('meta[name="robots"]');

    expect(description).toHaveAttribute('content', 'A test portfolio description');
    expect(keywords).toHaveAttribute('content', 'portfolio, web, design');
    expect(robots).toHaveAttribute('content', 'index, follow');
  });

  it('sets document title', () => {
    render(<SeoHead meta={defaultMeta} />);
    expect(document.title).toBe('Test Portfolio');
  });

  it('renders Open Graph meta tags', () => {
    const metaWithOg: SeoMetaProps = {
      ...defaultMeta,
      ogTitle: 'OG Test Title',
      ogDescription: 'OG Test Description',
      ogImage: 'https://example.com/image.jpg',
      ogUrl: 'https://example.com',
    };

    render(<SeoHead meta={metaWithOg} />);

    const ogTitle = document.querySelector('meta[property="og:title"]');
    const ogDescription = document.querySelector('meta[property="og:description"]');
    const ogImage = document.querySelector('meta[property="og:image"]');
    const ogUrl = document.querySelector('meta[property="og:url"]');
    const ogType = document.querySelector('meta[property="og:type"]');

    expect(ogTitle).toHaveAttribute('content', 'OG Test Title');
    expect(ogDescription).toHaveAttribute('content', 'OG Test Description');
    expect(ogImage).toHaveAttribute('content', 'https://example.com/image.jpg');
    expect(ogUrl).toHaveAttribute('content', 'https://example.com');
    expect(ogType).toHaveAttribute('content', 'website');
  });

  it('renders Twitter Card meta tags', () => {
    const metaWithTwitter: SeoMetaProps = {
      ...defaultMeta,
      twitterCard: 'summary_large_image',
      twitterSite: '@testsite',
      twitterCreator: '@testcreator',
      twitterImage: 'https://example.com/twitter.jpg',
    };

    render(<SeoHead meta={metaWithTwitter} />);

    const twitterCard = document.querySelector('meta[name="twitter:card"]');
    const twitterSite = document.querySelector('meta[name="twitter:site"]');
    const twitterCreator = document.querySelector('meta[name="twitter:creator"]');
    const twitterImage = document.querySelector('meta[name="twitter:image"]');

    expect(twitterCard).toHaveAttribute('content', 'summary_large_image');
    expect(twitterSite).toHaveAttribute('content', '@testsite');
    expect(twitterCreator).toHaveAttribute('content', '@testcreator');
    expect(twitterImage).toHaveAttribute('content', 'https://example.com/twitter.jpg');
  });

  it('renders canonical URL', () => {
    const metaWithCanonical: SeoMetaProps = {
      ...defaultMeta,
      canonicalUrl: 'https://example.com/canonical',
    };

    render(<SeoHead meta={metaWithCanonical} />);

    const canonical = document.querySelector('link[rel="canonical"]');
    expect(canonical).toHaveAttribute('href', 'https://example.com/canonical');
  });

  it('handles noindex and nofollow', () => {
    const metaWithNoindex: SeoMetaProps = {
      ...defaultMeta,
      noindex: true,
      nofollow: true,
    };

    render(<SeoHead meta={metaWithNoindex} />);

    const robots = document.querySelector('meta[name="robots"]');
    expect(robots).toHaveAttribute('content', 'noindex, nofollow');
  });

  it('renders structured data', () => {
    const structuredData = {
      '@context': 'https://schema.org',
      '@type': 'Person',
      name: 'John Doe',
      jobTitle: 'Web Developer',
    };

    const metaWithStructuredData: SeoMetaProps = {
      ...defaultMeta,
      structuredData,
    };

    render(<SeoHead meta={metaWithStructuredData} />);

    const script = document.querySelector('script[type="application/ld+json"]');
    expect(script).toBeTruthy();
    expect(script?.innerHTML).toBe(JSON.stringify(structuredData));
  });

  it('renders Google Analytics when tracking ID provided', () => {
    render(<SeoHead meta={defaultMeta} gaTrackingId="GA-123456789" />);

    const scripts = document.querySelectorAll('script');
    const gaScript = Array.from(scripts).find(s => 
      s.src?.includes('googletagmanager.com/gtag/js?id=GA-123456789')
    );
    
    expect(gaScript).toBeTruthy();
  });

  it('does not render Google Analytics without tracking ID', () => {
    render(<SeoHead meta={defaultMeta} />);

    const scripts = document.querySelectorAll('script');
    const gaScript = Array.from(scripts).find(s => 
      s.src?.includes('googletagmanager.com')
    );
    
    expect(gaScript).toBeFalsy();
  });

  it('falls back to primary meta for Open Graph when not specified', () => {
    render(<SeoHead meta={defaultMeta} />);

    const ogTitle = document.querySelector('meta[property="og:title"]');
    const ogDescription = document.querySelector('meta[property="og:description"]');

    expect(ogTitle).toHaveAttribute('content', defaultMeta.title);
    expect(ogDescription).toHaveAttribute('content', defaultMeta.description);
  });
});
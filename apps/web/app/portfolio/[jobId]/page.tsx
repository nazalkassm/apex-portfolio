import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase-client';
import SeoHead from '@/components/seo/SeoHead';
import type { SeoMetaProps } from '@/components/seo/SeoHead';

interface PortfolioPageProps {
  params: {
    jobId: string;
  };
}

// Generate dynamic metadata for SEO
export async function generateMetadata({ params }: PortfolioPageProps): Promise<Metadata> {
  const supabase = createClient();
  
  // Fetch portfolio data
  const { data: job } = await supabase
    .from('wizard_jobs')
    .select(`
      wizard_inputs!inner(name, headline, bio_length, industry, style_adjectives),
      strategist_outputs!inner(sections, seo_keywords),
      copywriter_outputs!inner(section_copy)
    `)
    .eq('id', params.jobId)
    .single();

  if (!job) {
    return {
      title: 'Portfolio Not Found',
      description: 'The requested portfolio could not be found.',
    };
  }

  const { wizard_inputs, strategist_outputs, copywriter_outputs } = job;
  const name = wizard_inputs.name;
  const headline = wizard_inputs.headline;
  const keywords = strategist_outputs.seo_keywords || [];
  
  // Extract bio from copywriter output
  const aboutSection = copywriter_outputs?.section_copy?.find(
    (section: any) => section.section === 'About'
  );
  const description = aboutSection?.content?.substring(0, 160) || headline;

  return {
    title: `${name} - ${headline}`,
    description,
    keywords: keywords.join(', '),
    openGraph: {
      title: `${name} - ${headline}`,
      description,
      type: 'profile',
      url: `${process.env.NEXT_PUBLIC_APP_URL}/portfolio/${params.jobId}`,
    },
    twitter: {
      card: 'summary_large_image',
      title: `${name} - ${headline}`,
      description,
    },
  };
}

export default async function PortfolioPage({ params }: PortfolioPageProps) {
  const supabase = createClient();
  
  // Fetch complete portfolio data
  const { data: job, error } = await supabase
    .from('wizard_jobs')
    .select(`
      id,
      created_at,
      wizard_inputs!inner(name, headline, bio_length, industry, style_adjectives),
      strategist_outputs!inner(sections, seo_keywords),
      copywriter_outputs!inner(section_copy),
      designer_outputs!inner(color_palette, typography, layout_recommendations)
    `)
    .eq('id', params.jobId)
    .single();

  if (error || !job) {
    notFound();
  }

  const { wizard_inputs, strategist_outputs, copywriter_outputs, designer_outputs } = job;
  
  // Extract portfolio data
  const name = wizard_inputs.name;
  const headline = wizard_inputs.headline;
  const industry = wizard_inputs.industry;
  const styleAdjectives = wizard_inputs.style_adjectives;
  const sections = strategist_outputs.sections || [];
  const seoKeywords = strategist_outputs.seo_keywords || [];
  const sectionCopy = copywriter_outputs?.section_copy || [];
  
  // Build SEO meta props
  const seoMeta: SeoMetaProps = {
    title: `${name} - ${headline}`,
    description: sectionCopy.find((s: any) => s.section === 'About')?.content?.substring(0, 160) || headline,
    keywords: seoKeywords,
    canonicalUrl: `${process.env.NEXT_PUBLIC_APP_URL}/portfolio/${params.jobId}`,
    ogTitle: `${name} - ${headline}`,
    ogDescription: `${headline} | ${industry} Professional`,
    ogUrl: `${process.env.NEXT_PUBLIC_APP_URL}/portfolio/${params.jobId}`,
    structuredData: {
      '@context': 'https://schema.org',
      '@type': 'Person',
      name: name,
      jobTitle: headline,
      description: sectionCopy.find((s: any) => s.section === 'About')?.content,
      knowsAbout: seoKeywords,
    },
  };

  // Apply design tokens if available
  const colorPalette = designer_outputs?.color_palette || {};
  const typography = designer_outputs?.typography || {};

  return (
    <>
      <SeoHead 
        meta={seoMeta} 
        gaTrackingId={process.env.NEXT_PUBLIC_GA_TRACKING_ID}
      />
      
      <div className="min-h-screen" style={{
        backgroundColor: colorPalette.background || '#ffffff',
        color: colorPalette.text || '#000000',
      }}>
        {/* Hero Section */}
        <header className="relative overflow-hidden">
          <div className="container mx-auto px-4 py-16 md:py-24">
            <div className="max-w-4xl mx-auto text-center">
              <h1 className="text-4xl md:text-6xl font-bold mb-6" style={{
                fontFamily: typography.heading || 'inherit',
                color: colorPalette.primary || 'inherit',
              }}>
                {name}
              </h1>
              <p className="text-xl md:text-2xl mb-8" style={{
                fontFamily: typography.body || 'inherit',
                color: colorPalette.secondary || 'inherit',
              }}>
                {headline}
              </p>
              <div className="flex flex-wrap justify-center gap-2 mb-8">
                {styleAdjectives.map((adj: string, index: number) => (
                  <span
                    key={index}
                    className="px-4 py-2 rounded-full text-sm"
                    style={{
                      backgroundColor: colorPalette.accent || '#e5e7eb',
                      color: colorPalette.text || '#000000',
                    }}
                  >
                    {adj}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </header>

        {/* Navigation */}
        <nav className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b">
          <div className="container mx-auto px-4">
            <ul className="flex flex-wrap justify-center gap-6 py-4">
              {sections.map((section: string) => (
                <li key={section}>
                  <a
                    href={`#${section.toLowerCase()}`}
                    className="hover:underline transition-colors"
                    style={{ color: colorPalette.primary || 'inherit' }}
                  >
                    {section}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </nav>

        {/* Content Sections */}
        <main className="container mx-auto px-4 py-16">
          {sectionCopy.map((section: any) => (
            <section
              key={section.section}
              id={section.section.toLowerCase()}
              className="mb-16 max-w-4xl mx-auto"
            >
              <h2 className="text-3xl font-bold mb-6" style={{
                fontFamily: typography.heading || 'inherit',
                color: colorPalette.primary || 'inherit',
              }}>
                {section.section}
              </h2>
              <div 
                className="prose prose-lg max-w-none"
                style={{ fontFamily: typography.body || 'inherit' }}
                dangerouslySetInnerHTML={{ __html: section.content }}
              />
            </section>
          ))}
        </main>

        {/* Footer */}
        <footer className="border-t py-8">
          <div className="container mx-auto px-4 text-center text-sm text-gray-600">
            <p>© {new Date().getFullYear()} {name}. All rights reserved.</p>
            <p className="mt-2">
              Built with{' '}
              <a href="/" className="underline hover:no-underline">
                Apex Portfolio
              </a>
            </p>
          </div>
        </footer>
      </div>
    </>
  );
}
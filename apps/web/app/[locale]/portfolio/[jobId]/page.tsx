import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import SeoHead from '@/components/seo/SeoHead';
import type { SeoMetaProps } from '@/components/seo/SeoHead';

interface PortfolioPageProps {
  params: {
    jobId: string;
  };
}

// Generate dynamic metadata for SEO
export async function generateMetadata({ params }: PortfolioPageProps): Promise<Metadata> {
  // Initialize Supabase client
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  
  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      title: 'Portfolio',
      description: 'Portfolio page',
    };
  }
  
  const supabase = createClient(supabaseUrl, supabaseAnonKey);
  
  // Fetch portfolio data including OG metadata
  const { data: job } = await supabase
    .from('wizard_inputs')
    .select(`
      job_id,
      name,
      headline,
      bio_length,
      style_adjectives,
      strategist_outputs!strategist_outputs_job_id_fkey(sections, seo_keywords),
      copywriter_outputs!copywriter_outputs_job_id_fkey(section_copy)
    `)
    .eq('job_id', params.jobId)
    .single();

  if (!job) {
    return {
      title: 'Portfolio Not Found',
      description: 'The requested portfolio could not be found.',
    };
  }

  // Fetch OG metadata from copywriter_outputs table
  const { data: ogData } = await supabase
    .from('copywriter_outputs')
    .select('og_title, og_description, og_image_prompt')
    .eq('job_id', params.jobId)
    .not('og_title', 'is', null)
    .limit(1)
    .single();

  const { strategist_outputs, copywriter_outputs } = job;
  // Handle both array and object responses from Supabase joins
  const strategistData = Array.isArray(strategist_outputs) ? strategist_outputs[0] : strategist_outputs;
  const copywriterData = Array.isArray(copywriter_outputs) ? copywriter_outputs[0] : copywriter_outputs;
  
  const name = job?.name || 'Portfolio';
  const headline = job?.headline || '';
  const keywords = strategistData?.seo_keywords || [];
  
  // Use OG data if available, otherwise fall back to generated values
  const ogTitle = ogData?.og_title || `${name} - ${headline}`;
  const ogDescription = ogData?.og_description || headline;
  
  // Extract bio from copywriter output for standard description
  const aboutSection = copywriterData?.section_copy?.find(
    (section: any) => section.section === 'About'
  );
  const description = aboutSection?.content?.substring(0, 160) || headline;

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || '';
  const ogImageUrl = `${baseUrl}/og/${params.jobId}.jpg`;

  return {
    title: ogTitle,
    description,
    keywords: keywords.join(', '),
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      type: 'profile',
      url: `${baseUrl}/portfolio/${params.jobId}`,
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: ogTitle,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: ogTitle,
      description: ogDescription,
      images: [ogImageUrl],
    },
  };
}

export default async function PortfolioPage({ params }: PortfolioPageProps) {
  // Initialize Supabase client
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  
  if (!supabaseUrl || !supabaseAnonKey) {
    notFound();
  }
  
  const supabase = createClient(supabaseUrl, supabaseAnonKey);
  
  // Fetch portfolio data from wizard_inputs
  const { data: wizardData, error } = await supabase
    .from('wizard_inputs')
    .select('*')
    .eq('job_id', params.jobId)
    .single();

  if (error || !wizardData) {
    notFound();
  }

  // Fetch related data from other tables
  const [strategistResponse, copywriterResponse, designerResponse] = await Promise.all([
    supabase
      .from('strategist_outputs')
      .select('sections, seo_keywords')
      .eq('job_id', params.jobId)
      .single(),
    supabase
      .from('copywriter_outputs')
      .select('section_copy')
      .eq('job_id', params.jobId)
      .single(),
    supabase
      .from('designer_outputs')
      .select('color_palette, typography, layout_recommendations')
      .eq('job_id', params.jobId)
      .single()
  ]);

  const job = {
    ...wizardData,
    strategist_outputs: strategistResponse.data,
    copywriter_outputs: copywriterResponse.data,
    designer_outputs: designerResponse.data
  };

  const { strategist_outputs, copywriter_outputs, designer_outputs } = job;
  
  // Handle both array and object responses from Supabase joins
  const strategistData = Array.isArray(strategist_outputs) ? strategist_outputs[0] : strategist_outputs;
  const copywriterData = Array.isArray(copywriter_outputs) ? copywriter_outputs[0] : copywriter_outputs;
  const designerData = Array.isArray(designer_outputs) ? designer_outputs[0] : designer_outputs;
  
  // Extract portfolio data
  const name = job?.name || 'Portfolio';
  const headline = job?.headline || '';
  const industry = '';
  const styleAdjectives = job?.style_adjectives || [];
  const sections = strategistData?.sections || [];
  const seoKeywords = strategistData?.seo_keywords || [];
  const sectionCopy = copywriterData?.section_copy || [];
  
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
  const colorPalette = designerData?.color_palette || {};
  const typography = designerData?.typography || {};

  return (
    <>
      <SeoHead 
        meta={seoMeta} 
        gaTrackingId={process.env.NEXT_PUBLIC_GA_TRACKING_ID || ''}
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
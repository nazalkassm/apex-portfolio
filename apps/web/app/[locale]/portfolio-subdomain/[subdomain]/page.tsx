import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import { stripDocumentWrappers } from '@/lib/stripDocumentWrappers';

interface PortfolioSubdomainPageProps {
  params: {
    subdomain: string;
    locale: string;
  };
}

// Generate dynamic metadata for SEO
export async function generateMetadata({ params }: PortfolioSubdomainPageProps): Promise<Metadata> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  
  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      title: 'Portfolio',
      description: 'Portfolio page',
    };
  }
  
  const supabase = createClient(supabaseUrl, supabaseAnonKey);
  
  // Fetch portfolio data by subdomain
  const { data: job } = await supabase
    .from('wizard_inputs')
    .select(`
      job_id,
      name,
      headline,
      subdomain,
      bio_length,
      style_adjectives,
      strategist_outputs!strategist_outputs_job_id_fkey(sections, seo_keywords),
      copywriter_outputs!copywriter_outputs_job_id_fkey(section_copy, og_title, og_description, og_image_prompt)
    `)
    .eq('subdomain', params.subdomain)
    .single();

  if (!job) {
    return {
      title: 'Portfolio Not Found',
      description: 'The requested portfolio could not be found.',
    };
  }

  const { strategist_outputs, copywriter_outputs } = job;
  const strategistData = Array.isArray(strategist_outputs) ? strategist_outputs[0] : strategist_outputs;
  const copywriterData = Array.isArray(copywriter_outputs) ? copywriter_outputs[0] : copywriter_outputs;
  
  const name = job?.name || 'Portfolio';
  const headline = job?.headline || '';
  const keywords = strategistData?.seo_keywords || [];
  
  // Use OG data if available
  const ogTitle = copywriterData?.og_title || `${name} - ${headline}`;
  const ogDescription = copywriterData?.og_description || headline;
  
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || '';
  const portfolioUrl = `https://${params.subdomain}.${baseUrl.replace('https://', '')}`;

  return {
    title: ogTitle,
    description: ogDescription,
    keywords: keywords.join(', '),
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      type: 'profile',
      url: portfolioUrl,
      images: [
        {
          url: `${baseUrl}/og/${job.job_id}.jpg`,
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
      images: [`${baseUrl}/og/${job.job_id}.jpg`],
    },
  };
}

export default async function PortfolioSubdomainPage({ params }: PortfolioSubdomainPageProps) {
  // Initialize Supabase client
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  
  if (!supabaseUrl || !supabaseServiceKey) {
    notFound();
  }
  
  const supabase = createClient(supabaseUrl, supabaseServiceKey);
  
  // Fetch portfolio data by subdomain
  const { data: wizardData, error } = await supabase
    .from('wizard_inputs')
    .select('*')
    .eq('subdomain', params.subdomain)
    .single();

  if (error || !wizardData) {
    notFound();
  }

  // Fetch related data
  const [strategistResponse, copywriterResponse, designerResponse] = await Promise.all([
    supabase
      .from('strategist_outputs')
      .select('sections, seo_keywords')
      .eq('job_id', wizardData.job_id)
      .single(),
    supabase
      .from('copywriter_outputs')
      .select('section_copy')
      .eq('job_id', wizardData.job_id)
      .single(),
    supabase
      .from('designer_outputs')
      .select('color_palette, typography, layout_recommendations')
      .eq('job_id', wizardData.job_id)
      .single()
  ]);

  const job = {
    ...wizardData,
    strategist_outputs: strategistResponse.data,
    copywriter_outputs: copywriterResponse.data,
    designer_outputs: designerResponse.data
  };

  const { strategist_outputs, copywriter_outputs, designer_outputs } = job;
  
  const strategistData = Array.isArray(strategist_outputs) ? strategist_outputs[0] : strategist_outputs;
  const copywriterData = Array.isArray(copywriter_outputs) ? copywriter_outputs[0] : copywriter_outputs;
  const designerData = Array.isArray(designer_outputs) ? designer_outputs[0] : designer_outputs;
  
  // Extract portfolio data
  const name = job?.name || 'Portfolio';
  const headline = job?.headline || '';
  const styleAdjectives = job?.style_adjectives || [];
  const sections = strategistData?.sections || [];
  const sectionCopyData = copywriterData?.section_copy || [];
  
  const sectionCopy = Array.isArray(sectionCopyData) 
    ? sectionCopyData 
    : Object.entries(sectionCopyData).map(([section, data]: [string, any]) => ({
        section,
        content: typeof data === 'string' ? data : data.content
      }));

  const colorPalette = designerData?.color_palette || {};
  const typography = designerData?.typography || {};

  return (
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
                dangerouslySetInnerHTML={{ 
                  __html: stripDocumentWrappers(section.content || '')
                }}
              />
            </section>
          ))}
        </main>

        {/* Footer */}
        <footer className="border-t py-8">
          <div className="container mx-auto px-4 text-center text-sm text-gray-600">
            <p>© {new Date().getFullYear()} {name}. All rights reserved.</p>
            {!job.is_premium && (
              <p className="mt-2">
                Powered by{' '}
                <a href="/" className="underline hover:no-underline">
                  Apex Portfolio
                </a>
              </p>
            )}
          </div>
        </footer>
      </div>
  );
}
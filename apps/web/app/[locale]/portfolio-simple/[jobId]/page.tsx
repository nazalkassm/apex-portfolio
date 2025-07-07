import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import { stripDocumentWrappers } from '@/lib/stripDocumentWrappers';

export const revalidate = 3600; // Cache for 1 hour

interface PortfolioPageProps {
  params: {
    jobId: string;
    locale: string;
  };
}

export async function generateMetadata({ params }: PortfolioPageProps): Promise<Metadata> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  
  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      title: 'Portfolio',
      description: 'Professional portfolio',
    };
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey);
  
  const { data: wizardData } = await supabase
    .from('wizard_inputs')
    .select('name, headline, gpt_response')
    .eq('job_id', params.jobId)
    .single();

  if (!wizardData) {
    return {
      title: 'Portfolio Not Found',
      description: 'The requested portfolio could not be found.',
    };
  }

  const title = `${wizardData.name} - ${wizardData.headline}`;
  const description = wizardData.gpt_response?.bio || wizardData.headline;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export default async function PortfolioSimplePage({ params }: PortfolioPageProps) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  
  if (!supabaseUrl || !supabaseAnonKey) {
    notFound();
  }
  
  const supabase = createClient(supabaseUrl, supabaseAnonKey);
  
  // Fetch wizard data
  const { data: wizardData, error } = await supabase
    .from('wizard_inputs')
    .select('*')
    .eq('job_id', params.jobId)
    .single();

  if (error || !wizardData) {
    notFound();
  }

  const { name, headline, gpt_response, style_adjectives } = wizardData;
  const colors = gpt_response?.color_scheme || {
    primary: '#0a74da',
    secondary: '#34495e',
    accent: '#1abc9c',
  };

  return (
    <div className="min-h-screen bg-gray-50">

      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-gray-900 to-gray-800 text-white py-20">
        <div className="container mx-auto px-4">
          <h1 className="text-5xl font-bold mb-4">{name}</h1>
          <p className="text-2xl mb-6">{headline}</p>
          <p className="text-lg opacity-90">{gpt_response?.tagline}</p>
        </div>
      </section>

      {/* About Section */}
      <section className="py-16 bg-white">
        <div className="container mx-auto px-4">
          <h2 className="text-3xl font-bold mb-8">About Me</h2>
          <div className="prose prose-lg max-w-none">
            <p>{gpt_response?.bio}</p>
          </div>
        </div>
      </section>

      {/* Skills Section */}
      {gpt_response?.specialties && (
        <section className="py-16 bg-gray-100">
          <div className="container mx-auto px-4">
            <h2 className="text-3xl font-bold mb-8">Core Expertise</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {gpt_response.specialties.map((skill: string, index: number) => (
                <div 
                  key={index}
                  className="bg-white p-6 rounded-lg shadow-md hover:shadow-lg transition-shadow"
                  style={{ borderTop: `4px solid ${colors.primary}` }}
                >
                  <h3 className="text-xl font-semibold mb-2">{skill}</h3>
                  <p className="text-gray-600">
                    Bringing expertise and innovation to every project.
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Portfolio Section */}
      <section className="py-16 bg-white">
        <div className="container mx-auto px-4">
          <h2 className="text-3xl font-bold mb-8">Featured Work</h2>
          <p className="text-lg text-gray-600 mb-8">
            Explore my latest projects and see how I turn ideas into reality.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {[1, 2, 3, 4].map((item) => (
              <div key={item} className="bg-gray-100 rounded-lg overflow-hidden shadow-md hover:shadow-lg transition-shadow">
                <div className="h-48 bg-gradient-to-br from-gray-300 to-gray-400"></div>
                <div className="p-6">
                  <h3 className="text-xl font-semibold mb-2">Project {item}</h3>
                  <p className="text-gray-600">
                    A showcase of innovative solutions and creative problem-solving.
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section className="py-16 bg-gray-900 text-white">
        <div className="container mx-auto px-4 text-center">
          <h2 className="text-3xl font-bold mb-8">Let's Connect</h2>
          <p className="text-lg mb-8">
            Ready to start your next project? I'd love to hear from you.
          </p>
          <button 
            className="px-8 py-3 rounded-lg font-semibold transition-colors"
            style={{ 
              backgroundColor: colors.primary,
              color: 'white'
            }}
          >
            Get In Touch
          </button>
        </div>
      </section>
    </div>
  );
}
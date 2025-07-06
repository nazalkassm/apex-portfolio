import { notFound } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@supabase/supabase-js';

interface PageProps {
  params: {
    locale: string;
  };
  searchParams: {
    job_id?: string;
  };
}

export default async function WizardResultsPage({ params, searchParams }: PageProps) {
  const { locale = 'en' } = params;
  const jobId = searchParams.job_id;

  if (!jobId) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <p className="text-gray-600 mb-4">No job ID provided</p>
          <Link 
            href={`/${locale}/wizard`} 
            className="text-indigo-600 hover:text-indigo-800 underline"
          >
            Start over
          </Link>
        </div>
      </div>
    );
  }

  // Initialize Supabase client
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  
  if (!supabaseUrl || !supabaseKey) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <p className="text-red-600">Configuration error</p>
        </div>
      </div>
    );
  }

  const supabase = createClient(supabaseUrl, supabaseKey);

  // Fetch portfolio data
  const { data: portfolioData, error } = await supabase
    .from('wizard_inputs')
    .select('*')
    .eq('job_id', jobId)
    .single();

  if (error || !portfolioData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative max-w-md mb-4">
            <strong className="font-bold">Error: </strong>
            <span className="block sm:inline">Portfolio not found</span>
          </div>
          <Link 
            href={`/${locale}/wizard`} 
            className="text-indigo-600 hover:text-indigo-800 underline"
          >
            Try again
          </Link>
        </div>
      </div>
    );
  }

  const portfolioUrl = `/${locale}/portfolio/${portfolioData.job_id}`;

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto">
        <div className="bg-white shadow rounded-lg p-6 sm:p-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-6">Your Portfolio is Ready!</h1>
          
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-semibold text-gray-800 mb-2">Portfolio Details</h2>
              <div className="bg-gray-50 rounded p-4">
                <div className="space-y-2">
                  <p className="text-gray-600">
                    <span className="font-medium">Name:</span> {portfolioData.name || 'Not provided'}
                  </p>
                  <p className="text-gray-600">
                    <span className="font-medium">Headline:</span> {portfolioData.headline || 'Not provided'}
                  </p>
                </div>
              </div>
            </div>

            <div>
              <h2 className="text-xl font-semibold text-gray-800 mb-2">What&apos;s Next?</h2>
              <div className="space-y-4">
                <div className="flex items-start">
                  <div className="flex-shrink-0">
                    <div className="flex items-center justify-center h-8 w-8 rounded-full bg-indigo-100 text-indigo-600">
                      1
                    </div>
                  </div>
                  <div className="ml-4">
                    <p className="text-gray-700">
                      View your portfolio at the unique URL we&apos;ve created for you
                    </p>
                  </div>
                </div>
                
                <div className="flex items-start">
                  <div className="flex-shrink-0">
                    <div className="flex items-center justify-center h-8 w-8 rounded-full bg-indigo-100 text-indigo-600">
                      2
                    </div>
                  </div>
                  <div className="ml-4">
                    <p className="text-gray-700">
                      Share your portfolio with potential clients or employers
                    </p>
                  </div>
                </div>
                
                <div className="flex items-start">
                  <div className="flex-shrink-0">
                    <div className="flex items-center justify-center h-8 w-8 rounded-full bg-indigo-100 text-indigo-600">
                      3
                    </div>
                  </div>
                  <div className="ml-4">
                    <p className="text-gray-700">
                      Update your portfolio anytime from your dashboard
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-6 border-t border-gray-200">
              <div className="flex flex-col sm:flex-row gap-4">
                <Link
                  href={portfolioUrl}
                  className="flex-1 text-center bg-indigo-600 text-white py-3 px-4 rounded-md hover:bg-indigo-700 transition duration-150"
                >
                  View Portfolio
                </Link>
                <Link
                  href={`/${locale}/dashboard`}
                  className="flex-1 text-center bg-gray-200 text-gray-800 py-3 px-4 rounded-md hover:bg-gray-300 transition duration-150"
                >
                  Go to Dashboard
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
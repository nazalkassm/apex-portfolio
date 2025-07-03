'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';

export default function WizardResultsPage() {
  const searchParams = useSearchParams();
  const jobId = searchParams.get('job_id');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [portfolioData, setPortfolioData] = useState<any>(null);

  useEffect(() => {
    if (!jobId) {
      setError('No job ID provided');
      setLoading(false);
      return;
    }

    const fetchResults = async () => {
      try {
        const response = await fetch(`/api/wizard?job_id=${jobId}`);
        
        if (!response.ok) {
          throw new Error('Failed to fetch portfolio data');
        }

        const data = await response.json();
        setPortfolioData(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'An error occurred');
      } finally {
        setLoading(false);
      }
    };

    fetchResults();
  }, [jobId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading your portfolio...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <p className="text-red-600 mb-4">{error}</p>
          <Link 
            href="/wizard"
            className="text-indigo-600 hover:text-indigo-500"
          >
            Try again
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        <div className="bg-white shadow rounded-lg p-6">
          <h1 className="text-3xl font-bold text-gray-900 mb-6">
            Your Portfolio is Ready!
          </h1>
          
          {portfolioData && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-semibold text-gray-800 mb-2">
                  Portfolio Summary
                </h2>
                <div className="bg-gray-50 rounded p-4">
                  <p className="text-sm text-gray-600 mb-2">
                    <span className="font-medium">Name:</span> {portfolioData.name}
                  </p>
                  <p className="text-sm text-gray-600 mb-2">
                    <span className="font-medium">Headline:</span> {portfolioData.headline}
                  </p>
                  <p className="text-sm text-gray-600 mb-2">
                    <span className="font-medium">Bio Length:</span> {portfolioData.bio_length}
                  </p>
                  {portfolioData.style_adjectives && portfolioData.style_adjectives.length > 0 && (
                    <p className="text-sm text-gray-600">
                      <span className="font-medium">Style:</span> {portfolioData.style_adjectives.join(', ')}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <h2 className="text-xl font-semibold text-gray-800 mb-2">
                  Generated Content
                </h2>
                <div className="bg-gray-50 rounded p-4">
                  <pre className="text-sm text-gray-700 whitespace-pre-wrap">
                    {JSON.stringify(portfolioData.wizard_output || portfolioData, null, 2)}
                  </pre>
                </div>
              </div>

              <div className="flex gap-4">
                <Link
                  href="/wizard"
                  className="inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                >
                  Start Over
                </Link>
                <Link
                  href={`/portfolio/${jobId}`}
                  className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                >
                  View Portfolio
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
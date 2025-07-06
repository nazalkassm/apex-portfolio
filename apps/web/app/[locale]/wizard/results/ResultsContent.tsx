'use client';

import { useEffect, useState } from 'react';
import { useSearchParams, useParams } from 'next/navigation';
import Link from 'next/link';

interface PortfolioData {
  job_id: string;
  name: string;
  headline: string;
  bio_length: string;
  style_adjectives: string[];
  gpt_response?: any;
}

export default function ResultsContent() {
  const searchParams = useSearchParams();
  const params = useParams();
  const locale = params.locale as string || 'en';
  const jobId = searchParams.get('job_id');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [portfolioData, setPortfolioData] = useState<PortfolioData | null>(null);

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
          const errorData = await response.json();
          throw new Error(errorData.error || 'Failed to fetch portfolio data');
        }

        const result = await response.json();
        if (result.status === 'success' && result.data) {
          setPortfolioData(result.data);
        } else {
          throw new Error('Invalid response format');
        }
      } catch (err) {
        console.error('Error fetching results:', err);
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
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative max-w-md">
            <strong className="font-bold">Error: </strong>
            <span className="block sm:inline">{error}</span>
          </div>
          <div className="mt-4">
            <Link 
              href={`/${locale}/wizard`} 
              className="text-indigo-600 hover:text-indigo-800 underline"
            >
              Try again
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!portfolioData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <p className="text-gray-600">No portfolio data found</p>
          <div className="mt-4">
            <Link 
              href={`/${locale}/wizard`} 
              className="text-indigo-600 hover:text-indigo-800 underline"
            >
              Start over
            </Link>
          </div>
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
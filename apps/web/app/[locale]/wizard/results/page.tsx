'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

interface PageProps {
  params: {
    locale: string;
  };
  searchParams: {
    job_id?: string;
    subdomain?: string;
  };
}

export default function WizardResultsPage({ params, searchParams }: PageProps) {
  const { locale = 'en' } = params;
  const jobId = searchParams.job_id;
  const subdomain = searchParams.subdomain;
  const router = useRouter();
  
  const [status, setStatus] = useState('Initializing agents...');
  const [progress, setProgress] = useState(10);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!jobId) {
      router.push(`/${locale}/wizard`);
      return;
    }

    let interval: NodeJS.Timeout;
    let redirectTimeout: NodeJS.Timeout;

    const checkStatus = async () => {
      try {
        const response = await fetch(`/api/check-job?jobId=${jobId}`);
        if (response.ok) {
          const data = await response.json();
          
          if (data.strategistComplete) {
            setStatus('AI Strategist analyzing your profile...');
            setProgress(30);
          }
          
          if (data.copywriterComplete) {
            setStatus('AI Copywriter crafting your content...');
            setProgress(60);
          }
          
          if (data.designerComplete) {
            setStatus('AI Designer creating your visual identity...');
            setProgress(90);
          }
          
          if (data.allComplete) {
            setStatus('Portfolio ready! Redirecting...');
            setProgress(100);
            clearInterval(interval);
            
            // Redirect to portfolio after a short delay
            redirectTimeout = setTimeout(() => {
              if (subdomain) {
                // Get the current Vercel project name
                const hostname = window.location.hostname;
                if (hostname.includes('vercel.app')) {
                  const projectName = hostname.split('.')[0];
                  window.location.href = `https://${projectName}-${subdomain}.vercel.app`;
                } else if (hostname === 'localhost') {
                  // For local development
                  router.push(`/${locale}/portfolio/${jobId}`);
                } else {
                  // For custom domains
                  window.location.href = `https://${subdomain}.${hostname}`;
                }
              } else {
                // Fallback to regular portfolio page
                router.push(`/${locale}/portfolio/${jobId}`);
              }
            }, 1500);
          }
        }
      } catch (error) {
        console.error('Error checking job status:', error);
      }
    };

    // Start checking immediately
    checkStatus();
    
    // Check every 2 seconds
    interval = setInterval(checkStatus, 2000);

    // Fallback redirect after 30 seconds
    const fallbackTimeout = setTimeout(() => {
      clearInterval(interval);
      setError('Generation is taking longer than expected. You can check your portfolio later.');
      setTimeout(() => {
        if (subdomain) {
          const hostname = window.location.hostname;
          if (hostname.includes('vercel.app')) {
            const projectName = hostname.split('.')[0];
            window.location.href = `https://${projectName}-${subdomain}.vercel.app`;
          } else {
            router.push(`/${locale}/portfolio/${jobId}`);
          }
        } else {
          router.push(`/${locale}/portfolio/${jobId}`);
        }
      }, 3000);
    }, 30000);

    return () => {
      clearInterval(interval);
      clearTimeout(redirectTimeout);
      clearTimeout(fallbackTimeout);
    };
  }, [jobId, subdomain, locale, router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="max-w-md w-full p-8 bg-white rounded-lg shadow-lg">
        <h1 className="text-2xl font-bold text-center mb-6">
          Creating Your Portfolio
        </h1>
        
        <div className="space-y-4">
          <div className="text-center text-gray-600">
            <p className="mb-2">{status}</p>
            {error && (
              <p className="text-sm text-red-600 mt-2">{error}</p>
            )}
          </div>
          
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div 
              className="bg-blue-600 h-2 rounded-full transition-all duration-500 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          
          <div className="text-xs text-center text-gray-500">
            Our AI agents are working hard to create a unique portfolio just for you.
            This usually takes 15-30 seconds.
          </div>
        </div>
      </div>
    </div>
  );
}
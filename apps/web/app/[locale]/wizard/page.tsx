'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';

export default function WizardPage() {
  const params = useParams();
  const locale = params.locale as string || 'en';
  const [formData, setFormData] = useState({
    name: '',
    headline: '',
    bio_length: 'medium',
    style_adjectives: ['']
  });
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [cvText, setCvText] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState<'idle' | 'uploading' | 'parsing' | 'creating' | 'running-agents' | 'redirecting'>('idle');
  const [subdomain, setSubdomain] = useState<string>('');

  const handleCvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCvFile(file);
    setStatus('parsing');

    try {
      // Parse CV file
      const formData = new FormData();
      formData.append('cv', file);

      const parseResponse = await fetch('/api/parse-cv', {
        method: 'POST',
        body: formData,
      });

      if (!parseResponse.ok) {
        throw new Error('Failed to parse CV');
      }

      const { text, extractedData } = await parseResponse.json();
      setCvText(text);

      // Auto-fill form fields if data was extracted
      if (extractedData) {
        setFormData(prev => ({
          ...prev,
          name: extractedData.name || prev.name,
          headline: extractedData.headline || prev.headline,
        }));
      }

      setStatus('idle');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse CV');
      setStatus('idle');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError('');
    setStatus('creating');

    try {
      const response = await fetch('/api/wizard', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...formData,
          style_adjectives: formData.style_adjectives.filter(adj => adj.trim() !== ''),
          cv_text: cvText
        }),
      });

      const data = await response.json();
      
      if (!response.ok) {
        console.error('API Error Full Response:', data);
        
        // Handle URL configuration error specially
        if (data.debug?.hint) {
          throw new Error(`${data.error}\n\n${data.debug.hint}`);
        }
        
        throw new Error(data.error || 'Failed to generate portfolio');
      }
      
      // Get the job ID and subdomain from the response
      const jobId = data.job_id;
      const subdomainUrl = data.subdomain;
      setSubdomain(subdomainUrl);
      
      // Update status
      setStatus('running-agents');
      
      // Trigger the agents to run
      let agentsResponse = await fetch('/api/agents/run', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ jobId }),
      });
      
      if (!agentsResponse.ok) {
        const agentsError = await agentsResponse.json();
        console.error('Agents failed:', agentsError);
        
        // Temporary: Use mock agents as fallback until deployment picks up changes
        console.log('Using mock agents as temporary fallback...');
        agentsResponse = await fetch('/api/mock-agents', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ jobId }),
        });
        
        if (!agentsResponse.ok) {
          throw new Error('Failed to generate portfolio content. Please try again.');
        }
      }
      
      // Update status to redirecting
      setStatus('redirecting');
      
      // For development, redirect to the old URL pattern
      // In production with proper wildcard DNS, redirect to subdomain
      const isDevelopment = window.location.hostname === 'localhost';
      
      setTimeout(() => {
        if (isDevelopment) {
          // For local development, use the old route
          window.location.href = `/${locale}/portfolio/${jobId}`;
        } else {
          // For production with Vercel, use their subdomain format
          if (window.location.hostname.includes('vercel.app')) {
            // Extract the base project name
            const projectName = window.location.hostname.split('.')[0];
            window.location.href = `https://${projectName}-${subdomainUrl}.vercel.app`;
          } else {
            // For custom domains in the future
            const baseUrl = window.location.hostname.replace('www.', '');
            window.location.href = `https://${subdomainUrl}.${baseUrl}`;
          }
        }
      }, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
      setStatus('idle');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStyleAdjectiveChange = (index: number, value: string) => {
    const newAdjectives = [...formData.style_adjectives];
    newAdjectives[index] = value;
    setFormData({ ...formData, style_adjectives: newAdjectives });
  };

  const addStyleAdjective = () => {
    setFormData({ 
      ...formData, 
      style_adjectives: [...formData.style_adjectives, ''] 
    });
  };

  const removeStyleAdjective = (index: number) => {
    const newAdjectives = formData.style_adjectives.filter((_, i) => i !== index);
    setFormData({ ...formData, style_adjectives: newAdjectives });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8">
        <div>
          <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900">
            Create Your AI-Powered Portfolio
          </h2>
          <p className="mt-2 text-center text-sm text-gray-600">
            Tell us about yourself and we'll generate a stunning portfolio for you
          </p>
        </div>
        
        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          {error && (
            <div className="rounded-md bg-red-50 p-4 border border-red-200">
              <h3 className="text-sm font-medium text-red-800 mb-1">Error</h3>
              <p className="text-sm text-red-700 whitespace-pre-line">{error}</p>
            </div>
          )}

          <div className="rounded-md shadow-sm -space-y-px">
            <div className="mb-4">
              <label htmlFor="cv-upload" className="block text-sm font-medium text-gray-700">
                Upload CV/Resume (Optional)
              </label>
              <p className="text-xs text-gray-500 mb-2">
                Upload your CV to auto-fill your experience, skills, and projects
              </p>
              <div className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-gray-300 border-dashed rounded-md">
                <div className="space-y-1 text-center">
                  <svg
                    className="mx-auto h-12 w-12 text-gray-400"
                    stroke="currentColor"
                    fill="none"
                    viewBox="0 0 48 48"
                    aria-hidden="true"
                  >
                    <path
                      d="M28 8H12a4 4 0 00-4 4v20m32-12v8m0 0v8a4 4 0 01-4 4H12a4 4 0 01-4-4v-4m32-4l-3.172-3.172a4 4 0 00-5.656 0L28 28M8 32l9.172-9.172a4 4 0 015.656 0L28 28m0 0l4 4m4-24h8m-4-4v8m-12 4h.02"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <div className="flex text-sm text-gray-600">
                    <label
                      htmlFor="cv-upload"
                      className="relative cursor-pointer bg-white rounded-md font-medium text-indigo-600 hover:text-indigo-500 focus-within:outline-none focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-indigo-500"
                    >
                      <span>Upload a file</span>
                      <input
                        id="cv-upload"
                        name="cv-upload"
                        type="file"
                        className="sr-only"
                        accept=".pdf,.doc,.docx,.txt"
                        onChange={handleCvUpload}
                      />
                    </label>
                    <p className="pl-1">or drag and drop</p>
                  </div>
                  <p className="text-xs text-gray-500">PDF, DOC, DOCX, TXT up to 10MB</p>
                  {cvFile && (
                    <p className="text-sm text-green-600 mt-2">
                      ✓ Uploaded: {cvFile.name}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="mb-4">
              <label htmlFor="name" className="block text-sm font-medium text-gray-700">
                Your Name
              </label>
              <input
                id="name"
                name="name"
                type="text"
                required
                className="mt-1 appearance-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-md focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 focus:z-10 sm:text-sm"
                placeholder="John Doe"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />
            </div>

            <div className="mb-4">
              <label htmlFor="headline" className="block text-sm font-medium text-gray-700">
                Professional Headline
              </label>
              <input
                id="headline"
                name="headline"
                type="text"
                required
                className="mt-1 appearance-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-md focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 focus:z-10 sm:text-sm"
                placeholder="Full Stack Developer | AI Enthusiast"
                value={formData.headline}
                onChange={(e) => setFormData({ ...formData, headline: e.target.value })}
              />
            </div>

            <div className="mb-4">
              <label htmlFor="bio_length" className="block text-sm font-medium text-gray-700">
                Bio Length
              </label>
              <select
                id="bio_length"
                name="bio_length"
                className="mt-1 block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm rounded-md"
                value={formData.bio_length}
                onChange={(e) => setFormData({ ...formData, bio_length: e.target.value })}
              >
                <option value="short">Short (1-2 paragraphs)</option>
                <option value="medium">Medium (3-4 paragraphs)</option>
                <option value="long">Long (5+ paragraphs)</option>
              </select>
            </div>

            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700">
                Style Adjectives
              </label>
              <p className="text-xs text-gray-500 mb-2">
                Describe your desired portfolio style (e.g., modern, minimalist, bold)
              </p>
              {formData.style_adjectives.map((adjective, index) => (
                <div key={index} className="flex gap-2 mb-2">
                  <input
                    type="text"
                    className="flex-1 px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-md focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    placeholder="e.g., modern"
                    value={adjective}
                    onChange={(e) => handleStyleAdjectiveChange(index, e.target.value)}
                  />
                  {formData.style_adjectives.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeStyleAdjective(index)}
                      className="px-3 py-2 text-sm text-red-600 hover:text-red-800"
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={addStyleAdjective}
                className="text-sm text-indigo-600 hover:text-indigo-500"
              >
                + Add another style adjective
              </button>
            </div>
          </div>

          <div>
            <button
              type="submit"
              disabled={isSubmitting}
              className="group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {status === 'parsing' && '📄 Parsing CV...'}
              {status === 'creating' && '🔄 Creating Portfolio...'}
              {status === 'running-agents' && '🤖 AI Agents Generating Content...'}
              {status === 'redirecting' && '✅ Redirecting to Your Portfolio...'}
              {status === 'idle' && 'Generate My Portfolio'}
            </button>
          </div>
          
          {status !== 'idle' && (
            <div className="mt-4 text-center text-sm text-gray-600">
              {status === 'parsing' && 'Extracting information from your CV...'}
              {status === 'creating' && 'Setting up your portfolio...'}
              {status === 'running-agents' && (
                <>
                  <p>Our AI agents are crafting your personalized content...</p>
                  {subdomain && (
                    <p className="mt-2 text-green-600 font-medium">
                      Your portfolio will be available at: apex-portfolio-nine-{subdomain}.vercel.app
                    </p>
                  )}
                </>
              )}
              {status === 'redirecting' && 'Almost there! Taking you to your new portfolio...'}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
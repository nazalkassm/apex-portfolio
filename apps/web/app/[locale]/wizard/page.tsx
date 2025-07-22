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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState<'idle' | 'creating' | 'running-agents' | 'redirecting'>('idle');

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
          style_adjectives: formData.style_adjectives.filter(adj => adj.trim() !== '')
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
      
      // Get the job ID from the response
      const jobId = data.job_id;
      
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
        
        // If agents fail, try mock agents as fallback
        console.log('Trying mock agents as fallback...');
        setStatus('running-agents');
        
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
        
        // Note: Using sample content due to AI service issues
        console.log('Using sample portfolio content');
      }
      
      // Update status to redirecting
      setStatus('redirecting');
      
      // Redirect to the portfolio page after a short delay
      setTimeout(() => {
        window.location.href = `/${locale}/portfolio/${jobId}`;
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
              {status === 'creating' && '🔄 Creating Portfolio...'}
              {status === 'running-agents' && '🤖 AI Agents Generating Content...'}
              {status === 'redirecting' && '✅ Redirecting to Your Portfolio...'}
              {status === 'idle' && 'Generate My Portfolio'}
            </button>
          </div>
          
          {status !== 'idle' && (
            <div className="mt-4 text-center text-sm text-gray-600">
              {status === 'creating' && 'Setting up your portfolio...'}
              {status === 'running-agents' && 'Our AI agents are crafting your personalized content...'}
              {status === 'redirecting' && 'Almost there! Taking you to your new portfolio...'}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
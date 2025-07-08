'use client';

import { useState, useEffect } from 'react';
import { templatesManifest, Template } from '@repo/templates';
import { TemplateCard } from '@/components/templates/TemplateCard';
import { useRouter } from 'next/navigation';

type FilterCategory = 'all' | 'free' | 'premium' | Template['category'];

export default function TemplatesPage() {
  const router = useRouter();
  const [filter, setFilter] = useState<FilterCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [purchasedTemplates, setPurchasedTemplates] = useState<string[]>([]);
  const [isCheckingPurchases, setIsCheckingPurchases] = useState(true);

  // Check for purchased templates on mount
  useEffect(() => {
    checkPurchasedTemplates();
  }, []);

  const checkPurchasedTemplates = async () => {
    try {
      // In a real app, you'd check the user's purchased templates
      // For now, we'll check localStorage for demo purposes
      if (typeof window !== 'undefined' && window.localStorage) {
        const purchased = localStorage.getItem('purchasedTemplates');
        if (purchased) {
          setPurchasedTemplates(JSON.parse(purchased));
        }
      }
    } catch (error) {
      console.error('Error checking purchased templates:', error);
    } finally {
      setIsCheckingPurchases(false);
    }
  };

  const handlePurchase = async (templateId: string) => {
    try {
      // Get user email (in real app, from auth context)
      const userEmail = prompt('Enter your email to purchase:');
      if (!userEmail) return;

      const response = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          templateId,
          userEmail,
          successUrl: `${window.location.origin}/templates?success=true&session_id={CHECKOUT_SESSION_ID}`,
          cancelUrl: `${window.location.origin}/templates?canceled=true`,
        }),
      });

      const data = await response.json();

      if (data.checkoutUrl) {
        // Redirect to Stripe Checkout
        window.location.href = data.checkoutUrl;
      } else {
        throw new Error(data.error || 'Failed to create checkout session');
      }
    } catch (error) {
      console.error('Purchase error:', error);
      alert('Failed to start purchase process. Please try again.');
    }
  };

  // Filter templates based on selected filter and search query
  const filteredTemplates = templatesManifest.templates.filter((template) => {
    // Apply category filter
    if (filter === 'free' && template.isPremium) return false;
    if (filter === 'premium' && !template.isPremium) return false;
    if (filter !== 'all' && filter !== 'free' && filter !== 'premium' && template.category !== filter) return false;

    // Apply search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      return (
        template.name.toLowerCase().includes(query) ||
        template.description.toLowerCase().includes(query) ||
        template.tags.some(tag => tag.toLowerCase().includes(query))
      );
    }

    return true;
  });

  // Get unique categories
  const categories = Array.from(new Set(templatesManifest.templates.map(t => t.category)));

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">
            <h1 className="text-3xl font-bold text-gray-900">Template Marketplace</h1>
            <button
              onClick={() => router.push('/')}
              className="text-sm text-gray-600 hover:text-gray-900"
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>

      {/* Filters and Search */}
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          {/* Search */}
          <div className="relative flex-1 max-w-md">
            <input
              type="text"
              placeholder="Search templates..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-4 py-2 pl-10 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
            <svg
              className="absolute left-3 top-2.5 h-5 w-5 text-gray-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </div>

          {/* Filter Buttons */}
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setFilter('all')}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                filter === 'all'
                  ? 'bg-blue-600 text-white'
                  : 'bg-white text-gray-700 hover:bg-gray-100'
              }`}
            >
              All Templates
            </button>
            <button
              onClick={() => setFilter('free')}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                filter === 'free'
                  ? 'bg-green-600 text-white'
                  : 'bg-white text-gray-700 hover:bg-gray-100'
              }`}
            >
              Free
            </button>
            <button
              onClick={() => setFilter('premium')}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                filter === 'premium'
                  ? 'bg-purple-600 text-white'
                  : 'bg-white text-gray-700 hover:bg-gray-100'
              }`}
            >
              Premium
            </button>
            <div className="h-8 w-px bg-gray-300" />
            {categories.map((category) => (
              <button
                key={category}
                onClick={() => setFilter(category as FilterCategory)}
                className={`rounded-lg px-4 py-2 text-sm font-medium capitalize transition-colors ${
                  filter === category
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white text-gray-700 hover:bg-gray-100'
                }`}
              >
                {category}
              </button>
            ))}
          </div>
        </div>

        {/* Results count */}
        <p className="text-sm text-gray-600">
          Showing {filteredTemplates.length} {filteredTemplates.length === 1 ? 'template' : 'templates'}
        </p>
      </div>

      {/* Templates Grid */}
      <div className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8">
        {isCheckingPurchases ? (
          <div className="flex items-center justify-center py-12">
            <div className="text-center">
              <div className="inline-flex h-8 w-8 animate-spin rounded-full border-4 border-solid border-blue-600 border-r-transparent"></div>
              <p className="mt-2 text-sm text-gray-600">Loading templates...</p>
            </div>
          </div>
        ) : filteredTemplates.length > 0 ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredTemplates.map((template) => (
              <TemplateCard
                key={template.id}
                template={template}
                onPurchase={handlePurchase}
                isPurchased={purchasedTemplates.includes(template.id)}
              />
            ))}
          </div>
        ) : (
          <div className="py-12 text-center">
            <svg
              className="mx-auto h-12 w-12 text-gray-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <h3 className="mt-2 text-sm font-medium text-gray-900">No templates found</h3>
            <p className="mt-1 text-sm text-gray-500">
              Try adjusting your search or filter to find what you're looking for.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
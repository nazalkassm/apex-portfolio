'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Template } from '@repo/templates';

interface TemplateCardProps {
  template: Template;
  onPurchase?: (templateId: string) => void;
  isPurchased?: boolean;
}

export function TemplateCard({ template, onPurchase, isPurchased = false }: TemplateCardProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [imageError, setImageError] = useState(false);

  const handlePurchase = async () => {
    if (!template.isPremium || isPurchased) return;
    
    setIsLoading(true);
    try {
      onPurchase?.(template.id);
    } finally {
      setIsLoading(false);
    }
  };

  const formatPrice = (cents: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(cents / 100);
  };

  return (
    <div className="group relative overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm transition-all hover:shadow-lg">
      {/* Cover Image */}
      <div className="relative h-48 w-full overflow-hidden bg-gray-100">
        {!imageError ? (
          <Image
            src={template.coverImage}
            alt={template.name}
            fill
            className="object-cover transition-transform group-hover:scale-105"
            onError={() => setImageError(true)}
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <div className="text-center">
              <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              <p className="mt-2 text-sm text-gray-500">No preview available</p>
            </div>
          </div>
        )}
        
        {/* Premium Badge */}
        {template.isPremium && !isPurchased && (
          <div className="absolute right-2 top-2 rounded-full bg-gradient-to-r from-purple-500 to-pink-500 px-3 py-1 text-xs font-semibold text-white shadow-lg">
            Premium
          </div>
        )}
        
        {/* Purchased Badge */}
        {isPurchased && (
          <div className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-green-500 px-3 py-1 text-xs font-semibold text-white shadow-lg">
            <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
            </svg>
            Owned
          </div>
        )}
      </div>

      {/* Content */}
      <div className="p-5">
        {/* Title and Category */}
        <div className="mb-3">
          <h3 className="text-lg font-semibold text-gray-900">{template.name}</h3>
          <p className="text-sm capitalize text-gray-500">{template.category}</p>
        </div>

        {/* Description */}
        <p className="mb-4 text-sm text-gray-600 line-clamp-2">{template.description}</p>

        {/* Tags */}
        <div className="mb-4 flex flex-wrap gap-2">
          {template.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-800"
            >
              {tag}
            </span>
          ))}
          {template.tags.length > 3 && (
            <span className="text-xs text-gray-500">+{template.tags.length - 3} more</span>
          )}
        </div>

        {/* Features */}
        <div className="mb-4 space-y-1">
          {template.features.slice(0, 2).map((feature, index) => (
            <div key={index} className="flex items-start gap-2">
              <svg className="mt-0.5 h-4 w-4 flex-shrink-0 text-green-500" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
              </svg>
              <span className="text-xs text-gray-600">{feature}</span>
            </div>
          ))}
          {template.features.length > 2 && (
            <p className="pl-6 text-xs text-gray-500">+{template.features.length - 2} more features</p>
          )}
        </div>

        {/* Price and Action */}
        <div className="flex items-center justify-between">
          <div>
            {template.isPremium ? (
              <p className="text-2xl font-bold text-gray-900">{formatPrice(template.priceCents)}</p>
            ) : (
              <p className="text-2xl font-bold text-green-600">Free</p>
            )}
          </div>

          {template.isPremium ? (
            isPurchased ? (
              <button
                className="rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700"
                disabled
              >
                Use Template
              </button>
            ) : (
              <button
                onClick={handlePurchase}
                disabled={isLoading}
                className="rounded-lg bg-gradient-to-r from-purple-500 to-pink-500 px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {isLoading ? 'Processing...' : 'Purchase'}
              </button>
            )
          ) : (
            <button className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700">
              Use Template
            </button>
          )}
        </div>
      </div>

      {/* Preview Link */}
      {template.previewUrl && (
        <a
          href={template.previewUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="absolute inset-0 z-10"
          onClick={(e) => {
            if (e.target instanceof HTMLButtonElement || (e.target as HTMLElement).closest('button')) {
              e.preventDefault();
            }
          }}
        >
          <span className="sr-only">Preview {template.name}</span>
        </a>
      )}
    </div>
  );
}
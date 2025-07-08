'use client';

import { useState } from 'react';
import { ThumbsUp, ThumbsDown } from 'lucide-react';

interface ThumbsFeedbackProps {
  sectionId: string;
  sectionType: 'portfolio' | 'template' | 'wizard' | 'other';
  metadata?: Record<string, any>;
}

export function ThumbsFeedback({ sectionId, sectionType, metadata = {} }: ThumbsFeedbackProps) {
  const [rating, setRating] = useState<'helpful' | 'not-helpful' | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const handleFeedback = async (isHelpful: boolean) => {
    if (hasSubmitted || isSubmitting) return;

    setIsSubmitting(true);
    setRating(isHelpful ? 'helpful' : 'not-helpful');

    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sectionId,
          sectionType,
          rating: isHelpful ? 'helpful' : 'not-helpful',
          metadata,
          timestamp: new Date().toISOString(),
          userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to submit feedback');
      }

      setHasSubmitted(true);
    } catch (error) {
      console.error('Error submitting feedback:', error);
      setRating(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex items-center gap-4 p-4 bg-gray-50 rounded-lg border border-gray-200">
      <span className="text-sm text-gray-600">Was this section helpful?</span>
      <div className="flex gap-2">
        <button
          onClick={() => handleFeedback(true)}
          disabled={isSubmitting || hasSubmitted}
          className={`
            flex items-center gap-1 px-3 py-1.5 rounded-md text-sm font-medium
            transition-all duration-200 
            ${
              rating === 'helpful'
                ? 'bg-green-100 text-green-700 border-green-300'
                : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'
            }
            ${hasSubmitted && rating !== 'helpful' ? 'opacity-50' : ''}
            ${isSubmitting || hasSubmitted ? 'cursor-not-allowed' : 'cursor-pointer'}
            border
          `}
          aria-label="Mark as helpful"
        >
          <ThumbsUp className="w-4 h-4" />
          <span>Yes</span>
        </button>
        <button
          onClick={() => handleFeedback(false)}
          disabled={isSubmitting || hasSubmitted}
          className={`
            flex items-center gap-1 px-3 py-1.5 rounded-md text-sm font-medium
            transition-all duration-200
            ${
              rating === 'not-helpful'
                ? 'bg-red-100 text-red-700 border-red-300'
                : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'
            }
            ${hasSubmitted && rating !== 'not-helpful' ? 'opacity-50' : ''}
            ${isSubmitting || hasSubmitted ? 'cursor-not-allowed' : 'cursor-pointer'}
            border
          `}
          aria-label="Mark as not helpful"
        >
          <ThumbsDown className="w-4 h-4" />
          <span>No</span>
        </button>
      </div>
      {hasSubmitted && (
        <span className="text-sm text-gray-500">Thank you for your feedback!</span>
      )}
    </div>
  );
}
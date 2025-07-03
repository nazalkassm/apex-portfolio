import { NextRequest, NextResponse } from 'next/server';
import { templatesManifest } from '@repo/templates';
import Stripe from 'stripe';

// Force dynamic rendering for this route
export const dynamic = 'force-dynamic';

// Initialize Stripe if API key is available
let stripe: Stripe | null = null;
if (process.env.STRIPE_SECRET_KEY) {
  stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: '2025-02-24.acacia',
  });
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const includeStripePrices = searchParams.get('includeStripePrices') === 'true';

    let templates = templatesManifest.templates;

    // Optionally fetch live pricing data from Stripe
    if (includeStripePrices && stripe) {
      try {
        // In a real implementation, you'd store Stripe Price IDs in the template data
        // For now, we'll just return the static prices from the manifest
        templates = await Promise.all(
          templates.map(async (template) => {
            if (template.isPremium && template.priceCents > 0) {
              // In production, you'd fetch the actual price from Stripe
              // const price = await stripe.prices.retrieve(template.stripePriceId);
              return {
                ...template,
                stripePriceData: {
                  currency: 'usd',
                  unit_amount: template.priceCents,
                  formatted: new Intl.NumberFormat('en-US', {
                    style: 'currency',
                    currency: 'USD',
                  }).format(template.priceCents / 100),
                },
              };
            }
            return template;
          })
        );
      } catch (stripeError) {
        console.error('Failed to fetch Stripe prices:', stripeError);
        // Continue with static prices
      }
    }

    return NextResponse.json({
      version: templatesManifest.version,
      templates,
      categories: Array.from(new Set(templates.map(t => t.category))),
      totalCount: templates.length,
      freeCount: templates.filter(t => !t.isPremium).length,
      premiumCount: templates.filter(t => t.isPremium).length,
    });
  } catch (error) {
    console.error('Templates list error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch templates' },
      { status: 500 }
    );
  }
}
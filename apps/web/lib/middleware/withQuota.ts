import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import Stripe from 'stripe';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2024-12-18.acacia',
});

export interface QuotaConfig {
  limit: number;
  tierField?: string; // Field in Stripe metadata to check for tier
}

export function withQuota(config: QuotaConfig) {
  return async function middleware(
    request: NextRequest,
    handler: (request: NextRequest) => Promise<NextResponse>
  ): Promise<NextResponse> {
    try {
      // Create Supabase client
      const cookieStore = await cookies();
      const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!,
        {
          cookies: {
            get(name: string) {
              return cookieStore.get(name)?.value;
            },
          },
        }
      );

      // Get authenticated user
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      
      if (authError || !user) {
        return NextResponse.json(
          { error: 'Unauthorized' },
          { status: 401 }
        );
      }

      // Get current month in YYYY-MM format
      const currentMonth = new Date().toISOString().slice(0, 7);

      // Check user's current usage
      const { data: usage, error: usageError } = await supabase
        .from('usage')
        .select('count')
        .eq('user_id', user.id)
        .eq('month', currentMonth)
        .single();

      if (usageError && usageError.code !== 'PGRST116') { // PGRST116 = no rows
        console.error('Error fetching usage:', usageError);
        return NextResponse.json(
          { error: 'Failed to check usage quota' },
          { status: 500 }
        );
      }

      const currentUsage = usage?.count || 0;

      // Check if user has pro tier via Stripe
      let effectiveLimit = config.limit;
      
      if (user.email) {
        try {
          // Find customer by email
          const customers = await stripe.customers.list({
            email: user.email,
            limit: 1,
          });

          if (customers.data.length > 0) {
            const customer = customers.data[0];
            const tierField = config.tierField || 'tier';
            const customerTier = customer.metadata[tierField];

            // If user has pro tier, set unlimited (high number)
            if (customerTier === 'pro' || customerTier === 'unlimited') {
              effectiveLimit = 999999;
            }
          }
        } catch (stripeError) {
          console.error('Error checking Stripe customer:', stripeError);
          // Continue with default limit if Stripe check fails
        }
      }

      // Check if user exceeds quota
      if (currentUsage >= effectiveLimit) {
        return NextResponse.json(
          {
            error: 'Quota exceeded',
            message: `You have reached your monthly limit of ${effectiveLimit} deployment${effectiveLimit === 1 ? '' : 's'}. Please upgrade to Pro for unlimited deployments.`,
            usage: currentUsage,
            limit: effectiveLimit,
            upgradeUrl: '/pricing',
          },
          { status: 402 } // Payment Required
        );
      }

      // Add usage info to request headers for downstream use
      const modifiedRequest = request.clone();
      modifiedRequest.headers.set('X-User-Id', user.id);
      modifiedRequest.headers.set('X-Current-Usage', currentUsage.toString());
      modifiedRequest.headers.set('X-Usage-Limit', effectiveLimit.toString());

      // Call the actual handler
      return handler(modifiedRequest);
    } catch (error) {
      console.error('Quota middleware error:', error);
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      );
    }
  };
}

// Helper function to increment usage after successful deployment
export async function incrementUsage(userId: string): Promise<number> {
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        get(name: string) {
          return cookieStore.get(name)?.value;
        },
      },
    }
  );

  const currentMonth = new Date().toISOString().slice(0, 7);

  const { data, error } = await supabase.rpc('increment_usage', {
    p_user_id: userId,
    p_month: currentMonth,
  });

  if (error) {
    throw new Error(`Failed to increment usage: ${error.message}`);
  }

  return data as number;
}
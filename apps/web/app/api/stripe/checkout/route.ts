import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';
import { getTemplateById } from '@repo/templates';

// Stripe and Supabase will be initialized in route handlers

interface CheckoutRequest {
  templateId: string;
  userId?: string;
  userEmail: string;
  successUrl: string;
  cancelUrl: string;
}

export async function POST(request: NextRequest) {
  try {
    // Check environment variables
    const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!stripeSecretKey) {
      return NextResponse.json(
        { error: 'Stripe configuration error' },
        { status: 500 }
      );
    }

    if (!supabaseUrl || !supabaseKey) {
      return NextResponse.json(
        { error: 'Server configuration error' },
        { status: 500 }
      );
    }

    // Initialize Stripe
    const stripe = new Stripe(stripeSecretKey, {
      apiVersion: '2025-02-24.acacia',
    });

    // Initialize Supabase
    const supabase = createClient(supabaseUrl, supabaseKey);
    const body: CheckoutRequest = await request.json();
    const { templateId, userId, userEmail, successUrl, cancelUrl } = body;

    // Validate template exists and is premium
    const template = getTemplateById(templateId);
    if (!template) {
      return NextResponse.json(
        { error: 'Template not found' },
        { status: 404 }
      );
    }

    if (!template.isPremium || template.priceCents === 0) {
      return NextResponse.json(
        { error: 'Template is not premium' },
        { status: 400 }
      );
    }

    // Create Stripe checkout session
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'payment',
      customer_email: userEmail,
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: template.name,
              description: template.description,
              images: [template.coverImage],
              metadata: {
                templateId: template.id,
              },
            },
            unit_amount: template.priceCents,
          },
          quantity: 1,
        },
      ],
      metadata: {
        templateId: template.id,
        userId: userId || '',
        userEmail,
      },
      success_url: successUrl,
      cancel_url: cancelUrl,
      allow_promotion_codes: true,
    });

    // Store pending purchase in database
    const { error: dbError } = await supabase
      .from('template_purchases')
      .insert({
        session_id: session.id,
        template_id: templateId,
        user_id: userId,
        user_email: userEmail,
        status: 'pending',
        amount_cents: template.priceCents,
        created_at: new Date().toISOString(),
      });

    if (dbError) {
      console.error('Failed to store pending purchase:', dbError);
      // Continue anyway - webhook will handle this
    }

    return NextResponse.json({
      checkoutUrl: session.url,
      sessionId: session.id,
    });
  } catch (error) {
    console.error('Stripe checkout error:', error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}

// GET endpoint to verify purchase status
export async function GET(request: NextRequest) {
  try {
    // Check environment variables
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
      return NextResponse.json(
        { error: 'Server configuration error' },
        { status: 500 }
      );
    }

    // Initialize Supabase
    const supabase = createClient(supabaseUrl, supabaseKey);
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get('session_id');
    const userId = searchParams.get('user_id');
    const userEmail = searchParams.get('user_email');

    if (!sessionId) {
      return NextResponse.json(
        { error: 'session_id is required' },
        { status: 400 }
      );
    }

    // Check purchase status in database
    let query = supabase
      .from('template_purchases')
      .select('*')
      .eq('session_id', sessionId);

    if (userId) {
      query = query.eq('user_id', userId);
    } else if (userEmail) {
      query = query.eq('user_email', userEmail);
    }

    const { data, error } = await query.single();

    if (error || !data) {
      return NextResponse.json(
        { error: 'Purchase not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      status: data.status,
      templateId: data.template_id,
      purchasedAt: data.completed_at,
    });
  } catch (error) {
    console.error('Purchase verification error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
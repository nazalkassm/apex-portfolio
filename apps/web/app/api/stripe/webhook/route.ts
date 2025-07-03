import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';
import { headers } from 'next/headers';

// Stripe and Supabase will be initialized in route handler

export async function POST(request: NextRequest) {
  try {
    // Check environment variables
    const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!stripeSecretKey || !webhookSecret) {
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
    const body = await request.text();
    const signature = headers().get('stripe-signature');

    if (!signature) {
      return NextResponse.json(
        { error: 'Missing stripe-signature header' },
        { status: 400 }
      );
    }

    let event: Stripe.Event;

    try {
      event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
    } catch (err) {
      console.error('Webhook signature verification failed:', err);
      return NextResponse.json(
        { error: 'Invalid signature' },
        { status: 400 }
      );
    }

    // Handle the event
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        
        console.log('Checkout session completed:', session.id);

        // Update purchase status in database
        const { error: updateError } = await supabase
          .from('template_purchases')
          .update({
            status: 'completed',
            stripe_payment_intent: session.payment_intent as string,
            completed_at: new Date().toISOString(),
          })
          .eq('session_id', session.id);

        if (updateError) {
          console.error('Failed to update purchase status:', updateError);
          // Don't return error - Stripe will retry
        }

        // If user exists, grant them access to the template
        const userId = session.metadata?.userId;
        const templateId = session.metadata?.templateId;
        
        if (userId && templateId) {
          const { error: accessError } = await supabase
            .from('user_template_access')
            .insert({
              user_id: userId,
              template_id: templateId,
              granted_at: new Date().toISOString(),
              purchase_session_id: session.id,
            });

          if (accessError) {
            console.error('Failed to grant template access:', accessError);
            // Don't return error - manual intervention may be needed
          }
        }

        // TODO: Send confirmation email
        // TODO: Trigger any post-purchase workflows

        break;
      }

      case 'checkout.session.expired': {
        const session = event.data.object as Stripe.Checkout.Session;
        
        console.log('Checkout session expired:', session.id);

        // Update purchase status
        const { error } = await supabase
          .from('template_purchases')
          .update({
            status: 'expired',
            updated_at: new Date().toISOString(),
          })
          .eq('session_id', session.id);

        if (error) {
          console.error('Failed to update expired session:', error);
        }

        break;
      }

      case 'payment_intent.payment_failed': {
        const paymentIntent = event.data.object as Stripe.PaymentIntent;
        
        console.log('Payment failed:', paymentIntent.id);

        // Update purchase status if we can match it
        const { error } = await supabase
          .from('template_purchases')
          .update({
            status: 'failed',
            updated_at: new Date().toISOString(),
          })
          .eq('stripe_payment_intent', paymentIntent.id);

        if (error) {
          console.error('Failed to update failed payment:', error);
        }

        break;
      }

      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        // Handle subscription events if you add subscription-based templates
        console.log('Subscription event:', event.type);
        // TODO: Implement subscription handling
        break;
      }

      default:
        console.log(`Unhandled event type: ${event.type}`);
    }

    // Return a 200 response to acknowledge receipt of the event
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('Webhook error:', error);
    return NextResponse.json(
      { error: 'Webhook handler failed' },
      { status: 500 }
    );
  }
}


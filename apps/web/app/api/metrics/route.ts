import { NextRequest, NextResponse } from 'next/server';
import { gaService } from '@/lib/metrics/ga';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import Stripe from 'stripe';
import { Langfuse } from 'langfuse';

interface MetricsResponse {
  analytics: {
    pageViews: number;
    uniqueVisitors: number;
    avgSessionDuration: number;
    bounceRate: number;
    topPages: Array<{ page: string; views: number }>;
    deviceBreakdown: { desktop: number; mobile: number; tablet: number };
    realtimeUsers: number;
  };
  performance: {
    avgLatency: number;
    p95Latency: number;
    totalRequests: number;
    errorRate: number;
    modelCosts: Array<{ model: string; cost: number; requests: number }>;
  };
  revenue: {
    mrr: number;
    totalRevenue: number;
    activeSubscriptions: number;
    churnRate: number;
    arpu: number;
  };
  usage: {
    totalDeployments: number;
    activeUsers: number;
    storageUsed: number;
    bandwidthUsed: number;
  };
}

export async function GET(request: NextRequest) {
  try {
    // Initialize services
    const stripeKey = process.env.STRIPE_SECRET_KEY;
    const langfusePublicKey = process.env.LANGFUSE_PUBLIC_KEY;
    const langfuseSecretKey = process.env.LANGFUSE_SECRET_KEY;
    
    if (!stripeKey || !langfusePublicKey || !langfuseSecretKey) {
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
    }
    
    const stripe = new Stripe(stripeKey, {
      apiVersion: '2025-02-24.acacia',
    });
    
    const langfuse = new Langfuse({
      publicKey: langfusePublicKey,
      secretKey: langfuseSecretKey,
      baseUrl: process.env.LANGFUSE_BASE_URL || 'https://cloud.langfuse.com',
    });
    
    // Check authentication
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

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Check if user is admin
    const { data: profile } = await supabase
      .from('profiles')
      .select('is_admin')
      .eq('id', user.id)
      .single();

    if (!profile?.is_admin) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Get date range from query params
    const searchParams = request.nextUrl.searchParams;
    const startDate = searchParams.get('startDate') || '7daysAgo';
    const endDate = searchParams.get('endDate') || 'today';

    // Fetch GA4 metrics
    const gaMetrics = await gaService.getMetrics(startDate, endDate);
    const realtimeUsers = await gaService.getRealtimeUsers();

    // Fetch Langfuse performance metrics
    const langfuseMetrics = await fetchLangfuseMetrics(langfuse, startDate, endDate);

    // Fetch Stripe revenue metrics
    const stripeMetrics = await fetchStripeMetrics(stripe);

    // Fetch usage metrics from Supabase
    const usageMetrics = await fetchUsageMetrics(supabase);

    const response: MetricsResponse = {
      analytics: {
        ...gaMetrics,
        realtimeUsers,
      },
      performance: langfuseMetrics,
      revenue: stripeMetrics,
      usage: usageMetrics,
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error('Metrics API error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch metrics' },
      { status: 500 }
    );
  }
}

async function fetchLangfuseMetrics(langfuse: Langfuse, startDate: string, endDate: string) {
  try {
    // Convert date format for Langfuse
    const start = startDate === '7daysAgo' ? new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) : new Date(startDate);
    const end = endDate === 'today' ? new Date() : new Date(endDate);

    // Fetch traces for the period
    const traces = await langfuse.fetchTraces({
      fromTimestamp: start,
      toTimestamp: end,
      limit: 1000,
    });

    // Calculate metrics
    const latencies = traces.data.map(t => t.latency || 0).filter(l => l > 0);
    const avgLatency = latencies.length > 0 ? latencies.reduce((a, b) => a + b, 0) / latencies.length : 0;
    const p95Latency = latencies.length > 0 ? latencies.sort((a, b) => a - b)[Math.floor(latencies.length * 0.95)] || 0 : 0;
    
    // TODO: Update once we determine the correct property for error detection
    const errorRate = 0;

    // Group by model
    const modelStats = new Map<string, { cost: number; requests: number }>();
    
    traces.data.forEach(trace => {
      const model = (trace.metadata as any)?.model || 'unknown';
      const cost = trace.totalCost || 0;
      
      if (!modelStats.has(model)) {
        modelStats.set(model, { cost: 0, requests: 0 });
      }
      
      const stats = modelStats.get(model)!;
      stats.cost += cost;
      stats.requests += 1;
    });

    const modelCosts = Array.from(modelStats.entries()).map(([model, stats]) => ({
      model,
      cost: Math.round(stats.cost * 1000) / 1000,
      requests: stats.requests,
    }));

    return {
      avgLatency: Math.round(avgLatency),
      p95Latency: Math.round(p95Latency),
      totalRequests: traces.data.length,
      errorRate: Math.round(errorRate * 100) / 100,
      modelCosts,
    };
  } catch (error) {
    console.error('Langfuse metrics error:', error);
    return {
      avgLatency: 0,
      p95Latency: 0,
      totalRequests: 0,
      errorRate: 0,
      modelCosts: [],
    };
  }
}

async function fetchStripeMetrics(stripe: Stripe) {
  try {
    // Fetch active subscriptions
    const subscriptions = await stripe.subscriptions.list({
      status: 'active',
      limit: 100,
    });

    // Calculate MRR
    const mrr = subscriptions.data.reduce((total, sub) => {
      const monthlyAmount = sub.items.data.reduce((subTotal, item) => {
        const amount = (item.price.unit_amount || 0) * (item.quantity || 1);
        
        // Convert to monthly if needed
        if (item.price.recurring?.interval === 'year') {
          return subTotal + amount / 12;
        }
        return subTotal + amount;
      }, 0);
      
      return total + monthlyAmount;
    }, 0) / 100; // Convert from cents

    // Fetch total revenue (last 30 days)
    const thirtyDaysAgo = Math.floor((Date.now() - 30 * 24 * 60 * 60 * 1000) / 1000);
    const charges = await stripe.charges.list({
      created: { gte: thirtyDaysAgo },
      limit: 100,
    });

    const totalRevenue = charges.data
      .filter(charge => charge.paid && !charge.refunded)
      .reduce((total, charge) => total + charge.amount, 0) / 100;

    // Calculate churn rate (simplified)
    const canceledSubs = await stripe.subscriptions.list({
      status: 'canceled',
      created: { gte: thirtyDaysAgo },
      limit: 100,
    });

    const churnRate = subscriptions.data.length > 0
      ? (canceledSubs.data.length / subscriptions.data.length) * 100
      : 0;

    // Calculate ARPU
    const arpu = subscriptions.data.length > 0 ? mrr / subscriptions.data.length : 0;

    return {
      mrr: Math.round(mrr * 100) / 100,
      totalRevenue: Math.round(totalRevenue * 100) / 100,
      activeSubscriptions: subscriptions.data.length,
      churnRate: Math.round(churnRate * 100) / 100,
      arpu: Math.round(arpu * 100) / 100,
    };
  } catch (error) {
    console.error('Stripe metrics error:', error);
    return {
      mrr: 0,
      totalRevenue: 0,
      activeSubscriptions: 0,
      churnRate: 0,
      arpu: 0,
    };
  }
}

async function fetchUsageMetrics(supabase: any) {
  try {
    // Get deployment count
    const { count: deploymentCount } = await supabase
      .from('deployments')
      .select('*', { count: 'exact', head: true });

    // Get active users (last 30 days)
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const { count: activeUserCount } = await supabase
      .from('auth.users')
      .select('*', { count: 'exact', head: true })
      .gte('last_sign_in_at', thirtyDaysAgo);

    // Get storage usage (mock for now)
    const storageUsed = Math.round(Math.random() * 1000 * 100) / 100; // GB

    // Get bandwidth usage (mock for now)
    const bandwidthUsed = Math.round(Math.random() * 5000 * 100) / 100; // GB

    return {
      totalDeployments: deploymentCount || 0,
      activeUsers: activeUserCount || 0,
      storageUsed,
      bandwidthUsed,
    };
  } catch (error) {
    console.error('Usage metrics error:', error);
    return {
      totalDeployments: 0,
      activeUsers: 0,
      storageUsed: 0,
      bandwidthUsed: 0,
    };
  }
}
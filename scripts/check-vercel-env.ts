#!/usr/bin/env tsx

/**
 * Script to check if all required environment variables are set
 * Run this locally or in CI to validate configuration
 */

interface EnvVar {
  name: string;
  required: boolean;
  description: string;
  public?: boolean;
  environments?: ('development' | 'preview' | 'production')[];
}

const ENV_VARS: EnvVar[] = [
  // Supabase
  {
    name: 'NEXT_PUBLIC_SUPABASE_URL',
    required: true,
    description: 'Supabase project URL',
    public: true,
  },
  {
    name: 'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    required: true,
    description: 'Supabase anonymous key',
    public: true,
  },
  {
    name: 'SUPABASE_SERVICE_ROLE_KEY',
    required: true,
    description: 'Supabase service role key (server-side only)',
  },
  
  // OpenRouter
  {
    name: 'OPENROUTER_API_KEY',
    required: true,
    description: 'OpenRouter API key for AI features',
  },
  
  // Stripe
  {
    name: 'STRIPE_SECRET_KEY',
    required: true,
    description: 'Stripe secret key',
  },
  {
    name: 'STRIPE_WEBHOOK_SECRET',
    required: true,
    description: 'Stripe webhook endpoint secret',
  },
  {
    name: 'NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY',
    required: true,
    description: 'Stripe publishable key',
    public: true,
  },
  
  // Application URLs
  {
    name: 'NEXT_PUBLIC_APP_URL',
    required: false,
    description: 'Application URL (auto-set by Vercel)',
    public: true,
    environments: ['production'],
  },
  {
    name: 'NEXT_PUBLIC_SITE_URL',
    required: false,
    description: 'Site URL for SEO',
    public: true,
    environments: ['production'],
  },
  
  // Monitoring
  {
    name: 'SENTRY_DSN',
    required: false,
    description: 'Sentry error tracking DSN',
  },
  {
    name: 'NEXT_PUBLIC_SENTRY_DSN',
    required: false,
    description: 'Sentry DSN for client-side',
    public: true,
  },
  {
    name: 'SENTRY_ORG',
    required: false,
    description: 'Sentry organization slug',
  },
  {
    name: 'SENTRY_PROJECT',
    required: false,
    description: 'Sentry project slug',
  },
  {
    name: 'SENTRY_AUTH_TOKEN',
    required: false,
    description: 'Sentry auth token for source maps',
  },
  
  // Analytics
  {
    name: 'NEXT_PUBLIC_GA_TRACKING_ID',
    required: false,
    description: 'Google Analytics tracking ID',
    public: true,
  },
  {
    name: 'GA_MEASUREMENT_ID',
    required: false,
    description: 'Google Analytics measurement ID',
  },
  
  // Datadog
  {
    name: 'DD_API_KEY',
    required: false,
    description: 'Datadog API key',
  },
  {
    name: 'DD_SITE',
    required: false,
    description: 'Datadog site (e.g., datadoghq.com)',
  },
  {
    name: 'DD_ENV',
    required: false,
    description: 'Datadog environment name',
  },
  {
    name: 'DD_SERVICE',
    required: false,
    description: 'Datadog service name',
  },
  {
    name: 'DD_VERSION',
    required: false,
    description: 'Datadog version tag',
  },
  
  // Langfuse
  {
    name: 'LANGFUSE_PUBLIC_KEY',
    required: false,
    description: 'Langfuse public key',
  },
  {
    name: 'LANGFUSE_SECRET_KEY',
    required: false,
    description: 'Langfuse secret key',
  },
  {
    name: 'LANGFUSE_BASE_URL',
    required: false,
    description: 'Langfuse API base URL',
  },
  
  // Cron
  {
    name: 'CRON_SECRET',
    required: false,
    description: 'Secret for authenticating cron jobs',
  },
  
  // RunPod (fallback)
  {
    name: 'RUNPOD_API_KEY',
    required: false,
    description: 'RunPod API key for fallback AI',
  },
  {
    name: 'RUNPOD_ENDPOINT_ID',
    required: false,
    description: 'RunPod endpoint ID',
  },
  
  // Redis/Upstash
  {
    name: 'REDIS_URL',
    required: false,
    description: 'Redis connection URL',
  },
  {
    name: 'REDIS_TOKEN',
    required: false,
    description: 'Redis auth token',
  },
];

function checkEnvironmentVariables() {
  console.log('🔍 Checking environment variables...\n');
  
  const missing: string[] = [];
  const present: string[] = [];
  const optional: string[] = [];
  
  ENV_VARS.forEach(envVar => {
    const value = process.env[envVar.name];
    const isSet = value !== undefined && value !== '';
    
    if (envVar.required && !isSet) {
      missing.push(envVar.name);
      console.log(`❌ ${envVar.name} - MISSING (Required)`);
      console.log(`   ${envVar.description}\n`);
    } else if (envVar.required && isSet) {
      present.push(envVar.name);
      console.log(`✅ ${envVar.name} - Set`);
      console.log(`   ${envVar.description}\n`);
    } else if (!envVar.required && isSet) {
      optional.push(envVar.name);
      console.log(`✅ ${envVar.name} - Set (Optional)`);
      console.log(`   ${envVar.description}\n`);
    } else {
      console.log(`⚪ ${envVar.name} - Not set (Optional)`);
      console.log(`   ${envVar.description}\n`);
    }
  });
  
  console.log('\n📊 Summary:');
  console.log(`   Required & Set: ${present.length}`);
  console.log(`   Required & Missing: ${missing.length}`);
  console.log(`   Optional & Set: ${optional.length}`);
  console.log(`   Total Variables: ${ENV_VARS.length}\n`);
  
  if (missing.length > 0) {
    console.log('❌ Missing required environment variables:');
    missing.forEach(name => console.log(`   - ${name}`));
    console.log('\n⚠️  Please add these to your Vercel project settings.');
    process.exit(1);
  } else {
    console.log('✅ All required environment variables are set!');
  }
  
  // Additional checks
  console.log('\n🔐 Security Checks:');
  
  // Check for exposed secrets in public vars
  const publicVars = ENV_VARS.filter(v => v.public);
  publicVars.forEach(envVar => {
    const value = process.env[envVar.name];
    if (value && (value.includes('secret') || value.includes('private'))) {
      console.log(`⚠️  ${envVar.name} might contain sensitive data but is public`);
    }
  });
  
  // Check Stripe keys match environment
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  const nodeEnv = process.env.NODE_ENV;
  if (stripeKey) {
    if (nodeEnv === 'production' && stripeKey.startsWith('sk_test_')) {
      console.log('⚠️  Using test Stripe key in production environment');
    } else if (nodeEnv !== 'production' && stripeKey.startsWith('sk_live_')) {
      console.log('⚠️  Using live Stripe key in non-production environment');
    }
  }
}

// Run the check
checkEnvironmentVariables();
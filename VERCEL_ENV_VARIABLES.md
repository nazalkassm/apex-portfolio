# Vercel Environment Variables Configuration

This document lists all environment variables that need to be configured in Vercel for the Apex Portfolio application.

## Required Environment Variables

These MUST be set in Vercel for the application to function:

### 1. Supabase Configuration
```
NEXT_PUBLIC_SUPABASE_URL=https://[your-project].supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=[your-anon-key]
SUPABASE_SERVICE_ROLE_KEY=[your-service-role-key]
```
- **Where to find**: Supabase Dashboard > Settings > API
- **Required in**: All environments (Development, Preview, Production)

### 2. OpenRouter API (AI Features)
```
OPENROUTER_API_KEY=[your-openrouter-api-key]
```
- **Where to find**: https://openrouter.ai/keys
- **Required in**: All environments
- **Note**: This powers all AI content generation

### 3. Stripe Configuration (Payments)
```
STRIPE_SECRET_KEY=[your-stripe-secret-key]
STRIPE_WEBHOOK_SECRET=[your-stripe-webhook-secret]
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=[your-stripe-publishable-key]
```
- **Where to find**: Stripe Dashboard > Developers > API keys
- **Required in**: All environments
- **Note**: Use test keys for Development/Preview, live keys for Production

### 4. Application URLs
```
NEXT_PUBLIC_APP_URL=https://your-domain.com
NEXT_PUBLIC_SITE_URL=https://your-domain.com
NEXT_PUBLIC_VERCEL_URL=$VERCEL_URL
```
- **Required in**: Production
- **Note**: For Preview/Development, Vercel automatically sets VERCEL_URL

## Optional but Recommended

### 5. Monitoring & Analytics
```
# Sentry Error Tracking
SENTRY_DSN=[your-sentry-dsn]
SENTRY_ORG=[your-sentry-org]
SENTRY_PROJECT=[your-sentry-project]
SENTRY_AUTH_TOKEN=[your-sentry-auth-token]
NEXT_PUBLIC_SENTRY_DSN=[your-sentry-dsn]

# Google Analytics
NEXT_PUBLIC_GA_TRACKING_ID=G-XXXXXXXXXX
GA_MEASUREMENT_ID=G-XXXXXXXXXX

# Datadog APM
DD_API_KEY=[your-datadog-api-key]
DD_SITE=datadoghq.com
DD_ENV=production
DD_SERVICE=apex-portfolio
DD_VERSION=1.0.0

# Langfuse (LLM Observability)
LANGFUSE_PUBLIC_KEY=[your-langfuse-public-key]
LANGFUSE_SECRET_KEY=[your-langfuse-secret-key]
LANGFUSE_BASE_URL=https://cloud.langfuse.com
```

### 6. Cron Job Security
```
CRON_SECRET=[generate-a-random-string]
```
- **Required for**: Scheduled jobs (link checking, warming, etc.)
- **Generate**: `openssl rand -base64 32`

### 7. RunPod Configuration (Fallback AI)
```
RUNPOD_API_KEY=[your-runpod-api-key]
RUNPOD_ENDPOINT_ID=[your-endpoint-id]
```
- **Required if**: Using RunPod as fallback for OpenRouter
- **Where to find**: RunPod Dashboard

### 8. Redis/Upstash (Caching)
```
REDIS_URL=[your-redis-url]
REDIS_TOKEN=[your-redis-token]
```
- **Required if**: Using Redis for caching
- **Recommended for**: Production performance

## Environment-Specific Settings

### Development Only
```
NODE_ENV=development
```

### Production Only
```
NODE_ENV=production
VERCEL_ENV=production
```

## How to Add in Vercel

1. **Go to Vercel Dashboard**
   - Navigate to your project
   - Click on "Settings" tab
   - Go to "Environment Variables"

2. **Add Variables**
   - Click "Add New"
   - Enter the key and value
   - Select which environments should have this variable:
     - [ ] Production
     - [ ] Preview
     - [ ] Development

3. **Best Practices**
   - Use different API keys for Production vs Development
   - Keep Production secrets in Production only
   - Use Preview environment for staging tests

## Verification Script

After setting up, you can verify all variables are set correctly:

```bash
# Run locally to check what's needed
node scripts/validate-env.js

# Or use the API endpoint (dev only)
curl https://your-app.vercel.app/api/check-env
```

## Security Notes

1. **Never commit** `.env.local` files
2. **Rotate keys** regularly, especially after team changes
3. **Use different keys** for different environments
4. **Limit scope** of API keys where possible
5. **Monitor usage** through provider dashboards

## Quick Copy-Paste for Vercel

Here's a template you can copy and fill in:

```
# Core Requirements
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
OPENROUTER_API_KEY=

# Stripe
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=

# URLs
NEXT_PUBLIC_APP_URL=
NEXT_PUBLIC_SITE_URL=

# Monitoring (Optional)
SENTRY_DSN=
NEXT_PUBLIC_SENTRY_DSN=
SENTRY_ORG=
SENTRY_PROJECT=
SENTRY_AUTH_TOKEN=
NEXT_PUBLIC_GA_TRACKING_ID=
LANGFUSE_PUBLIC_KEY=
LANGFUSE_SECRET_KEY=

# Security
CRON_SECRET=
```

## Troubleshooting

### "supabaseKey is required" Error
- Ensure `SUPABASE_SERVICE_ROLE_KEY` is set
- Check it doesn't have extra spaces or quotes

### AI Generation Fails
- Verify `OPENROUTER_API_KEY` is valid
- Check you have credits in OpenRouter account

### Stripe Webhooks Not Working
- Ensure `STRIPE_WEBHOOK_SECRET` matches your webhook endpoint
- For local testing, use Stripe CLI or ngrok

### Monitoring Not Working
- Double-check DSN formats
- Ensure auth tokens have correct permissions

## Environment Variable Usage by Feature

| Feature | Required Variables |
|---------|-------------------|
| Database | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |
| AI Generation | `OPENROUTER_API_KEY` |
| Payments | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` |
| Error Tracking | `SENTRY_DSN`, `SENTRY_AUTH_TOKEN` |
| Analytics | `NEXT_PUBLIC_GA_TRACKING_ID` |
| Cron Jobs | `CRON_SECRET` |
| LLM Tracking | `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` |

Remember to redeploy your application after adding or updating environment variables in Vercel!
# Vercel Environment Variables - Quick Setup Guide

## 🚀 Minimum Required Variables

Copy this block and fill in your values in Vercel Dashboard → Settings → Environment Variables:

```bash
# 1. Supabase (Database & Auth)
NEXT_PUBLIC_SUPABASE_URL=https://xxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

# 2. OpenRouter (AI Features)
OPENROUTER_API_KEY=sk-or-v1-xxxxx

# 3. Stripe (Payments)
STRIPE_SECRET_KEY=sk_test_xxxxx  # Use sk_live_xxxxx for production
STRIPE_WEBHOOK_SECRET=whsec_xxxxx
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_xxxxx  # Use pk_live_xxxxx for production
```

## 📍 Where to Find These Values

### Supabase
1. Go to https://app.supabase.com
2. Select your project
3. Go to Settings → API
4. Copy:
   - `URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public` → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role secret` → `SUPABASE_SERVICE_ROLE_KEY`

### OpenRouter
1. Go to https://openrouter.ai/keys
2. Create a new key
3. Copy it → `OPENROUTER_API_KEY`

### Stripe
1. Go to https://dashboard.stripe.com
2. For API keys: Developers → API keys
   - `Secret key` → `STRIPE_SECRET_KEY`
   - `Publishable key` → `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`
3. For webhook secret: Developers → Webhooks
   - Add endpoint: `https://your-domain.vercel.app/api/stripe/webhook`
   - Copy `Signing secret` → `STRIPE_WEBHOOK_SECRET`

## ⚡ Quick Vercel Setup Steps

1. **Open Vercel Dashboard**
   ```
   https://vercel.com/dashboard
   ```

2. **Navigate to Environment Variables**
   - Select your project
   - Click "Settings" tab
   - Click "Environment Variables"

3. **Add Each Variable**
   - Click "Add New"
   - Paste the key name
   - Paste the value
   - Select environments:
     - ✅ Production
     - ✅ Preview  
     - ✅ Development

4. **Save and Redeploy**
   - After adding all variables
   - Go to "Deployments" tab
   - Click "..." on latest deployment
   - Select "Redeploy"

## 🔍 Verify Setup

### Option 1: Check in Vercel
After deploying, check the function logs:
- Vercel Dashboard → Functions → Logs
- Look for any "missing environment variable" errors

### Option 2: Use Check Endpoint
```bash
# Replace with your actual URL
curl https://your-app.vercel.app/api/health
```

Should return:
```json
{
  "status": "healthy",
  "checks": {
    "database": { "status": "healthy" },
    "environment": { "status": "healthy" }
  }
}
```

## ⚠️ Common Issues

### "supabaseKey is required"
- Double-check `SUPABASE_SERVICE_ROLE_KEY` is set
- Make sure there are no extra spaces or quotes

### AI Generation Fails
- Verify `OPENROUTER_API_KEY` starts with `sk-or-v1-`
- Check you have credits at https://openrouter.ai

### Payments Don't Work
- Ensure you're using test keys for non-production
- Webhook URL must be exact: `/api/stripe/webhook`

## 📝 Environment-Specific Notes

### For Production
- Use `sk_live_` and `pk_live_` Stripe keys
- Set `NEXT_PUBLIC_APP_URL=https://your-domain.com`
- Add monitoring keys (Sentry, GA, etc.)

### For Preview/Development  
- Use `sk_test_` and `pk_test_` Stripe keys
- Vercel auto-sets `VERCEL_URL`
- Optional to add monitoring keys

## 🎯 Next Steps

1. **Test Portfolio Creation**
   - Visit `/wizard`
   - Complete the flow
   - Verify AI generation works

2. **Test Payments** (if using Stripe)
   - Visit `/templates`
   - Try purchasing a premium template
   - Use test card: 4242 4242 4242 4242

3. **Monitor Errors**
   - Check Vercel Function logs
   - Set up Sentry for better error tracking

Need help? Check the full guide: `VERCEL_ENV_VARIABLES.md`
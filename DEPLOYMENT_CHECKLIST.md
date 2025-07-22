# 🚀 Deployment Checklist for Apex Portfolio

## Pre-Deployment Verification ✅

All tests are passing locally. The system successfully:
- Creates portfolios through the wizard
- Runs AI agents (Strategist, Copywriter, Designer)
- Generates personalized content
- Displays portfolios with all sections

## Environment Variables Required in Vercel

Ensure these are set in your Vercel project settings:

### Required Variables:
```bash
# Supabase (Database)
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key

# OpenRouter (AI)
OPENROUTER_API_KEY=your_openrouter_api_key
OPENROUTER_MODE=manual

# Site Configuration
NEXT_PUBLIC_SITE_URL=https://your-domain.vercel.app
NEXT_PUBLIC_APP_URL=https://your-domain.vercel.app

# Optional: Monitoring
LANGFUSE_PUBLIC_KEY=your_langfuse_public_key
LANGFUSE_SECRET_KEY=your_langfuse_secret_key
LANGFUSE_BASE_URL=https://cloud.langfuse.com

# Optional: Stripe (if using payments)
STRIPE_SECRET_KEY=your_stripe_secret_key
STRIPE_WEBHOOK_SECRET=your_stripe_webhook_secret
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=your_stripe_publishable_key
```

## Deployment Steps

### 1. Clear Vercel Cache (Important!)
```bash
# This ensures the shared package changes are picked up
vercel --force
```

### 2. Verify Environment Variables
- Go to Vercel Dashboard → Your Project → Settings → Environment Variables
- Ensure all required variables are set for Production
- Click "Redeploy" with "Clear Cache" option

### 3. Database Migrations
Ensure all migrations have been run in your production Supabase:
- `20250107_create_agent_tables.sql`
- `20250701_create_wizard_inputs.sql`
- `20250702_create_strategist_outputs.sql`
- `20250702_create_copywriter_outputs.sql`
- `20250702_create_designer_outputs.sql`

### 4. Test Production Deployment
After deployment, test the production site:

1. **Create a Portfolio**:
   - Go to `/wizard`
   - Fill in the form
   - Submit and wait for agents to complete

2. **Verify Portfolio Display**:
   - Check that all sections appear
   - Verify styling is applied
   - Test responsive design

3. **Check Logs**:
   - Vercel Functions logs for any errors
   - Supabase logs for database issues

## Post-Deployment

### Monitor for Issues:
- Check Vercel Analytics for errors
- Monitor OpenRouter usage/costs
- Review Supabase database performance

### If AI Agents Fail in Production:
1. Check OpenRouter API key has credits
2. Verify environment variables are set
3. Check Vercel function logs for specific errors
4. The system will fallback to mock data automatically

## Common Issues & Solutions

### Issue: "No models provided" error
**Solution**: Redeploy with cache cleared to pick up shared package changes

### Issue: Portfolios show navigation but no content
**Solution**: Check that copywriter outputs are in array format with 'section' and 'content' fields

### Issue: Database connection fails
**Solution**: Verify SUPABASE_SERVICE_ROLE_KEY is set correctly

### Issue: Styles not applying
**Solution**: Check designer outputs are being saved and color_palette is valid

## Success Metrics
- ✅ Portfolios create successfully
- ✅ All sections display with content
- ✅ Styling and colors apply correctly
- ✅ No console errors in browser
- ✅ Function execution < 10 seconds

## Rollback Plan
If issues occur:
1. The system automatically falls back to mock agents
2. Previous deployments can be promoted in Vercel
3. Git revert the problematic commits if needed

---

**Ready to Deploy!** 🎉

The system has been thoroughly tested and is working correctly locally. Follow the steps above for a smooth production deployment.
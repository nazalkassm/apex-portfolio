# Apex Portfolio - Manual Testing Guide

## Prerequisites

1. **Environment Setup**
   ```bash
   # Install dependencies
   pnpm install
   
   # Copy environment variables
   cp apps/web/.env.example apps/web/.env.local
   ```

2. **Required Environment Variables**
   Make sure these are set in `apps/web/.env.local`:
   ```env
   # Supabase (Required)
   NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
   SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
   
   # OpenRouter (Required for AI features)
   OPENROUTER_API_KEY=your_openrouter_api_key
   
   # Stripe (Required for payments)
   STRIPE_SECRET_KEY=your_stripe_secret_key
   STRIPE_WEBHOOK_SECRET=your_stripe_webhook_secret
   NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=your_stripe_publishable_key
   
   # Optional but recommended
   SENTRY_DSN=your_sentry_dsn
   LANGFUSE_PUBLIC_KEY=your_langfuse_public_key
   LANGFUSE_SECRET_KEY=your_langfuse_secret_key
   ```

## Starting the Development Server

```bash
# Start the development server
cd apps/web
pnpm dev

# The app will be available at http://localhost:3000
```

## Test Scenarios

### 1. Homepage & Navigation
- [ ] Visit http://localhost:3000
- [ ] Check that the homepage loads without errors
- [ ] Verify all navigation links work
- [ ] Test responsive design (mobile, tablet, desktop)
- [ ] Check for console errors in browser DevTools

### 2. Portfolio Wizard (Core Feature)
- [ ] Click "Create Portfolio" or navigate to `/wizard`
- [ ] **Step 1: Personal Information**
  - Fill in name: "John Doe"
  - Email: "john@example.com"
  - Headline: "Senior Software Engineer"
  - Bio length: Select "Medium"
- [ ] **Step 2: Industry & Style**
  - Industry: "Technology"
  - Style adjectives: Select "Professional", "Modern", "Innovative"
- [ ] **Step 3: Experience** (if applicable)
  - Add 2-3 work experiences
  - Add skills: "JavaScript", "React", "Node.js"
- [ ] **Submit and Generate**
  - Click "Generate Portfolio"
  - Watch for job creation confirmation
  - Should redirect to `/wizard/results?job_id=xxx`

### 3. AI Generation Process
- [ ] On results page, monitor the generation progress
- [ ] Check console for any errors
- [ ] Verify each stage completes:
  1. Strategy generation (10-15 seconds)
  2. Content generation (20-30 seconds)
  3. Design generation (15-20 seconds)
  4. Image generation (30-45 seconds)
- [ ] Total time should be ~2-3 minutes

### 4. Portfolio Preview
- [ ] Once generation completes, click "View Portfolio"
- [ ] Check URL format: `/portfolio/[job-id]`
- [ ] Verify all sections are rendered:
  - Hero section with name and headline
  - Navigation menu
  - About section
  - Experience/Projects sections
  - Skills section
  - Contact section
- [ ] Test navigation links (smooth scrolling)
- [ ] Check responsive design

### 5. Templates Page
- [ ] Navigate to `/templates`
- [ ] Verify template grid loads
- [ ] Check filtering by category
- [ ] Test template preview (if implemented)
- [ ] Verify premium templates are marked correctly
- [ ] Click on a premium template to test payment flow

### 6. Payment Flow (Stripe)
- [ ] Select a premium template
- [ ] Click "Purchase" or "Unlock Premium"
- [ ] Should redirect to Stripe Checkout
- [ ] Use test card: 4242 4242 4242 4242
- [ ] Complete purchase
- [ ] Verify redirect back to app
- [ ] Check that premium features are unlocked

### 7. Internationalization (i18n)
- [ ] Change language using language switcher
- [ ] Verify URL changes to `/[locale]/...`
- [ ] Check that UI text updates
- [ ] Test at least 2 languages (e.g., English and Spanish)
- [ ] Verify RTL languages work if supported

### 8. Analytics Dashboard (Admin)
- [ ] Navigate to `/analytics` (requires admin access)
- [ ] Check that metrics load
- [ ] Verify charts render correctly
- [ ] Test date range filters
- [ ] Check real-time user count

### 9. API Endpoints
Test these using a tool like Postman or curl:

```bash
# Health check
curl http://localhost:3000/api/health

# Environment check (development only)
curl http://localhost:3000/api/check-env

# Templates list
curl http://localhost:3000/api/templates/list

# Test OpenRouter connection
curl http://localhost:3000/api/test-openrouter
```

### 10. Error Handling
- [ ] Try accessing a non-existent portfolio: `/portfolio/invalid-id`
- [ ] Submit wizard form with missing required fields
- [ ] Test with invalid API keys (temporarily)
- [ ] Check error boundaries work (no white screen)

### 11. Performance Testing
- [ ] Open Network tab in DevTools
- [ ] Check page load times
- [ ] Verify images are optimized
- [ ] Check for unnecessary API calls
- [ ] Test with slow 3G throttling

### 12. SEO & Meta Tags
- [ ] View page source for meta tags
- [ ] Check Open Graph tags on portfolio pages
- [ ] Verify sitemap at `/sitemap.xml`
- [ ] Test structured data (JSON-LD)

## Common Issues & Solutions

### Issue: "supabaseKey is required"
**Solution**: Ensure all Supabase environment variables are set correctly

### Issue: AI generation fails
**Solution**: 
1. Check OPENROUTER_API_KEY is valid
2. Verify you have credits in your OpenRouter account
3. Check console for specific error messages

### Issue: Stripe checkout doesn't work
**Solution**:
1. Ensure Stripe keys are for the correct environment (test/live)
2. Webhook secret must match your Stripe dashboard settings
3. Use ngrok for local webhook testing

### Issue: Styles look broken
**Solution**:
1. Run `pnpm install` to ensure all dependencies are installed
2. Clear `.next` folder: `rm -rf .next`
3. Restart dev server

## Database Testing

If you have Supabase access, you can also:

1. **Check job creation**:
   ```sql
   SELECT * FROM jobs ORDER BY created_at DESC LIMIT 10;
   ```

2. **Verify portfolio storage**:
   ```sql
   SELECT * FROM portfolios ORDER BY created_at DESC LIMIT 5;
   ```

3. **Monitor API usage**:
   ```sql
   SELECT COUNT(*) as total_jobs, 
          SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed
   FROM jobs
   WHERE created_at > NOW() - INTERVAL '24 hours';
   ```

## Monitoring & Logs

1. **Development Logs**:
   - Terminal running `pnpm dev` shows server-side logs
   - Browser console shows client-side logs

2. **Error Tracking**:
   - If Sentry is configured, errors appear in Sentry dashboard
   - Check browser console for Sentry initialization

3. **Performance Monitoring**:
   - If Datadog is configured, check APM traces
   - Use browser DevTools Performance tab

## Load Testing (Optional)

For more thorough testing:

```bash
# Install artillery
npm install -g artillery

# Create a simple load test
echo 'config:
  target: "http://localhost:3000"
  phases:
    - duration: 60
      arrivalRate: 5
scenarios:
  - name: "Browse templates"
    flow:
      - get:
          url: "/templates"
      - think: 5
      - get:
          url: "/api/templates/list"' > loadtest.yml

# Run load test
artillery run loadtest.yml
```

## Checklist Summary

- [ ] Homepage loads correctly
- [ ] Portfolio wizard completes full flow
- [ ] AI generation produces content
- [ ] Portfolio displays properly
- [ ] Templates page works
- [ ] Payment flow completes (test mode)
- [ ] Language switching works
- [ ] API endpoints respond
- [ ] Error handling is graceful
- [ ] Performance is acceptable
- [ ] SEO tags are present

## Next Steps After Testing

1. **Document any bugs** found with:
   - Steps to reproduce
   - Expected vs actual behavior
   - Browser/environment info
   - Screenshots if applicable

2. **Performance notes**:
   - Page load times
   - API response times
   - Any slow operations

3. **User experience feedback**:
   - Confusing UI elements
   - Missing features
   - Workflow improvements

Remember to test in multiple browsers (Chrome, Firefox, Safari) and devices (desktop, tablet, mobile) for comprehensive coverage!
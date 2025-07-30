# Vercel Subdomain Setup (No DNS Required)

## Simple Setup - Using Vercel's Built-in Subdomains

With this approach, portfolios will be available at:
- `apex-portfolio-nine-john-doe.vercel.app`
- `apex-portfolio-nine-jane-smith.vercel.app`

**No Vercel configuration needed!** The code handles everything.

## How It Works

1. **URL Format**: `[project-name]-[username].vercel.app`
   - Project name: `apex-portfolio-nine`
   - Username: Generated from user's name (e.g., "John Doe" → "john-doe")

2. **Automatic Routing**: 
   - Middleware detects the subdomain pattern
   - Routes to the correct portfolio

3. **No DNS/Domain Setup Required**:
   - Works immediately after deployment
   - Vercel handles all the infrastructure

## Database Setup Required

Run this in your Supabase SQL Editor:

```sql
-- Add subdomain support
ALTER TABLE wizard_inputs
ADD COLUMN IF NOT EXISTS subdomain VARCHAR(63) UNIQUE,
ADD COLUMN IF NOT EXISTS custom_domain VARCHAR(255),
ADD COLUMN IF NOT EXISTS domain_verified BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS is_premium BOOLEAN DEFAULT FALSE;

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_wizard_inputs_subdomain ON wizard_inputs(subdomain);

-- Add subdomain generation function
CREATE OR REPLACE FUNCTION generate_subdomain(input_name TEXT)
RETURNS TEXT AS $$
DECLARE
  base_subdomain TEXT;
  final_subdomain TEXT;
  counter INTEGER := 0;
BEGIN
  base_subdomain := LOWER(REGEXP_REPLACE(input_name, '[^a-zA-Z0-9]+', '-', 'g'));
  base_subdomain := REGEXP_REPLACE(base_subdomain, '^-+|-+$', '', 'g');
  base_subdomain := SUBSTRING(base_subdomain, 1, 50);
  
  final_subdomain := base_subdomain;
  
  WHILE EXISTS (SELECT 1 FROM wizard_inputs WHERE subdomain = final_subdomain) LOOP
    counter := counter + 1;
    final_subdomain := base_subdomain || '-' || counter;
  END LOOP;
  
  RETURN final_subdomain;
END;
$$ LANGUAGE plpgsql;
```

## Testing

1. **Deploy to Vercel**
2. **Create a Portfolio** via the wizard
3. **Note the URL** shown during creation
4. **Visit the URL** - it should work immediately!

## Local Development

For local testing:
1. Portfolios use the regular route: `/portfolio/[jobId]`
2. No subdomain setup needed locally

## Future: Custom Domains

When you're ready for custom domains:
1. Get a domain (e.g., `portfolios.com`)
2. Add wildcard DNS: `*.portfolios.com`
3. Add to Vercel domains
4. Update the code to handle custom domain format

## Benefits of This Approach

✅ **No Configuration** - Works out of the box  
✅ **Free** - Uses Vercel's infrastructure  
✅ **Instant** - No DNS propagation wait  
✅ **Simple** - No complex setup  

## Limitations

❌ URLs are longer (includes project name)  
❌ Less professional than custom domains  
❌ Tied to Vercel platform  

But perfect for MVP and free tier!
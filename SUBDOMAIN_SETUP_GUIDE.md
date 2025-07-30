# Subdomain Portfolio Setup Guide

## Overview
This feature allows free trial users to have their portfolios hosted on subdomains (e.g., `john-doe.apex-portfolio.com`) instead of paths. Premium users can later upgrade to custom domains.

## Implementation Details

### Database Changes
- Added `subdomain` column - stores the generated subdomain (e.g., "john-doe")
- Added `custom_domain` column - for future premium feature
- Added `domain_verified` column - for DNS verification
- Added `is_premium` column - tracks if user has upgraded

### How It Works
1. User creates portfolio with wizard
2. System generates subdomain from their name (e.g., "John Doe" → "john-doe")
3. If subdomain exists, adds number (e.g., "john-doe-2")
4. Portfolio is accessible at `subdomain.apex-portfolio.com`

### Files Changed
- `middleware.ts` - Detects subdomains and routes to portfolio
- `apps/web/app/api/wizard/route.ts` - Generates and stores subdomain
- `apps/web/app/[locale]/portfolio-subdomain/[subdomain]/page.tsx` - Serves portfolio from subdomain
- `apps/web/app/[locale]/wizard/page.tsx` - Shows subdomain preview and redirects

## Vercel Configuration Required

### 1. Add Wildcard Domain
In your Vercel project settings:

1. Go to Settings → Domains
2. Add domain: `*.apex-portfolio.com` (or your domain)
3. This allows all subdomains to route to your app

### 2. DNS Configuration
With your DNS provider:

```
Type: CNAME
Name: *.apex-portfolio.com
Value: cname.vercel-dns.com
```

Or if using A records:
```
Type: A
Name: *.apex-portfolio.com
Value: 76.76.21.21
```

### 3. Update Environment Variables
Add to Vercel:
```
NEXT_PUBLIC_APP_URL=https://apex-portfolio.com
```

## Local Development

For local testing, you can use:
1. Edit `/etc/hosts` file:
```
127.0.0.1 john-doe.localhost
127.0.0.1 jane-smith.localhost
```

2. Access portfolios at:
- `http://john-doe.localhost:3000`
- `http://jane-smith.localhost:3000`

## Database Migration
Run this in Supabase SQL Editor:

```sql
-- Add subdomain support
ALTER TABLE wizard_inputs
ADD COLUMN IF NOT EXISTS subdomain VARCHAR(63) UNIQUE,
ADD COLUMN IF NOT EXISTS custom_domain VARCHAR(255),
ADD COLUMN IF NOT EXISTS domain_verified BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS is_premium BOOLEAN DEFAULT FALSE;

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_wizard_inputs_subdomain ON wizard_inputs(subdomain);
CREATE INDEX IF NOT EXISTS idx_wizard_inputs_custom_domain ON wizard_inputs(custom_domain);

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

## User Flow

### Free Trial Users
1. Create portfolio via wizard
2. Get subdomain: `john-doe.apex-portfolio.com`
3. Share portfolio link
4. "Powered by Apex Portfolio" in footer

### Premium Users (Future)
1. Upgrade to premium
2. Add custom domain: `johndoe.com`
3. Verify DNS settings
4. No "Powered by" footer
5. Advanced features unlocked

## Testing

1. Create a portfolio
2. Note the subdomain shown during creation
3. Visit `subdomain.apex-portfolio.com`
4. Verify portfolio loads correctly

## Future Enhancements

1. **Custom Domain Support**
   - Domain verification via TXT records
   - SSL certificate automation
   - Domain management UI

2. **Subdomain Management**
   - Change subdomain
   - Reserve premium subdomains
   - Subdomain analytics

3. **Premium Features**
   - Remove branding
   - Advanced analytics
   - Multiple portfolios
   - Team collaboration
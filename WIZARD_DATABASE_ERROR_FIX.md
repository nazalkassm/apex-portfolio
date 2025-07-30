# Fix: Database error - prompts table

## Error

```
Database error: TypeError: fetch failed. Make sure the prompts table exists and has data.
```

## Root Cause

This error occurs when the API cannot fetch the `portfolio_wizard` prompt from the database. Common causes:

1. **Database tables not created** - The `prompts` and `wizard_inputs` tables don't exist
2. **No prompt data** - The `portfolio_wizard` prompt hasn't been inserted
3. **Invalid Supabase credentials** - Wrong URL or service role key
4. **Network/connection issues** - Can't reach Supabase

## Quick Fix

### 1. Verify Database Setup

Run the verification script:

```bash
node scripts/verify-database.js
```

This will check:

- Environment variables
- Database connection
- Table existence
- Prompt data

### 2. Set Up Database Tables

If tables are missing, go to your [Supabase Dashboard](https://supabase.com/dashboard) → SQL Editor and run:

```sql
-- Run scripts/setup-database.sql
-- This creates the prompts and wizard_inputs tables
```

### 3. Insert Prompt Data

After tables are created, run:

```sql
-- Run scripts/populate-prompts.sql
-- This inserts the portfolio_wizard prompt
```

### 4. Verify Environment Variables

Ensure `.env.local` contains:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
```

For Vercel deployment, add these to your [Vercel Environment Variables](https://vercel.com/docs/environment-variables).

### 5. Test the Fix

1. Restart your development server
2. Try the wizard again
3. Check browser console for detailed errors

## Detailed Steps

### Step 1: Check Supabase Dashboard

1. Log into [Supabase](https://supabase.com/dashboard)
2. Select your project
3. Go to Table Editor
4. Check if `prompts` and `wizard_inputs` tables exist

### Step 2: Run SQL Scripts

If tables don't exist:

1. Go to SQL Editor in Supabase
2. Copy contents of `scripts/setup-database.sql`
3. Run the script
4. Copy contents of `scripts/populate-prompts.sql`
5. Run the script

### Step 3: Verify Data

Run this query in SQL Editor:

```sql
SELECT * FROM prompts WHERE name = 'portfolio_wizard' AND is_active = true;
```

You should see one row with the prompt configuration.

### Step 4: Check API Logs

In your API route (`apps/web/app/api/wizard/route.ts:115`), the error includes helpful debugging info:

- Line 102-115: Database connection errors
- Line 214-216: Prompt fetching logs

## Prevention

1. Always run database setup scripts when deploying
2. Keep environment variables synchronized
3. Use the verification script before deployments
4. Monitor Supabase connection health

## Related Files

- `/apps/web/app/api/wizard/route.ts` - API endpoint
- `/scripts/setup-database.sql` - Database schema
- `/scripts/populate-prompts.sql` - Initial data
- `/scripts/verify-database.js` - Verification tool

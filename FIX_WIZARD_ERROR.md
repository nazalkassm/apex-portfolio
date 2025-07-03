# Fix Wizard API 500 Error

The wizard API is failing because the `prompts` table in your Supabase database is empty. You need to populate it with the portfolio wizard prompt.

## Steps to Fix:

1. **Go to your Supabase Dashboard**
   - Navigate to the SQL Editor

2. **Run this SQL to check if the prompts table has data:**
   ```sql
   SELECT * FROM prompts WHERE name = 'portfolio_wizard';
   ```

3. **If no results are returned, run the SQL from `/scripts/populate-prompts.sql`:**
   ```sql
   -- Insert the portfolio wizard prompt
   INSERT INTO prompts (
     name,
     content,
     system_prompt,
     version,
     is_active,
     created_at,
     updated_at
   ) VALUES (
     'portfolio_wizard',
     'Create a professional portfolio configuration for {name}, who is a {headline}. They want a {bio_length} bio and their style preferences are: {style_adjectives}. Generate a compelling bio, tagline, specialties list, color scheme, tone, and relevant keywords that capture their professional identity.',
     'You are a professional portfolio designer. Generate a JSON response with the following structure:
   {
     "bio": "A compelling professional biography",
     "tagline": "A memorable tagline",
     "specialties": ["specialty1", "specialty2", "specialty3"],
     "color_scheme": {
       "primary": "#hexcolor",
       "secondary": "#hexcolor",
       "accent": "#hexcolor"
     },
     "tone": "professional/casual/creative/etc",
     "keywords": ["keyword1", "keyword2", "keyword3"]
   }',
     1,
     true,
     NOW(),
     NOW()
   ) ON CONFLICT (name, version) DO UPDATE SET
     content = EXCLUDED.content,
     system_prompt = EXCLUDED.system_prompt,
     is_active = EXCLUDED.is_active,
     updated_at = NOW();
   ```

4. **Verify your environment variables in Vercel:**
   - Make sure you have `SUPABASE_SERVICE_KEY` (not `SUPABASE_SERVICE_ROLE_KEY`)
   - The key should be your Supabase service role key, not the anon key

5. **Check Vercel Logs**
   - After running the SQL, try the wizard again
   - Check the Vercel function logs for more detailed error messages

## Alternative: Run Full Database Setup

If you haven't run the database setup script yet, you can run the full setup:

```bash
# From your local machine
cd /home/naz/apex-portfolio
# Check if scripts/setup-database.sql exists and run it in Supabase SQL editor
```

This will create all necessary tables including the prompts table with the required data.
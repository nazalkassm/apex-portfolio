-- Run this script in your Supabase SQL Editor to set up the database
-- Go to: https://supabase.com/dashboard/project/YOUR_PROJECT/sql/new

-- 1. First, create the update_updated_at_column function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- 2. Create prompts table
CREATE TABLE IF NOT EXISTS prompts (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  version text NOT NULL,
  content text NOT NULL,
  system_prompt text,
  variables jsonb DEFAULT '[]'::jsonb,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(name, version)
);

-- 3. Insert default prompt
INSERT INTO prompts (name, version, content, system_prompt, variables)
VALUES (
  'portfolio_wizard',
  '1.0',
  E'Create a portfolio configuration for {name}.

Professional headline: {headline}
Desired bio length: {bio_length}
Style adjectives: {style_adjectives}

Generate a comprehensive portfolio configuration including:
1. A compelling bio that matches the specified length
2. A memorable tagline that captures their essence
3. 3-5 key specialties or skills
4. A color scheme with primary, secondary, and accent colors (as hex codes)
5. The tone of voice (e.g., professional, friendly, casual)
6. 5-10 relevant keywords for SEO',
  'You are a professional portfolio designer and copywriter. Create compelling, personalized portfolio content that showcases the individual''s unique value proposition. Respond only with valid JSON matching the required schema.',
  '["name", "headline", "bio_length", "style_adjectives"]'::jsonb
) ON CONFLICT (name, version) DO NOTHING;

-- 4. Create wizard_inputs table
CREATE TABLE IF NOT EXISTS wizard_inputs (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  job_id uuid NOT NULL UNIQUE,
  name text NOT NULL,
  headline text NOT NULL,
  bio_length text NOT NULL CHECK (bio_length IN ('short', 'medium', 'long')),
  style_adjectives text[] NOT NULL,
  prompt_version text,
  gpt_response jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- 5. Create indexes
CREATE INDEX IF NOT EXISTS idx_wizard_inputs_job_id ON wizard_inputs(job_id);
CREATE INDEX IF NOT EXISTS idx_wizard_inputs_created_at ON wizard_inputs(created_at DESC);

-- 6. Enable Row Level Security
ALTER TABLE prompts ENABLE ROW LEVEL SECURITY;
ALTER TABLE wizard_inputs ENABLE ROW LEVEL SECURITY;

-- 7. Create RLS policies
CREATE POLICY "Prompts are viewable by authenticated users" ON prompts
  FOR SELECT USING (auth.role() = 'authenticated' OR auth.role() = 'service_role');

CREATE POLICY "Prompts are editable by service role" ON prompts
  FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY "Wizard inputs are viewable by authenticated users" ON wizard_inputs
  FOR SELECT USING (auth.role() = 'authenticated' OR auth.role() = 'service_role');

CREATE POLICY "Wizard inputs are editable by service role" ON wizard_inputs
  FOR ALL USING (auth.role() = 'service_role');

-- 8. Create update triggers
CREATE TRIGGER update_prompts_updated_at BEFORE UPDATE ON prompts
  FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

CREATE TRIGGER update_wizard_inputs_updated_at BEFORE UPDATE ON wizard_inputs
  FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

-- Done! Your database is now set up for the wizard functionality.
-- Run this SQL in Supabase SQL Editor
-- Go to: https://supabase.com/dashboard/project/rcaerqpkttlinyhigkuj/sql/new

-- 1. Add CV data columns to wizard_inputs table
ALTER TABLE wizard_inputs
ADD COLUMN IF NOT EXISTS cv_text TEXT,
ADD COLUMN IF NOT EXISTS cv_data JSONB;

-- 2. Add index for better query performance on CV data
CREATE INDEX IF NOT EXISTS idx_wizard_inputs_cv_data ON wizard_inputs USING GIN (cv_data);

-- 3. Add comments for documentation
COMMENT ON COLUMN wizard_inputs.cv_text IS 'Raw text extracted from uploaded CV/Resume';
COMMENT ON COLUMN wizard_inputs.cv_data IS 'Structured data extracted from CV (experience, education, skills, etc.)';

-- 4. Update the portfolio_wizard prompt to support CV context
UPDATE prompts
SET content = 'Create a professional portfolio configuration for {name}, who is a {headline}. They want a {bio_length} bio and their style preferences are: {style_adjectives}. {cv_context}Generate a compelling bio, tagline, specialties list, color scheme, tone, and relevant keywords that capture their professional identity.',
    updated_at = NOW()
WHERE name = 'portfolio_wizard' 
AND is_active = true;

-- 5. Verify the changes
SELECT 
    column_name, 
    data_type, 
    is_nullable 
FROM information_schema.columns 
WHERE table_name = 'wizard_inputs' 
AND column_name IN ('cv_text', 'cv_data');

-- You should see:
-- cv_text | text | YES
-- cv_data | jsonb | YES
-- Create translations table for storing multi-language portfolio content
CREATE TABLE IF NOT EXISTS translations (
  id BIGSERIAL PRIMARY KEY,
  job_id TEXT NOT NULL,
  section_key TEXT NOT NULL,
  language VARCHAR(10) NOT NULL,
  content JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Ensure unique translations per job, section, and language
  CONSTRAINT unique_translation UNIQUE (job_id, section_key, language)
);

-- Add indexes for efficient querying
CREATE INDEX idx_translations_job_language ON translations(job_id, language);
CREATE INDEX idx_translations_language ON translations(language);

-- Add RLS policies
ALTER TABLE translations ENABLE ROW LEVEL SECURITY;

-- Policy for service role full access
CREATE POLICY "Service role has full access to translations" ON translations
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

-- Policy for authenticated users to read their own translations
CREATE POLICY "Users can read translations for their jobs" ON translations
  FOR SELECT TO authenticated
  USING (
    job_id IN (
      SELECT job_id FROM jobs WHERE user_id = auth.uid()
    )
  );

-- Add comment
COMMENT ON TABLE translations IS 'Stores translated portfolio content for multiple languages';
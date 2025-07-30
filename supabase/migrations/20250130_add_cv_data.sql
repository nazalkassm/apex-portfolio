-- Add CV data columns to wizard_inputs table
ALTER TABLE wizard_inputs
ADD COLUMN IF NOT EXISTS cv_text TEXT,
ADD COLUMN IF NOT EXISTS cv_data JSONB;

-- Add indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_wizard_inputs_cv_data ON wizard_inputs USING GIN (cv_data);

-- Update the comment on the table
COMMENT ON COLUMN wizard_inputs.cv_text IS 'Raw text extracted from uploaded CV/Resume';
COMMENT ON COLUMN wizard_inputs.cv_data IS 'Structured data extracted from CV (experience, education, skills, etc.)';
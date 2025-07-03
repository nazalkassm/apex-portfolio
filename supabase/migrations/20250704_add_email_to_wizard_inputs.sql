-- Add email column to wizard_inputs table
ALTER TABLE wizard_inputs 
ADD COLUMN IF NOT EXISTS email TEXT;

-- Create index for email lookups
CREATE INDEX IF NOT EXISTS wizard_inputs_email_idx ON wizard_inputs(email);

-- Update existing records to have a placeholder email based on job_id
UPDATE wizard_inputs 
SET email = job_id::TEXT || '@migrated.local'
WHERE email IS NULL;
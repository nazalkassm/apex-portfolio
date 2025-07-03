-- Add Open Graph fields to copywriter_outputs table
ALTER TABLE copywriter_outputs 
ADD COLUMN og_title TEXT,
ADD COLUMN og_description TEXT,
ADD COLUMN og_image_prompt TEXT;

-- Add index for efficient OG data retrieval
CREATE INDEX idx_copywriter_outputs_og_fields ON copywriter_outputs(job_id) 
WHERE og_title IS NOT NULL;
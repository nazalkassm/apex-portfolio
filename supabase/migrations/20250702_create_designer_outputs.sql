-- Create designer_outputs table for storing Tailwind theme tokens and palette previews
CREATE TABLE IF NOT EXISTS designer_outputs (
  id BIGSERIAL PRIMARY KEY,
  job_id UUID NOT NULL,
  copywriter_output_id BIGINT REFERENCES copywriter_outputs(id) ON DELETE CASCADE,
  theme_tokens JSONB NOT NULL,
  color_palette JSONB NOT NULL,
  contrast_report JSONB NOT NULL,
  preview_url TEXT,
  wcag_compliant BOOLEAN NOT NULL DEFAULT false,
  model_used TEXT NOT NULL,
  generation_tokens INTEGER,
  vision_tokens INTEGER,
  total_latency_ms INTEGER,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create indexes for efficient querying
CREATE INDEX idx_designer_outputs_job_id ON designer_outputs(job_id);
CREATE INDEX idx_designer_outputs_copywriter_output_id ON designer_outputs(copywriter_output_id);
CREATE INDEX idx_designer_outputs_wcag_compliant ON designer_outputs(wcag_compliant);
CREATE INDEX idx_designer_outputs_created_at ON designer_outputs(created_at DESC);

-- Enable Row Level Security (RLS)
ALTER TABLE designer_outputs ENABLE ROW LEVEL SECURITY;

-- Create policies for designer_outputs (service key has full access)
CREATE POLICY "Service key has full access to designer_outputs" ON designer_outputs
  FOR ALL USING (auth.jwt() ->> 'role' = 'service_role');

-- Create trigger to update updated_at on row updates
CREATE TRIGGER update_designer_outputs_updated_at
  BEFORE UPDATE ON designer_outputs
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Create storage bucket for palette previews if it doesn't exist
INSERT INTO storage.buckets (id, name, public, avif_autodetection, file_size_limit, allowed_mime_types)
VALUES (
  'palette-previews',
  'palette-previews',
  true, -- Public bucket for preview images
  false, -- No AVIF auto-detection
  5242880, -- 5MB file size limit
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- Create RLS policies for the storage bucket
CREATE POLICY "Public read access for palette previews" ON storage.objects
  FOR SELECT USING (bucket_id = 'palette-previews');

CREATE POLICY "Service role can upload palette previews" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'palette-previews' 
    AND auth.jwt() ->> 'role' = 'service_role'
  );

CREATE POLICY "Service role can update palette previews" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'palette-previews' 
    AND auth.jwt() ->> 'role' = 'service_role'
  );

CREATE POLICY "Service role can delete palette previews" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'palette-previews' 
    AND auth.jwt() ->> 'role' = 'service_role'
  );

-- Create a view for theme performance analysis
CREATE VIEW designer_performance AS
SELECT 
  do.job_id,
  do.wcag_compliant,
  do.total_latency_ms,
  jsonb_array_length(do.color_palette->'colors') as color_count,
  wi.name as client_name,
  wi.style_adjectives,
  co.section_name
FROM designer_outputs do
LEFT JOIN copywriter_outputs co ON do.copywriter_output_id = co.id
LEFT JOIN strategist_outputs so ON co.strategist_output_id = so.id
LEFT JOIN wizard_inputs wi ON so.wizard_input_id = wi.id
ORDER BY do.created_at DESC;

-- Grant select on the view to authenticated users
GRANT SELECT ON designer_performance TO authenticated;
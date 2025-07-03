-- Create image_generations table for tracking generated OG images
CREATE TABLE IF NOT EXISTS image_generations (
  id BIGSERIAL PRIMARY KEY,
  job_id UUID NOT NULL,
  prompt TEXT NOT NULL,
  width INTEGER NOT NULL DEFAULT 1200,
  height INTEGER NOT NULL DEFAULT 630,
  file_path TEXT,
  model_used TEXT NOT NULL,
  latency_ms INTEGER,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  error_message TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create indexes
CREATE INDEX idx_image_generations_job_id ON image_generations(job_id);
CREATE INDEX idx_image_generations_status ON image_generations(status);
CREATE INDEX idx_image_generations_created_at ON image_generations(created_at DESC);

-- Enable Row Level Security (RLS)
ALTER TABLE image_generations ENABLE ROW LEVEL SECURITY;

-- Create policies (service key has full access)
CREATE POLICY "Service key has full access to image_generations" ON image_generations
  FOR ALL USING (auth.jwt() ->> 'role' = 'service_role');

-- Create trigger to update updated_at on row updates
CREATE TRIGGER update_image_generations_updated_at
  BEFORE UPDATE ON image_generations
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
-- Create strategist_outputs table for storing site map and SEO keywords
CREATE TABLE IF NOT EXISTS strategist_outputs (
  id BIGSERIAL PRIMARY KEY,
  job_id UUID NOT NULL,
  wizard_input_id BIGINT REFERENCES wizard_inputs(id) ON DELETE CASCADE,
  sections TEXT[] NOT NULL DEFAULT '{}',
  seo_keywords TEXT[] NOT NULL DEFAULT '{}',
  model_used TEXT NOT NULL,
  prompt_tokens INTEGER,
  completion_tokens INTEGER,
  total_tokens INTEGER,
  latency_ms INTEGER,
  error_message TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create indexes for efficient querying
CREATE INDEX idx_strategist_outputs_job_id ON strategist_outputs(job_id);
CREATE INDEX idx_strategist_outputs_wizard_input_id ON strategist_outputs(wizard_input_id);
CREATE INDEX idx_strategist_outputs_created_at ON strategist_outputs(created_at DESC);

-- Enable Row Level Security (RLS)
ALTER TABLE strategist_outputs ENABLE ROW LEVEL SECURITY;

-- Create policies for strategist_outputs (service key has full access)
CREATE POLICY "Service key has full access to strategist_outputs" ON strategist_outputs
  FOR ALL USING (auth.jwt() ->> 'role' = 'service_role');

-- Create a function to automatically update the updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to update updated_at on row updates
CREATE TRIGGER update_strategist_outputs_updated_at
  BEFORE UPDATE ON strategist_outputs
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
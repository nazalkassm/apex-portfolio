-- Create copywriter_outputs table for storing section copy with critique results
CREATE TABLE IF NOT EXISTS copywriter_outputs (
  id BIGSERIAL PRIMARY KEY,
  job_id UUID NOT NULL,
  strategist_output_id BIGINT REFERENCES strategist_outputs(id) ON DELETE CASCADE,
  section_name TEXT NOT NULL,
  draft_copy TEXT NOT NULL,
  critique_result JSONB NOT NULL,
  risk_score DECIMAL(3,2) NOT NULL CHECK (risk_score >= 0 AND risk_score <= 1),
  final_copy TEXT NOT NULL,
  rewrite_required BOOLEAN NOT NULL DEFAULT false,
  model_used TEXT NOT NULL,
  draft_tokens INTEGER,
  critique_tokens INTEGER,
  rewrite_tokens INTEGER,
  total_latency_ms INTEGER,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create indexes for efficient querying
CREATE INDEX idx_copywriter_outputs_job_id ON copywriter_outputs(job_id);
CREATE INDEX idx_copywriter_outputs_strategist_output_id ON copywriter_outputs(strategist_output_id);
CREATE INDEX idx_copywriter_outputs_section_name ON copywriter_outputs(section_name);
CREATE INDEX idx_copywriter_outputs_risk_score ON copywriter_outputs(risk_score);
CREATE INDEX idx_copywriter_outputs_created_at ON copywriter_outputs(created_at DESC);

-- Enable Row Level Security (RLS)
ALTER TABLE copywriter_outputs ENABLE ROW LEVEL SECURITY;

-- Create policies for copywriter_outputs (service key has full access)
CREATE POLICY "Service key has full access to copywriter_outputs" ON copywriter_outputs
  FOR ALL USING (auth.jwt() ->> 'role' = 'service_role');

-- Create trigger to update updated_at on row updates
CREATE TRIGGER update_copywriter_outputs_updated_at
  BEFORE UPDATE ON copywriter_outputs
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Create a view for analyzing copywriter performance
CREATE VIEW copywriter_performance AS
SELECT 
  co.job_id,
  co.section_name,
  co.risk_score,
  co.rewrite_required,
  co.total_latency_ms,
  wi.name as client_name,
  wi.style_adjectives,
  so.sections
FROM copywriter_outputs co
LEFT JOIN strategist_outputs so ON co.strategist_output_id = so.id
LEFT JOIN wizard_inputs wi ON so.wizard_input_id = wi.id
ORDER BY co.created_at DESC;

-- Grant select on the view to authenticated users
GRANT SELECT ON copywriter_performance TO authenticated;
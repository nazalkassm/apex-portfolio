-- Create wizard_inputs table for storing portfolio wizard configuration data
CREATE TABLE IF NOT EXISTS wizard_inputs (
  id BIGSERIAL PRIMARY KEY,
  job_id UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  headline TEXT NOT NULL,
  bio_length TEXT NOT NULL CHECK (bio_length IN ('short', 'medium', 'long')),
  style_adjectives TEXT[] NOT NULL DEFAULT '{}',
  prompt_version TEXT NOT NULL DEFAULT '1.0',
  gpt_response JSONB,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create index for querying by job_id
CREATE INDEX idx_wizard_inputs_job_id ON wizard_inputs(job_id);

-- Create index for timestamp-based queries
CREATE INDEX idx_wizard_inputs_created_at ON wizard_inputs(created_at DESC);

-- Create prompts table for versioned prompts
CREATE TABLE IF NOT EXISTS prompts (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  version TEXT NOT NULL,
  content TEXT NOT NULL,
  system_prompt TEXT,
  variables TEXT[] DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  UNIQUE(name, version)
);

-- Create index for active prompts
CREATE INDEX idx_prompts_active ON prompts(name, is_active) WHERE is_active = true;

-- Insert initial wizard prompt
INSERT INTO prompts (name, version, content, system_prompt, variables, is_active) VALUES (
  'portfolio_wizard',
  '1.0',
  'Based on the following user inputs, create a compelling portfolio configuration:

Name: {name}
Headline: {headline}
Bio Length Preference: {bio_length}
Style Adjectives: {style_adjectives}

Generate a JSON response with the following structure:
{
  "bio": "A compelling bio text based on the inputs and length preference",
  "tagline": "A catchy tagline that encapsulates the user''s brand",
  "specialties": ["specialty1", "specialty2", "specialty3"],
  "color_scheme": {
    "primary": "#hexcolor",
    "secondary": "#hexcolor",
    "accent": "#hexcolor"
  },
  "tone": "professional/creative/casual/etc",
  "keywords": ["keyword1", "keyword2", "keyword3"]
}

Make sure the bio matches the requested length:
- short: 50-100 words
- medium: 100-200 words
- long: 200-300 words

The style should reflect the provided adjectives and create a cohesive portfolio identity.',
  'You are a professional portfolio designer with expertise in personal branding and web design. Create compelling, personalized portfolio configurations that showcase individuals effectively.',
  ARRAY['name', 'headline', 'bio_length', 'style_adjectives'],
  true
);

-- Enable Row Level Security (RLS)
ALTER TABLE wizard_inputs ENABLE ROW LEVEL SECURITY;
ALTER TABLE prompts ENABLE ROW LEVEL SECURITY;

-- Create policies for wizard_inputs (service key has full access)
CREATE POLICY "Service key has full access to wizard_inputs" ON wizard_inputs
  FOR ALL USING (true);

-- Create policies for prompts (read-only for anon, full access for service)
CREATE POLICY "Anyone can read active prompts" ON prompts
  FOR SELECT USING (is_active = true);

CREATE POLICY "Service key has full access to prompts" ON prompts
  FOR ALL USING (auth.jwt() ->> 'role' = 'service_role');
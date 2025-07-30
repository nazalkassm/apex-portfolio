-- Add subdomain support to wizard_inputs table
ALTER TABLE wizard_inputs
ADD COLUMN IF NOT EXISTS subdomain VARCHAR(63) UNIQUE,
ADD COLUMN IF NOT EXISTS custom_domain VARCHAR(255),
ADD COLUMN IF NOT EXISTS domain_verified BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS is_premium BOOLEAN DEFAULT FALSE;

-- Create index for subdomain lookups
CREATE INDEX IF NOT EXISTS idx_wizard_inputs_subdomain ON wizard_inputs(subdomain);
CREATE INDEX IF NOT EXISTS idx_wizard_inputs_custom_domain ON wizard_inputs(custom_domain);

-- Add constraints
ALTER TABLE wizard_inputs
ADD CONSTRAINT subdomain_format CHECK (subdomain ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$');

-- Comments for documentation
COMMENT ON COLUMN wizard_inputs.subdomain IS 'Subdomain for free tier (e.g., john-doe in john-doe.apex-portfolio.com)';
COMMENT ON COLUMN wizard_inputs.custom_domain IS 'Custom domain for premium users (e.g., johndoe.com)';
COMMENT ON COLUMN wizard_inputs.domain_verified IS 'Whether custom domain DNS is verified';
COMMENT ON COLUMN wizard_inputs.is_premium IS 'Whether user has upgraded to premium (allows custom domain)';

-- Create a function to generate subdomain from name
CREATE OR REPLACE FUNCTION generate_subdomain(input_name TEXT)
RETURNS TEXT AS $$
DECLARE
  base_subdomain TEXT;
  final_subdomain TEXT;
  counter INTEGER := 0;
BEGIN
  -- Convert name to subdomain format
  base_subdomain := LOWER(REGEXP_REPLACE(input_name, '[^a-zA-Z0-9]+', '-', 'g'));
  base_subdomain := REGEXP_REPLACE(base_subdomain, '^-+|-+$', '', 'g');
  base_subdomain := SUBSTRING(base_subdomain, 1, 50);
  
  final_subdomain := base_subdomain;
  
  -- Check for uniqueness and add number if needed
  WHILE EXISTS (SELECT 1 FROM wizard_inputs WHERE subdomain = final_subdomain) LOOP
    counter := counter + 1;
    final_subdomain := base_subdomain || '-' || counter;
  END LOOP;
  
  RETURN final_subdomain;
END;
$$ LANGUAGE plpgsql;
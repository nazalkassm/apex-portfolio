-- Create template_purchases table
CREATE TABLE IF NOT EXISTS template_purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id TEXT UNIQUE NOT NULL,
  template_id TEXT NOT NULL,
  user_id UUID REFERENCES auth.users(id),
  user_email TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'completed', 'failed', 'expired')),
  amount_cents INTEGER NOT NULL,
  stripe_payment_intent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- Create user_template_access table for tracking which users have access to which templates
CREATE TABLE IF NOT EXISTS user_template_access (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id),
  template_id TEXT NOT NULL,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  purchase_session_id TEXT REFERENCES template_purchases(session_id),
  UNIQUE(user_id, template_id)
);

-- Create indexes for better query performance
CREATE INDEX idx_template_purchases_session_id ON template_purchases(session_id);
CREATE INDEX idx_template_purchases_user_id ON template_purchases(user_id);
CREATE INDEX idx_template_purchases_user_email ON template_purchases(user_email);
CREATE INDEX idx_template_purchases_status ON template_purchases(status);
CREATE INDEX idx_user_template_access_user_id ON user_template_access(user_id);
CREATE INDEX idx_user_template_access_template_id ON user_template_access(template_id);

-- Create function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Create trigger to automatically update updated_at
CREATE TRIGGER update_template_purchases_updated_at BEFORE UPDATE ON template_purchases
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Add RLS policies
ALTER TABLE template_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_template_access ENABLE ROW LEVEL SECURITY;

-- Users can view their own purchases
CREATE POLICY "Users can view own purchases" ON template_purchases
  FOR SELECT USING (auth.uid() = user_id OR user_email = auth.email());

-- Users can view their own template access
CREATE POLICY "Users can view own template access" ON user_template_access
  FOR SELECT USING (auth.uid() = user_id);

-- Service role can do everything
CREATE POLICY "Service role full access to purchases" ON template_purchases
  FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY "Service role full access to template access" ON user_template_access
  FOR ALL USING (auth.role() = 'service_role');
-- Create templates table for marketplace
CREATE TABLE IF NOT EXISTS public.templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  price DECIMAL(10, 2) NOT NULL CHECK (price >= 0),
  preview_url TEXT NOT NULL,
  repo_url TEXT NOT NULL,
  category TEXT NOT NULL,
  tags TEXT[] DEFAULT '{}',
  features JSONB DEFAULT '[]',
  thumbnail_url TEXT,
  demo_url TEXT,
  author TEXT NOT NULL DEFAULT 'Apex Portfolio',
  is_active BOOLEAN DEFAULT true,
  purchase_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create index on slug for fast lookups
CREATE INDEX idx_templates_slug ON public.templates(slug);

-- Create index on category for filtering
CREATE INDEX idx_templates_category ON public.templates(category);

-- Create index on is_active for filtering active templates
CREATE INDEX idx_templates_is_active ON public.templates(is_active);

-- Enable RLS
ALTER TABLE public.templates ENABLE ROW LEVEL SECURITY;

-- Policy to allow public read access to active templates
CREATE POLICY "Anyone can view active templates" ON public.templates
  FOR SELECT
  USING (is_active = true);

-- Policy to allow authenticated users to view all templates
CREATE POLICY "Authenticated users can view all templates" ON public.templates
  FOR SELECT
  TO authenticated
  USING (true);

-- Create purchases table to track template purchases
CREATE TABLE IF NOT EXISTS public.template_purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  template_id UUID NOT NULL REFERENCES public.templates(id) ON DELETE RESTRICT,
  stripe_session_id TEXT UNIQUE NOT NULL,
  stripe_payment_intent TEXT,
  amount DECIMAL(10, 2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'usd',
  status TEXT NOT NULL DEFAULT 'pending',
  deployed_url TEXT,
  deployment_id TEXT,
  github_repo_url TEXT,
  vercel_project_id TEXT,
  purchased_at TIMESTAMPTZ DEFAULT NOW(),
  deployed_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}',
  CONSTRAINT unique_user_template UNIQUE(user_id, template_id)
);

-- Create index on user_id for user's purchases
CREATE INDEX idx_template_purchases_user_id ON public.template_purchases(user_id);

-- Create index on stripe_session_id for webhook lookups
CREATE INDEX idx_template_purchases_stripe_session_id ON public.template_purchases(stripe_session_id);

-- Enable RLS on purchases
ALTER TABLE public.template_purchases ENABLE ROW LEVEL SECURITY;

-- Policy to allow users to view their own purchases
CREATE POLICY "Users can view own purchases" ON public.template_purchases
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Function to increment purchase count
CREATE OR REPLACE FUNCTION increment_template_purchase_count()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'completed' AND OLD.status != 'completed' THEN
    UPDATE public.templates
    SET purchase_count = purchase_count + 1,
        updated_at = NOW()
    WHERE id = NEW.template_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update purchase count
CREATE TRIGGER update_template_purchase_count
  AFTER UPDATE ON public.template_purchases
  FOR EACH ROW
  EXECUTE FUNCTION increment_template_purchase_count();

-- Insert sample templates
INSERT INTO public.templates (slug, name, description, price, preview_url, repo_url, category, tags, features, thumbnail_url, demo_url) VALUES
  ('saas-starter', 'SaaS Starter Kit', 'Complete SaaS boilerplate with authentication, billing, and admin dashboard', 149.00, 
   'https://preview.saas-starter.apex.dev', 'https://github.com/apex-templates/saas-starter', 'saas',
   ARRAY['nextjs', 'typescript', 'tailwind', 'stripe', 'supabase'],
   '[{"icon": "🔐", "title": "Authentication", "description": "Email/password and OAuth"}, {"icon": "💳", "title": "Billing", "description": "Stripe subscription billing"}, {"icon": "📊", "title": "Admin Dashboard", "description": "User management and analytics"}]'::jsonb,
   'https://images.apex.dev/templates/saas-starter-thumb.png',
   'https://demo.saas-starter.apex.dev'),
  
  ('landing-page-pro', 'Landing Page Pro', 'High-converting landing page template with A/B testing', 79.00,
   'https://preview.landing-pro.apex.dev', 'https://github.com/apex-templates/landing-page-pro', 'marketing',
   ARRAY['nextjs', 'typescript', 'tailwind', 'analytics'],
   '[{"icon": "🚀", "title": "Performance", "description": "Optimized for Core Web Vitals"}, {"icon": "📈", "title": "A/B Testing", "description": "Built-in experimentation"}, {"icon": "📱", "title": "Responsive", "description": "Mobile-first design"}]'::jsonb,
   'https://images.apex.dev/templates/landing-pro-thumb.png',
   'https://demo.landing-pro.apex.dev'),
  
  ('ai-chatbot', 'AI Chatbot Template', 'Production-ready AI chatbot with streaming responses', 199.00,
   'https://preview.ai-chatbot.apex.dev', 'https://github.com/apex-templates/ai-chatbot', 'ai',
   ARRAY['nextjs', 'typescript', 'openai', 'vercel-ai-sdk', 'redis'],
   '[{"icon": "🤖", "title": "AI Integration", "description": "OpenAI GPT-4 support"}, {"icon": "💬", "title": "Streaming", "description": "Real-time streaming responses"}, {"icon": "💾", "title": "Chat History", "description": "Persistent conversation storage"}]'::jsonb,
   'https://images.apex.dev/templates/ai-chatbot-thumb.png',
   'https://demo.ai-chatbot.apex.dev');

-- Update function for templates
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to auto-update updated_at
CREATE TRIGGER update_templates_updated_at
  BEFORE UPDATE ON public.templates
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
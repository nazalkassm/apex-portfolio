-- Create user_profile table to store user information with embeddings
CREATE TABLE IF NOT EXISTS public.user_profile (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  headline TEXT,
  bio TEXT,
  style_adjectives TEXT[],
  tone_preferences JSONB DEFAULT '{}',
  embedding vector(1536) NOT NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

-- Create indexes
CREATE INDEX user_profile_email_idx ON public.user_profile(email);
CREATE INDEX user_profile_embedding_idx ON public.user_profile 
  USING hnsw (embedding vector_l2_ops)
  WITH (m = 16, ef_construction = 64);

-- Enable Row Level Security
ALTER TABLE public.user_profile ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Service role can manage all profiles" ON public.user_profile
  FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY "Users can read profiles by email" ON public.user_profile
  FOR SELECT USING (true);

-- Create updated_at trigger
CREATE TRIGGER update_user_profile_updated_at 
  BEFORE UPDATE ON public.user_profile
  FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

-- Create function to get nearest profiles by email
CREATE OR REPLACE FUNCTION get_nearest_profiles(
  user_email TEXT,
  match_count INT DEFAULT 5,
  match_threshold FLOAT DEFAULT 0.3
)
RETURNS TABLE (
  id UUID,
  email TEXT,
  name TEXT,
  headline TEXT,
  style_adjectives TEXT[],
  tone_preferences JSONB,
  distance FLOAT,
  similarity_score FLOAT
)
LANGUAGE plpgsql
AS $$
DECLARE
  user_embedding vector(1536);
BEGIN
  -- Get the embedding for the provided email
  SELECT embedding INTO user_embedding
  FROM public.user_profile
  WHERE user_profile.email = user_email
  LIMIT 1;
  
  -- If no embedding found, return empty
  IF user_embedding IS NULL THEN
    RETURN;
  END IF;
  
  -- Return similar profiles
  RETURN QUERY
  SELECT 
    up.id,
    up.email,
    up.name,
    up.headline,
    up.style_adjectives,
    up.tone_preferences,
    up.embedding <-> user_embedding AS distance,
    1 - (up.embedding <-> user_embedding) AS similarity_score
  FROM public.user_profile up
  WHERE 
    up.email != user_email
    AND up.embedding <-> user_embedding <= match_threshold
  ORDER BY up.embedding <-> user_embedding
  LIMIT match_count;
END;
$$;

-- Create function to upsert user profile with embedding
CREATE OR REPLACE FUNCTION upsert_user_profile(
  p_email TEXT,
  p_name TEXT,
  p_headline TEXT,
  p_bio TEXT,
  p_style_adjectives TEXT[],
  p_tone_preferences JSONB,
  p_embedding vector(1536),
  p_metadata JSONB DEFAULT '{}'
)
RETURNS UUID
LANGUAGE plpgsql
AS $$
DECLARE
  profile_id UUID;
BEGIN
  INSERT INTO public.user_profile (
    email, name, headline, bio, style_adjectives, 
    tone_preferences, embedding, metadata, updated_at
  )
  VALUES (
    p_email, p_name, p_headline, p_bio, p_style_adjectives,
    p_tone_preferences, p_embedding, p_metadata, NOW()
  )
  ON CONFLICT (email) DO UPDATE SET
    name = EXCLUDED.name,
    headline = EXCLUDED.headline,
    bio = EXCLUDED.bio,
    style_adjectives = EXCLUDED.style_adjectives,
    tone_preferences = EXCLUDED.tone_preferences,
    embedding = EXCLUDED.embedding,
    metadata = EXCLUDED.metadata,
    updated_at = NOW()
  RETURNING id INTO profile_id;
  
  RETURN profile_id;
END;
$$;

-- Migrate existing data from user_embeddings to user_profile
-- This migration preserves existing embeddings while adding profile data
INSERT INTO public.user_profile (id, email, name, headline, style_adjectives, embedding, created_at)
SELECT 
  ue.user_id,
  COALESCE(wi.email, ue.user_id::TEXT || '@migrated.local') as email,
  wi.name,
  wi.headline,
  wi.style_adjectives,
  ue.embedding,
  COALESCE(wi.created_at, ue.updated_at) as created_at
FROM user_embeddings ue
LEFT JOIN wizard_inputs wi ON wi.job_id = ue.user_id
WHERE NOT EXISTS (
  SELECT 1 FROM public.user_profile up WHERE up.id = ue.user_id
)
ON CONFLICT (email) DO NOTHING;
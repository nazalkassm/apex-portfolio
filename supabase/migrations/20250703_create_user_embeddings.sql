-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- Create user_embeddings table
CREATE TABLE IF NOT EXISTS user_embeddings (
  user_id UUID PRIMARY KEY,
  embedding vector(1536) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

-- Create HNSW index for fast similarity search
CREATE INDEX IF NOT EXISTS user_embeddings_embedding_idx ON user_embeddings 
USING hnsw (embedding vector_l2_ops);

-- Enable Row Level Security
ALTER TABLE user_embeddings ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Service role can manage all embeddings" ON user_embeddings
  FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY "Users can read their own embeddings" ON user_embeddings
  FOR SELECT USING (auth.uid() = user_id);

-- Create updated_at trigger
CREATE TRIGGER update_user_embeddings_updated_at 
  BEFORE UPDATE ON user_embeddings
  FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

-- Create function for similarity search
CREATE OR REPLACE FUNCTION get_similar_users(
  query_embedding vector(1536),
  match_threshold float,
  match_count int,
  exclude_user_id uuid DEFAULT NULL
)
RETURNS TABLE (
  user_id uuid,
  distance float,
  embedding vector(1536)
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    ue.user_id,
    ue.embedding <-> query_embedding AS distance,
    ue.embedding
  FROM user_embeddings ue
  WHERE 
    ue.embedding <-> query_embedding <= match_threshold
    AND (exclude_user_id IS NULL OR ue.user_id != exclude_user_id)
  ORDER BY ue.embedding <-> query_embedding
  LIMIT match_count;
END;
$$;
-- Sample k-NN query using HNSW index
-- Find 10 most similar documents to a query vector

-- Generate a random query vector (1536 dimensions for OpenAI embeddings)
WITH query_vector AS (
    SELECT ARRAY(
        SELECT random() * 2 - 1 
        FROM generate_series(1, 1536)
    )::vector(1536) AS vec
)
SELECT 
    d.id,
    d.content,
    d.embedding <-> q.vec AS distance
FROM 
    public.documents d,
    query_vector q
ORDER BY 
    d.embedding <-> q.vec
LIMIT 10;

-- The HNSW index will automatically be used for this query
-- Expected performance: < 1ms for 10k-100k documents

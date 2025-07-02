-- Sample pgvector 0.7 upgrade SQL
-- This shows the actual SQL that would be executed

-- 1. Check current version
SELECT 
    extname,
    extversion,
    extnamespace::regnamespace AS schema
FROM pg_extension 
WHERE extname = 'vector';

-- 2. Upgrade extension
ALTER EXTENSION vector UPDATE TO '0.7';

-- 3. Create optimized HNSW index
CREATE INDEX vector_hnsw_idx 
ON public.documents 
USING hnsw (embedding vector_l2_ops)
WITH (m = 16, ef_construction = 64);

-- 4. Analyze table for query optimizer
ANALYZE public.documents;

-- 5. Verify index creation
SELECT 
    schemaname,
    tablename,
    indexname,
    indexdef
FROM pg_indexes
WHERE tablename = 'documents'
AND indexname = 'vector_hnsw_idx';

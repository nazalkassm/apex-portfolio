#!/bin/bash

# upgrade-pgvector.sh - Upgrade pgvector to 0.7 and add HNSW index
# This script handles the upgrade of pgvector extension and creates an optimized HNSW index

set -euo pipefail

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Script directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SQL_FILE="${SCRIPT_DIR}/upgrade-pgvector.sql"
BENCHMARK_FILE="${SCRIPT_DIR}/benchmark-pgvector.sql"

echo -e "${BLUE}=== pgvector 0.7 Upgrade Script ===${NC}"
echo

# 1. Verify Supabase CLI is installed
check_supabase_cli() {
    echo -e "${YELLOW}Checking Supabase CLI installation...${NC}"
    if ! command -v supabase &> /dev/null; then
        echo -e "${RED}Error: Supabase CLI is not installed.${NC}"
        echo "Please install it from: https://supabase.com/docs/guides/cli"
        exit 1
    fi
    
    SUPABASE_VERSION=$(supabase --version)
    echo -e "${GREEN}✓ Supabase CLI found: ${SUPABASE_VERSION}${NC}"
    echo
}

# 2. Check if we're in a Supabase project
check_supabase_project() {
    echo -e "${YELLOW}Checking Supabase project configuration...${NC}"
    if [ ! -f "supabase/config.toml" ]; then
        echo -e "${RED}Error: Not in a Supabase project directory.${NC}"
        echo "Please run this script from your project root containing supabase/config.toml"
        exit 1
    fi
    echo -e "${GREEN}✓ Supabase project configuration found${NC}"
    echo
}

# 3. Get database connection details
get_db_connection() {
    echo -e "${YELLOW}Getting database connection details...${NC}"
    
    # Check if running locally or need remote connection
    if [ "${USE_REMOTE:-false}" = "true" ]; then
        if [ -z "${DATABASE_URL:-}" ]; then
            echo -e "${RED}Error: DATABASE_URL environment variable not set for remote connection.${NC}"
            echo "Set DATABASE_URL or run with local database using: supabase start"
            exit 1
        fi
        DB_URL="$DATABASE_URL"
        echo -e "${GREEN}✓ Using remote database connection${NC}"
    else
        # Ensure local database is running
        if ! supabase status &> /dev/null; then
            echo -e "${YELLOW}Starting local Supabase instance...${NC}"
            supabase start
        fi
        
        # Get local database URL
        DB_URL=$(supabase status --output json | jq -r '.db_url' | sed 's/postgresql/postgres/')
        if [ -z "$DB_URL" ] || [ "$DB_URL" = "null" ]; then
            echo -e "${RED}Error: Could not get local database URL.${NC}"
            exit 1
        fi
        echo -e "${GREEN}✓ Using local database connection${NC}"
    fi
    echo
}

# 4. Create SQL upgrade file
create_sql_files() {
    echo -e "${YELLOW}Creating SQL files...${NC}"
    
    # Main upgrade SQL
    cat > "$SQL_FILE" << 'EOF'
-- upgrade-pgvector.sql
-- Upgrade pgvector extension to 0.7 and create HNSW index

\timing on

-- Check current pgvector version
SELECT 
    extname,
    extversion,
    extnamespace::regnamespace AS schema
FROM pg_extension 
WHERE extname = 'vector';

-- Upgrade pgvector to 0.7
DO $$
BEGIN
    -- Check if vector extension exists
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector') THEN
        -- Get current version
        DECLARE
            current_version TEXT;
        BEGIN
            SELECT extversion INTO current_version 
            FROM pg_extension 
            WHERE extname = 'vector';
            
            RAISE NOTICE 'Current pgvector version: %', current_version;
            
            -- Upgrade if not already on 0.7
            IF current_version < '0.7' THEN
                ALTER EXTENSION vector UPDATE TO '0.7';
                RAISE NOTICE 'Upgraded pgvector to version 0.7';
            ELSE
                RAISE NOTICE 'pgvector is already at version % or higher', current_version;
            END IF;
        END;
    ELSE
        -- Install pgvector if not exists
        CREATE EXTENSION IF NOT EXISTS vector WITH VERSION '0.7';
        RAISE NOTICE 'Installed pgvector version 0.7';
    END IF;
END $$;

-- Verify the upgrade
SELECT 
    extname,
    extversion,
    extnamespace::regnamespace AS schema
FROM pg_extension 
WHERE extname = 'vector';

-- Check if documents table exists and has embedding column
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 
        FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = 'documents'
    ) THEN
        IF EXISTS (
            SELECT 1 
            FROM information_schema.columns 
            WHERE table_schema = 'public' 
            AND table_name = 'documents' 
            AND column_name = 'embedding'
        ) THEN
            -- Drop existing indexes on embedding column (if any)
            RAISE NOTICE 'Checking for existing indexes on embedding column...';
            
            -- Drop old ivfflat or other indexes
            DROP INDEX IF EXISTS documents_embedding_idx;
            DROP INDEX IF EXISTS vector_hnsw_idx;
            
            -- Get table size for decision on concurrent index creation
            DECLARE
                table_size BIGINT;
                index_method TEXT;
            BEGIN
                SELECT pg_relation_size('public.documents') INTO table_size;
                RAISE NOTICE 'Table size: % bytes', table_size;
                
                -- Create HNSW index
                -- Use CONCURRENTLY for large tables (> 100MB)
                IF table_size > 104857600 THEN
                    index_method := 'CONCURRENTLY';
                    RAISE NOTICE 'Creating HNSW index CONCURRENTLY due to large table size...';
                    CREATE INDEX CONCURRENTLY vector_hnsw_idx 
                    ON public.documents 
                    USING hnsw (embedding vector_l2_ops)
                    WITH (m = 16, ef_construction = 64);
                ELSE
                    index_method := 'REGULAR';
                    RAISE NOTICE 'Creating HNSW index...';
                    CREATE INDEX vector_hnsw_idx 
                    ON public.documents 
                    USING hnsw (embedding vector_l2_ops)
                    WITH (m = 16, ef_construction = 64);
                END IF;
                
                RAISE NOTICE 'HNSW index created successfully using % method', index_method;
                
                -- Analyze table for query planner
                ANALYZE public.documents;
                RAISE NOTICE 'Table analyzed for query optimization';
            END;
        ELSE
            RAISE WARNING 'Column "embedding" not found in public.documents table';
        END IF;
    ELSE
        RAISE WARNING 'Table public.documents not found. Creating sample table...';
        
        -- Create sample documents table for testing
        CREATE TABLE IF NOT EXISTS public.documents (
            id SERIAL PRIMARY KEY,
            content TEXT,
            embedding vector(1536), -- OpenAI embedding dimension
            created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
        );
        
        RAISE NOTICE 'Created sample documents table';
    END IF;
END $$;

-- Show index details
SELECT 
    schemaname,
    tablename,
    indexname,
    indexdef
FROM pg_indexes
WHERE tablename = 'documents'
AND schemaname = 'public'
ORDER BY indexname;

\timing off
EOF

    # Benchmark SQL
    cat > "$BENCHMARK_FILE" << 'EOF'
-- benchmark-pgvector.sql
-- Benchmark queries for pgvector performance testing

\timing on

-- Ensure we have some test data
DO $$
DECLARE
    row_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO row_count FROM public.documents;
    
    IF row_count < 1000 THEN
        RAISE NOTICE 'Inserting sample data for benchmarking...';
        
        -- Insert 1000 sample documents with random embeddings
        INSERT INTO public.documents (content, embedding)
        SELECT 
            'Sample document ' || i,
            -- Generate random 1536-dimensional vector
            ARRAY(SELECT random() * 2 - 1 FROM generate_series(1, 1536))::vector(1536)
        FROM generate_series(1, 1000) i
        ON CONFLICT DO NOTHING;
        
        RAISE NOTICE 'Inserted sample data. Total rows: %', (SELECT COUNT(*) FROM public.documents);
    ELSE
        RAISE NOTICE 'Using existing data. Total rows: %', row_count;
    END IF;
END $$;

-- Create a random query vector
WITH query_vector AS (
    SELECT ARRAY(SELECT random() * 2 - 1 FROM generate_series(1, 1536))::vector(1536) AS vec
)
-- Store it in a temp table for consistent benchmarking
SELECT vec INTO TEMP TABLE benchmark_query FROM query_vector;

-- Warm up the cache
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, content, embedding <-> (SELECT vec FROM benchmark_query) AS distance
FROM public.documents
ORDER BY embedding <-> (SELECT vec FROM benchmark_query)
LIMIT 10;

-- Benchmark 1: Simple k-NN query (10 iterations)
\echo 'Benchmark 1: Simple k-NN query (10 nearest neighbors)'
DO $$
DECLARE
    start_time TIMESTAMP;
    end_time TIMESTAMP;
    total_time INTERVAL := '0'::INTERVAL;
    i INTEGER;
BEGIN
    FOR i IN 1..10 LOOP
        start_time := clock_timestamp();
        
        PERFORM id, content, embedding <-> (SELECT vec FROM benchmark_query) AS distance
        FROM public.documents
        ORDER BY embedding <-> (SELECT vec FROM benchmark_query)
        LIMIT 10;
        
        end_time := clock_timestamp();
        total_time := total_time + (end_time - start_time);
    END LOOP;
    
    RAISE NOTICE 'Average query time (10 iterations): % ms', 
        EXTRACT(MILLISECONDS FROM total_time) / 10;
END $$;

-- Benchmark 2: k-NN with filter (10 iterations)
\echo 'Benchmark 2: k-NN query with filter'
DO $$
DECLARE
    start_time TIMESTAMP;
    end_time TIMESTAMP;
    total_time INTERVAL := '0'::INTERVAL;
    i INTEGER;
BEGIN
    FOR i IN 1..10 LOOP
        start_time := clock_timestamp();
        
        PERFORM id, content, embedding <-> (SELECT vec FROM benchmark_query) AS distance
        FROM public.documents
        WHERE created_at >= NOW() - INTERVAL '30 days'
        ORDER BY embedding <-> (SELECT vec FROM benchmark_query)
        LIMIT 10;
        
        end_time := clock_timestamp();
        total_time := total_time + (end_time - start_time);
    END LOOP;
    
    RAISE NOTICE 'Average query time with filter (10 iterations): % ms', 
        EXTRACT(MILLISECONDS FROM total_time) / 10;
END $$;

-- Benchmark 3: Batch k-NN queries (simulate high QPS)
\echo 'Benchmark 3: Batch k-NN queries (100 queries)'
DO $$
DECLARE
    start_time TIMESTAMP;
    end_time TIMESTAMP;
    query_count INTEGER := 100;
    qps NUMERIC;
BEGIN
    start_time := clock_timestamp();
    
    FOR i IN 1..query_count LOOP
        PERFORM id, content, embedding <-> (
            -- Generate different query vector each time
            SELECT ARRAY(SELECT random() * 2 - 1 FROM generate_series(1, 1536))::vector(1536)
        ) AS distance
        FROM public.documents
        ORDER BY embedding <-> (
            SELECT ARRAY(SELECT random() * 2 - 1 FROM generate_series(1, 1536))::vector(1536)
        )
        LIMIT 10;
    END LOOP;
    
    end_time := clock_timestamp();
    qps := query_count / EXTRACT(EPOCH FROM (end_time - start_time));
    
    RAISE NOTICE 'Completed % queries in % seconds', query_count, EXTRACT(EPOCH FROM (end_time - start_time));
    RAISE NOTICE 'Queries Per Second (QPS): %', ROUND(qps, 2);
END $$;

-- Show query plan for verification
\echo 'Query execution plan:'
EXPLAIN (ANALYZE, BUFFERS, VERBOSE)
SELECT id, content, embedding <-> (SELECT vec FROM benchmark_query) AS distance
FROM public.documents
ORDER BY embedding <-> (SELECT vec FROM benchmark_query)
LIMIT 10;

-- Cleanup
DROP TABLE IF EXISTS benchmark_query;

\timing off
EOF

    echo -e "${GREEN}✓ SQL files created${NC}"
    echo
}

# 5. Run the upgrade
run_upgrade() {
    echo -e "${YELLOW}Running pgvector upgrade...${NC}"
    
    # Execute upgrade SQL
    if psql "$DB_URL" -f "$SQL_FILE"; then
        echo -e "${GREEN}✓ pgvector upgrade completed successfully${NC}"
    else
        echo -e "${RED}✗ pgvector upgrade failed${NC}"
        exit 1
    fi
    echo
}

# 6. Run benchmarks
run_benchmarks() {
    echo -e "${YELLOW}Running performance benchmarks...${NC}"
    echo -e "${BLUE}This will test the HNSW index performance...${NC}"
    echo
    
    # Create benchmark results file
    RESULTS_FILE="${SCRIPT_DIR}/benchmark-results-$(date +%Y%m%d-%H%M%S).txt"
    
    # Run benchmark and capture output
    if psql "$DB_URL" -f "$BENCHMARK_FILE" > "$RESULTS_FILE" 2>&1; then
        echo -e "${GREEN}✓ Benchmarks completed${NC}"
        echo
        echo -e "${YELLOW}Benchmark Summary:${NC}"
        grep -E "(Average query time|Queries Per Second|Execution Time)" "$RESULTS_FILE" | tail -10
        echo
        echo -e "${BLUE}Full results saved to: ${RESULTS_FILE}${NC}"
    else
        echo -e "${RED}✗ Benchmark failed${NC}"
        cat "$RESULTS_FILE"
        exit 1
    fi
}

# 7. Verify the upgrade
verify_upgrade() {
    echo
    echo -e "${YELLOW}Verifying upgrade...${NC}"
    
    # Check pgvector version
    VERSION=$(psql "$DB_URL" -t -c "SELECT extversion FROM pg_extension WHERE extname = 'vector';" | tr -d ' ')
    
    if [[ "$VERSION" == "0.7"* ]]; then
        echo -e "${GREEN}✓ pgvector successfully upgraded to version $VERSION${NC}"
    else
        echo -e "${RED}✗ pgvector version is $VERSION, expected 0.7.x${NC}"
        exit 1
    fi
    
    # Check HNSW index
    INDEX_EXISTS=$(psql "$DB_URL" -t -c "SELECT COUNT(*) FROM pg_indexes WHERE indexname = 'vector_hnsw_idx';" | tr -d ' ')
    
    if [ "$INDEX_EXISTS" -eq "1" ]; then
        echo -e "${GREEN}✓ HNSW index 'vector_hnsw_idx' exists${NC}"
    else
        echo -e "${RED}✗ HNSW index 'vector_hnsw_idx' not found${NC}"
        exit 1
    fi
}

# Main execution
main() {
    check_supabase_cli
    check_supabase_project
    get_db_connection
    create_sql_files
    run_upgrade
    run_benchmarks
    verify_upgrade
    
    echo
    echo -e "${GREEN}=== pgvector 0.7 upgrade completed successfully! ===${NC}"
    echo -e "${BLUE}The HNSW index provides significantly better performance for vector similarity searches.${NC}"
    echo -e "${BLUE}Expected improvement: ≥2.5× QPS for k-NN queries${NC}"
    echo
}

# Handle script arguments
case "${1:-}" in
    --help|-h)
        echo "Usage: $0 [--remote]"
        echo
        echo "Options:"
        echo "  --remote    Use remote database (requires DATABASE_URL env var)"
        echo "  --help      Show this help message"
        echo
        echo "By default, uses local Supabase database."
        exit 0
        ;;
    --remote)
        export USE_REMOTE=true
        ;;
esac

# Run main function
main
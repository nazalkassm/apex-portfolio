#!/bin/bash

# test-pgvector-performance.sh - Automated benchmark test for pgvector HNSW performance
# This script verifies that HNSW index provides ≥2.5× QPS improvement

set -euo pipefail

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Script directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo -e "${BLUE}=== pgvector HNSW Performance Test ===${NC}"
echo

# Get database connection
get_db_connection() {
    if [ "${USE_REMOTE:-false}" = "true" ]; then
        if [ -z "${DATABASE_URL:-}" ]; then
            echo -e "${RED}Error: DATABASE_URL environment variable not set.${NC}"
            exit 1
        fi
        DB_URL="$DATABASE_URL"
    else
        # Get local database URL
        DB_URL=$(supabase status --output json 2>/dev/null | jq -r '.db_url' | sed 's/postgresql/postgres/') || true
        if [ -z "$DB_URL" ] || [ "$DB_URL" = "null" ]; then
            echo -e "${RED}Error: Could not get database URL. Ensure Supabase is running.${NC}"
            exit 1
        fi
    fi
}

# Create performance test SQL
create_test_sql() {
    cat > "${SCRIPT_DIR}/performance-test.sql" << 'EOF'
-- performance-test.sql - Compare performance with and without HNSW index

\timing off
\set QUIET on

-- Ensure test data exists
DO $$
DECLARE
    row_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO row_count FROM public.documents;
    
    IF row_count < 10000 THEN
        RAISE NOTICE 'Creating test dataset with 10,000 documents...';
        
        -- Create more substantial test data
        INSERT INTO public.documents (content, embedding)
        SELECT 
            'Document ' || i || ': ' || md5(random()::text),
            ARRAY(SELECT random() * 2 - 1 FROM generate_series(1, 1536))::vector(1536)
        FROM generate_series(1, 10000) i
        ON CONFLICT DO NOTHING;
        
        -- Ensure we have exactly 10,000 rows for consistent testing
        DELETE FROM public.documents 
        WHERE id > 10000;
        
        ANALYZE public.documents;
    END IF;
END $$;

-- Test 1: Performance WITHOUT HNSW index
DROP INDEX IF EXISTS vector_hnsw_idx;
ANALYZE public.documents;

-- Create 100 random query vectors for testing
CREATE TEMP TABLE test_queries AS
SELECT 
    row_number() OVER () as query_id,
    ARRAY(SELECT random() * 2 - 1 FROM generate_series(1, 1536))::vector(1536) as vec
FROM generate_series(1, 100);

-- Warm up cache
PERFORM COUNT(*) FROM public.documents;

-- Benchmark without index
DO $$
DECLARE
    start_time TIMESTAMP;
    end_time TIMESTAMP;
    queries_run INTEGER := 0;
    qps_no_index NUMERIC;
BEGIN
    start_time := clock_timestamp();
    
    -- Run queries for 5 seconds
    WHILE clock_timestamp() < start_time + INTERVAL '5 seconds' LOOP
        PERFORM d.id
        FROM public.documents d, test_queries q
        WHERE q.query_id = (queries_run % 100) + 1
        ORDER BY d.embedding <-> q.vec
        LIMIT 10;
        
        queries_run := queries_run + 1;
    END LOOP;
    
    end_time := clock_timestamp();
    qps_no_index := queries_run / EXTRACT(EPOCH FROM (end_time - start_time));
    
    -- Store result
    CREATE TEMP TABLE IF NOT EXISTS benchmark_results (
        test_name TEXT,
        queries_run INTEGER,
        duration_seconds NUMERIC,
        qps NUMERIC
    );
    
    INSERT INTO benchmark_results VALUES 
        ('Without HNSW Index', queries_run, EXTRACT(EPOCH FROM (end_time - start_time)), qps_no_index);
    
    RAISE NOTICE 'Without HNSW: % queries in % seconds = % QPS', 
        queries_run, 
        ROUND(EXTRACT(EPOCH FROM (end_time - start_time))::NUMERIC, 2),
        ROUND(qps_no_index, 2);
END $$;

-- Test 2: Performance WITH HNSW index
CREATE INDEX vector_hnsw_idx ON public.documents USING hnsw (embedding vector_l2_ops) WITH (m = 16, ef_construction = 64);
ANALYZE public.documents;

-- Warm up cache with new index
PERFORM COUNT(*) FROM public.documents;

-- Benchmark with HNSW index
DO $$
DECLARE
    start_time TIMESTAMP;
    end_time TIMESTAMP;
    queries_run INTEGER := 0;
    qps_with_index NUMERIC;
BEGIN
    start_time := clock_timestamp();
    
    -- Run queries for 5 seconds
    WHILE clock_timestamp() < start_time + INTERVAL '5 seconds' LOOP
        PERFORM d.id
        FROM public.documents d, test_queries q
        WHERE q.query_id = (queries_run % 100) + 1
        ORDER BY d.embedding <-> q.vec
        LIMIT 10;
        
        queries_run := queries_run + 1;
    END LOOP;
    
    end_time := clock_timestamp();
    qps_with_index := queries_run / EXTRACT(EPOCH FROM (end_time - start_time));
    
    INSERT INTO benchmark_results VALUES 
        ('With HNSW Index', queries_run, EXTRACT(EPOCH FROM (end_time - start_time)), qps_with_index);
    
    RAISE NOTICE 'With HNSW: % queries in % seconds = % QPS', 
        queries_run, 
        ROUND(EXTRACT(EPOCH FROM (end_time - start_time))::NUMERIC, 2),
        ROUND(qps_with_index, 2);
END $$;

-- Calculate improvement
WITH results AS (
    SELECT 
        test_name,
        queries_run,
        duration_seconds,
        qps,
        LAG(qps) OVER (ORDER BY test_name DESC) as baseline_qps
    FROM benchmark_results
)
SELECT 
    test_name,
    queries_run,
    ROUND(duration_seconds::NUMERIC, 2) as duration_seconds,
    ROUND(qps::NUMERIC, 2) as qps,
    CASE 
        WHEN baseline_qps IS NOT NULL THEN 
            ROUND((qps / baseline_qps)::NUMERIC, 2) || 'x'
        ELSE 
            'baseline'
    END as improvement
FROM results
ORDER BY test_name;

-- Output final improvement factor
DO $$
DECLARE
    qps_without NUMERIC;
    qps_with NUMERIC;
    improvement_factor NUMERIC;
BEGIN
    SELECT qps INTO qps_without FROM benchmark_results WHERE test_name = 'Without HNSW Index';
    SELECT qps INTO qps_with FROM benchmark_results WHERE test_name = 'With HNSW Index';
    
    improvement_factor := qps_with / qps_without;
    
    RAISE NOTICE '';
    RAISE NOTICE '=== PERFORMANCE TEST RESULTS ===';
    RAISE NOTICE 'QPS without HNSW index: %', ROUND(qps_without, 2);
    RAISE NOTICE 'QPS with HNSW index: %', ROUND(qps_with, 2);
    RAISE NOTICE 'Improvement factor: %x', ROUND(improvement_factor, 2);
    RAISE NOTICE '';
    
    IF improvement_factor >= 2.5 THEN
        RAISE NOTICE 'SUCCESS: HNSW index provides %x improvement (≥2.5x required)', ROUND(improvement_factor, 2);
    ELSE
        RAISE EXCEPTION 'FAILURE: HNSW index provides only %x improvement (2.5x required)', ROUND(improvement_factor, 2);
    END IF;
END $$;

-- Cleanup
DROP TABLE IF EXISTS test_queries;
DROP TABLE IF EXISTS benchmark_results;
EOF
}

# Run the performance test
run_performance_test() {
    echo -e "${YELLOW}Running performance comparison test...${NC}"
    echo -e "${BLUE}This test will compare QPS with and without HNSW index${NC}"
    echo
    
    RESULTS_FILE="${SCRIPT_DIR}/performance-test-results-$(date +%Y%m%d-%H%M%S).txt"
    
    # Run test and capture output
    if psql "$DB_URL" -f "${SCRIPT_DIR}/performance-test.sql" > "$RESULTS_FILE" 2>&1; then
        # Extract key metrics
        QPS_WITHOUT=$(grep "QPS without HNSW index:" "$RESULTS_FILE" | grep -oE '[0-9]+\.[0-9]+' | head -1)
        QPS_WITH=$(grep "QPS with HNSW index:" "$RESULTS_FILE" | grep -oE '[0-9]+\.[0-9]+' | head -1)
        IMPROVEMENT=$(grep "Improvement factor:" "$RESULTS_FILE" | grep -oE '[0-9]+\.[0-9]+' | head -1)
        
        # Check if test passed
        if grep -q "SUCCESS: HNSW index provides" "$RESULTS_FILE"; then
            echo -e "${GREEN}✓ Performance test PASSED${NC}"
            echo
            echo -e "${GREEN}Results:${NC}"
            echo -e "  QPS without HNSW: ${QPS_WITHOUT}"
            echo -e "  QPS with HNSW: ${QPS_WITH}"
            echo -e "  Improvement: ${IMPROVEMENT}x"
            echo
            echo -e "${GREEN}✓ HNSW index provides ≥2.5× QPS improvement${NC}"
            EXIT_CODE=0
        else
            echo -e "${RED}✗ Performance test FAILED${NC}"
            echo
            echo -e "${RED}Results:${NC}"
            echo -e "  QPS without HNSW: ${QPS_WITHOUT}"
            echo -e "  QPS with HNSW: ${QPS_WITH}"
            echo -e "  Improvement: ${IMPROVEMENT}x"
            echo
            echo -e "${RED}✗ HNSW index improvement is less than 2.5×${NC}"
            EXIT_CODE=1
        fi
        
        echo
        echo -e "${BLUE}Full test output saved to: ${RESULTS_FILE}${NC}"
    else
        echo -e "${RED}✗ Performance test execution failed${NC}"
        cat "$RESULTS_FILE"
        EXIT_CODE=2
    fi
    
    return $EXIT_CODE
}

# Main execution
main() {
    get_db_connection
    create_test_sql
    
    if run_performance_test; then
        echo
        echo -e "${GREEN}=== All performance tests passed! ===${NC}"
        exit 0
    else
        echo
        echo -e "${RED}=== Performance tests failed ===${NC}"
        exit 1
    fi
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
        echo "This script tests that HNSW index provides ≥2.5× QPS improvement."
        exit 0
        ;;
    --remote)
        export USE_REMOTE=true
        ;;
esac

# Run main function
main
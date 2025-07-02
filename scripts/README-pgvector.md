# pgvector 0.7 Upgrade Scripts

This directory contains scripts to upgrade pgvector to version 0.7 and implement HNSW indexing for improved vector search performance.

## Scripts

### 1. upgrade-pgvector.sh

Main upgrade script that:
- Verifies Supabase CLI installation
- Upgrades pgvector extension to version 0.7
- Creates HNSW index on `public.documents.embedding` column
- Runs performance benchmarks
- Verifies the upgrade was successful

**Usage:**
```bash
# For local Supabase database (default)
./scripts/upgrade-pgvector.sh

# For remote database
DATABASE_URL="postgres://..." ./scripts/upgrade-pgvector.sh --remote
```

### 2. test-pgvector-performance.sh

Automated performance test that:
- Compares QPS (Queries Per Second) with and without HNSW index
- Verifies ≥2.5× performance improvement
- Generates detailed performance reports

**Usage:**
```bash
# For local Supabase database
./scripts/test-pgvector-performance.sh

# For remote database
DATABASE_URL="postgres://..." ./scripts/test-pgvector-performance.sh --remote
```

## HNSW Index Configuration

The scripts create an HNSW index with optimized parameters:

```sql
CREATE INDEX vector_hnsw_idx 
ON public.documents 
USING hnsw (embedding vector_l2_ops)
WITH (m = 16, ef_construction = 64);
```

**Parameters:**
- `m = 16`: Number of bidirectional links per node (balanced for performance/memory)
- `ef_construction = 64`: Size of dynamic candidate list (higher = better recall, slower build)
- `vector_l2_ops`: Uses L2 (Euclidean) distance for similarity

## Expected Performance Improvements

With HNSW indexing, you should see:
- **≥2.5× QPS improvement** for k-NN queries
- Sub-millisecond query times for top-10 similarity searches
- Better performance at scale (10k+ vectors)
- Improved query planning and execution

## Prerequisites

1. **Supabase CLI** installed
2. **PostgreSQL client** (psql) installed
3. **jq** for JSON parsing (optional, for better output)
4. Supabase project initialized (for local testing)

## Troubleshooting

### pgvector version issues
If pgvector 0.7 is not available, ensure your Supabase instance is up to date:
```bash
supabase stop
supabase start
```

### Index creation fails
For large tables, the script automatically uses `CREATE INDEX CONCURRENTLY` to avoid blocking.

### Performance test fails
Ensure you have sufficient test data (script creates 10,000 sample documents if needed).

## Generated Files

After running the scripts, you'll find:
- `upgrade-pgvector.sql` - Main upgrade SQL commands
- `benchmark-pgvector.sql` - Benchmark queries
- `performance-test.sql` - Automated performance test
- `benchmark-results-*.txt` - Timestamped benchmark results
- `performance-test-results-*.txt` - Timestamped test results
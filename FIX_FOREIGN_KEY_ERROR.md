# Fix for Foreign Key Error

## Problem
When running the original migration, you got:
```
ERROR: 42804: foreign key constraint "strategist_outputs_wizard_input_id_fkey" cannot be implemented
DETAIL: Key columns "wizard_input_id" and "id" are of incompatible types: bigint and uuid.
```

## Solution
Use the fixed migration file: `supabase/migrations/20250107_create_agent_tables_fixed.sql`

### What Changed:
1. **Removed `wizard_input_id` column** - We don't need it since we have `job_id`
2. **Use `job_id` as the reference** - This links to `wizard_inputs.job_id` (which is UUID)
3. **Added CASCADE drops** - Cleans up any existing tables first
4. **Added UNIQUE constraints** - Ensures one agent output per job

### Run This Instead:
```sql
-- In your Supabase SQL Editor, run:
-- supabase/migrations/20250107_create_agent_tables_fixed.sql
```

The fixed migration:
- Creates all three agent tables
- Uses `job_id` (UUID) to link back to wizard_inputs
- Maintains referential integrity between agent tables
- Includes all necessary indexes and RLS policies

### Updated Flow:
```
wizard_inputs (job_id: UUID)
    ↓
strategist_outputs (job_id: UUID) 
    ↓ (via strategist_output_id)
copywriter_outputs (job_id: UUID)
    ↓ (via copywriter_output_id)
designer_outputs (job_id: UUID)
```

Each table has its own `id` (BIGSERIAL) for internal references, but uses `job_id` to link back to the wizard data.

### After Running the Migration:
1. Verify tables were created in Table Editor
2. Continue with the setup guide
3. Run `./test-agents.sh` to test everything

This approach is cleaner and avoids any type mismatches!
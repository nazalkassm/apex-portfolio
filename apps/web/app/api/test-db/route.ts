import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function GET(_request: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceKey) {
      return NextResponse.json({ error: 'Supabase configuration missing' }, { status: 500 });
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Test if tables exist
    const tables = ['wizard_inputs', 'strategist_outputs', 'copywriter_outputs', 'designer_outputs'];
    const results: any = {};

    for (const table of tables) {
      try {
        const { count, error } = await supabase
          .from(table)
          .select('*', { count: 'exact', head: true });
        
        results[table] = error ? `❌ Error: ${error.message}` : `✅ Exists (${count || 0} rows)`;
      } catch (e) {
        results[table] = `❌ Error: ${e}`;
      }
    }

    return NextResponse.json({
      status: 'Database table check',
      tables: results,
      migration_needed: results.strategist_outputs?.includes('does not exist') || 
                       results.copywriter_outputs?.includes('does not exist') ||
                       results.designer_outputs?.includes('does not exist')
    });
  } catch (error) {
    return NextResponse.json({ 
      error: 'Failed to check database',
      details: error instanceof Error ? error.message : String(error)
    }, { status: 500 });
  }
}
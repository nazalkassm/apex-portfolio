#!/usr/bin/env node

const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

async function verifyDatabase() {
  console.log('🔍 Verifying Apex Portfolio Database Setup\n');

  // Check environment variables
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  console.log('1. Checking environment variables:');
  console.log(`   NEXT_PUBLIC_SUPABASE_URL: ${supabaseUrl ? '✅ Set' : '❌ Not set'}`);
  console.log(`   SUPABASE_SERVICE_ROLE_KEY: ${supabaseKey ? '✅ Set' : '❌ Not set'}`);

  if (!supabaseUrl || !supabaseKey) {
    console.error('\n❌ Missing required environment variables!');
    console.log('\nPlease ensure you have:');
    console.log('1. Created a .env.local file in the project root');
    console.log('2. Added NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  }

  // Initialize Supabase client
  let supabase;
  try {
    supabase = createClient(supabaseUrl, supabaseKey);
    console.log('\n2. Supabase client initialized ✅');
  } catch (error) {
    console.error('\n❌ Failed to initialize Supabase client:', error.message);
    process.exit(1);
  }

  // Check if prompts table exists
  console.log('\n3. Checking prompts table:');
  try {
    const { data: tables, error } = await supabase.from('prompts').select('id').limit(1);

    if (error) {
      if (
        error.code === '42P01' ||
        error.message.includes('relation') ||
        error.message.includes('does not exist')
      ) {
        console.log('   ❌ Table does not exist');
        console.log('\n   Run this SQL in Supabase Dashboard:');
        console.log('   https://supabase.com/dashboard/project/YOUR_PROJECT/sql/new');
        console.log('\n   Execute: scripts/setup-database.sql');
      } else {
        console.log(`   ❌ Error accessing table: ${error.message}`);
      }
    } else {
      console.log('   ✅ Table exists');
    }
  } catch (error) {
    console.error('   ❌ Connection error:', error.message);
  }

  // Check if portfolio_wizard prompt exists
  console.log('\n4. Checking portfolio_wizard prompt:');
  try {
    const { data, error } = await supabase
      .from('prompts')
      .select('*')
      .eq('name', 'portfolio_wizard')
      .eq('is_active', true)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        console.log('   ❌ No active portfolio_wizard prompt found');
        console.log('\n   Run this SQL in Supabase Dashboard:');
        console.log('   Execute: scripts/populate-prompts.sql');
      } else {
        console.log(`   ❌ Error: ${error.message}`);
      }
    } else if (data) {
      console.log('   ✅ Active prompt found');
      console.log(`   Version: ${data.version}`);
      console.log(`   Created: ${new Date(data.created_at).toLocaleString()}`);
    }
  } catch (error) {
    console.error('   ❌ Error:', error.message);
  }

  // Check wizard_inputs table
  console.log('\n5. Checking wizard_inputs table:');
  try {
    const { data, error } = await supabase.from('wizard_inputs').select('id').limit(1);

    if (error) {
      if (
        error.code === '42P01' ||
        error.message.includes('relation') ||
        error.message.includes('does not exist')
      ) {
        console.log('   ❌ Table does not exist');
        console.log('   Run scripts/setup-database.sql in Supabase');
      } else {
        console.log(`   ❌ Error: ${error.message}`);
      }
    } else {
      console.log('   ✅ Table exists');
    }
  } catch (error) {
    console.error('   ❌ Error:', error.message);
  }

  console.log('\n✨ Verification complete!\n');

  console.log('If any checks failed, follow these steps:');
  console.log('1. Go to your Supabase Dashboard');
  console.log('2. Navigate to SQL Editor');
  console.log('3. Run scripts/setup-database.sql');
  console.log('4. Run scripts/populate-prompts.sql');
  console.log('5. Ensure your environment variables are correct');
}

verifyDatabase().catch(console.error);

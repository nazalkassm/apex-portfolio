-- Quick Fix Script for Apex Portfolio Database
-- Run this in your Supabase SQL Editor: https://supabase.com/dashboard/project/rcaerqpkttlinyhigkuj/sql/new

-- Step 1: Check if tables exist
SELECT EXISTS (
    SELECT FROM information_schema.tables 
    WHERE table_schema = 'public' 
    AND table_name = 'prompts'
) as prompts_table_exists,
EXISTS (
    SELECT FROM information_schema.tables 
    WHERE table_schema = 'public' 
    AND table_name = 'wizard_inputs'
) as wizard_inputs_table_exists;

-- Step 2: If tables don't exist, create them
-- (Copy and run scripts/setup-database.sql)

-- Step 3: Check if portfolio_wizard prompt exists
SELECT * FROM prompts WHERE name = 'portfolio_wizard' AND is_active = true;

-- Step 4: If no prompt found, insert it
-- (Copy and run scripts/populate-prompts.sql)

-- Step 5: Verify everything is set up
SELECT 
    'Tables Created' as check_item,
    CASE 
        WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'prompts')
        AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'wizard_inputs')
        THEN '✅ Yes'
        ELSE '❌ No - Run setup-database.sql'
    END as status
UNION ALL
SELECT 
    'Portfolio Wizard Prompt' as check_item,
    CASE 
        WHEN EXISTS (SELECT 1 FROM prompts WHERE name = 'portfolio_wizard' AND is_active = true)
        THEN '✅ Exists'
        ELSE '❌ Missing - Run populate-prompts.sql'
    END as status;
#!/bin/bash

echo "🔍 Checking Apex Portfolio Database Setup"
echo ""

# Load environment variables
if [ -f "apps/web/.env.local" ]; then
    export $(grep -v '^#' apps/web/.env.local | xargs)
elif [ -f ".env.local" ]; then
    export $(grep -v '^#' .env.local | xargs)
fi

SUPABASE_URL="${NEXT_PUBLIC_SUPABASE_URL}"
SERVICE_KEY="${SUPABASE_SERVICE_ROLE_KEY}"

echo "1. Environment Variables:"
if [ -n "$SUPABASE_URL" ]; then
    echo "   ✅ NEXT_PUBLIC_SUPABASE_URL is set"
    echo "      URL: ${SUPABASE_URL}"
else
    echo "   ❌ NEXT_PUBLIC_SUPABASE_URL is not set"
fi

if [ -n "$SERVICE_KEY" ]; then
    echo "   ✅ SUPABASE_SERVICE_ROLE_KEY is set"
else
    echo "   ❌ SUPABASE_SERVICE_ROLE_KEY is not set"
fi

echo ""
echo "2. Testing Database Connection:"

# Test prompts table
echo "   Checking prompts table..."
PROMPTS_RESPONSE=$(curl -s -X GET \
  "${SUPABASE_URL}/rest/v1/prompts?name=eq.portfolio_wizard&is_active=eq.true&limit=1" \
  -H "apikey: ${SERVICE_KEY}" \
  -H "Authorization: Bearer ${SERVICE_KEY}")

if echo "$PROMPTS_RESPONSE" | grep -q "portfolio_wizard"; then
    echo "   ✅ Found portfolio_wizard prompt"
elif echo "$PROMPTS_RESPONSE" | grep -q "relation.*does not exist"; then
    echo "   ❌ prompts table does not exist"
    echo "      Run scripts/setup-database.sql in Supabase"
elif echo "$PROMPTS_RESPONSE" | grep -q "\[\]"; then
    echo "   ❌ prompts table exists but no portfolio_wizard found"
    echo "      Run scripts/populate-prompts.sql in Supabase"
else
    echo "   ❌ Error: $PROMPTS_RESPONSE"
fi

# Test wizard_inputs table
echo ""
echo "   Checking wizard_inputs table..."
WIZARD_RESPONSE=$(curl -s -X GET \
  "${SUPABASE_URL}/rest/v1/wizard_inputs?limit=1" \
  -H "apikey: ${SERVICE_KEY}" \
  -H "Authorization: Bearer ${SERVICE_KEY}")

if echo "$WIZARD_RESPONSE" | grep -q "relation.*does not exist"; then
    echo "   ❌ wizard_inputs table does not exist"
    echo "      Run scripts/setup-database.sql in Supabase"
elif echo "$WIZARD_RESPONSE" | grep -q "\[\]"; then
    echo "   ✅ wizard_inputs table exists (empty)"
elif echo "$WIZARD_RESPONSE" | grep -q "id"; then
    echo "   ✅ wizard_inputs table exists with data"
else
    echo "   ❌ Error: $WIZARD_RESPONSE"
fi

echo ""
echo "3. Next Steps:"
echo "   If any tables are missing:"
echo "   1. Go to https://supabase.com/dashboard/project/rcaerqpkttlinyhigkuj/sql/new"
echo "   2. Copy and run scripts/setup-database.sql"
echo "   3. Copy and run scripts/populate-prompts.sql"
echo ""
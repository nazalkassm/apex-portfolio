#!/bin/bash

# Setup script for agent environment variables

echo "🔧 Agent Environment Setup"
echo "========================="

ENV_FILE="apps/web/.env.local"

# Check if .env.local exists
if [ ! -f "$ENV_FILE" ]; then
    echo "❌ Error: $ENV_FILE not found"
    echo "Please create it first with your Supabase credentials"
    exit 1
fi

# Check for existing API keys
echo "📋 Checking existing configuration..."
echo ""

# Check Supabase vars
if grep -q "NEXT_PUBLIC_SUPABASE_URL" "$ENV_FILE"; then
    echo "✅ NEXT_PUBLIC_SUPABASE_URL is set"
else
    echo "❌ NEXT_PUBLIC_SUPABASE_URL is missing"
fi

if grep -q "NEXT_PUBLIC_SUPABASE_ANON_KEY" "$ENV_FILE"; then
    echo "✅ NEXT_PUBLIC_SUPABASE_ANON_KEY is set"
else
    echo "❌ NEXT_PUBLIC_SUPABASE_ANON_KEY is missing"
fi

if grep -q "SUPABASE_SERVICE_ROLE_KEY" "$ENV_FILE"; then
    echo "✅ SUPABASE_SERVICE_ROLE_KEY is set"
else
    echo "❌ SUPABASE_SERVICE_ROLE_KEY is missing"
fi

# Check for OpenRouter API key
if grep -q "OPENROUTER_API_KEY" "$ENV_FILE"; then
    echo "✅ OPENROUTER_API_KEY is set"
    echo ""
    echo "🎉 All required environment variables are configured!"
else
    echo "❌ OPENROUTER_API_KEY is missing"
    echo ""
    echo "📝 To add OpenRouter API key:"
    echo ""
    echo "1. Sign up at https://openrouter.ai/"
    echo "2. Go to https://openrouter.ai/keys"
    echo "3. Create a new API key"
    echo "4. Add credits to your account (\$5-10 for testing)"
    echo ""
    read -p "Enter your OpenRouter API key (or press Enter to skip): " OPENROUTER_KEY
    
    if [ ! -z "$OPENROUTER_KEY" ]; then
        echo "" >> "$ENV_FILE"
        echo "# AI Model Access" >> "$ENV_FILE"
        echo "OPENROUTER_API_KEY=$OPENROUTER_KEY" >> "$ENV_FILE"
        echo ""
        echo "✅ Added OPENROUTER_API_KEY to $ENV_FILE"
        echo "🔄 Please restart your dev server for changes to take effect"
    fi
fi

echo ""
echo "📚 Next Steps:"
echo "1. Run the database migration in Supabase (see AGENT_SETUP_GUIDE.md)"
echo "2. Restart your dev server: pnpm dev"
echo "3. Run the test script: ./test-agents.sh"
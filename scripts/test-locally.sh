#!/bin/bash

# Apex Portfolio - Local Testing Script

echo "🚀 Starting Apex Portfolio Local Testing Environment..."
echo ""

# Check if pnpm is installed
if ! command -v pnpm &> /dev/null; then
    echo "❌ pnpm is not installed. Please install it first:"
    echo "   npm install -g pnpm"
    exit 1
fi

# Check if .env.local exists
if [ ! -f "apps/web/.env.local" ]; then
    echo "⚠️  No .env.local file found!"
    echo "Creating from example..."
    if [ -f "apps/web/.env.example" ]; then
        cp apps/web/.env.example apps/web/.env.local
        echo "✅ Created apps/web/.env.local"
        echo "⚠️  Please edit this file and add your API keys!"
        echo ""
    fi
fi

# Install dependencies
echo "📦 Installing dependencies..."
pnpm install

# Check for required environment variables
echo ""
echo "🔍 Checking environment variables..."
source apps/web/.env.local 2>/dev/null || true

required_vars=(
    "NEXT_PUBLIC_SUPABASE_URL"
    "NEXT_PUBLIC_SUPABASE_ANON_KEY"
    "SUPABASE_SERVICE_ROLE_KEY"
    "OPENROUTER_API_KEY"
)

missing_vars=()
for var in "${required_vars[@]}"; do
    if [ -z "${!var}" ]; then
        missing_vars+=($var)
    else
        echo "✅ $var is set"
    fi
done

if [ ${#missing_vars[@]} -ne 0 ]; then
    echo ""
    echo "❌ Missing required environment variables:"
    for var in "${missing_vars[@]}"; do
        echo "   - $var"
    done
    echo ""
    echo "Please add these to apps/web/.env.local before continuing."
    exit 1
fi

# Start the development server
echo ""
echo "🎉 All checks passed! Starting development server..."
echo "📱 The app will be available at: http://localhost:3000"
echo ""
echo "Test accounts and cards:"
echo "- Stripe Test Card: 4242 4242 4242 4242"
echo "- Any future expiry date and CVC"
echo ""
echo "Quick links:"
echo "- Create Portfolio: http://localhost:3000/wizard"
echo "- View Templates: http://localhost:3000/templates"
echo "- Health Check: http://localhost:3000/api/health"
echo ""

cd apps/web && pnpm dev
#!/bin/bash

# Setup Vercel and environment variables

echo "🚀 Vercel Setup Script"
echo "====================="
echo ""

# Check if vercel is installed
if ! command -v vercel &> /dev/null; then
    echo "❌ Vercel CLI not found. Please install it first:"
    echo "   npm i -g vercel"
    exit 1
fi

# Check if user is logged in
if ! vercel whoami &> /dev/null; then
    echo "📝 Please login to Vercel first..."
    vercel login
fi

echo ""
echo "🔗 Linking to Vercel project..."
vercel link

echo ""
echo "📝 Setting up environment variables..."
echo ""
echo "You'll need the following keys:"
echo "  - OPENROUTER_API_KEY (from https://openrouter.ai/keys)"
echo "  - SUPABASE_SERVICE_KEY (from your Supabase project)"
echo "  - NEXT_PUBLIC_SUPABASE_URL (from your Supabase project)"
echo ""

read -p "Do you want to add environment variables now? (y/n): " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo "Adding OPENROUTER_API_KEY..."
    vercel env add OPENROUTER_API_KEY production
    vercel env add OPENROUTER_API_KEY preview
    vercel env add OPENROUTER_API_KEY development

    echo "Adding SUPABASE_SERVICE_KEY..."
    vercel env add SUPABASE_SERVICE_KEY production
    vercel env add SUPABASE_SERVICE_KEY preview
    vercel env add SUPABASE_SERVICE_KEY development

    echo "Adding NEXT_PUBLIC_SUPABASE_URL..."
    vercel env add NEXT_PUBLIC_SUPABASE_URL production
    vercel env add NEXT_PUBLIC_SUPABASE_URL preview
    vercel env add NEXT_PUBLIC_SUPABASE_URL development
fi

echo ""
echo "📥 Pulling environment variables to .env.local..."
vercel env pull .env.local

echo ""
echo "✅ Vercel setup complete!"
echo ""
echo "Next steps:"
echo "  1. Add GitHub secrets for CI/CD:"
echo "     - VERCEL_TOKEN (from https://vercel.com/account/tokens)"
echo "     - VERCEL_ORG_ID (from .vercel/project.json)"
echo "     - VERCEL_PROJECT_ID (from .vercel/project.json)"
echo "     - OPENROUTER_API_KEY"
echo "     - SUPABASE_SERVICE_KEY"
echo "     - NEXT_PUBLIC_SUPABASE_URL"
echo ""
echo "  2. Run 'pnpm env:validate' to verify your setup"
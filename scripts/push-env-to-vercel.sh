#!/bin/bash

# Script to push environment variables from .env.local to Vercel

set -e

echo "🚀 Pushing Environment Variables to Vercel"
echo "========================================"
echo ""

# Check if .env.local exists
if [ ! -f .env.local ]; then
    echo "❌ Error: .env.local file not found"
    exit 1
fi

# Read .env.local and push each variable
while IFS='=' read -r key value; do
    # Skip empty lines and comments
    if [[ -z "$key" || "$key" =~ ^[[:space:]]*# ]]; then
        continue
    fi
    
    # Remove any surrounding quotes from value
    value="${value%\"}"
    value="${value#\"}"
    value="${value%\'}"
    value="${value#\'}"
    
    echo "Adding $key..."
    
    # Add to all environments
    echo "$value" | vercel env add "$key" production --yes 2>/dev/null || echo "  Already exists in production"
    echo "$value" | vercel env add "$key" preview --yes 2>/dev/null || echo "  Already exists in preview"
    echo "$value" | vercel env add "$key" development --yes 2>/dev/null || echo "  Already exists in development"
    
done < .env.local

echo ""
echo "✅ Environment variables pushed to Vercel!"
echo ""
echo "To verify, run: vercel env ls"
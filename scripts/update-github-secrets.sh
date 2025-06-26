#!/bin/bash

# Simple script to update GitHub secrets without Terraform

echo "Updating GitHub Secrets for apex-portfolio"
echo "=========================================="
echo ""
echo "This will update the following secrets:"
echo "- VERCEL_TOKEN"
echo "- OPENROUTER_API_KEY"
echo "- SUPABASE_SERVICE_KEY"
echo "- NEXT_PUBLIC_SUPABASE_URL"
echo ""
read -p "Continue? (y/n): " -n 1 -r
echo

if [[ $REPLY =~ ^[Yy]$ ]]; then
    # Update from .env.local if it exists
    if [ -f .env.local ]; then
        echo "Reading from .env.local..."
        source .env.local
        
        echo "Updating OPENROUTER_API_KEY..."
        echo "$OPENROUTER_API_KEY" | gh secret set OPENROUTER_API_KEY --repo nazalkassm/apex-portfolio
        
        echo "Updating SUPABASE_SERVICE_KEY..."
        echo "$SUPABASE_SERVICE_KEY" | gh secret set SUPABASE_SERVICE_KEY --repo nazalkassm/apex-portfolio
        
        echo "Updating NEXT_PUBLIC_SUPABASE_URL..."
        echo "$NEXT_PUBLIC_SUPABASE_URL" | gh secret set NEXT_PUBLIC_SUPABASE_URL --repo nazalkassm/apex-portfolio
    fi
    
    echo ""
    echo "Don't forget to also update VERCEL_TOKEN from https://vercel.com/account/tokens"
    echo "gh secret set VERCEL_TOKEN --repo nazalkassm/apex-portfolio"
    
    echo ""
    echo "✅ Done!"
else
    echo "Cancelled"
fi
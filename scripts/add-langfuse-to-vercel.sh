#!/bin/bash

echo "Adding Langfuse environment variables to Vercel..."
echo ""

# Check if variables exist in .env.local
if grep -q "LANGFUSE_PUBLIC_KEY=" .env.local && grep -q "LANGFUSE_SECRET_KEY=" .env.local; then
    # Extract values
    PUBLIC_KEY=$(grep "LANGFUSE_PUBLIC_KEY=" .env.local | cut -d '=' -f2-)
    SECRET_KEY=$(grep "LANGFUSE_SECRET_KEY=" .env.local | cut -d '=' -f2-)
    BASE_URL=$(grep "LANGFUSE_BASE_URL=" .env.local | cut -d '=' -f2- || echo "https://cloud.langfuse.com")
    
    # Remove quotes if present
    PUBLIC_KEY="${PUBLIC_KEY%\"}"
    PUBLIC_KEY="${PUBLIC_KEY#\"}"
    SECRET_KEY="${SECRET_KEY%\"}"
    SECRET_KEY="${SECRET_KEY#\"}"
    BASE_URL="${BASE_URL%\"}"
    BASE_URL="${BASE_URL#\"}"
    
    echo "Adding LANGFUSE_PUBLIC_KEY..."
    vercel env add LANGFUSE_PUBLIC_KEY production <<< "$PUBLIC_KEY"
    vercel env add LANGFUSE_PUBLIC_KEY preview <<< "$PUBLIC_KEY"
    vercel env add LANGFUSE_PUBLIC_KEY development <<< "$PUBLIC_KEY"
    
    echo "Adding LANGFUSE_SECRET_KEY..."
    vercel env add LANGFUSE_SECRET_KEY production <<< "$SECRET_KEY"
    vercel env add LANGFUSE_SECRET_KEY preview <<< "$SECRET_KEY"
    vercel env add LANGFUSE_SECRET_KEY development <<< "$SECRET_KEY"
    
    echo "Adding LANGFUSE_BASE_URL..."
    vercel env add LANGFUSE_BASE_URL production <<< "$BASE_URL"
    vercel env add LANGFUSE_BASE_URL preview <<< "$BASE_URL"
    vercel env add LANGFUSE_BASE_URL development <<< "$BASE_URL"
    
    echo ""
    echo "✅ Langfuse variables added successfully!"
else
    echo "❌ Langfuse variables not found in .env.local"
    echo "Please add:"
    echo "  LANGFUSE_PUBLIC_KEY=your-public-key"
    echo "  LANGFUSE_SECRET_KEY=your-secret-key"
    echo "  LANGFUSE_BASE_URL=https://cloud.langfuse.com (optional)"
fi
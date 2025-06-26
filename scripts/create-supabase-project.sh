#!/bin/bash

# Supabase Project Creation Script
set -e

# Add user bin to PATH if it exists
if [ -d "$HOME/bin" ]; then
    export PATH="$HOME/bin:$PATH"
fi

# Check if Supabase CLI is installed
if ! command -v supabase &> /dev/null; then
    echo "Installing Supabase CLI..."
    
    # Detect OS and install accordingly
    if [[ "$OSTYPE" == "darwin"* ]]; then
        # macOS
        brew install supabase/tap/supabase
    elif [[ "$OSTYPE" == "linux-gnu"* ]]; then
        # Linux
        wget -qO- https://github.com/supabase/cli/releases/latest/download/supabase_linux_amd64.tar.gz | tar xvz
        sudo mv supabase /usr/local/bin/
    else
        echo "Please install Supabase CLI manually from: https://supabase.com/docs/guides/cli"
        exit 1
    fi
fi

# Get project name and password
read -p "Enter Supabase project name: " PROJECT_NAME
read -s -p "Enter database password (min 6 chars): " DB_PASSWORD
echo

# Validate inputs
if [ -z "$PROJECT_NAME" ] || [ -z "$DB_PASSWORD" ]; then
    echo "Error: Project name and password are required"
    exit 1
fi

if [ ${#DB_PASSWORD} -lt 6 ]; then
    echo "Error: Password must be at least 6 characters"
    exit 1
fi

# Login to Supabase if not already
if ! supabase projects list &> /dev/null; then
    echo "Please login to Supabase:"
    supabase login
fi

# Create project
echo "Creating Supabase project..."
PROJECT_OUTPUT=$(supabase projects create "$PROJECT_NAME" --db-password "$DB_PASSWORD" --json)

# Extract project details
PROJECT_ID=$(echo "$PROJECT_OUTPUT" | jq -r '.id')
API_URL="https://${PROJECT_ID}.supabase.co"
SERVICE_KEY=$(supabase keys list --project-ref "$PROJECT_ID" | grep "service_role" | awk '{print $NF}')
ANON_KEY=$(supabase keys list --project-ref "$PROJECT_ID" | grep "anon" | awk '{print $NF}')

# Print results
echo
echo "✅ Supabase project created successfully!"
echo
echo "=== Environment Variables ==="
echo "NEXT_PUBLIC_SUPABASE_URL=$API_URL"
echo "NEXT_PUBLIC_SUPABASE_ANON_KEY=$ANON_KEY"
echo "SUPABASE_SERVICE_KEY=$SERVICE_KEY"
echo
echo "=== Add to GitHub Secrets ==="
echo "gh secret set NEXT_PUBLIC_SUPABASE_URL --body \"$API_URL\""
echo "gh secret set SUPABASE_SERVICE_KEY --body \"$SERVICE_KEY\""
echo
echo "=== Add to Vercel ==="
echo "vercel env add NEXT_PUBLIC_SUPABASE_URL production"
echo "vercel env add NEXT_PUBLIC_SUPABASE_ANON_KEY production"
echo "vercel env add SUPABASE_SERVICE_KEY production"
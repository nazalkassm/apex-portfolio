#!/bin/bash

# Test script for agent setup
# Make sure the dev server is running: pnpm dev

echo "🚀 Testing Agent Setup for Apex Portfolio"
echo "========================================"

# Color codes for output
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if server is running
echo -n "📡 Checking if dev server is running... "
if curl -s http://localhost:3000 > /dev/null; then
    echo -e "${GREEN}✓${NC}"
else
    echo -e "${RED}✗${NC}"
    echo "❌ Please start the dev server with: pnpm dev"
    exit 1
fi

# 1. Create a portfolio with wizard
echo ""
echo "📝 Step 1: Creating portfolio with wizard..."
RESPONSE=$(curl -s -X POST http://localhost:3000/api/wizard \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test Developer",
    "headline": "Full Stack Developer and AI Enthusiast",
    "bio_length": "medium",
    "style_adjectives": ["modern", "professional", "innovative"]
  }')

# Extract job_id from response
JOB_ID=$(echo $RESPONSE | grep -o '"job_id":"[^"]*' | head -1 | cut -d'"' -f4)

if [ -z "$JOB_ID" ]; then
    echo -e "${RED}❌ Failed to create portfolio${NC}"
    echo "Response: $RESPONSE"
    exit 1
fi

echo -e "${GREEN}✅ Created portfolio with job_id: $JOB_ID${NC}" >&2
echo "DEBUG: JOB_ID='$JOB_ID'" >&2

# 2. Run agents
echo ""
echo "🤖 Step 2: Running agents..."
echo "This may take 10-20 seconds as AI generates content..."

echo "DEBUG: Running curl with jobId='$JOB_ID'"
echo "DEBUG: JSON payload: {\"jobId\":\"$JOB_ID\"}"
AGENT_RESPONSE=$(curl -s -X POST http://localhost:3000/api/agents/run \
  -H "Content-Type: application/json" \
  -d "{\"jobId\":\"$JOB_ID\"}")

# Check if agents succeeded
if echo "$AGENT_RESPONSE" | grep -q '"success":true'; then
    echo -e "${GREEN}✅ All agents completed successfully!${NC}"
else
    echo -e "${RED}❌ Agent execution failed${NC}"
    echo "Response: $AGENT_RESPONSE"
    
    # Check for specific errors
    if echo "$AGENT_RESPONSE" | grep -q "OPENROUTER_API_KEY"; then
        echo ""
        echo -e "${YELLOW}💡 Hint: Add OPENROUTER_API_KEY to your .env.local file${NC}"
        echo "   Get your API key from: https://openrouter.ai/keys"
    fi
    
    if echo "$AGENT_RESPONSE" | grep -q "relation.*does not exist"; then
        echo ""
        echo -e "${YELLOW}💡 Hint: Run the database migration in Supabase${NC}"
        echo "   Copy the SQL from: supabase/migrations/20250107_create_agent_tables.sql"
    fi
    
    exit 1
fi

# 3. Check agent status
echo ""
echo "📊 Step 3: Checking agent status..."
STATUS_RESPONSE=$(curl -s "http://localhost:3000/api/agents/run?jobId=$JOB_ID")
echo "$STATUS_RESPONSE" | python3 -m json.tool 2>/dev/null || echo "$STATUS_RESPONSE"

# 4. Display portfolio URL
echo ""
echo "🎉 Success! Your AI-generated portfolio is ready:"
echo -e "${GREEN}📍 Portfolio URL: http://localhost:3000/portfolio/$JOB_ID${NC}"
echo ""
echo "Next steps:"
echo "1. Visit the portfolio URL to see the generated content"
echo "2. Check the database tables to see the agent outputs"
echo "3. Try different styles and profiles in the wizard"

# Optional: Open in browser
if command -v open > /dev/null; then
    echo ""
    read -p "Open portfolio in browser? (y/n) " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        open "http://localhost:3000/portfolio/$JOB_ID"
    fi
fi
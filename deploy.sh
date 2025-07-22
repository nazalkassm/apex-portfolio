#!/bin/bash

echo "🚀 Apex Portfolio Deployment Script"
echo "=================================="
echo ""

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Check if we're in the right directory
if [ ! -f "package.json" ]; then
    echo -e "${RED}Error: Not in project root directory${NC}"
    exit 1
fi

echo "📋 Pre-deployment Checklist:"
echo ""

# 1. Check for uncommitted changes
if ! git diff-index --quiet HEAD --; then
    echo -e "${YELLOW}Warning: You have uncommitted changes${NC}"
    read -p "Do you want to commit them first? (y/n) " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        git add -A
        read -p "Enter commit message: " commit_msg
        git commit -m "$commit_msg"
        git push origin main
    fi
else
    echo -e "${GREEN}✓ No uncommitted changes${NC}"
fi

# 2. Run tests
echo ""
echo "🧪 Running tests..."
if npm run type-check; then
    echo -e "${GREEN}✓ Type check passed${NC}"
else
    echo -e "${RED}✗ Type check failed${NC}"
    exit 1
fi

# 3. Build test
echo ""
echo "🏗️  Testing build..."
if npm run build; then
    echo -e "${GREEN}✓ Build successful${NC}"
else
    echo -e "${RED}✗ Build failed${NC}"
    exit 1
fi

# 4. Deployment options
echo ""
echo "🎯 Deployment Options:"
echo "1. Deploy to Vercel (with cache clear)"
echo "2. Deploy to Vercel (normal)"
echo "3. Preview deployment only"
echo "4. Cancel"
echo ""
read -p "Select option (1-4): " -n 1 -r
echo ""

case $REPLY in
    1)
        echo -e "${GREEN}Deploying to Vercel with cache clear...${NC}"
        vercel --prod --force
        ;;
    2)
        echo -e "${GREEN}Deploying to Vercel...${NC}"
        vercel --prod
        ;;
    3)
        echo -e "${YELLOW}Creating preview deployment...${NC}"
        vercel
        ;;
    4)
        echo -e "${YELLOW}Deployment cancelled${NC}"
        exit 0
        ;;
    *)
        echo -e "${RED}Invalid option${NC}"
        exit 1
        ;;
esac

echo ""
echo -e "${GREEN}✅ Deployment complete!${NC}"
echo ""
echo "📝 Post-deployment steps:"
echo "1. Test portfolio creation on production"
echo "2. Check Vercel function logs"
echo "3. Monitor error rates"
echo "4. Verify AI agents are working"
echo ""
echo "🔗 Useful links:"
echo "- Vercel Dashboard: https://vercel.com/dashboard"
echo "- Function Logs: https://vercel.com/[your-team]/apex-portfolio/functions"
echo ""
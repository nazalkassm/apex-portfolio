#!/bin/bash

# GitHub Repository Setup Script with Branch Protection
# This script automates GitHub repository creation and configuration
# Prerequisites: GitHub CLI (gh) installed and authenticated

# Exit on any error
set -e

# Configuration variables - modify these as needed
ORG_NAME="${1:-nazalkassm}"  # First argument or default
REPO_NAME="${2:-apex-portfolio}"  # Second argument or default
DEFAULT_BRANCH="main"

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}Starting GitHub repository setup...${NC}"
echo "Organization: $ORG_NAME"
echo "Repository: $REPO_NAME"
echo ""

# Function to check if organization exists
check_org_exists() {
    if gh api "/orgs/$1" --silent 2>/dev/null; then
        return 0
    else
        return 1
    fi
}

# Function to check if repo exists
check_repo_exists() {
    if gh api "/repos/$1/$2" --silent 2>/dev/null; then
        return 0
    else
        return 1
    fi
}

# Step 1: Handle Organization
echo -e "${YELLOW}=== Step 1: Organization Setup ===${NC}"
if check_org_exists "$ORG_NAME"; then
    echo -e "${GREEN}✓ Organization '$ORG_NAME' already exists${NC}"
else
    echo -e "${YELLOW}! Organization '$ORG_NAME' not found${NC}"
    echo "Note: Creating organizations via API requires GitHub Enterprise"
    echo "For personal/team accounts, you have two options:"
    echo ""
    echo "Option 1: Create organization manually"
    echo "  Visit: https://github.com/organizations/new"
    echo "  Create organization with name: $ORG_NAME"
    echo ""
    echo "Option 2: Use your personal account instead"
    echo "  The script will create the repo under your personal account"
    echo ""
    read -p "Continue with personal account? (y/n): " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        # Get current user's username
        ORG_NAME=$(gh api user --jq '.login')
        echo -e "${GREEN}Using personal account: $ORG_NAME${NC}"
    else
        echo "Please create the organization manually and run the script again"
        exit 1
    fi
fi

# Step 2: Create Repository
echo -e "${YELLOW}=== Step 2: Create Private Repository ===${NC}"
if check_repo_exists "$ORG_NAME" "$REPO_NAME"; then
    echo -e "${YELLOW}! Repository already exists${NC}"
    read -p "Continue with existing repository? (y/n): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
else
    echo "Creating private repository..."
    # Create repo using gh CLI (works for both orgs and personal accounts)
    gh repo create "$ORG_NAME/$REPO_NAME" \
        --private \
        --description "Private repository for $REPO_NAME project" \
        --clone=false \
        --confirm
    
    echo -e "${GREEN}✓ Repository created successfully${NC}"
fi

# Step 3: Clone and Initialize Repository
echo -e "${YELLOW}=== Step 3: Initialize Repository ===${NC}"
TEMP_DIR=$(mktemp -d)
echo "Working in temporary directory: $TEMP_DIR"

cd "$TEMP_DIR"

# Clone the repository
echo "Cloning repository..."
gh repo clone "$ORG_NAME/$REPO_NAME" . -- --quiet

# Check if main branch exists
if ! git show-ref --verify --quiet refs/heads/main; then
    echo "Creating initial commit to establish main branch..."
    
    # Create README.md
    cat > README.md << EOF
# $REPO_NAME

This is a private repository for the $REPO_NAME project.

## Getting Started

1. Clone the repository
   \`\`\`bash
   git clone https://github.com/$ORG_NAME/$REPO_NAME.git
   cd $REPO_NAME
   \`\`\`

2. [Add your setup instructions here]

## Project Structure

\`\`\`
$REPO_NAME/
├── README.md
├── .gitignore
└── ...
\`\`\`

## Contributing

Please read our contributing guidelines before submitting pull requests.

## License

[Add license information here]
EOF

    # Create .gitignore
    cat > .gitignore << EOF
# Dependencies
node_modules/
vendor/
venv/
__pycache__/

# Environment variables
.env
.env.local
.env.*.local
*.env

# IDE and Editor files
.vscode/
.idea/
*.swp
*.swo
*~
.project
.classpath
.settings/

# OS generated files
.DS_Store
.DS_Store?
._*
.Spotlight-V100
.Trashes
ehthumbs.db
Thumbs.db

# Logs
logs/
*.log
npm-debug.log*
yarn-debug.log*
yarn-error.log*

# Build outputs
dist/
build/
out/
target/
*.exe
*.dll
*.so
*.dylib

# Testing
coverage/
.nyc_output/
.coverage
htmlcov/

# Temporary files
*.tmp
*.temp
tmp/
temp/
EOF

    # Create .github directory for workflows
    mkdir -p .github/workflows

    # Create a basic CI workflow
    cat > .github/workflows/ci.yml << EOF
name: CI

on:
  push:
    branches: [ main ]
  pull_request:
    branches: [ main ]

jobs:
  build:
    runs-on: ubuntu-latest
    
    steps:
    - uses: actions/checkout@v3
    
    - name: Run tests
      run: |
        echo "Add your test commands here"
        # npm test
        # python -m pytest
        # go test ./...
EOF

    # Commit and push
    git add .
    git commit -m "Initial commit: Setup repository structure"
    git branch -M main
    git push -u origin main
    
    echo -e "${GREEN}✓ Repository initialized with main branch${NC}"
else
    echo -e "${GREEN}✓ Main branch already exists${NC}"
fi

# Return to original directory and cleanup
cd - > /dev/null
rm -rf "$TEMP_DIR"

# Step 4: Configure Branch Protection
echo -e "${YELLOW}=== Step 4: Configure Branch Protection ===${NC}"
echo "Setting up branch protection rules for 'main' branch..."

# Configure branch protection using gh API
# Note: Some settings require admin permissions
gh api \
    --method PUT \
    -H "Accept: application/vnd.github+json" \
    -H "X-GitHub-Api-Version: 2022-11-28" \
    "/repos/$ORG_NAME/$REPO_NAME/branches/$DEFAULT_BRANCH/protection" \
    --input - << EOF
{
  "required_status_checks": {
    "strict": true,
    "contexts": []
  },
  "enforce_admins": false,
  "required_pull_request_reviews": {
    "required_approving_review_count": 1,
    "dismiss_stale_reviews": true,
    "require_code_owner_reviews": false,
    "require_last_push_approval": false,
    "bypass_pull_request_allowances": {
      "users": [],
      "teams": [],
      "apps": []
    }
  },
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false,
  "block_creations": false,
  "required_conversation_resolution": true,
  "lock_branch": false,
  "allow_fork_syncing": true
}
EOF

echo -e "${GREEN}✓ Branch protection configured${NC}"

# Step 5: Configure Additional Repository Settings
echo -e "${YELLOW}=== Step 5: Configure Repository Settings ===${NC}"

# Update repository configuration
gh api \
    --method PATCH \
    -H "Accept: application/vnd.github+json" \
    "/repos/$ORG_NAME/$REPO_NAME" \
    --field has_issues=true \
    --field has_projects=true \
    --field has_wiki=false \
    --field has_downloads=true \
    --field allow_squash_merge=true \
    --field allow_merge_commit=true \
    --field allow_rebase_merge=true \
    --field delete_branch_on_merge=true \
    --field allow_auto_merge=false \
    --field allow_update_branch=true

echo -e "${GREEN}✓ Repository settings updated${NC}"

# Step 6: Setup GitHub Pages (optional)
echo -e "${YELLOW}=== Step 6: GitHub Pages Setup (Optional) ===${NC}"
read -p "Enable GitHub Pages? (y/n): " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    gh api \
        --method POST \
        -H "Accept: application/vnd.github+json" \
        "/repos/$ORG_NAME/$REPO_NAME/pages" \
        --field source='{"branch":"main","path":"/docs"}' \
        2>/dev/null || echo "GitHub Pages may already be configured"
    echo -e "${GREEN}✓ GitHub Pages configured${NC}"
fi

# Step 7: Create useful labels
echo -e "${YELLOW}=== Step 7: Create Issue Labels ===${NC}"
echo "Creating useful issue labels..."

# Define labels with colors
declare -A labels=(
    ["bug"]="d73a4a:Something isn't working"
    ["documentation"]="0075ca:Improvements or additions to documentation"
    ["duplicate"]="cfd3d7:This issue or pull request already exists"
    ["enhancement"]="a2eeef:New feature or request"
    ["good first issue"]="7057ff:Good for newcomers"
    ["help wanted"]="008672:Extra attention is needed"
    ["invalid"]="e4e669:This doesn't seem right"
    ["question"]="d876e3:Further information is requested"
    ["wontfix"]="ffffff:This will not be worked on"
    ["priority:high"]="d93f0b:High priority issue"
    ["priority:medium"]="fbca04:Medium priority issue"
    ["priority:low"]="0e8a16:Low priority issue"
)

# Create each label
for label in "${!labels[@]}"; do
    IFS=':' read -r color description <<< "${labels[$label]}"
    gh label create "$label" \
        --color "$color" \
        --description "$description" \
        --repo "$ORG_NAME/$REPO_NAME" \
        --force
done

echo -e "${GREEN}✓ Labels created${NC}"

# Final Summary
echo ""
echo -e "${GREEN}=== Setup Complete! ===${NC}"
echo ""
echo "Repository Details:"
echo "  URL: https://github.com/$ORG_NAME/$REPO_NAME"
echo "  Visibility: Private"
echo "  Default Branch: $DEFAULT_BRANCH"
echo ""
echo "Branch Protection Rules:"
echo "  ✓ Require pull request reviews (1 approval)"
echo "  ✓ Dismiss stale reviews"
echo "  ✓ Require conversation resolution"
echo "  ✓ Prevent force pushes"
echo "  ✓ Prevent branch deletion"
echo ""
echo "Next Steps:"
echo "  1. Clone your repository:"
echo "     git clone https://github.com/$ORG_NAME/$REPO_NAME.git"
echo ""
echo "  2. Add collaborators (if needed):"
echo "     gh repo edit $ORG_NAME/$REPO_NAME --add-collaborator USERNAME"
echo ""
echo "  3. Create a development branch:"
echo "     git checkout -b feature/your-feature-name"
echo ""
echo "  4. Configure secrets for GitHub Actions:"
echo "     gh secret set SECRET_NAME --repo $ORG_NAME/$REPO_NAME"
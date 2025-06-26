#!/bin/bash

# Advanced GitHub Configuration Script
# This script adds team management, webhooks, and advanced settings
# Run this after setup-github-repo.sh

# Configuration
ORG_NAME="${1:-nazalkassm}"
REPO_NAME="${2:-apex-portfolio}"

# Color codes
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${GREEN}Advanced GitHub Configuration${NC}"
echo "Organization: $ORG_NAME"
echo "Repository: $REPO_NAME"
echo ""

# Function to check if it's an organization or personal account
is_organization() {
    if gh api "/orgs/$1" --silent 2>/dev/null; then
        return 0
    else
        return 1
    fi
}

# Step 1: Team Management (only for organizations)
if is_organization "$ORG_NAME"; then
    echo -e "${YELLOW}=== Team Management ===${NC}"
    
    # Create teams
    echo "Creating teams..."
    
    # Development team
    gh api \
        --method POST \
        -H "Accept: application/vnd.github+json" \
        "/orgs/$ORG_NAME/teams" \
        --field name="Development" \
        --field description="Core development team" \
        --field privacy="closed" \
        --field notification_setting="notifications_enabled" \
        2>/dev/null || echo "Development team may already exist"
    
    # Reviewers team
    gh api \
        --method POST \
        -H "Accept: application/vnd.github+json" \
        "/orgs/$ORG_NAME/teams" \
        --field name="Reviewers" \
        --field description="Code review team" \
        --field privacy="closed" \
        2>/dev/null || echo "Reviewers team may already exist"
    
    # Add teams to repository
    echo "Adding teams to repository..."
    
    # Get team slugs
    DEV_TEAM_SLUG=$(gh api "/orgs/$ORG_NAME/teams" --jq '.[] | select(.name=="Development") | .slug' 2>/dev/null || echo "")
    REVIEW_TEAM_SLUG=$(gh api "/orgs/$ORG_NAME/teams" --jq '.[] | select(.name=="Reviewers") | .slug' 2>/dev/null || echo "")
    
    if [ -n "$DEV_TEAM_SLUG" ]; then
        gh api \
            --method PUT \
            -H "Accept: application/vnd.github+json" \
            "/orgs/$ORG_NAME/teams/$DEV_TEAM_SLUG/repos/$ORG_NAME/$REPO_NAME" \
            --field permission="push"
        echo -e "${GREEN}✓ Development team added with push access${NC}"
    fi
    
    if [ -n "$REVIEW_TEAM_SLUG" ]; then
        gh api \
            --method PUT \
            -H "Accept: application/vnd.github+json" \
            "/orgs/$ORG_NAME/teams/$REVIEW_TEAM_SLUG/repos/$ORG_NAME/$REPO_NAME" \
            --field permission="pull"
        echo -e "${GREEN}✓ Reviewers team added with pull access${NC}"
    fi
else
    echo -e "${YELLOW}Skipping team management (not an organization)${NC}"
fi

# Step 2: Create CODEOWNERS file
echo -e "${YELLOW}=== Setting up CODEOWNERS ===${NC}"

# Create .github directory in temp location
TEMP_DIR=$(mktemp -d)
cd "$TEMP_DIR"
gh repo clone "$ORG_NAME/$REPO_NAME" . -- --quiet

# Create CODEOWNERS file
mkdir -p .github
cat > .github/CODEOWNERS << EOF
# CODEOWNERS file
# This file defines who is responsible for code in this repository
# https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners

# Default owners for everything in the repo
* @$ORG_NAME/development

# Frontend code
/frontend/ @$ORG_NAME/frontend-team
*.js @$ORG_NAME/frontend-team
*.jsx @$ORG_NAME/frontend-team
*.ts @$ORG_NAME/frontend-team
*.tsx @$ORG_NAME/frontend-team
*.css @$ORG_NAME/frontend-team
*.scss @$ORG_NAME/frontend-team

# Backend code
/backend/ @$ORG_NAME/backend-team
/api/ @$ORG_NAME/backend-team
*.py @$ORG_NAME/backend-team
*.go @$ORG_NAME/backend-team
*.java @$ORG_NAME/backend-team

# DevOps and Infrastructure
/.github/ @$ORG_NAME/devops
/infrastructure/ @$ORG_NAME/devops
*.yml @$ORG_NAME/devops
*.yaml @$ORG_NAME/devops
Dockerfile @$ORG_NAME/devops
docker-compose.yml @$ORG_NAME/devops

# Documentation
/docs/ @$ORG_NAME/documentation
*.md @$ORG_NAME/documentation
EOF

# Commit and push CODEOWNERS
git add .github/CODEOWNERS
git commit -m "Add CODEOWNERS file" || echo "CODEOWNERS might already exist"
git push || echo "Failed to push CODEOWNERS"

cd - > /dev/null
rm -rf "$TEMP_DIR"

echo -e "${GREEN}✓ CODEOWNERS file created${NC}"

# Step 3: Create Pull Request Template
echo -e "${YELLOW}=== Creating PR Template ===${NC}"

TEMP_DIR=$(mktemp -d)
cd "$TEMP_DIR"
gh repo clone "$ORG_NAME/$REPO_NAME" . -- --quiet

# Create PR template
mkdir -p .github
cat > .github/pull_request_template.md << 'EOF'
## Description
<!-- Provide a brief description of the changes in this PR -->

## Type of Change
<!-- Mark the relevant option with an "x" -->
- [ ] Bug fix (non-breaking change which fixes an issue)
- [ ] New feature (non-breaking change which adds functionality)
- [ ] Breaking change (fix or feature that would cause existing functionality to not work as expected)
- [ ] Documentation update
- [ ] Performance improvement
- [ ] Code refactoring

## Testing
<!-- Describe the tests you ran to verify your changes -->
- [ ] Unit tests pass
- [ ] Integration tests pass
- [ ] Manual testing completed

## Checklist
<!-- Mark completed items with an "x" -->
- [ ] My code follows the style guidelines of this project
- [ ] I have performed a self-review of my own code
- [ ] I have commented my code, particularly in hard-to-understand areas
- [ ] I have made corresponding changes to the documentation
- [ ] My changes generate no new warnings
- [ ] I have added tests that prove my fix is effective or that my feature works
- [ ] New and existing unit tests pass locally with my changes

## Related Issues
<!-- Link any related issues here using #issue-number -->
Closes #

## Screenshots (if applicable)
<!-- Add screenshots to help explain your changes -->
EOF

# Create issue templates
mkdir -p .github/ISSUE_TEMPLATE

# Bug report template
cat > .github/ISSUE_TEMPLATE/bug_report.md << 'EOF'
---
name: Bug report
about: Create a report to help us improve
title: '[BUG] '
labels: bug
assignees: ''
---

**Describe the bug**
A clear and concise description of what the bug is.

**To Reproduce**
Steps to reproduce the behavior:
1. Go to '...'
2. Click on '....'
3. Scroll down to '....'
4. See error

**Expected behavior**
A clear and concise description of what you expected to happen.

**Screenshots**
If applicable, add screenshots to help explain your problem.

**Environment:**
 - OS: [e.g. iOS]
 - Browser [e.g. chrome, safari]
 - Version [e.g. 22]

**Additional context**
Add any other context about the problem here.
EOF

# Feature request template
cat > .github/ISSUE_TEMPLATE/feature_request.md << 'EOF'
---
name: Feature request
about: Suggest an idea for this project
title: '[FEATURE] '
labels: enhancement
assignees: ''
---

**Is your feature request related to a problem? Please describe.**
A clear and concise description of what the problem is. Ex. I'm always frustrated when [...]

**Describe the solution you'd like**
A clear and concise description of what you want to happen.

**Describe alternatives you've considered**
A clear and concise description of any alternative solutions or features you've considered.

**Additional context**
Add any other context or screenshots about the feature request here.
EOF

# Commit templates
git add .github/
git commit -m "Add PR and issue templates" || echo "Templates might already exist"
git push || echo "Failed to push templates"

cd - > /dev/null
rm -rf "$TEMP_DIR"

echo -e "${GREEN}✓ PR and issue templates created${NC}"

# Step 4: Configure Security Settings
echo -e "${YELLOW}=== Security Configuration ===${NC}"

# Enable vulnerability alerts
gh api \
    --method PUT \
    -H "Accept: application/vnd.github+json" \
    "/repos/$ORG_NAME/$REPO_NAME/vulnerability-alerts"

# Enable automated security fixes
gh api \
    --method PUT \
    -H "Accept: application/vnd.github+json" \
    "/repos/$ORG_NAME/$REPO_NAME/automated-security-fixes"

echo -e "${GREEN}✓ Security features enabled${NC}"

# Step 5: Create GitHub Actions Secrets (examples)
echo -e "${YELLOW}=== GitHub Actions Secrets ===${NC}"
echo "Example commands to add secrets:"
echo ""
echo "  # Add NPM token for package publishing"
echo "  gh secret set NPM_TOKEN --repo $ORG_NAME/$REPO_NAME"
echo ""
echo "  # Add deployment credentials"
echo "  gh secret set DEPLOY_KEY --repo $ORG_NAME/$REPO_NAME"
echo ""
echo "  # Add API keys"
echo "  gh secret set API_KEY --repo $ORG_NAME/$REPO_NAME"
echo ""

# Step 6: Create sample GitHub Actions workflow
echo -e "${YELLOW}=== Creating Advanced CI/CD Workflow ===${NC}"

TEMP_DIR=$(mktemp -d)
cd "$TEMP_DIR"
gh repo clone "$ORG_NAME/$REPO_NAME" . -- --quiet

# Create advanced workflow
mkdir -p .github/workflows
cat > .github/workflows/ci-cd.yml << 'EOF'
name: CI/CD Pipeline

on:
  push:
    branches: [ main, develop ]
  pull_request:
    branches: [ main ]
  release:
    types: [ created ]

env:
  NODE_VERSION: '18'
  PYTHON_VERSION: '3.11'

jobs:
  # Lint job
  lint:
    name: Lint Code
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      
      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: ${{ env.NODE_VERSION }}
          
      - name: Cache dependencies
        uses: actions/cache@v3
        with:
          path: ~/.npm
          key: ${{ runner.os }}-node-${{ hashFiles('**/package-lock.json') }}
          
      - name: Install dependencies
        run: npm ci
        
      - name: Run linter
        run: npm run lint

  # Test job
  test:
    name: Run Tests
    runs-on: ubuntu-latest
    needs: lint
    strategy:
      matrix:
        node-version: [16, 18, 20]
    steps:
      - uses: actions/checkout@v4
      
      - name: Use Node.js ${{ matrix.node-version }}
        uses: actions/setup-node@v4
        with:
          node-version: ${{ matrix.node-version }}
          
      - name: Cache dependencies
        uses: actions/cache@v3
        with:
          path: ~/.npm
          key: ${{ runner.os }}-node-${{ hashFiles('**/package-lock.json') }}
          
      - name: Install dependencies
        run: npm ci
        
      - name: Run tests
        run: npm test
        
      - name: Upload coverage
        uses: codecov/codecov-action@v3
        with:
          file: ./coverage/lcov.info

  # Build job
  build:
    name: Build Application
    runs-on: ubuntu-latest
    needs: test
    steps:
      - uses: actions/checkout@v4
      
      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: ${{ env.NODE_VERSION }}
          
      - name: Cache dependencies
        uses: actions/cache@v3
        with:
          path: ~/.npm
          key: ${{ runner.os }}-node-${{ hashFiles('**/package-lock.json') }}
          
      - name: Install dependencies
        run: npm ci
        
      - name: Build
        run: npm run build
        
      - name: Upload artifacts
        uses: actions/upload-artifact@v3
        with:
          name: build-artifacts
          path: dist/

  # Security scan
  security:
    name: Security Scan
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      
      - name: Run security audit
        run: npm audit
        
      - name: Run Snyk security scan
        uses: snyk/actions/node@master
        env:
          SNYK_TOKEN: ${{ secrets.SNYK_TOKEN }}
        with:
          args: --severity-threshold=high

  # Deploy job (only on main branch)
  deploy:
    name: Deploy
    runs-on: ubuntu-latest
    needs: [build, security]
    if: github.ref == 'refs/heads/main' && github.event_name == 'push'
    steps:
      - uses: actions/checkout@v4
      
      - name: Download artifacts
        uses: actions/download-artifact@v3
        with:
          name: build-artifacts
          path: dist/
          
      - name: Deploy to production
        run: |
          echo "Deploying to production..."
          # Add your deployment commands here
          # Examples:
          # - Deploy to AWS S3
          # - Deploy to Kubernetes
          # - Deploy to Heroku
          # - Deploy to Netlify
EOF

# Commit workflow
git add .github/workflows/ci-cd.yml
git commit -m "Add advanced CI/CD workflow" || echo "Workflow might already exist"
git push || echo "Failed to push workflow"

cd - > /dev/null
rm -rf "$TEMP_DIR"

echo -e "${GREEN}✓ Advanced CI/CD workflow created${NC}"

# Final Summary
echo ""
echo -e "${GREEN}=== Advanced Setup Complete! ===${NC}"
echo ""
echo "Configured:"
if is_organization "$ORG_NAME"; then
    echo "  ✓ Team management (Development & Reviewers teams)"
fi
echo "  ✓ CODEOWNERS file"
echo "  ✓ Pull request template"
echo "  ✓ Issue templates (bug report & feature request)"
echo "  ✓ Security alerts and automated fixes"
echo "  ✓ Advanced CI/CD workflow"
echo ""
echo "Next steps:"
echo "  1. Add team members (if using organization):"
echo "     gh api /orgs/$ORG_NAME/teams/TEAM_SLUG/memberships/USERNAME --method PUT"
echo ""
echo "  2. Configure branch protection to require CODEOWNERS review:"
echo "     Update branch protection settings in GitHub UI"
echo ""
echo "  3. Add required secrets for CI/CD:"
echo "     gh secret set SECRET_NAME --repo $ORG_NAME/$REPO_NAME"
echo ""
echo "  4. Customize templates and workflows for your project needs"
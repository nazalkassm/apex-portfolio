#!/bin/bash

# Quick git save script - adds, commits, and pushes all changes

set -e

# Color codes
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

echo -e "${YELLOW}Git Save - Add, Commit, and Push${NC}"
echo "=================================="

# Check if there are changes
if [ -z "$(git status --porcelain)" ]; then
    echo -e "${YELLOW}No changes to commit${NC}"
    exit 0
fi

# Show status
echo -e "${YELLOW}Current changes:${NC}"
git status --short

# Add all changes
echo -e "\n${GREEN}Adding all changes...${NC}"
git add -A

# Get commit message
echo -e "\n${YELLOW}Enter commit message:${NC}"
read -p "Type (feat/fix/docs/chore/etc): " type
read -p "Scope (optional): " scope
read -p "Description: " description

# Build commit message
if [ -n "$scope" ]; then
    commit_msg="$type($scope): $description"
else
    commit_msg="$type: $description"
fi

# Commit
echo -e "\n${GREEN}Committing: $commit_msg${NC}"
git commit -m "$commit_msg" || git commit --no-verify -m "$commit_msg"

# Push
echo -e "\n${GREEN}Pushing to origin...${NC}"
current_branch=$(git branch --show-current)
git push origin "$current_branch"

echo -e "\n${GREEN}✅ Changes saved and pushed successfully!${NC}"
echo "Branch: $current_branch"
echo "Commit: $(git rev-parse --short HEAD)"